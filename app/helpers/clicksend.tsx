import { env } from "./serverEnv";

// Server-only. The platform's ClickSend account (built-in texting for every business).
// CLICKSEND_USERNAME + CLICKSEND_API_KEY from the Edge Function secrets; never sent to the browser.

const BASE = "https://rest.clicksend.com/v3";

function creds() {
  const user = env("CLICKSEND_USERNAME")?.trim();
  const key = env("CLICKSEND_API_KEY")?.trim();
  return user && key ? { user, key } : null;
}
export const isClicksendConfigured = () => !!creds();

type SendResponse = {
  response_code?: string;
  response_msg?: string;
  data?: {
    messages?: { message_id?: string; status?: string; message_parts?: number; message_price?: string | number; from?: string }[];
  };
};

/** ClickSend's per-message statuses, in plain words. */
function statusError(status: string) {
  switch (status) {
    case "INVALID_RECIPIENT":
      return "That number can't receive texts.";
    case "INSUFFICIENT_CREDIT":
      return "Built-in texting is paused for the moment (out of credit). Local Service Pro support has been alerted.";
    case "COUNTRY_NOT_ENABLED":
      return "Texts to that country aren't available.";
    case "INVALID_SENDER_ID":
      return "The business-name sender isn't approved yet.";
    default:
      return `The text couldn't be sent (${status.toLowerCase().replace(/_/g, " ")}).`;
  }
}

export type ClicksendResult = { messageId: string | null; parts: number; price: number | null };

/** Sends one text. Throws with a plain message when it can't. */
export async function clicksendSend(o: { to: string; body: string; from?: string | null; ref: string }): Promise<ClicksendResult> {
  const c = creds();
  if (!c) throw new Error("Built-in texting isn't set up for this app yet.");
  const res = await fetch(`${BASE}/sms/send`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${c.user}:${c.key}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messages: [{ source: "home-service-ops", to: o.to, body: o.body, ...(o.from ? { from: o.from } : {}), custom_string: o.ref.slice(0, 100) }],
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as SendResponse;
  if (res.status === 401) {
    console.error("[clicksend] credentials refused");
    throw new Error("Built-in texting couldn't sign in. Local Service Pro support has been alerted.");
  }
  const m = json.data?.messages?.[0];
  if (!res.ok || !m) throw new Error(`The text couldn't be sent: ${json.response_msg || `error ${res.status}`}`);
  if (m.status && m.status !== "SUCCESS") {
    if (m.status === "INSUFFICIENT_CREDIT") console.error("[clicksend] out of credit");
    throw new Error(statusError(m.status));
  }
  const price = m.message_price == null ? null : Number(m.message_price);
  return { messageId: m.message_id ?? null, parts: Number(m.message_parts) || 1, price: Number.isFinite(price) ? price : null };
}
