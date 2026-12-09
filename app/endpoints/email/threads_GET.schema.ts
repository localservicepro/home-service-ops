import superjson from "superjson";
import { apiFetch } from "../../helpers/apiFetch";
import type { EmailThread } from "../../helpers/emailInbox";

// Email conversations with clients who replied, newest first.
export type OutputType = {
  /** The business has a verified address with replies coming into the app. */
  ready: boolean;
  /** Replying needs a verified sending address. */
  canReply: boolean;
  threads: EmailThread[];
  unread: number;
};

export const getEmailThreads = async (init?: RequestInit): Promise<OutputType> => {
  const result = await apiFetch(`/email/threads`, { method: "GET", ...init });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};
