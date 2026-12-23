import { db } from "./db";
import { pricing } from "./pricing";
import { addDays, normalizeDocBrand, type DocBrand } from "./docBrand";
import { normalizeChoices } from "./lineOptions";
import { readArea, unwrapJson, type PropertyArea } from "./areaShared";

// Server-only. Customer-facing view of a quote or an invoice (a job), looked up by its
// unguessable public token. Only fields a customer should see are returned.

export type PublicLine = {
  id: string;
  name: string;
  qty: number;
  price: number;
  addon: boolean;
  description?: string;
  /** Quote: the customer can tick this on or off. */
  optional?: boolean;
  /** Quote: alternatives share a group title; the customer picks one. */
  group?: string | null;
  /** false = not chosen (doesn't count toward the total). */
  selected?: boolean;
};
/** How the document looks, from the business's Branding & documents settings. */
export type DocStyle = Pick<DocBrand, "logoUrl" | "color" | "showQty" | "showUnitPrice" | "showLineTotals" | "showTotals"> & {
  /** Quote terms or invoice terms, printed at the bottom. */
  terms: string;
};
export type PublicDoc = {
  kind: "quote" | "invoice";
  num: string;
  date: Date;
  customer: string;
  address: string;
  lines: PublicLine[];
  sub: number;
  disc: number;
  gst: number;
  total: number;
  note: string;
  /** For re-totalling when the customer picks options: the discount and whether GST applies. */
  discount: number;
  gstOn: boolean;
  /** Quote: traced property area to show on a map. */
  area?: PropertyArea | null;
  business: { name: string; phone: string; email: string; abn: string; address: string; website: string };
  style: DocStyle;
  quoteStatus?: "Awaiting" | "Accepted" | "Declined" | "Converted";
  /** Quote: last day it can be accepted (null = no expiry). */
  validUntil?: Date | null;
  /** Quote: past its expiry and not yet answered. */
  expired?: boolean;
  /** Invoice: when payment is due (null = on receipt). */
  dueDate?: Date | null;
  invoice?: {
    paid: boolean;
    payOnline: boolean;
    bank: { name: string; bank: string; bsb: string; acct: string } | null;
    /** Which card provider the "Pay now by card" button uses. */
    card?: "stripe" | "square" | null;
    /** GoCardless direct debit available for this invoice. */
    directDebit?: boolean;
    /** Direct debit already started for this invoice (pending = charged, waiting to clear). */
    ddStatus?: "none" | "setup_sent" | "pending" | "failed";
    /** Xero online invoice (pay there) when the business invoices through Xero. */
    xeroUrl?: string | null;
    /** QuickBooks online invoice (pay there) when the business invoices through QuickBooks. */
    qboUrl?: string | null;
  };
};

const toLines = (v: unknown): PublicLine[] =>
  normalizeChoices(
    ((x) => (Array.isArray(x) ? x : []))(unwrapJson(v)).map(
      (l: { id?: unknown; name?: string; qty?: unknown; price?: unknown; kind?: string; description?: string; optional?: boolean; group?: string | null; selected?: boolean }, i) => ({
        id: String(l.id ?? i),
        name: String(l.name ?? ""),
        qty: Math.max(1, parseInt(String(l.qty), 10) || 1),
        price: pricing.toNum(l.price),
        addon: l.kind === "addon",
        ...(l.description ? { description: String(l.description) } : {}),
        ...(l.optional ? { optional: true } : {}),
        ...(l.group ? { group: String(l.group) } : {}),
        ...(typeof l.selected === "boolean" ? { selected: l.selected } : {}),
      }),
    ),
  );

export function styleFor(d: DocBrand, kind: "quote" | "invoice"): DocStyle {
  return {
    logoUrl: d.logoUrl,
    color: d.color,
    showQty: d.showQty,
    showUnitPrice: d.showUnitPrice,
    showLineTotals: d.showLineTotals,
    showTotals: d.showTotals,
    terms: kind === "quote" ? d.quoteTerms : d.invoiceTerms,
  };
}

export const invoiceNum = (jobNum: string) => "INV-" + jobNum.replace(/^LC-/, "");

