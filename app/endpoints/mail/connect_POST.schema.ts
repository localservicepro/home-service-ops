import { z } from "zod";
import superjson from "superjson";
import { apiFetch } from "../../helpers/apiFetch";

export const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("authorize"), provider: z.enum(["google", "microsoft"]) }),
  z.object({ action: z.literal("disconnect") }),
  /** Send a test email from the connected mailbox to the signed-in user. */
  z.object({ action: z.literal("test") }),
]);
export type InputType = z.infer<typeof schema>;
export type OutputType = { ok: true; authorizeUrl?: string; sentTo?: string };

export const postMailConnect = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await apiFetch(`/mail/connect`, {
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
