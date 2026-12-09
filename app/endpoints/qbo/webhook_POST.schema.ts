import { z } from "zod";

// Intuit → app. Raw body is HMAC-verified (intuit-signature) before parsing. Either the
// classic { eventNotifications: [...] } shape or an array of CloudEvents.
export const schema = z.union([z.object({ eventNotifications: z.array(z.unknown()) }).passthrough(), z.array(z.unknown())]);
export type InputType = z.infer<typeof schema>;
export type OutputType = "";
