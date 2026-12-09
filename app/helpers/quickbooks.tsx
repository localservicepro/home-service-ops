import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import { invoiceNumOf } from "./onlinePay";
import { API_URL } from "./serverEnv";
import { realmsFromWebhook } from "./qboWebhook";

// Server-only. QuickBooks Online: each business connects its own company (OAuth 2 code flow),
// the same way as Xero. Two modes:
//  - "invoice": a finished (Done) job gets its invoice created in QuickBooks, which emails it;
//    the customer pays there (or the business reconciles it), and the job flips to Paid
//    (webhook, or the 15-minute check as a backup).
//  - "paid": jobs paid in the app (cash, card, bank, direct debit) are recorded in QuickBooks
//    as an invoice with the payment applied.
// Writes (customers, items, invoices, payments) are free on Intuit's API; reads are metered,
// so status checks are batched and only run while invoices are waiting.

export const QBO_CALLBACK_PATH = "/qbo/callback";
const AUTH = "https://appcenter.intuit.com/connect/oauth2";
const TOKEN = "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer";
const REVOKE = "https://developer.api.intuit.com/v2/oauth2/tokens/revoke";
const SCOPE = "com.intuit.quickbooks.accounting";
const MINOR = "75";
const STATE_TTL_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 3;
const ITEM_NAME = "Home Service Ops services";

function env() {
  const e = process.env as Record<string, string | undefined>;
  const mode = e.QBO_ENV?.trim().toLowerCase() === "sandbox" ? "sandbox" : "production";
  return { id: e.QBO_CLIENT_ID?.trim(), secret: e.QBO_CLIENT_SECRET?.trim(), verifier: e.QBO_WEBHOOK_VERIFIER?.trim(), mode } as const;
}
export const isQboConfigured = () => !!env().id && !!env().secret;
export const qboMode = () => env().mode;
function creds() {
  const { id, secret } = env();
  if (!id || !secret) throw new Error("QuickBooks isn't set up for this app yet.");
  return { id, secret };
}
const redirectUri = () => `${API_URL}${QBO_CALLBACK_PATH}`;
const apiBase = (mode: string) => (mode === "sandbox" ? "https://sandbox-quickbooks.api.intuit.com" : "https://quickbooks.api.intuit.com");

type TokenRes = { access_token: string; refresh_token: string; expires_in: number; x_refresh_token_expires_in?: number };

async function tokenCall(body: Record<string, string>): Promise<TokenRes> {
  const { id, secret } = creds();
  const res = await fetch(TOKEN, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams(body).toString(),
  });
  const json = (await res.json().catch(() => ({}))) as TokenRes & { error?: string; error_description?: string };
  if (!res.ok) {
    if (json.error === "invalid_grant") throw new Error("QuickBooks access has expired or was removed. Please reconnect QuickBooks in Settings.");
    throw new Error(`QuickBooks: ${json.error_description || json.error || `sign-in failed (${res.status})`}`);
  }
  return json;
}
const tokenTimes = (t: TokenRes) => ({
  expiresAt: new Date(Date.now() + (t.expires_in - 60) * 1000),
  refreshExpiresAt: t.x_refresh_token_expires_in ? new Date(Date.now() + t.x_refresh_token_expires_in * 1000) : null,
});

// ---------- connect ----------

export async function startQboAuth(businessId: number) {
  const { id } = creds();
  const state = randomBytes(24).toString("hex");
  await db.deleteFrom("qboOauthStates").where("createdAt", "<", new Date(Date.now() - STATE_TTL_MS)).execute();
  await db.insertInto("qboOauthStates").values({ state, businessId }).execute();
  const q = new URLSearchParams({ client_id: id, response_type: "code", scope: SCOPE, redirect_uri: redirectUri(), state });
  return { authorizeUrl: `${AUTH}?${q.toString()}` };
}

