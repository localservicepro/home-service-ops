import { describe, expect, it } from "vitest";
import { applyChoices, chosenLines, normalizeChoices, settleLines } from "./lineOptions";
import { pricing } from "./pricing";

type L = { id: string; name: string; price: number; qty: number; kind: "custom"; refId: null; parentId: null; group?: string; optional?: boolean; selected?: boolean };
const base = { qty: 1, kind: "custom" as const, refId: null, parentId: null };
const lines: L[] = [
  { ...base, id: "mow", name: "Mowing", price: 100 },
  { ...base, id: "bin", name: "Use your bin", price: 0, group: "Green waste" },
  { ...base, id: "bag", name: "Bulk bag", price: 50, group: "Green waste", selected: false },
  { ...base, id: "half", name: "Half trailer", price: 125, group: "Green waste", selected: false },
  { ...base, id: "edge", name: "Hedge trim", price: 80, optional: true, selected: false },
];

describe("quote options", () => {
  it("only counts what's chosen", () => {
    expect(pricing.calcTotals(lines, 0, false).sub).toBe(100);
    expect(chosenLines(lines).map((l) => l.id)).toEqual(["mow", "bin"]);
  });
  it("keeps one choice per group", () => {
    const n = normalizeChoices(lines.map((l) => ({ ...l, selected: true })));
    expect(n.filter((l) => l.group && l.selected).map((l) => l.id)).toEqual(["bin"]);
    const none = normalizeChoices(lines.map((l) => (l.group ? { ...l, selected: false } : l)));
    expect(none.find((l) => l.id === "bin")!.selected).toBe(true);
  });
  it("applies the client's picks", () => {
    const picked = applyChoices(lines, ["half", "edge"]);
    expect(chosenLines(picked).map((l) => l.id)).toEqual(["mow", "half", "edge"]);
    expect(pricing.calcTotals(picked, 0, true).total).toBe(335.5);
    // An unanswered group keeps the business's pick; an unticked optional is dropped.
    const keep = applyChoices(lines.map((l) => (l.id === "edge" ? { ...l, selected: true } : l)), []);
    expect(chosenLines(keep).map((l) => l.id)).toEqual(["mow", "bin"]);
  });
  it("settles to plain lines for the job", () => {
    const s = settleLines(applyChoices(lines, ["bag"]));
    expect(s.map((l) => l.id)).toEqual(["mow", "bag"]);
    expect(s.every((l) => !("group" in l) && !("selected" in l) && !("optional" in l))).toBe(true);
  });
});
