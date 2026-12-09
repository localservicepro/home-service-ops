import { db } from "./db";
import { autoBillApplies, isClientAutoBill, normalizeAutoBill, type ClientAutoBill } from "./autoBillShared";
import { isRepeating } from "./repeatShared";
import { getMessagePrefs } from "./messagePrefs";
import { effectiveChannel } from "./messagePrefsShared";
import { chargeExistingMandate } from "./goCardless";
import { sendJobInvoice } from "./sendInvoice";
import { toE164 } from "./phone";

// Server-only. Automatic billing of finished visits (Settings → Payment settings):
//  - clients with direct debit set up are charged for the visit;
//  - the invoice goes out by email/text (how invoices are sent in Settings).
// Runs from the status-change hooks and the 15-minute cron, once the chosen delay has passed.
// Each visit is handled once (jobs.auto_billed_at); the outcome is kept in auto_bill_note.

const BATCH = 15;

type Outcome = { charged: boolean; sentTo: string | null; note: string };

async function billOne(businessId: number, jobId: number, s: ReturnType<typeof normalizeAutoBill>): Promise<Outcome | null> {
  // Claim the visit first, so two runs at once never bill it twice.
  const claimed = await db
    .updateTable("jobs")
    .set({ autoBilledAt: new Date(), autoBillNote: "Billing…" })
    .where("id", "=", jobId)
    .where("businessId", "=", businessId)
    .where("status", "=", "Done")
    .where("autoBilledAt", "is", null)
    .returning(["id", "clientId", "freq", "price", "invoiceSentAt", "phone"])
    .executeTakeFirst();
  if (!claimed) return null;

  const client = claimed.clientId
    ? await db.selectFrom("clients").select(["autoBill", "email", "phone"]).where("id", "=", claimed.clientId).executeTakeFirst()
    : undefined;
  const pref: ClientAutoBill = isClientAutoBill(client?.autoBill) ? client.autoBill : "default";
  const done = async (o: Outcome) => {
    await db.updateTable("jobs").set({ autoBillNote: o.note.slice(0, 300) }).where("id", "=", jobId).execute();
    return o;
  };
  if (!autoBillApplies(s, pref, isRepeating(claimed.freq))) {
    return done({ charged: false, sentTo: null, note: pref === "off" ? "Not billed automatically for this client" : "Not a repeating job" });
  }
  if (Number(claimed.price) <= 0) return done({ charged: false, sentTo: null, note: "No price on this visit" });

  const parts: string[] = [];
  let charged = false;
  if (s.debit) {
    try {
      const r = await chargeExistingMandate(businessId, jobId);
      if (r === "charged") {
        charged = true;
        parts.push("Direct debit started");
      } else if (r === "no_mandate") parts.push("No direct debit set up");
    } catch (e) {
      parts.push(`Direct debit failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  let sentTo: string | null = null;
  // Invoicing through Xero or QuickBooks: it raises and emails the invoice, and its payment marks the job paid.
  const xeroInvoices = await db
    .selectFrom("xeroConnection")
    .select("businessId")
    .where("businessId", "=", businessId)
    .where("invoiceMode", "=", "invoice")
    .where("autoSync", "=", true)
    .executeTakeFirst();
  const qboInvoices = xeroInvoices
    ? null
    : await db
        .selectFrom("qboConnection")
        .select("businessId")
        .where("businessId", "=", businessId)
        .where("invoiceMode", "=", "invoice")
        .where("autoSync", "=", true)
        .executeTakeFirst();
  if (s.invoice && xeroInvoices) {
    parts.push("Invoice raised in Xero");
  } else if (s.invoice && qboInvoices) {
    parts.push("Invoice raised in QuickBooks");
  } else if (s.invoice && !claimed.invoiceSentAt) {
    const { prefs, smsReady } = await getMessagePrefs(businessId);
    const email = client?.email?.includes("@") ? client.email : "";
    const rawPhone = client?.phone || claimed.phone || "";
    const phone = toE164(rawPhone) ? rawPhone : "";
    let channel = effectiveChannel(prefs.invoices, smsReady);
    // Use whatever contact detail the client has.
    if (channel === "both" && !email) channel = "sms";
    if (channel === "both" && !phone) channel = "email";
    if (channel === "email" && !email && smsReady && phone) channel = "sms";
    if (channel === "sms" && !phone && email) channel = "email";
    if ((channel !== "sms" && !email) || (channel !== "email" && !phone)) {
      parts.push(smsReady ? "Invoice not sent: no email or mobile for this client" : "Invoice not sent: no email for this client");
    } else {
      try {
        const r = await sendJobInvoice(businessId, jobId, {
          channel,
          to: channel === "sms" ? "" : email,
          phone: channel === "email" ? "" : phone,
          // Being paid by direct debit: say so, so they don't pay twice.
          ...(charged ? { message: "Thanks for having us. This will be paid by direct debit from your account in the next few business days, so there's nothing you need to do." } : {}),
        });
        sentTo = r.sentTo || null;
        parts.push(sentTo ? `Invoice sent to ${sentTo}` : "Invoice not sent");
        if (r.smsError) parts.push(`Text failed: ${r.smsError}`);
      } catch (e) {
        parts.push(`Invoice not sent: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  } else if (s.invoice && claimed.invoiceSentAt) parts.push("Invoice already sent");

  return done({ charged, sentTo, note: parts.join(" · ") || "Nothing to do" });
}

/** Bills every finished visit that's due for this business. Returns how many were billed. */
export async function processAutoBilling(businessId: number): Promise<number> {
  const row = await db.selectFrom("settings").select("autoBill").where("businessId", "=", businessId).executeTakeFirst();
  const s = normalizeAutoBill(row?.autoBill);
  if ((!s.invoice && !s.debit) || !s.enabledAt) return 0;
  const dueBefore = new Date(Date.now() - s.delayMinutes * 60_000);
  const jobs = await db
    .selectFrom("jobs")
    .select("id")
    .where("businessId", "=", businessId)
    .where("status", "=", "Done")
    .where("autoBilledAt", "is", null)
    .where("statusChangedAt", ">=", new Date(s.enabledAt))
    .where("statusChangedAt", "<=", dueBefore)
    .orderBy("statusChangedAt")
    .limit(BATCH)
    .execute();
  let n = 0;
  for (const j of jobs) {
    try {
      const o = await billOne(businessId, j.id, s);
      if (o && (o.charged || o.sentTo)) n++;
    } catch (e) {
      console.error("[autobill]", j.id, e instanceof Error ? e.message : e);
    }
  }
  return n;
}

/** "Bill now" from the job page: skips the waiting time. Returns the outcome note. */
export async function autoBillJobNow(businessId: number, jobId: number): Promise<string> {
  const row = await db.selectFrom("settings").select("autoBill").where("businessId", "=", businessId).executeTakeFirst();
  const s = normalizeAutoBill(row?.autoBill);
  if (!s.invoice && !s.debit) throw new Error("Automatic billing is off. Turn it on in Settings → Payment settings.");
  const o = await billOne(businessId, jobId, s);
  if (!o) throw new Error("This visit has already been billed, or isn't marked done.");
  return o.note;
}

/** For status-change hooks (a visit just marked Done): bills what's due now. Never throws. */
export async function maybeAutoBill(businessId: number) {
  await processAutoBilling(businessId).catch(() => 0);
}

/** Cron: every business with automatic billing on. */
export async function processAllAutoBilling(): Promise<number> {
  const rows = await db.selectFrom("settings").select(["businessId", "autoBill"]).execute();
  let n = 0;
  for (const r of rows) {
    const s = normalizeAutoBill(r.autoBill);
    if ((s.invoice || s.debit) && s.enabledAt) n += await processAutoBilling(r.businessId).catch(() => 0);
  }
  return n;
}
