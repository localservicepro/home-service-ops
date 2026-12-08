import { describe, expect, it } from "vitest";
import { DEFAULT_DOC_BRAND, normalizeDocBrand, parseCc, textOn } from "./docBrand";

describe("docBrand", () => {
  it("fills defaults for empty or old settings", () => {
    expect(normalizeDocBrand(null)).toEqual(DEFAULT_DOC_BRAND);
    expect(normalizeDocBrand("x")).toEqual(DEFAULT_DOC_BRAND);
    expect(normalizeDocBrand({ showQty: false }).showQty).toBe(false);
  });
  it("drops bad values", () => {
    const d = normalizeDocBrand({ color: "red", logoUrl: "javascript:alert(1)", quoteExpiryDays: 5, invoiceDueDays: 14, cc: ["a@b.co", "nope"] });
    expect(d.color).toBe(DEFAULT_DOC_BRAND.color);
    expect(d.logoUrl).toBeNull();
    expect(d.quoteExpiryDays).toBe(0);
    expect(d.invoiceDueDays).toBe(14);
    expect(d.cc).toEqual(["a@b.co"]);
  });
  it("parses CC lists", () => {
    expect(parseCc("a@b.co, A@B.co; c@d.com.au  oops")).toEqual({ emails: ["a@b.co", "c@d.com.au"], bad: ["oops"] });
  });
  it("picks readable button text", () => {
    expect(textOn("#0C6FD0")).toBe("#FFFFFF");
    expect(textOn("#F5D90A")).toBe("#111827");
  });
});