async function brand(businessId: number) {
  const s = await db.selectFrom("settings").selectAll().where("businessId", "=", businessId).executeTakeFirst();
  const b = (s?.business ?? {}) as Record<string, string>;
  const biz = await db.selectFrom("businesses").select("name").where("id", "=", businessId).executeTakeFirstOrThrow();
  return {
    settings: s,
    docs: normalizeDocBrand(s?.docs),
    business: {
      name: b.name || biz.name,
      phone: b.phone || "",
      email: b.email || "",
      abn: b.abn || "",
      address: b.address || "",
      website: b.website || "",
    },
  };
}

export async function loadPublicDoc(kind: "quote" | "invoice", token: string): Promise<(PublicDoc & { businessId: number; id: number }) | null> {
  if (kind === "quote") {
    const q = await db.selectFrom("quotes").selectAll().where("publicToken", "=", token).executeTakeFirst();
    if (!q) return null;
    const { business, docs } = await brand(q.businessId);
    const lines = toLines(q.lines);
    const expired = q.status === "Awaiting" && !!q.expiresAt && q.expiresAt.getTime() < Date.now();
    const t = pricing.calcTotals(lines, q.discount, q.gst);
    return {
      id: q.id,
      businessId: q.businessId,
      kind,
      num: q.num,
      date: q.sentAt ?? q.createdAt,
      customer: q.customer,
      address: q.address,
      lines,
      ...t,
      total: lines.length ? t.total : Number(q.price),
      note: q.note,
      discount: Number(q.discount) || 0,
      gstOn: q.gst,
      area: readArea(q.area),
      business,
      style: { ...styleFor(docs, "quote"), terms: q.terms?.trim() || docs.quoteTerms },
      quoteStatus: q.status,
      validUntil: q.expiresAt,
      expired,
    };
  }
  const j = await db.selectFrom("jobs").selectAll().where("publicToken", "=", token).executeTakeFirst();
  if (!j) return null;
  const { business, settings, docs } = await brand(j.businessId);
  const lines = toLines(j.lines);
  const t = pricing.calcTotals(lines, j.discount, j.gst);
  const accept = (settings?.accept ?? {}) as { online?: boolean; bank?: boolean };
  const bank = settings?.bankInfo as { name?: string; bank?: string; bsb?: string; acct?: string } | undefined;
  const [stripe, square, gcConn] = await Promise.all([
    db.selectFrom("stripeConnection").select("accountId").where("businessId", "=", j.businessId).executeTakeFirst(),
    db.selectFrom("squareConnection").select("merchantId").where("businessId", "=", j.businessId).executeTakeFirst(),
    db.selectFrom("gocardlessConnection").select("organisationId").where("businessId", "=", j.businessId).executeTakeFirst(),
  ]);
  const pref = settings?.cardProvider === "square" ? "square" : "stripe";
  const card: "stripe" | "square" | null =
    accept.online === false ? null : pref === "square" && square ? "square" : stripe ? "stripe" : square ? "square" : null;
  const deadDd = ["failed", "cancelled", "customer_approval_denied", "charged_back"];
  const ddStatus = j.gcPaymentId ? (deadDd.includes(j.gcPaymentStatus ?? "") ? "failed" : "pending") : j.gcBillingRequestId ? "setup_sent" : "none";
  return {
    id: j.id,
    businessId: j.businessId,
    kind,
    num: invoiceNum(j.num),
    date: j.invoiceSentAt ?? j.statusChangedAt,
    customer: j.customer,
    address: j.address,
    lines: lines.length ? lines : [{ id: "service", name: j.service || "Service", qty: 1, price: Number(j.price), addon: false }],
    ...(lines.length ? t : { sub: Number(j.price), disc: 0, gst: 0 }),
    total: Number(j.price),
    note: "",
    discount: Number(j.discount) || 0,
    gstOn: j.gst,
    business,
    style: styleFor(docs, "invoice"),
    dueDate: j.status !== "Paid" && docs.invoiceDueDays > 0 && j.invoiceSentAt ? addDays(j.invoiceSentAt, docs.invoiceDueDays) : null,
    invoice: {
      paid: j.status === "Paid",
      payOnline: !!card,
      bank: accept.bank !== false && bank?.acct ? { name: bank.name ?? "", bank: bank.bank ?? "", bsb: bank.bsb ?? "", acct: bank.acct ?? "" } : null,
      card,
      directDebit: !!gcConn && settings?.directDebit !== false,
      ddStatus,
      xeroUrl: j.xeroStatus === "awaiting" ? j.xeroOnlineUrl : null,
      qboUrl: j.qboStatus === "awaiting" ? j.qboInvoiceUrl : null,
    },
  };
}
