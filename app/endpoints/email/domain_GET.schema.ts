import superjson from "superjson";
import { apiFetch } from "../../helpers/apiFetch";
import type { DnsRecord } from "../../helpers/mailDomainShared";

export type OutputType = {
  /** The app's email provider key is set (otherwise nothing here can work). */
  configured: boolean;
  /** Replies can come back into the app (the webhook secret is set). */
  inboundReady: boolean;
  added: boolean;
  fromEmail: string | null;
  domain: string | null;
  replyAddress: string | null;
  sendVerified: boolean;
  replyVerified: boolean;
  sendStatus: string | null;
  replyStatus: string | null;
  records: DnsRecord[];
  verifiedAt: Date | null;
  lastCheckedAt: Date | null;
  lastError: string | null;
};

export const getEmailDomain = async (init?: RequestInit): Promise<OutputType> => {
  const result = await apiFetch(`/email/domain`, { method: "GET", ...init });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};
