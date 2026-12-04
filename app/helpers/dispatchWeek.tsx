import type { DispatchJob } from "../endpoints/dispatch/day_GET.schema";
import { opsFormat } from "./opsFormat";
import { formatTime, parseTime } from "./routePlanner";

// The Dispatch tab's day and week summaries: what the team needs to get ready for.

const fromISO = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

/** The Monday of the week a day falls in. */
export function mondayOf(iso: string) {
  const back = (fromISO(iso).getDay() + 6) % 7;
  return opsFormat.addDays(iso, -back);
}

/** "Mo", "Tu" … for pins in the week view. */
export const weekdayShort = (iso: string) => fromISO(iso).toLocaleDateString("en-AU", { weekday: "short" }).slice(0, 2);

/** How a job's pin looks: done = finished (a tick), live = the crew are there now. */
export const pinState = (j: Pick<DispatchJob, "status">): "done" | "live" | undefined =>
  j.status === "Done" || j.status === "Paid" ? "done" : j.status === "In Progress" ? "live" : undefined;

export type CrewDay = { staffId: number | null; count: number; first: string; finish: string; hours: number };
export type DayStats = {
  count: number;
  value: number;
  done: number;
  live: number;
  /** Crew with work, earliest start first; unassigned last. */
  crew: CrewDay[];
  unassigned: number;
  noTime: number;
  notOnMap: number;
};

/**
 * One day's jobs at a glance. Hours on site are the jobs times `minutesPerJob` (the same number the
 * route planner uses); the finish is the last booked time plus one job, a rough guide only.
 */
export function dayStats(jobs: DispatchJob[], minutesPerJob: number): DayStats {
  const by = new Map<number | null, DispatchJob[]>();
  for (const j of jobs) by.set(j.staffId, [...(by.get(j.staffId) ?? []), j]);
  const crew: CrewDay[] = [...by.entries()].map(([staffId, list]) => {
    const times = list.map((j) => parseTime(j.scheduledTime)).filter((t): t is number => t != null);
    const first = times.length ? Math.min(...times) : null;
    const last = times.length ? Math.max(...times) : null;
    return {
      staffId,
      count: list.length,
      first: first != null ? formatTime(first) : "",
      finish: last != null ? formatTime(last + minutesPerJob) : "",
      hours: Math.round(((list.length * minutesPerJob) / 60) * 10) / 10,
    };
  });
  crew.sort((a, b) => Number(a.staffId == null) - Number(b.staffId == null) || (parseTime(a.first) ?? 9999) - (parseTime(b.first) ?? 9999));
  return {
    count: jobs.length,
    value: jobs.reduce((n, j) => n + (j.price || 0), 0),
    done: jobs.filter((j) => pinState(j) === "done").length,
    live: jobs.filter((j) => pinState(j) === "live").length,
    crew,
    unassigned: jobs.filter((j) => j.staffId == null).length,
    noTime: jobs.filter((j) => !j.scheduledTime).length,
    notOnMap: jobs.filter((j) => j.lat == null && j.notFound).length,
  };
}
