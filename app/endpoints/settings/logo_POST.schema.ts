import { z } from "zod";
import superjson from "superjson";
import { apiFetch } from "../../helpers/apiFetch";

// Presign an upload for the business logo shown on quotes, invoices and customer emails.
// The browser PUTs the bytes to presignedUrl, then saves `url` as docs.logoUrl via settings/save.
export const schema = z.object({
  contentType: z.string().regex(/^image\/(jpeg|png|webp)$/, "Logos must be PNG, JPEG or WebP"),
  sizeBytes: z.number().int().min(1).max(2 * 1024 * 1024, "Logos must be under 2 MB"),
});
export type InputType = z.infer<typeof schema>;
export type OutputType = { presignedUrl: string; url: string };

export const postSettingsLogo = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await apiFetch(`/settings/logo`, {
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
