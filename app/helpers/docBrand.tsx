// Shared (app and server). How a business's quotes, invoices and customer emails look:
// logo, brand colour, what columns customers see, terms, quote expiry, invoice due date,
// who is CC'd, and whether new quotes add GST. Stored as settings.docs (jsonb).

export type DocBrand = {
  /** Public image URL of the business's logo (uploaded under brand/{businessId}/). */
  logoUrl: string | null;
  /** Accent colour as #rrggbb. */
  color: string;
  showQty: boolean;
  showUnitPrice: boolean;
  showLineTotals: boolean;
  showTotals: boolean;
  /** Printed at the bottom of every quote: how to accept, terms and conditions. */
  quoteTerms: string;
  /** Printed at the bottom of every invoice: payment terms, late fees, thanks. */
  invoiceTerms: string;
  /** Days a sent quote can be accepted for. 0 = no expiry. */
  quoteExpiryDays: number;
  /** Days after an invoice is sent that it's due. 0 = due on receipt. */
  invoiceDueDays: number;
  /** Extra addresses copied on quote and invoice emails. */
  cc: string[];
  /** Whether new quotes start with GST added. */
  gstDefault: boolean;
};

export const DEFAULT_BRAND_COLOR = "#0C6FD0";

export const DEFAULT_DOC_BRAND: DocBrand = {
  logoUrl: null,
  color: DEFAULT_BRAND_COLOR,
  showQty: true,
  showUnitPrice: true,
  showLineTotals: true,
  showTotals: true,
  quoteTerms: "",
  invoiceTerms: "",
  quoteExpiryDays: 0,
  invoiceDueDays: 0,
  cc: [],
  gstDefault: true,
};

export const BRAND_SWATCHES: { name: string; hex: string }[] = [
  { name: "Ocean blue", hex: "#0C6FD0" },
  { name: "Navy", hex: "#1B2F5B" },
  { name: "Leaf green", hex: "#3F8F1F" },
  { name: "Forest", hex: "#1F5F3F" },
  { name: "Teal", hex: "#0E8A82" },
  { name: "Orange", hex: "#E06A12" },
  { name: "Red", hex: "#C62D2D" },
  { name: "Purple", hex: "#6A3FC1" },
  { name: "Charcoal", hex: "#2E3440" },
];

export const QUOTE_EXPIRY_OPTIONS = [0, 7, 14, 30, 60, 90];
export const INVOICE_DUE_OPTIONS = [0, 7, 14, 30];

const HEX = /^#[0-9a-f]{6}$/i;
export const isHexColor = (s: unknown): s is string => typeof s === "string" && HEX.test(s);
const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
export const isEmail = (s: string) => EMAIL.test(s);

/** Split "a@x.com, b@y.com; c@z.com" into clean, de-duplicated addresses (max 5). */
export function parseCc(text: string): { emails: string[]; bad: string[] } {
  const parts = text.split(/[\s,;]+/).map((p) => p.trim()).filter(Boolean);
  const emails: string[] = [];
  const bad: string[] = [];
  for (const p of parts) {
    if (!isEmail(p)) bad.push(p);
    else if (!emails.some((e) => e.toLowerCase() === p.toLowerCase())) emails.push(p);
  }
  return { emails: emails.slice(0, 5), bad };
}

const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const days = (v: unknown, allowed: number[], d: number) => (typeof v === "number" && allowed.includes(v) ? v : d);
const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/** Whatever is stored (possibly old or partial) as a complete, safe DocBrand. */
export function normalizeDocBrand(raw: unknown): DocBrand {
  const r = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_DOC_BRAND;
  return {
    logoUrl: typeof r.logoUrl === "string" && /^https:\/\//.test(r.logoUrl) ? r.logoUrl : null,
    color: isHexColor(r.color) ? r.color.toUpperCase() : d.color,
    showQty: bool(r.showQty, d.showQty),
    showUnitPrice: bool(r.showUnitPrice, d.showUnitPrice),
    showLineTotals: bool(r.showLineTotals, d.showLineTotals),
    showTotals: bool(r.showTotals, d.showTotals),
    quoteTerms: text(r.quoteTerms, 2000),
    invoiceTerms: text(r.invoiceTerms, 2000),
    quoteExpiryDays: days(r.quoteExpiryDays, QUOTE_EXPIRY_OPTIONS, d.quoteExpiryDays),
    invoiceDueDays: days(r.invoiceDueDays, INVOICE_DUE_OPTIONS, d.invoiceDueDays),
    cc: Array.isArray(r.cc) ? r.cc.filter((e): e is string => typeof e === "string" && isEmail(e)).slice(0, 5) : [],
    gstDefault: bool(r.gstDefault, d.gstDefault),
  };
}

/** Black or white, whichever reads better on the given colour. */
export function textOn(hex: string): "#FFFFFF" | "#111827" {
  if (!isHexColor(hex)) return "#FFFFFF";
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Contrast with white vs with near-black; prefer white unless black is clearly better.
  return (1.05 / (lum + 0.05)) >= 3 ? "#FFFFFF" : "#111827";
}

export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

export const expiryLabel = (n: number) => (n === 0 ? "No expiry" : `${n} days`);
export const dueLabel = (n: number) => (n === 0 ? "Due on receipt" : `Within ${n} days`);
