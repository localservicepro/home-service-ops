import { z } from "zod";
import superjson from "superjson";
import { apiFetch } from "../../helpers/apiFetch";

// Everything needed to reply to one contact by either channel: their saved phone and email,
// and whether texting / emailing from the app is set up.
export const schema = z.object({
  clientId: z.coerce.number().int().positive().optional(),
  phone: z.string().regex(/^\+\d{8,15}$/).optional(),
  email: z.string().trim().toLowerCase().email().optional(),
});
export type InputType = z.infer<typeof schema>;
export type OutputType = {
  client: { id: number; name: string } | null;
  phone: string | null;
  email: string | null;
  smsReady: boolean;
  emailReady: boolean;
};

export const getInboxContact = async (params: InputType, init?: RequestInit): Promise<OutputType> => {
  const p = schema.parse(params);
  const q = new URLSearchParams();
  if (p.clientId) q.set("clientId", String(p.clientId));
  if (p.phone) q.set("phone", p.phone);
  if (p.email) q.set("email", p.email);
  const result = await apiFetch(`/inbox/contact?${q}`, { method: "GET", ...init });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};
