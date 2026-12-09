import { z } from "zod";
import superjson from "superjson";
import { apiFetch } from "../../helpers/apiFetch";
import { INVOICE_DUE_OPTIONS, QUOTE_EXPIRY_OPTIONS } from "../../helpers/docBrand";
import { AUTO_BILL_DELAYS } from "../../helpers/autoBillShared";

const str = (max = 200) => z.string().trim().max(max);

export const schema = z.object({
  owner: z.object({ first: str(80), last: str(80), role: str(80), email: str(), phone: str(50) }).optional(),
  business: z
    .object({ name: str(), abn: str(40), phone: str(50), email: str(), address: str(300), website: str(), area: str(300) })
    .optional(),
  accept: z.object({ cash: z.boolean(), online: z.boolean(), bank: z.boolean() }).optional(),
  bankInfo: z.object({ name: str(), bank: str(), bsb: str(20), acct: str(40) }).optional(),
  cardProvider: z.enum(["stripe", "square"]).optional(),
  directDebit: z.boolean().optional(),
  reviewRequestsEnabled: z.boolean().optional(),
  reviewTrigger: z.enum(["done", "paid"]).optional(),
  reviewDelayMinutes: z.number().int().min(0).max(10080).optional(),
  reviewMessage: z.string().trim().max(600).nullable().optional(),
  remindersEnabled: z.boolean().optional(),
  reminderHours: z.union([z.literal(2), z.literal(24), z.literal(48)]).optional(),
  reminderMessage: z.string().trim().max(300).nullable().optional(),
  autoBill: z
    .object({
      invoice: z.boolean(),
      debit: z.boolean(),
      scope: z.enum(["repeat", "all"]),
      delayMinutes: z.number().int().refine((n) => AUTO_BILL_DELAYS.includes(n)),
    })
    .optional(),
  docs: z
    .object({
      logoUrl: z.string().url().max(500).nullable(),
      color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
      showQty: z.boolean(),
      showUnitPrice: z.boolean(),
      showLineTotals: z.boolean(),
      showTotals: z.boolean(),
      quoteTerms: z.string().trim().max(2000),
      invoiceTerms: z.string().trim().max(2000),
      quoteExpiryDays: z.number().int().refine((n) => QUOTE_EXPIRY_OPTIONS.includes(n)),
      invoiceDueDays: z.number().int().refine((n) => INVOICE_DUE_OPTIONS.includes(n)),
      cc: z.array(z.string().trim().email().max(200)).max(5),
      gstDefault: z.boolean(),
    })
    .optional(),
});
export type InputType = z.infer<typeof schema>;
export type OutputType = { ok: true };

export const postSettingsSave = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await apiFetch(`/settings/save`, {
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
