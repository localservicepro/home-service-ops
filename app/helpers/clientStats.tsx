import type { Client, Job, Quote } from "../endpoints/ops/snapshot_GET.schema";

// A client's history at a glance, for the Clients list and the client panel.

export type ClientStats = {
  jobs: Job[];
  quotes: Quote[];
  jobCount: number;
  /** Paid jobs, all time. */
  paid: number;
  /** Done but not paid yet. */
  owing: number;
  /** The most recent visit (done or paid), YYYY-MM-DD. */
  lastVisit: string | null;
  /** The next booked visit from today, if any. */
  next: Job | null;
  /** Quotes still waiting for a reply. */
  openQuotes: number;
};

export function clientStats(client: Pick<Client, "id">, jobs: Job[], quotes: Quote[], today: string): ClientStats {
  const mine = jobs.filter((j) => j.clientId === client.id && j.status !== "Cancelled");
  // Newest first; requests with no date go to the top (they're the latest thing asked for).
  mine.sort((a, b) => (b.scheduledDate ?? "9999").localeCompare(a.scheduledDate ?? "9999") || b.id - a.id);
  const visits = mine.filter((j) => (j.status === "Done" || j.status === "Paid") && j.scheduledDate).map((j) => j.scheduledDate!);
  const upcoming = mine
    .filter((j) => (j.status === "Job Scheduled" || j.status === "In Progress") && j.scheduledDate && j.scheduledDate >= today)
    .sort((a, b) => a.scheduledDate!.localeCompare(b.scheduledDate!));
  const q = quotes.filter((x) => x.clientId === client.id);
  return {
    jobs: mine,
    quotes: q,
    jobCount: mine.length,
    paid: mine.filter((j) => j.status === "Paid").reduce((n, j) => n + j.price, 0),
    owing: mine.filter((j) => j.status === "Done").reduce((n, j) => n + j.price, 0),
    lastVisit: visits.length ? visits.reduce((a, b) => (a > b ? a : b)) : null,
    next: upcoming[0] ?? null,
    openQuotes: q.filter((x) => x.status === "Awaiting").length,
  };
}
