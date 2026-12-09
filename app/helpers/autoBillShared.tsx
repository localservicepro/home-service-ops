// Shared (app and server). Automatic billing: what happens on its own when a visit is finished.
// Stored as settings.auto_bill (jsonb). Each client can follow it, always be billed, or never.

export type AutoBillScope = "repeat" | "all";

export type AutoBill = {
  /** Email/text the invoice when a visit is finished. */
  invoice: boolean;
  /** Charge clients who already have direct debit set up (GoCardless). */
  debit: boolean;
  /** Repeating jobs only, or every job. */
  scope: AutoBillScope;
  /** Wait this long after the visit is marked Done (time to fix a mistake). */
  delayMinutes: number;
  /** When it was first switched on: visits finished before this are never billed automatically. */
  enabledAt: string | null;
};

/** Per client: follow the business setting, always bill automatically, or never. */
export type ClientAutoBill = "default" | "on" | "off";

export const AUTO_BILL_DELAYS = [0, 60, 180, 720];
export const DEFAULT_AUTO_BILL: AutoBill = { invoice: false, debit: false, scope: "repeat", delayMinutes: 60, enabledAt: null };

export function normalizeAutoBill(raw: unknown): AutoBill {
  const r = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  return {
    invoice: r.invoice === true,
    debit: r.debit === true,
    scope: r.scope === "all" ? "all" : "repeat",
    delayMinutes: typeof r.delayMinutes === "number" && AUTO_BILL_DELAYS.includes(r.delayMinutes) ? r.delayMinutes : DEFAULT_AUTO_BILL.delayMinutes,
    enabledAt: typeof r.enabledAt === "string" && !Number.isNaN(Date.parse(r.enabledAt)) ? r.enabledAt : null,
  };
}

export const isClientAutoBill = (v: unknown): v is ClientAutoBill => v === "default" || v === "on" || v === "off";

/**
 * Whether a finished visit is billed automatically: the client's own choice wins; otherwise
 * repeating jobs (or every job, with scope "all").
 */
export function autoBillApplies(s: Pick<AutoBill, "scope">, client: ClientAutoBill | null | undefined, repeating: boolean): boolean {
  if (client === "off") return false;
  if (client === "on") return true;
  return s.scope === "all" || repeating;
}

export const delayLabel = (m: number) =>
  m === 0 ? "Straight away" : m < 60 ? `${m} minutes later` : m === 60 ? "1 hour later" : `${m / 60} hours later`;
