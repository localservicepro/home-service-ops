import { z } from "zod";
import superjson from "superjson";
import { apiFetch } from "../../helpers/apiFetch";

// Whether a client's finished visits are billed automatically: follow Settings, always, or never.
export const schema = z.object({
  clientId: z.number().int(),
  autoBill: z.enum(["default", "on", "off"]),
});
export type InputType = z.infer<typeof schema>;
export type OutputType = { ok: true };

export const postClientsAutoBill = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await apiFetch(`/clients/auto_bill`, {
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
