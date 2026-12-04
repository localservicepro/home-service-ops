import { describe, expect, it } from "vitest";
import type { Job, Quote } from "../endpoints/ops/snapshot_GET.schema";
import { readyToBook } from "./readyToBook";

const at = (d: number) => new Date(Date.UTC(2026, 11, d));
const job = (id: number, status: Job["status"], scheduledDate: string | null, changed = 1) =>
  ({ id, num: `LC-${id}`, customer: `Customer ${id}`, service: "Mowing", address: "1 St, Burleigh Heads", price: 100, status, scheduledDate, statusChangedAt: at(changed) }) as unknown as Job;
const quote = (id: number, status: Quote["status"], requestJobId: number | null = null, changed = 1) =>
  ({ id, num: `Q-${id}`, customer: `Quote ${id}`, service: "Hedges", address: "2 St, Robina", price: 200, status, requestJobId, statusChangedAt: at(changed) }) as unknown as Quote;

describe("readyToBook", () => {
  it("lists accepted quotes, then dateless booked jobs, then quotes not yet accepted, then requests", () => {
    const r = readyToBook(
      [job(1, "New", null), job(2, "Job Scheduled", null), job(3, "Job Scheduled", "2026-12-10"), job(4, "Done", null)],
      [quote(10, "Awaiting"), quote(11, "Accepted"), quote(12, "Converted"), quote(13, "Declined")],
    );
    expect(r.map((i) => `${i.group}:${i.key}`)).toEqual(["accepted:q11", "unscheduled:j2", "awaiting:q10", "request:j1"]);
  });
  it("lists a request once: through its open quote, which books it", () => {
    const r = readyToBook([job(1, "Quote Sent", null), job(2, "New", null)], [quote(10, "Accepted", 1), quote(11, "Declined", 2)]);
    expect(r.map((i) => i.key)).toEqual(["q10", "j2"]);
  });
  it("puts the most recent first within a group and fills the search text", () => {
    const r = readyToBook([job(1, "New", null, 2), job(2, "New", null, 5)], []);
    expect(r.map((i) => i.key)).toEqual(["j2", "j1"]);
    expect(r[0].search).toContain("customer 2");
    expect(r[0].search).toContain("burleigh heads");
  });
});
