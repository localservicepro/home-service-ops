import superjson from "superjson";
import { apiFetch } from "../../helpers/apiFetch";

export type OutputType = {
  /** The app's Google / Microsoft sign-in is set up (otherwise that button can't work). */
  googleConfigured: boolean;
  microsoftConfigured: boolean;
  connected: boolean;
  provider: "google" | "microsoft" | null;
  email: string | null;
  connectedAt: Date | null;
  lastSentAt: Date | null;
  lastError: string | null;
  /** The last send failed; emails are going out the usual way until it's fixed. */
  failing: boolean;
};

export const getMailStatus = async (init?: RequestInit): Promise<OutputType> => {
  const result = await apiFetch(`/mail/status`, { method: "GET", ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};
