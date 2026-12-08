import { z } from "zod";
import superjson from "superjson";
import { apiFetch } from "../../helpers/apiFetch";

// Office: a repeating job's series. "book" books the next visit now (e.g. after it couldn't be
// booked automatically); "stop" stops the job repeating (no more visits are booked after it).
export const schema = z.object({ id: z.number().int(), action: z.enum(["book", "stop"]) });
export type InputType = z.infer<typeof schema>;
export type OutputType = { ok: true; nextJobId: number | null };

export const postJobsRepeat = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await apiFetch(`/jobs/repeat`, {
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
