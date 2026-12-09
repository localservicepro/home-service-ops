import { db } from "./db";
import { businessBrand, esc, layout, linkBase, sendAppEmail } from "./mailer";
import { invoiceNum } from "./publicDocs";
import { pricing } from "./pricing";
import { sendSms } from "./sms";
import { addDays, normalizeDocBrand } from "./docBrand";

// Server-only. Email and/or text a job's invoice (or receipt, once paid) to the customer.
// Used by the Send invoice screen and by automatic billing when a visit is finished.

export type SendInvoiceResult = { sentTo: string; emailedTo: string | null; textedTo: string | null; smsError: string | null };

export async function sendJobInvoice(
  businessId: number,
  jobId: number,
  opts: { channel: "email" | "sms" | "both"; to: string; phone: string; message?: string },
): Promise<SendInvoiceResult> {
  const j = await db.selectFrom("jobs").selectAll().where("id", "=", jobId).where("businessId", "=", businessId).executeTakeFirst();
  if (!j) throw new Error("Job not found");
  const [brand, docRow] = await Promise.all([
    businessBrand(businessId),
    db.selectFrom("settings").select("docs").where("businessId", "=", businessId).executeTakeFirst(),
  ]);
  const dueDays = normalizeDocBrand(docRow?.docs).invoiceDueDays;
  const dueLine = dueDays > 0
    ? ` Due by ${addDays(new Date(), dueDays).toLocaleDateString("en-AU", { day: "numeric", month: "long", timeZone: "Australia/Brisbane" })}.`
    : "";
  const url = `${linkBase()}/i/${j.publicToken}`;
  const inv = invoiceNum(j.num);
  const first = j.customer.split(" ")[0];
  const total = pricing.fmtMoney(Number(j.price));
  const paid = j.status === "Paid";
  const wantEmail = opts.channel !== "sms";
  const wantSms = opts.channel !== "email";
  let textedTo: string | null = null;
  let smsError: string | null = null;
  if (wantSms) {
    const note = opts.message ? `${opts.message}\n\n` : "";
    const r = await sendSms(businessId, {
      to: opts.phone,
      kind: "invoice",
      jobId: j.id,
      message: paid
        ? `Hi ${first}, ${note}thanks for your payment. Your receipt ${inv} from ${brand.name}: ${url}`
        : `Hi ${first}, ${note}here's invoice ${inv} from ${brand.name} for ${total}. View and pay online: ${url}`,
    });
    if (r.ok) textedTo = r.to;
    else if (!wantEmail) throw new Error(r.error);
    else smsError = r.error;
  }
  if (wantEmail) await sendAppEmail({
    businessId,
    thread: { kind: "invoice", jobId: j.id, clientId: j.clientId, name: j.customer },
    to: opts.to,
    fromName: brand.name,
    replyTo: brand.email || undefined,
    cc: brand.cc,
    subject: paid ? `Receipt from ${brand.name} (${inv})` : `Invoice ${inv} from ${brand.name} · ${total}`,
    html: layout({
      brand,
      heading: paid ? `Receipt ${inv} · ${total} paid` : `Invoice ${inv} · ${total}`,
      paragraphs: [
        `Hi ${esc(first)},`,
        opts.message
          ? esc(opts.message).replace(/\n/g, "<br>")
          : paid
            ? `Thanks for your payment for <b>${esc(j.service || "our work")}</b>. Your receipt is below.`
            : `Thanks for choosing us for <b>${esc(j.service || "the work")}</b>${j.address ? ` at ${esc(j.address)}` : ""}. Here's your invoice.`,
        paid ? "" : `Amount due: <b>${total}</b>.${dueLine}`,
      ].filter(Boolean),
      cta: { label: paid ? "View receipt" : "View & pay invoice", url },
      footer: [brand.phone && `Questions? Call ${esc(brand.phone)}`, brand.email && `or reply to this email`].filter(Boolean).join(" "),
    }),
    text: `Hi ${first}, ${paid ? "here's your receipt" : `here's invoice ${inv} for ${total}`} from ${brand.name}: ${url}`,
  });
  const emailedTo = wantEmail ? opts.to : null;
  const sentTo = [emailedTo, textedTo && opts.phone].filter(Boolean).join(" and ");
  await db
    .updateTable("jobs")
    .set({
      invoiceSentAt: new Date(),
      invoiceSentTo: sentTo,
      ...(textedTo ? { invoiceSmsAt: new Date(), invoiceSmsTo: opts.phone } : {}),
      ...(paid ? {} : { payState: "awaiting" as const, payMethod: j.payMethod ?? "online" }),
    })
    .where("id", "=", j.id)
    .execute();
  if (j.clientId) {
    if (emailedTo) await db.updateTable("clients").set({ email: emailedTo }).where("id", "=", j.clientId).where("email", "=", "").execute();
    if (textedTo) await db.updateTable("clients").set({ phone: opts.phone }).where("id", "=", j.clientId).where("phone", "=", "").execute();
  }
  return { sentTo, emailedTo, textedTo, smsError };
}
