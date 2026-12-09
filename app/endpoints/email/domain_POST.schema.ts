import { z } from "zod";
import superjson from "superjson";
import { apiFetch } from "../../helpers/apiFetch";
import type { OutputType as Status } from "./domain_GET.schema";

export const schema = z.discriminatedUnion("action", [
  /** Add (or change) the business email; returns the DNS records to add. */
  z.object({ action: z.literal("add"), email: z.string().trim().min(3).max(200) }),
  /** Check the DNS records now. */
  z.object({ action: z.literal("check") }),
  z.object({ action: z.literal("remove") }),
  /** Send a test email from the verified address to the signed-in user. */
  z.object({ action: z.literal("test") }),
]);
export type InputType = z.infer<typeof schema>;
export type OutputType = { status: Status; sentTo?: string };

export const postEmailDomain = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await apiFetch(`/email/domain`, {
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
