import { z } from "zod";
import superjson from "superjson";
import { apiFetch } from "../../helpers/apiFetch";

// A finished visit waiting to be billed automatically: bill it now, or don't bill it automatically.
export const schema = z.object({
  id: z.number().int(),
  action: z.enum(["now", "skip"]),
});
export type InputType = z.infer<typeof schema>;
export type OutputType = { ok: true; note: string };

export const postJobsAutoBill = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await apiFetch(`/jobs/auto_bill`, {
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