export async function finishQboAuth(code: string, state: string, realmId: string) {
  const row = await db.deleteFrom("qboOauthStates").where("state", "=", state).returningAll().executeTakeFirst();
  if (!row || row.createdAt.getTime() < Date.now() - STATE_TTL_MS) throw new Error("This connection link has expired. Please try connecting again.");
  if (!/^\d+$/.test(realmId)) throw new Error("QuickBooks didn't say which company was chosen. Please try again.");
  const tok = await tokenCall({ grant_type: "authorization_code", code, redirect_uri: redirectUri() });
  const mode = env().mode;
  const taken = await db
    .selectFrom("qboConnection")
    .select("businessId")
    .where("realmId", "=", realmId)
    .where("environment", "=", mode)
    .executeTakeFirst();
  if (taken && taken.businessId !== row.businessId) throw new Error("That QuickBooks company is already connected to another business.");

  let companyName = "";
  try {
    const r = await fetch(`${apiBase(mode)}/v3/company/${realmId}/companyinfo/${realmId}?minorversion=${MINOR}`, {
      headers: { Authorization: `Bearer ${tok.access_token}`, Accept: "application/json" },
    });
    const j = (await r.json().catch(() => ({}))) as { CompanyInfo?: { CompanyName?: string } };
    companyName = j.CompanyInfo?.CompanyName ?? "";
  } catch {
    /* cosmetic */
  }
  const prev = await db.selectFrom("qboConnection").select(["realmId", "environment"]).where("businessId", "=", row.businessId).executeTakeFirst();
  const changed = !!prev && (prev.realmId !== realmId || prev.environment !== mode);
  const values = {
    realmId,
    environment: mode,
    companyName: companyName || "QuickBooks company",
    accessToken: tok.access_token,
    refreshToken: tok.refresh_token,
    ...tokenTimes(tok),
    lastError: null,
  };
  // Accounts, items and tax codes belong to one company: forget them if it changed.
  const reset = changed
    ? { incomeAccountId: null, incomeAccountName: null, depositAccountId: null, depositAccountName: null, itemId: null, itemAccountId: null, gstTaxCodeId: null, freeTaxCodeId: null, taxCodesCheckedAt: null }
    : {};
  await db
    .insertInto("qboConnection")
    .values({ businessId: row.businessId, ...values, connectedAt: new Date() })
    .onConflict((oc) => oc.column("businessId").doUpdateSet({ ...values, ...reset, connectedAt: new Date() }))
    .execute();
  if (changed) {
    await db.updateTable("clients").set({ qboCustomerId: null }).where("businessId", "=", row.businessId).execute();
    await db
      .updateTable("jobs")
      .set({ qboInvoiceId: null, qboPaymentId: null, qboStatus: null, qboError: null, qboAttempts: 0, qboInvoiceUrl: null })
      .where("businessId", "=", row.businessId)
      .where("status", "!=", "Paid")
      .execute();
  }
  return { name: values.companyName };
}

export async function disconnectQbo(businessId: number) {
  const c = await db.selectFrom("qboConnection").select("refreshToken").where("businessId", "=", businessId).executeTakeFirst();
  if (!c) return;
  try {
    const { id, secret } = creds();
    await fetch(REVOKE, {
      method: "POST",
      headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ token: c.refreshToken }),
    });
  } catch {
    /* disconnect locally regardless */
  }
  await db.deleteFrom("qboConnection").where("businessId", "=", businessId).execute();
}

async function accessToken(businessId: number) {
  const c = await db.selectFrom("qboConnection").select(["accessToken", "refreshToken", "expiresAt"]).where("businessId", "=", businessId).executeTakeFirst();
  if (!c) throw new Error("QuickBooks isn't connected.");
  if (c.expiresAt.getTime() > Date.now() + 30_000) return c.accessToken;
  const tok = await tokenCall({ grant_type: "refresh_token", refresh_token: c.refreshToken });
  // Intuit rotates the refresh token: always keep the newest one.
  await db
    .updateTable("qboConnection")
    .set({ accessToken: tok.access_token, refreshToken: tok.refresh_token, ...tokenTimes(tok) })
    .where("businessId", "=", businessId)
    .execute();
  return tok.access_token;
}

type QboFault = { Fault?: { Error?: { Message?: string; Detail?: string; code?: string }[] } };

