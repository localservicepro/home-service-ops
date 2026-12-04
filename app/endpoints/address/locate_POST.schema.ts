import { z } from "zod";
import superjson from "superjson";
import { apiFetch } from "../../helpers/apiFetch";

// Office and crew: where addresses are on the map (e.g. a client's properties). Looked up
// server-side and cached; addresses still being looked up come back null with `pending` set.
export const schema = z.object({ addresses: z.array(z.string().trim().max(300)).min(1).max(20) });
export type InputType = z.infer<typeof schema>;
export type OutputType = {
  /** One per address, in order. null = not found, or still being looked up. */
  at: ({ lat: number; lng: number } | null)[];
  /** How many are still being looked up (ask again in a few seconds). */
  pending: number;
};

export const postAddressLocate = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await apiFetch(`/address/locate`, {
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
