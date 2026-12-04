import { describe, expect, it } from "vitest";
import { clientStats } from "./clientStats";
import type { Job, Quote } from "../endpoints/ops/snapshot_GET.schema";

const job = (p: Partial<Job>) => ({ id: 1, clientId: 7, status: "Job Scheduled", scheduledDate: null, price: 0, ...p }) as Job;

describe("clientStats", () => {
  it("adds up a client's jobs", () => {
    const jobs = [
      job({ id: 1, status: "Paid", scheduledDate: "2026-10-01", price: 100 }),
      job({ id: 2, status: "Done", scheduledDate: "2026-11-20", price: 80 }),
      job({ id: 3, status: "Job Scheduled", scheduledDate: "2026-12-20" }),
      job({ id: 4, status: "Job Scheduled", scheduledDate: "2026-12-10" }),
      job({ id: 5, status: "Cancelled", scheduledDate: "2026-12-08" }),
      job({ id: 6, clientId: 9, status: "Paid", price: 999 }),
    ];
    const quotes = [{ id: 1, clientId: 7, status: "Awaiting" }, { id: 2, clientId: 7, status: "Accepted" }] as Quote[];
    const s = clientStats({ id: 7 }, jobs, quotes, "2026-12-05");
    expect(s.jobCount).toBe(4);
    expect(s.paid).toBe(100);
    expect(s.owing).toBe(80);
    expect(s.lastVisit).toBe("2026-11-20");
    expect(s.next?.id).toBe(4);
    expect(s.openQuotes).toBe(1);
    expect(s.jobs.map((j) => j.id)).toEqual([3, 4, 2, 1]);
  });
});
