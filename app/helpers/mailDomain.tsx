import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import { env } from "./serverEnv";
import { SEND_DOMAIN } from "./mailer";
import type { Json } from "./schema";
import { checkBusinessAddress, toDnsRecord, type DnsRecord } from "./mailDomainShared";

// Server-only. A business's own email address on its own domain, through Resend:
//  - sending: the domain is verified with DKIM/SPF records, so emails come from e.g.
//    office@greenedge.com.au;
//  - replies: reply.<domain> receives mail (an MX record that doesn't touch their mailbox),
//    so client replies come into the app's Inbox, with a copy forwarded to their address.

export const REPLY_SUB = "reply";
const REGION = "ap-northeast-1"; // Tokyo: Resend's closest region to Australia.

function key() {
  const k = env("RESEND_API_KEY");
  if (!k) throw new Error("Email isn't set up yet. Add RESEND_API_KEY to the Supabase Edge Function secrets.");
  return k;
}

type ResendDomain = {
  id: string;
  name: string;
  status: string;
  records?: { record?: string; type: string; name?: string; value: string; priority?: number | null; status?: string }[];
};

async function resend<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`https://api.resend.com${path}`, {
    method: init.method ?? "GET",
    headers: { Authorization: `Bearer ${key()}`, "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const json = (await res.json().catch(() => ({}))) as T & { message?: string; name?: string };
  if (!res.ok) {
    if (/restricted to only send/i.test(json.message ?? ""))
      throw new Error("The app's Resend API key can only send emails, so it can't add your domain. Ask Local Service Pro support to switch it to a full access key.");
    if (res.status === 403 && /domain/i.test(json.message ?? "")) throw new Error(`Email provider: ${json.message}`);
    throw new Error(`Email provider: ${json.message || `request failed (${res.status})`}`);
  }
  return json;
}

const recordsOf = (d: ResendDomain, purpose: DnsRecord["purpose"], domain: string) =>
  (d.records ?? []).filter((r) => r.record !== "Tracking").map((r) => toDnsRecord(purpose, d.name, domain, r));

export async function domainStatus(businessId: number) {
  const d = await db.selectFrom("mailDomain").selectAll().where("businessId", "=", businessId).executeTakeFirst();
  return {
    configured: !!env("RESEND_API_KEY"),
    inboundReady: !!env("RESEND_WEBHOOK_SECRET"),
    added: !!d,
    fromEmail: d?.fromEmail ?? null,
    domain: d?.domain ?? null,
    replyAddress: d ? `…@${REPLY_SUB}.${d.domain}` : null,
    sendVerified: d?.sendStatus === "verified",
    replyVerified: d?.replyStatus === "verified",
    sendStatus: d?.sendStatus ?? null,
    replyStatus: d?.replyStatus ?? null,
    records: ((d?.records as unknown as DnsRecord[] | undefined) ?? []).filter(Boolean),
    verifiedAt: d?.verifiedAt ?? null,
    lastCheckedAt: d?.lastCheckedAt ?? null,
    lastError: d?.lastError ?? null,
  };
}

/**
 * Registers a domain with Resend, or picks up the one already in the account (added by hand,
 * or left over from an earlier try) so it isn't refused as a duplicate.
 */
async function createOrReuse(name: string, capabilities: { sending: string; receiving: string }): Promise<ResendDomain & { created: boolean }> {
  try {
    const d = await resend<ResendDomain>("/domains", { method: "POST", body: { name, region: REGION, capabilities } });
    return { ...d, created: true };
  } catch (e) {
    const list = await resend<{ data?: ResendDomain[] }>("/domains").catch(() => ({ data: [] as ResendDomain[] }));
    const found = (list.data ?? []).find((d) => d.name.toLowerCase() === name);
    if (!found) throw e;
    if (capabilities.receiving === "enabled") {
      await resend(`/domains/${found.id}`, { method: "PATCH", body: { capabilities } }).catch(() => undefined);
    }
    return { ...(await resend<ResendDomain>(`/domains/${found.id}`)), created: false };
  }
}

/** Adds (or changes) the business's address: registers the domain and its reply subdomain with Resend. */
export async function setupDomain(businessId: number, rawEmail: string) {
  const c = checkBusinessAddress(rawEmail, SEND_DOMAIN);
  if (!c.ok) throw new Error(c.error);
  const cur = await db.selectFrom("mailDomain").selectAll().where("businessId", "=", businessId).executeTakeFirst();
  if (cur && cur.domain === c.domain) {
    // Same domain, different mailbox name: nothing to re-verify.
    await db.updateTable("mailDomain").set({ fromEmail: c.email }).where("businessId", "=", businessId).execute();
    return domainStatus(businessId);
  }
  const taken = await db
    .selectFrom("mailDomain")
    .select("businessId")
    .where((eb) => eb(eb.fn("lower", ["domain"]), "=", c.domain))
    .executeTakeFirst();
  if (taken && taken.businessId !== businessId) throw new Error(`${c.domain} is already set up by another business.`);
  if (cur) await removeDomain(businessId);

  const send = await createOrReuse(c.domain, { sending: "enabled", receiving: "disabled" });
  let reply: (ResendDomain & { created: boolean }) | null = null;
  try {
    reply = await createOrReuse(`${REPLY_SUB}.${c.domain}`, { sending: "disabled", receiving: "enabled" });
  } catch (e) {
    if (send.created) await resend(`/domains/${send.id}`, { method: "DELETE" }).catch(() => undefined);
    throw e;
  }
  const records = [...recordsOf(send, "send", c.domain), ...recordsOf(reply, "reply", c.domain)];
  await db
    .insertInto("mailDomain")
    .values({
      businessId,
      fromEmail: c.email,
      domain: c.domain,
      sendDomainId: send.id,
      sendStatus: send.status,
      replyDomainId: reply.id,
      replyStatus: reply.status,
      sendOwned: send.created,
      replyOwned: reply.created,
      records: JSON.stringify(records) as unknown as Json,
      lastError: null,
    })
    .onConflict((oc) =>
      oc.column("businessId").doUpdateSet({
        fromEmail: c.email,
        domain: c.domain,
        sendDomainId: send.id,
        sendStatus: send.status,
        replyDomainId: reply!.id,
        replyStatus: reply!.status,
        sendOwned: send.created,
        replyOwned: reply!.created,
        records: JSON.stringify(records) as unknown as Json,
        verifiedAt: null,
        lastError: null,
      }),
    )
    .execute();
  return domainStatus(businessId);
}

/** Asks Resend to check the DNS records now, and stores where each one is up to. */
export async function checkDomain(businessId: number) {
  const d = await db.selectFrom("mailDomain").selectAll().where("businessId", "=", businessId).executeTakeFirst();
  if (!d?.sendDomainId || !d.replyDomainId) throw new Error("Add your business email first.");
  try {
    await Promise.all([
      resend(`/domains/${d.sendDomainId}/verify`, { method: "POST" }).catch(() => undefined),
      resend(`/domains/${d.replyDomainId}/verify`, { method: "POST" }).catch(() => undefined),
    ]);
    const [send, reply] = await Promise.all([resend<ResendDomain>(`/domains/${d.sendDomainId}`), resend<ResendDomain>(`/domains/${d.replyDomainId}`)]);
    const records = [...recordsOf(send, "send", d.domain), ...recordsOf(reply, "reply", d.domain)];
    const both = send.status === "verified" && reply.status === "verified";
    await db
      .updateTable("mailDomain")
      .set({
        sendStatus: send.status,
        replyStatus: reply.status,
        records: JSON.stringify(records) as unknown as Json,
        lastCheckedAt: new Date(),
        lastError: null,
        ...(both && !d.verifiedAt ? { verifiedAt: new Date() } : {}),
      })
      .where("businessId", "=", businessId)
      .execute();
  } catch (e) {
    const msg = (e instanceof Error ? e.message : String(e)).slice(0, 300);
    await db.updateTable("mailDomain").set({ lastError: msg, lastCheckedAt: new Date() }).where("businessId", "=", businessId).execute();
    throw e;
  }
  return domainStatus(businessId);
}

/** Cron: re-checks domains still waiting on DNS (people add records and walk away). */
export async function checkPendingDomains() {
  const rows = await db
    .selectFrom("mailDomain")
    .select(["businessId", "lastCheckedAt"])
    .where((eb) => eb.or([eb("sendStatus", "!=", "verified"), eb("replyStatus", "!=", "verified")]))
    .where("createdAt", ">", new Date(Date.now() - 14 * 86_400_000))
    .limit(20)
    .execute();
  let n = 0;
  for (const r of rows) {
    if (r.lastCheckedAt && r.lastCheckedAt.getTime() > Date.now() - 50 * 60_000) continue; // about hourly
    await checkDomain(r.businessId).catch(() => undefined);
    n++;
  }
  return n;
}

export async function removeDomain(businessId: number) {
  const d = await db
    .selectFrom("mailDomain")
    .select(["sendDomainId", "replyDomainId", "sendOwned", "replyOwned"])
    .where("businessId", "=", businessId)
    .executeTakeFirst();
  if (!d) return;
  // Only domains the app created; ones that were already in the Resend account stay.
  for (const [id, owned] of [[d.sendDomainId, d.sendOwned], [d.replyDomainId, d.replyOwned]] as const)
    if (id && owned) await resend(`/domains/${id}`, { method: "DELETE" }).catch(() => undefined);
  await db.deleteFrom("mailDomain").where("businessId", "=", businessId).execute();
}

/** How a business's emails go out: its verified address, and the reply domain once that works. */
export async function sendingIdentity(businessId: number) {
  const d = await db
    .selectFrom("mailDomain")
    .select(["fromEmail", "domain", "sendStatus", "replyStatus"])
    .where("businessId", "=", businessId)
    .executeTakeFirst();
  if (!d) return null;
  return {
    fromEmail: d.sendStatus === "verified" ? d.fromEmail : null,
    replyDomain: d.replyStatus === "verified" && !!env("RESEND_WEBHOOK_SECRET") ? `${REPLY_SUB}.${d.domain}` : null,
    businessEmail: d.fromEmail,
  };
}

export const newReplyToken = () => randomBytes(9).toString("base64url").replace(/[^a-zA-Z0-9]/g, "").toLowerCase().slice(0, 12);

// ---------- inbound webhook ----------

/** Resend signs webhooks the Svix way: HMAC-SHA256 of "id.timestamp.body" with the base64 secret. */
export function verifyResendWebhook(raw: string, headers: Headers) {
  const secret = env("RESEND_WEBHOOK_SECRET");
  const id = headers.get("svix-id");
  const ts = headers.get("svix-timestamp");
  const sigs = headers.get("svix-signature");
  if (!secret || !id || !ts || !sigs) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 5 * 60) return false;
  const keyBytes = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", keyBytes).update(`${id}.${ts}.${raw}`).digest("base64");
  return sigs.split(" ").some((s) => {
    const v = s.split(",")[1] ?? "";
    return v.length === expected.length && timingSafeEqual(Buffer.from(v), Buffer.from(expected));
  });
}

type Received = { id: string; from: string; to: string[]; subject?: string; text?: string | null; html?: string | null };

export async function fetchReceived(emailId: string) {
  return resend<Received>(`/emails/receiving/${encodeURIComponent(emailId)}`);
}
