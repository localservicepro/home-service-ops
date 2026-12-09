import { z } from "zod";
import superjson from "superjson";
import { apiFetch } from "../../helpers/apiFetch";
import type { EmailMessage } from "../../helpers/emailInbox";

// One email conversation, oldest first.
export const schema = z.object({ email: z.string().trim().toLowerCase().email() });
export type InputType = z.infer<typeof schema>;
export type OutputType = { email: string; name: string | null; clientId: number | null; messages: EmailMessage[] };

export const getEmailThread = async (params: InputType, init?: RequestInit): Promise<OutputType> => {
  const p = schema.parse(params);
  const result = await apiFetch(`/email/thread?${new URLSearchParams({ email: p.email })}`, { method: "GET", ...init });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};
