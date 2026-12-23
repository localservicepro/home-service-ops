import { z } from "zod";

// What the browser sends for a traced area; sizes are worked out on the server (cleanArea).
export const areaInputSchema = z.object({
  id: z.string().min(1).max(64),
  address: z.string().max(300),
  name: z.string().max(60),
  shapes: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        label: z.string().max(60),
        path: z.array(z.tuple([z.number(), z.number()])).min(3).max(300),
      }),
    )
    .max(40),
});
export type AreaInput = z.infer<typeof areaInputSchema>;
