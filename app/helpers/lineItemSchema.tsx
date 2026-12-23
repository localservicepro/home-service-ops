import { z } from "zod";

// One invoice/quote line. Add-ons point at the service line they belong to via parentId.
export const lineItemSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(["service", "addon", "custom"]),
  refId: z.number().int().nullable(),
  parentId: z.string().max(64).nullable(),
  name: z.string().trim().min(1).max(200),
  qty: z.number().int().min(1).max(999),
  price: z.number().min(0).max(1_000_000),
  /** Shown under the line on the quote. */
  description: z.string().trim().max(1000).optional(),
  /** The client can tick this on or off on the quote. */
  optional: z.boolean().optional(),
  /** Lines sharing a group title are alternatives: the client picks one. */
  group: z.string().trim().max(120).nullable().optional(),
  /** Chosen (by default, or by the client). */
  selected: z.boolean().optional(),
});