async function qbo<T>(
  businessId: number,
  path: string,
  opts: { method?: string; body?: unknown; query?: Record<string, string>; contentType?: string } = {},
): Promise<T> {
  const c = await db.selectFrom("qboConnection").select(["realmId", "environment"]).where("businessId", "=", businessId).executeTakeFirstOrThrow();
  const q = new URLSearchParams({ minorversion: MINOR, ...(opts.query ?? {}) });
  const res = await fetch(`${apiBase(c.environment)}/v3/company/${c.realmId}${path}${path.includes("?") ? "&" : "?"}${q.toString()}`, {
    method: opts.method ?? "GET",
    headers: { Authorization: `Bearer ${await accessToken(businessId)}`, Accept: "application/json", "Content-Type": opts.contentType ?? "application/json" },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const json = (await res.json().catch(() => ({}))) as T & QboFault;
  const fault = json.Fault?.Error?.[0];
  if (!res.ok || fault) {
    if (res.status === 401 || res.status === 403) throw new Error("QuickBooks access was removed. Please reconnect QuickBooks in Settings.");
    if (res.status === 429) throw new Error("QuickBooks is busy (rate limit). It will retry shortly.");
    const err = new Error(`QuickBooks: ${fault?.Detail || fault?.Message || `request failed (${res.status})`}`) as Error & { code?: string };
    err.code = fault?.code;
    throw err;
  }
  return json;
}

/** Runs a QuickBooks query (a read). Strings in `sql` must already be escaped with qs(). */
async function query<T>(businessId: number, sql: string): Promise<T[]> {
  const r = await qbo<{ QueryResponse: Record<string, unknown> }>(businessId, "/query", { query: { query: sql } });
  const qr = r.QueryResponse ?? {};
  const key = Object.keys(qr).find((k) => Array.isArray(qr[k]));
  return (key ? qr[key] : []) as T[];
}
const qs = (s: string) => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;

// ---------- settings ----------

type Account = { Id: string; Name: string; FullyQualifiedName?: string; AccountType: string; AccountSubType?: string; Active?: boolean; AcctNum?: string };

export async function qboStatus(businessId: number, withAccounts: boolean) {
  const c = await db.selectFrom("qboConnection").selectAll().where("businessId", "=", businessId).executeTakeFirst();
  const counts = c
    ? await db
        .selectFrom("jobs")
        .select((eb) => [
          eb.fn.count<string>("id").filterWhere("qboStatus", "=", "paid").as("synced"),
          eb.fn.count<string>("id").filterWhere("qboStatus", "in", ["failed", "invoiced"]).as("problems"),
          eb.fn.count<string>("id").filterWhere("qboStatus", "=", "awaiting").as("awaiting"),
        ])
        .where("businessId", "=", businessId)
        .executeTakeFirst()
    : null;
  let accounts: { income: { id: string; name: string }[]; deposit: { id: string; name: string }[] } | null = null;
  let error = c?.lastError ?? null;
  if (c && withAccounts) {
    try {
      const all = await query<Account>(businessId, "select * from Account where Active = true maxresults 1000");
      const label = (a: Account) => (a.AcctNum ? `${a.AcctNum} · ` : "") + (a.FullyQualifiedName || a.Name);
      accounts = {
        income: all.filter((a) => a.AccountType === "Income").map((a) => ({ id: a.Id, name: label(a) })),
        deposit: all
          .filter((a) => a.AccountType === "Bank" || (a.AccountType === "Other Current Asset" && /undeposited/i.test(a.AccountSubType ?? a.Name)))
          .map((a) => ({ id: a.Id, name: label(a) })),
      };
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
  }
  return {
    configured: isQboConfigured(),
    sandbox: env().mode === "sandbox",
    connected: !!c,
    companyName: c?.companyName ?? null,
    autoSync: c?.autoSync ?? true,
    invoiceMode: (c?.invoiceMode === "paid" ? "paid" : "invoice") as "paid" | "invoice",
    emailInvoices: c?.emailInvoices ?? true,
    webhook: !!env().verifier,
    incomeAccountId: c?.incomeAccountId ?? null,
    incomeAccountName: c?.incomeAccountName ?? null,
    depositAccountId: c?.depositAccountId ?? null,
    depositAccountName: c?.depositAccountName ?? null,
    lastSyncAt: c?.lastSyncAt ?? null,
    lastError: error,
    synced: Number(counts?.synced ?? 0),
    problems: Number(counts?.problems ?? 0),
    awaiting: Number(counts?.awaiting ?? 0),
    accounts,
  };
}

export async function updateQboSettings(
  businessId: number,
  patch: {
    autoSync?: boolean;
    invoiceMode?: "paid" | "invoice";
    emailInvoices?: boolean;
    incomeAccountId?: string | null;
    incomeAccountName?: string | null;
    depositAccountId?: string | null;
    depositAccountName?: string | null;
  },
) {
  const set: typeof patch & { modeChangedAt?: Date } = { ...patch };
  if (patch.invoiceMode) {
    const cur = await db.selectFrom("qboConnection").select("invoiceMode").where("businessId", "=", businessId).executeTakeFirst();
    // Only jobs finished after switching to invoice mode are invoiced automatically.
    if (cur && cur.invoiceMode !== patch.invoiceMode) set.modeChangedAt = new Date();
  }
  const r = await db.updateTable("qboConnection").set(set).where("businessId", "=", businessId).executeTakeFirst();
  if (!Number(r.numUpdatedRows)) throw new Error("QuickBooks isn't connected.");
}

// ---------- customers, items, tax ----------

type Customer = { Id: string; DisplayName: string; PrimaryEmailAddr?: { Address?: string } };
type Line = { name: string; qty: number | string; price: number | string };
type Invoice = { Id: string; DocNumber?: string; TotalAmt: number; Balance: number; SyncToken: string; InvoiceLink?: string; EmailStatus?: string; BillEmail?: { Address?: string } };

const num = (v: unknown) => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(/[^0-9.\-]/g, ""));
  return isFinite(n) ? n : 0;
};
const r2 = (n: number) => Math.round(n * 100) / 100;
const ymd = (d: Date) => d.toISOString().slice(0, 10);

type JobRow = Awaited<ReturnType<typeof loadJob>>;
const loadJob = (businessId: number, jobId: number) =>
  db.selectFrom("jobs").selectAll().where("id", "=", jobId).where("businessId", "=", businessId).executeTakeFirstOrThrow();

async function customerFor(businessId: number, job: { clientId: number | null; customer: string; phone: string; address: string }) {
  const client = job.clientId
    ? await db.selectFrom("clients").select(["id", "name", "email", "phone", "qboCustomerId"]).where("id", "=", job.clientId).executeTakeFirst()
    : undefined;
  if (client?.qboCustomerId) return { id: client.qboCustomerId, email: client.email };
  const name = (client?.name || job.customer || "Customer").trim().slice(0, 100);
  const email = client?.email?.trim() || "";
  let match: Customer | undefined;
  if (email) match = (await query<Customer>(businessId, `select * from Customer where PrimaryEmailAddr = ${qs(email)}`))[0];
  if (!match) match = (await query<Customer>(businessId, `select * from Customer where DisplayName = ${qs(name)}`))[0];
  let id = match?.Id;
  if (!id) {
    const body = (displayName: string) => ({
      DisplayName: displayName,
      ...(email ? { PrimaryEmailAddr: { Address: email } } : {}),
      ...(client?.phone || job.phone ? { PrimaryPhone: { FreeFormNumber: client?.phone || job.phone } } : {}),
      ...(job.address ? { BillAddr: { Line1: job.address.slice(0, 500) } } : {}),
    });
    try {
      id = (await qbo<{ Customer: Customer }>(businessId, "/customer", { method: "POST", body: body(name) })).Customer.Id;
    } catch (e) {
      // Display names are unique across customers, suppliers and employees: add a suffix.
      if ((e as { code?: string }).code !== "6240") throw e;
      id = (await qbo<{ Customer: Customer }>(businessId, "/customer", { method: "POST", body: body(`${name} (${job.clientId ? `client ${job.clientId}` : "HSO"})`.slice(0, 100)) })).Customer.Id;
    }
  }
  if (client) await db.updateTable("clients").set({ qboCustomerId: id }).where("id", "=", client.id).execute();
  return { id, email };
}

/** The service item invoice lines use, pointing at the chosen income account. */
async function itemFor(businessId: number) {
  const c = await db.selectFrom("qboConnection").select(["itemId", "itemAccountId", "incomeAccountId"]).where("businessId", "=", businessId).executeTakeFirstOrThrow();
  if (!c.incomeAccountId) throw new Error("Choose an income account in Settings → QuickBooks.");
  if (c.itemId && c.itemAccountId === c.incomeAccountId) return c.itemId;
  type Item = { Id: string; Name: string; SyncToken: string; IncomeAccountRef?: { value: string } };
  let item = (await query<Item>(businessId, `select * from Item where Name = ${qs(ITEM_NAME)}`))[0];
  if (!item) {
    item = (await qbo<{ Item: Item }>(businessId, "/item", { method: "POST", body: { Name: ITEM_NAME, Type: "Service", IncomeAccountRef: { value: c.incomeAccountId } } })).Item;
  } else if (item.IncomeAccountRef?.value !== c.incomeAccountId) {
    item = (
      await qbo<{ Item: Item }>(businessId, "/item", {
        method: "POST",
        body: { Id: item.Id, SyncToken: item.SyncToken, sparse: true, Name: ITEM_NAME, IncomeAccountRef: { value: c.incomeAccountId } },
      })
    ).Item;
  }
  await db.updateTable("qboConnection").set({ itemId: item.Id, itemAccountId: c.incomeAccountId }).where("businessId", "=", businessId).execute();
  return item.Id;
}

/** GST and GST-free tax codes (Australian companies). Null when the company doesn't track tax. */
async function taxCodes(businessId: number) {
  const c = await db.selectFrom("qboConnection").select(["gstTaxCodeId", "freeTaxCodeId", "taxCodesCheckedAt"]).where("businessId", "=", businessId).executeTakeFirstOrThrow();
  if (c.taxCodesCheckedAt && c.taxCodesCheckedAt.getTime() > Date.now() - 7 * 86_400_000) return { gst: c.gstTaxCodeId, free: c.freeTaxCodeId };
  type TaxCode = { Id: string; Name: string; Taxable?: boolean; Active?: boolean };
  let codes: TaxCode[] = [];
  try {
    codes = await query<TaxCode>(businessId, "select * from TaxCode where Active = true");
  } catch {
    /* treat as no tax */
  }
  const gst = codes.find((t) => /^gst$/i.test(t.Name.trim())) ?? codes.find((t) => /\bgst\b/i.test(t.Name) && !/free|fre\b|export|input|capital/i.test(t.Name));
  const free = codes.find((t) => /^fre$|gst[ -]?free/i.test(t.Name.trim()));
  await db
    .updateTable("qboConnection")
    .set({ gstTaxCodeId: gst?.Id ?? null, freeTaxCodeId: free?.Id ?? null, taxCodesCheckedAt: new Date() })
    .where("businessId", "=", businessId)
    .execute();
  return { gst: gst?.Id ?? null, free: free?.Id ?? null };
}

// ---------- invoices ----------

/** Finds the job's invoice in QuickBooks by number, or creates it. */
async function ensureInvoice(businessId: number, job: JobRow, dueDays: number): Promise<Invoice> {
  if (job.qboInvoiceId) {
    return (await qbo<{ Invoice: Invoice }>(businessId, `/invoice/${job.qboInvoiceId}`)).Invoice;
  }
  const docNumber = invoiceNumOf(job.num).slice(0, 21);
  const existing = (await query<Invoice>(businessId, `select * from Invoice where DocNumber = ${qs(docNumber)}`))[0];
  if (existing) return existing;

  const [cust, itemId, tax] = await Promise.all([customerFor(businessId, job), itemFor(businessId), taxCodes(businessId)]);
  const taxRef = job.gst ? tax.gst : tax.free;
  const detail = (qty: number, price: number) => ({
    ItemRef: { value: itemId },
    Qty: qty,
    UnitPrice: price,
    ...(taxRef ? { TaxCodeRef: { value: taxRef } } : {}),
  });
  const lines = (Array.isArray(job.lines) ? (job.lines as Line[]) : []).filter((l) => l && l.name);
  const items = lines.length
    ? lines.map((l) => {
        const qty = Math.max(1, parseInt(String(l.qty), 10) || 1);
        const price = num(l.price);
        return { DetailType: "SalesItemLineDetail", Amount: r2(qty * price), Description: l.name.slice(0, 4000), SalesItemLineDetail: detail(qty, price) };
      })
    : (() => {
        // Single price on the job: it includes GST when GST applies.
        const price = job.gst ? r2(num(job.price) / 1.1) : num(job.price);
        return [{ DetailType: "SalesItemLineDetail", Amount: price, Description: job.service || "Service", SalesItemLineDetail: detail(1, price) }];
      })();
  const disc = lines.length ? num(job.discount) : 0;
  const discLine = disc > 0 ? [{ DetailType: "DiscountLineDetail", Amount: r2(disc), DiscountLineDetail: { PercentBased: false } }] : [];
  const d = job.scheduledDate ?? job.statusChangedAt;
  const created = await qbo<{ Invoice: Invoice }>(businessId, "/invoice", {
    method: "POST",
    body: {
      CustomerRef: { value: cust.id },
      DocNumber: docNumber,
      TxnDate: ymd(d),
      DueDate: ymd(new Date(Math.max(d.getTime(), Date.now()) + dueDays * 86_400_000)),
      ...(cust.email ? { BillEmail: { Address: cust.email } } : {}),
      PrivateNote: [job.num, job.service].filter(Boolean).join(" · ").slice(0, 4000),
      ...(tax.gst || tax.free ? { GlobalTaxCalculation: job.gst ? "TaxExcluded" : "NotApplicable" } : {}),
      Line: [...items, ...discLine],
    },
  });
  return created.Invoice;
}

/**
 * Invoice mode: a finished (Done) job gets its invoice created in QuickBooks and, if chosen,
 * emailed by QuickBooks. Payment in QuickBooks flips the job to Paid (webhook or polling).
 */
export async function invoiceJobInQbo(businessId: number, jobId: number) {
  const conn = await db.selectFrom("qboConnection").selectAll().where("businessId", "=", businessId).executeTakeFirst();
  if (!conn) throw new Error("Connect QuickBooks in Settings first.");
  const job = await loadJob(businessId, jobId);
  if (job.status !== "Done" && job.status !== "Paid") throw new Error("Only finished jobs can be invoiced.");
  if (job.status === "Paid") return pushJobToQbo(businessId, jobId);
  try {
    const { normalizeDocBrand } = await import("./docBrand");
    const s = await db.selectFrom("settings").select("docs").where("businessId", "=", businessId).executeTakeFirst();
    const dueDays = normalizeDocBrand(s?.docs).invoiceDueDays;
    const inv = await ensureInvoice(businessId, job, dueDays);
    await db.updateTable("jobs").set({ qboInvoiceId: inv.Id, qboStatus: "awaiting", qboError: null, qboSyncedAt: new Date() }).where("id", "=", jobId).execute();

    // The customer's online pay link, when QuickBooks provides one for the company's payment setup.
    let url = job.qboInvoiceUrl;
    if (!url) {
      try {
        const r = await qbo<{ Invoice: Invoice }>(businessId, `/invoice/${inv.Id}`, { query: { include: "invoiceLink" } });
        url = r.Invoice.InvoiceLink || null;
        if (url) await db.updateTable("jobs").set({ qboInvoiceUrl: url }).where("id", "=", jobId).execute();
      } catch {
        /* nice-to-have */
      }
    }

    let emailed = false;
    if (conn.emailInvoices && !job.invoiceSentAt && inv.EmailStatus !== "EmailSent") {
      const client = job.clientId ? await db.selectFrom("clients").select("email").where("id", "=", job.clientId).executeTakeFirst() : undefined;
      const to = client?.email?.includes("@") ? client.email : inv.BillEmail?.Address;
      if (to?.includes("@")) {
        await qbo(businessId, `/invoice/${inv.Id}/send`, { method: "POST", query: { sendTo: to }, contentType: "application/octet-stream" });
        emailed = true;
        await db.updateTable("jobs").set({ invoiceSentAt: new Date(), invoiceSentTo: to, payState: "awaiting", payMethod: job.payMethod ?? "online" }).where("id", "=", jobId).execute();
      }
    }
    await db.updateTable("qboConnection").set({ lastSyncAt: new Date(), lastError: null }).where("businessId", "=", businessId).execute();
    return { status: "awaiting" as const, url, emailed };
  } catch (e) {
    const msg = (e instanceof Error ? e.message : String(e)).slice(0, 500);
    await db
      .updateTable("jobs")
      .set({ qboStatus: job.qboInvoiceId ? "awaiting" : "failed", qboError: msg, qboAttempts: job.qboAttempts + 1, qboSyncedAt: new Date() })
      .where("id", "=", jobId)
      .execute();
    await db.updateTable("qboConnection").set({ lastError: msg }).where("businessId", "=", businessId).execute();
    throw new Error(msg);
  }
}

/** Invoice mode: checks waiting QuickBooks invoices and marks jobs paid once their balance is 0. */
export async function checkQboInvoices(businessId: number, jobIds?: number[]) {
  let q = db
    .selectFrom("jobs")
    .select(["id", "qboInvoiceId"])
    .where("businessId", "=", businessId)
    .where("status", "=", "Done")
    .where("qboInvoiceId", "is not", null);
  if (jobIds?.length) q = q.where("id", "in", jobIds);
  const jobs = await q.orderBy("qboSyncedAt").limit(40).execute();
  if (!jobs.length) return 0;
  const ids = jobs.map((j) => qs(j.qboInvoiceId!)).join(", ");
  const invoices = await query<Invoice>(businessId, `select Id, Balance, TotalAmt from Invoice where Id in (${ids})`);
  const byId = new Map(invoices.map((i) => [i.Id, i]));
  const { markJobPaidOnline } = await import("./onlinePay");
  let n = 0;
  for (const j of jobs) {
    const inv = byId.get(j.qboInvoiceId!);
    if (inv && num(inv.Balance) <= 0 && num(inv.TotalAmt) > 0) {
      await db.updateTable("jobs").set({ qboPaymentId: "in-quickbooks", qboStatus: "paid", qboError: null, qboSyncedAt: new Date() }).where("id", "=", j.id).execute();
      if (await markJobPaidOnline(j.id, "quickbooks")) n++;
    } else {
      await db.updateTable("jobs").set({ qboSyncedAt: new Date() }).where("id", "=", j.id).execute();
    }
  }
  return n;
}

/** Sends one paid job to QuickBooks: invoice (if not already there) + payment. Idempotent. */
export async function pushJobToQbo(businessId: number, jobId: number) {
  const conn = await db.selectFrom("qboConnection").selectAll().where("businessId", "=", businessId).executeTakeFirst();
  if (!conn) throw new Error("Connect QuickBooks in Settings first.");
  const job = await loadJob(businessId, jobId);
  if (job.status !== "Paid") throw new Error("Only paid jobs are sent to QuickBooks.");
  if (job.qboPaymentId) return { status: "paid" as const };

  const fail = async (e: unknown, status = "failed") => {
    const msg = (e instanceof Error ? e.message : String(e)).slice(0, 500);
    await db
      .updateTable("jobs")
      .set({ qboStatus: status, qboError: msg, qboAttempts: job.qboAttempts + 1, qboSyncedAt: new Date() })
      .where("id", "=", jobId)
      .execute();
    await db.updateTable("qboConnection").set({ lastError: msg }).where("businessId", "=", businessId).execute();
    return msg;
  };

  try {
    const inv = await ensureInvoice(businessId, job, 0);
    if (!job.qboInvoiceId) await db.updateTable("jobs").set({ qboInvoiceId: inv.Id, qboStatus: "invoiced", qboError: null }).where("id", "=", jobId).execute();
    if (num(inv.Balance) <= 0) {
      await db.updateTable("jobs").set({ qboPaymentId: "already-paid", qboStatus: "paid", qboError: null, qboSyncedAt: new Date() }).where("id", "=", jobId).execute();
    } else {
      if (!conn.depositAccountId) {
        await fail(new Error("Invoice created. Choose a 'payments go into' account in Settings → QuickBooks to mark it paid."), "invoiced");
        return { status: "invoiced" as const };
      }
      const cust = (await qbo<{ Invoice: { CustomerRef: { value: string } } }>(businessId, `/invoice/${inv.Id}`)).Invoice.CustomerRef.value;
      const pay = await qbo<{ Payment: { Id: string } }>(businessId, "/payment", {
        method: "POST",
        body: {
          CustomerRef: { value: cust },
          TotalAmt: num(inv.Balance),
          TxnDate: ymd(job.statusChangedAt),
          DepositToAccountRef: { value: conn.depositAccountId },
          PaymentRefNum: [job.payProvider || job.payMethod || "", job.num].filter(Boolean).join(" ").slice(0, 21),
          Line: [{ Amount: num(inv.Balance), LinkedTxn: [{ TxnId: inv.Id, TxnType: "Invoice" }] }],
        },
      });
      await db
        .updateTable("jobs")
        .set({ qboPaymentId: pay.Payment.Id, qboStatus: "paid", qboError: null, qboSyncedAt: new Date() })
        .where("id", "=", jobId)
        .execute();
    }
    await db.updateTable("qboConnection").set({ lastSyncAt: new Date(), lastError: null }).where("businessId", "=", businessId).execute();
    return { status: "paid" as const };
  } catch (e) {
    const msg = await fail(e);
    throw new Error(msg);
  }
}

/** Invoices finished jobs, picks up payments, and records paid jobs. A few per call (rate limits). */
export async function syncJobsToQbo(businessId: number) {
  if (!isQboConfigured()) return 0;
  const conn = await db
    .selectFrom("qboConnection")
    .select(["autoSync", "connectedAt", "invoiceMode", "modeChangedAt"])
    .where("businessId", "=", businessId)
    .executeTakeFirst();
  if (!conn?.autoSync) return 0;
  const since = conn.modeChangedAt && conn.modeChangedAt > conn.connectedAt ? conn.modeChangedAt : conn.connectedAt;
  let n = 0;

  if (conn.invoiceMode === "invoice") {
    const done = await db
      .selectFrom("jobs")
      .select("id")
      .where("businessId", "=", businessId)
      .where("status", "=", "Done")
      .where("qboInvoiceId", "is", null)
      .where("qboAttempts", "<", MAX_ATTEMPTS)
      .where("statusChangedAt", ">=", since)
      .orderBy("statusChangedAt")
      .limit(5)
      .execute();
    for (const j of done) {
      try {
        await invoiceJobInQbo(businessId, j.id);
        n++;
      } catch {
        /* recorded on the job */
      }
    }
    n += await checkQboInvoices(businessId).catch(() => 0);
  }

  const paid = await db
    .selectFrom("jobs")
    .select("id")
    .where("businessId", "=", businessId)
    .where("status", "=", "Paid")
    .where("qboPaymentId", "is", null)
    .where("qboAttempts", "<", MAX_ATTEMPTS)
    .where((eb) => eb.or([eb("statusChangedAt", ">=", conn.connectedAt), eb("qboInvoiceId", "is not", null)]))
    .orderBy("statusChangedAt")
    .limit(5)
    .execute();
  for (const j of paid) {
    try {
      await pushJobToQbo(businessId, j.id);
      n++;
    } catch {
      /* recorded on the job */
    }
  }
  return n;
}

export async function maybeSyncQbo(businessId: number) {
  await syncJobsToQbo(businessId).catch(() => 0);
}

/** Cron: every business with QuickBooks connected and sync on. */
export async function syncAllQbo() {
  if (!isQboConfigured()) return 0;
  const rows = await db.selectFrom("qboConnection").select("businessId").where("autoSync", "=", true).execute();
  let n = 0;
  for (const r of rows) n += await syncJobsToQbo(r.businessId).catch(() => 0);
  return n;
}

// ---------- webhook ----------

/** Intuit signs the raw body with the app's verifier token (HMAC-SHA256, base64). */
export function verifyQboSignature(raw: string, header: string | null) {
  const key = env().verifier;
  if (!key || !header) return false;
  const expected = createHmac("sha256", key).update(raw).digest("base64");
  return header.length === expected.length && timingSafeEqual(Buffer.from(header), Buffer.from(expected));
}

export async function handleQboWebhook(body: unknown) {
  const realms = realmsFromWebhook(body);
  if (!realms.length) return;
  const conns = await db.selectFrom("qboConnection").select("businessId").where("realmId", "in", realms).where("environment", "=", env().mode).execute();
  for (const c of conns) await checkQboInvoices(c.businessId).catch(() => 0);
}
