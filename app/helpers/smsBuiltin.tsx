import { sql } from "kysely";
import { db } from "./db";
import { getBilling } from "./billing";
import { PLANS, TRIAL_SMS } from "./plans";
import { clicksendSend, isClicksendConfigured } from "./clicksend";
import { smsParts } from "./smsShared";

// Server-only. Built-in texting: every business can text clients through the platform's
// ClickSend account, within a monthly allowance from its plan. Its own SMS Gateway, when
// connected, takes over (see sms.tsx).

export async function builtinRow(businessId: number) {
  return db.selectFrom("smsBuiltin").selectAll().where("businessId", "=", businessId).executeTakeFirst();
}

/** Texts (SMS parts) included this month for the business's plan. */
export async function builtinAllowance(businessId: number) {
  const b = await getBilling(businessId);
  if (b.status === "expired") return 0;
  if (b.status === "trial") return TRIAL_SMS;
  return PLANS[b.plan].smsPerMonth;
}

/** Built-in texts (SMS parts) used so far this calendar month, Sydney time. */
export async function builtinUsed(businessId: number) {
  const r = await db
    .selectFrom("smsLog")
    .select((eb) => eb.fn.coalesce(eb.fn.sum<string>("parts"), sql<string>`0`).as("n"))
    .where("businessId", "=", businessId)
    .where("provider", "=", "clicksend")
    .where("status", "!=", "failed")
    .where("createdAt", ">=", sql<Date>`date_trunc('month', now() at time zone 'Australia/Sydney') at time zone 'Australia/Sydney'`)
    .executeTakeFirst();
  return Number(r?.n ?? 0);
}

export async function builtinStatus(businessId: number) {
  const [row, used, allowance] = await Promise.all([builtinRow(businessId), builtinUsed(businessId), builtinAllowance(businessId)]);
  return {
    configured: isClicksendConfigured(),
    enabled: row?.enabled ?? true,
    senderId: row?.senderId ?? null,
    used,
    allowance,
  };
}

/** Sends one text through ClickSend after checking the allowance. Throws with a plain message. */
export async function sendBuiltin(businessId: number, o: { to: string; message: string; ref: string }) {
  const [row, biz] = await Promise.all([
    builtinRow(businessId),
    db.selectFrom("businesses").select("name").where("id", "=", businessId).executeTakeFirstOrThrow(),
  ]);
  if (row && !row.enabled) throw new Error("Built-in texting is switched off in Settings → Integrations.");
  // From a shared number, start with the business name so clients know who it is.
  const name = (biz.name || "").trim();
  const body = !row?.senderId && name && !o.message.slice(0, 80).toLowerCase().includes(name.toLowerCase()) ? `${name}: ${o.message}` : o.message;
  const parts = smsParts(body);
  const [used, allowance] = await Promise.all([builtinUsed(businessId), builtinAllowance(businessId)]);
  if (used + parts > allowance) {
    throw new Error(
      allowance === 0
        ? "Texting isn't included right now. Choose a plan in Settings → Billing."
        : `You've used your ${allowance} included texts this month. They reset on the 1st, or connect your own SMS Gateway for unlimited texts.`,
    );
  }
  const r = await clicksendSend({ to: o.to, body, from: row?.senderId ?? null, ref: o.ref });
  return { ...r, body };
}
