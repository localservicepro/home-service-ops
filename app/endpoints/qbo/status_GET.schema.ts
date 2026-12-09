import { z } from "zod";
import superjson from "superjson";
import { apiFetch } from "../../helpers/apiFetch";

export const schema = z.object({ accounts: z.string().optional() });
export type InputType = z.infer<typeof schema>;
export type OutputType = {
  configured: boolean;
  /** The app is using Intuit's sandbox (test) keys. */
  sandbox: boolean;
  connected: boolean;
  companyName: string | null;
  autoSync: boolean;
  invoiceMode: "paid" | "invoice";
  emailInvoices: boolean;
  /** Webhook verifier set (instant payment updates from QuickBooks). */
  webhook: boolean;
  incomeAccountId: string | null;
  incomeAccountName: string | null;
  depositAccountId: string | null;
  depositAccountName: string | null;
  lastSyncAt: Date | null;
  lastError: string | null;
  synced: number;
  problems: number;
  awaiting: number;
  /** Only when requested with ?accounts=1 */
  accounts: { income: { id: string; name: string }[]; deposit: { id: string; name: string }[] } | null;
};

export const getQboStatus = async (params: InputType = {}, init?: RequestInit): Promise<OutputType> => {
  const q = params.accounts ? `?accounts=${encodeURIComponent(params.accounts)}` : "";
  const result = await apiFetch(`/qbo/status${q}`, {
    method: "GET",
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};
