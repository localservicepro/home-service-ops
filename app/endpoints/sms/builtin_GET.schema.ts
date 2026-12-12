import superjson from "superjson";
import { apiFetch } from "../../helpers/apiFetch";
import type { SmsRoute } from "../../helpers/smsShared";

export type OutputType = {
  /** The app's ClickSend account is set up (otherwise built-in texting can't work). */
  configured: boolean;
  enabled: boolean;
  /** Business-name sender, once registered; null = a shared number. */
  senderId: string | null;
  /** Texts (SMS parts) used and included this month. */
  used: number;
  allowance: number;
  /** How texts go right now: the business's own SMS Gateway, built-in, or not at all. */
  route: SmsRoute;
  prefs: { ownerAlerts: boolean; ownerPhone: string };
};

export const getSmsBuiltin = async (init?: RequestInit): Promise<OutputType> => {
  const result = await apiFetch(`/sms/builtin`, { method: "GET", ...init });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};
