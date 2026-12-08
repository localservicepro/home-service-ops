import { z } from "zod";
import superjson from "superjson";
import { apiFetch } from "../../helpers/apiFetch";

// Office and crew (on their own jobs): record a payment that the app can't see by itself
// (cash, a bank transfer), mark payment details as sent, and keep proof of payment photos.
export const schema = z.discriminatedUnion("action", [
  /** The money is in. Optionally attach proof photos already uploaded with jobs/photo (purpose "proof"). */
  z.object({ action: z.literal("paid"), id: z.number().int(), method: z.enum(["cash", "bank", "online"]), proof: z.array(z.string().url().max(2000)).max(10).optional() }),
  /** Payment details or a link went to the customer; waiting for the money. */
  z.object({ action: z.literal("sent"), id: z.number().int(), method: z.enum(["bank", "online"]) }),
  /** Add a proof of payment photo (e.g. after the payment was recorded). */
  z.object({ action: z.literal("addProof"), id: z.number().int(), url: z.string().url().max(2000) }),
  /** Remove a proof photo added by mistake (office only). */
  z.object({ action: z.literal("removeProof"), id: z.number().int(), url: z.string().max(2000) }),
]);
export type InputType = z.infer<typeof schema>;
export type OutputType = { ok: true };

export const postJobsPayment = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await apiFetch(`/jobs/payment`, {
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
