import { z } from "zod";
import superjson from "superjson";
import { apiFetch } from "../../helpers/apiFetch";
import { areaInputSchema } from "../../helpers/areaSchema";
import type { PropertyArea } from "../../helpers/areaShared";

// Areas traced on the map for a client's properties: save (add or replace) or delete one.
export const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), clientId: z.number().int(), area: areaInputSchema }),
  z.object({ action: z.literal("delete"), clientId: z.number().int(), areaId: z.string().min(1).max(64) }),
]);
export type InputType = z.infer<typeof schema>;
export type OutputType = { areas: PropertyArea[]; saved?: PropertyArea };

export const postClientsAreas = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await apiFetch(`/clients/areas`, {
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
