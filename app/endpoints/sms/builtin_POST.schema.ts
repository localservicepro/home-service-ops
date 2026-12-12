import { z } from "zod";
import superjson from "superjson";
import { apiFetch } from "../../helpers/apiFetch";

export const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("enable"), enabled: z.boolean() }),
  /** Text the owner about new enquiries and quote replies (when SMS Gateway isn't connected). */
  z.object({ action: z.literal("alerts"), ownerAlerts: z.boolean(), ownerPhone: z.string().trim().max(30) }),
  z.object({ action: z.literal("test"), to: z.string().trim().min(6).max(30) }),
  /** Platform admins only: the ACMA-registered business-name sender, or "" for the shared number. */
  z.object({ action: z.literal("sender"), senderId: z.string().trim().max(20) }),
]);
export type InputType = z.infer<typeof schema>;
export type OutputType = { ok: true; to?: string };

export const postSmsBuiltin = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await apiFetch(`/sms/builtin`, {
    method: "POST",
    body: superjson.stringify(validatedInput),
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};
