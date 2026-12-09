import { describe, expect, it } from "vitest";
import { DEFAULT_AUTO_BILL, autoBillApplies, normalizeAutoBill } from "./autoBillShared";

describe("autoBill", () => {
  it("is off by default and cleans stored values", () => {
    expect(normalizeAutoBill(null)).toEqual(DEFAULT_AUTO_BILL);
    const s = normalizeAutoBill({ invoice: true, debit: "yes", scope: "everything", delayMinutes: 7, enabledAt: "nope" });
    expect(s).toEqual({ invoice: true, debit: false, scope: "repeat", delayMinutes: 60, enabledAt: null });
  });
  it("bills repeating visits, or every visit with scope all", () => {
    expect(autoBillApplies({ scope: "repeat" }, "default", true)).toBe(true);
    expect(autoBillApplies({ scope: "repeat" }, "default", false)).toBe(false);
    expect(autoBillApplies({ scope: "all" }, undefined, false)).toBe(true);
  });
  it("lets the client's choice win", () => {
    expect(autoBillApplies({ scope: "all" }, "off", true)).toBe(false);
    expect(autoBillApplies({ scope: "repeat" }, "on", false)).toBe(true);
  });
});
