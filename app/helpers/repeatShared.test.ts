import { describe, expect, it } from "vitest";
import { isRepeating, nextVisitDate, stepDate } from "./repeatShared";

describe("repeat jobs", () => {
  it("knows which frequencies repeat", () => {
    expect(isRepeating("Weekly")).toBe(true);
    expect(isRepeating("Seasonal")).toBe(true);
    expect(isRepeating("One-time")).toBe(false);
    expect(isRepeating("")).toBe(false);
  });
  it("steps weeks across months and years", () => {
    expect(stepDate("2026-12-28", "Weekly")).toBe("2027-01-04");
    expect(stepDate("2026-12-08", "Bi-weekly")).toBe("2026-12-22");
  });
  it("keeps the day of the month, or the last day when shorter", () => {
    expect(stepDate("2026-01-15", "Monthly")).toBe("2026-02-15");
    expect(stepDate("2026-01-31", "Monthly")).toBe("2026-02-28");
    expect(stepDate("2026-11-30", "Seasonal")).toBe("2027-02-28");
    expect(nextVisitDate("2026-01-31", "Monthly", "2026-03-10")).toBe("2026-03-31");
  });
  it("never books the next visit in the past", () => {
    expect(nextVisitDate("2026-12-01", "Weekly", "2026-12-08")).toBe("2026-12-08");
    expect(nextVisitDate("2026-11-01", "Weekly", "2026-12-09")).toBe("2026-12-13");
    expect(nextVisitDate("2026-12-08", "Weekly", "2026-12-08")).toBe("2026-12-15");
  });
});
