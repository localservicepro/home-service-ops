import { describe, expect, it } from "vitest";
import { dayStats, mondayOf, pinState } from "./dispatchWeek";
import type { DispatchJob } from "../endpoints/dispatch/day_GET.schema";

const job = (p: Partial<DispatchJob>): DispatchJob => ({
  id: 1,
  num: "1",
  customer: "A",
  address: "1 St",
  phone: "",
  service: "",
  status: "Job Scheduled",
  scheduledDate: "2026-12-07",
  scheduledTime: "",
  price: 0,
  staffId: null,
  notes: "",
  lat: -27,
  lng: 153,
  notFound: false,
  statusChangedAt: "2026-12-07T00:00:00Z",
  ...p,
});

describe("mondayOf", () => {
  it("finds the Monday of the week", () => {
    expect(mondayOf("2026-12-04")).toBe("2026-11-30"); // Friday
    expect(mondayOf("2026-12-06")).toBe("2026-11-30"); // Sunday
    expect(mondayOf("2026-12-07")).toBe("2026-12-07"); // Monday
  });
});

describe("pinState", () => {
  it("marks finished and in-progress jobs", () => {
    expect(pinState({ status: "Done" })).toBe("done");
    expect(pinState({ status: "Paid" })).toBe("done");
    expect(pinState({ status: "In Progress" })).toBe("live");
    expect(pinState({ status: "Job Scheduled" })).toBeUndefined();
  });
});

describe("dayStats", () => {
  it("sums the day per crew member", () => {
    const s = dayStats(
      [
        job({ id: 1, staffId: 2, scheduledTime: "9:00 AM", price: 100 }),
        job({ id: 2, staffId: 2, scheduledTime: "7:30 AM", price: 50, status: "Done" }),
        job({ id: 3, staffId: 5, scheduledTime: "8:00 AM", status: "In Progress" }),
        job({ id: 4, staffId: null, lat: null, notFound: true }),
      ],
      60,
    );
    expect(s.count).toBe(4);
    expect(s.value).toBe(150);
    expect(s.done).toBe(1);
    expect(s.live).toBe(1);
    expect(s.unassigned).toBe(1);
    expect(s.noTime).toBe(1);
    expect(s.notOnMap).toBe(1);
    expect(s.crew.map((c) => c.staffId)).toEqual([2, 5, null]);
    expect(s.crew[0]).toMatchObject({ count: 2, first: "7:30 AM", finish: "10:00 AM", hours: 2 });
  });
});
