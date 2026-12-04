import type { Job, Quote } from "../endpoints/ops/snapshot_GET.schema";

// Shared, no I/O: who is ready to be booked, for booking from the Schedule.
//
// One entry per customer lead, best first:
// 1. accepted quotes (booking converts the quote, and books the request it was written for);
// 2. jobs already marked booked but with no date yet;
// 3. quotes sent but not accepted (booking them marks them accepted and booked);
// 4. requests with no quote in play (booking marks them booked, skipping the quote).

export type ReadyItem =
  | { kind: "quote"; group: "accepted" | "awaiting"; quote: Quote; key: string; search: string }
  | { kind: "job"; group: "unscheduled" | "request"; job: Job; key: string; search: string };

export const READY_GROUPS: { group: ReadyItem["group"]; title: string; hint: string }[] = [
  { group: "accepted", title: "Quote accepted", hint: "Ready to book" },
  { group: "unscheduled", title: "Booked, needs a date", hint: "Give it a day and time" },
  { group: "awaiting", title: "Quote sent, not accepted yet", hint: "Booking marks it accepted and booked" },
  { group: "request", title: "New requests", hint: "Booking skips the quote and marks it booked" },
];

export function readyToBook(jobs: Job[], quotes: Quote[]): ReadyItem[] {
  const open = quotes.filter((q) => q.status === "Accepted" || q.status === "Awaiting");
  // Requests that an open quote will book: list the quote, not the request too.
  const coveredByQuote = new Set(open.map((q) => q.requestJobId).filter((id): id is number => id != null));
  const newestFirst = (a: { createdAt?: Date; statusChangedAt: Date }, b: { createdAt?: Date; statusChangedAt: Date }) =>
    new Date(b.statusChangedAt).getTime() - new Date(a.statusChangedAt).getTime();
  const text = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(" ").toLowerCase();

  const out: ReadyItem[] = [];
  for (const q of [...open].sort(newestFirst))
    out.push({ kind: "quote", group: q.status === "Accepted" ? "accepted" : "awaiting", quote: q, key: `q${q.id}`, search: text(q.customer, q.service, q.address, q.num) });
  for (const j of [...jobs].sort(newestFirst)) {
    if (j.scheduledDate) continue;
    if (j.status === "Job Scheduled") out.push({ kind: "job", group: "unscheduled", job: j, key: `j${j.id}`, search: text(j.customer, j.service, j.address, j.num) });
    else if ((j.status === "New" || j.status === "Quote Sent") && !coveredByQuote.has(j.id))
      out.push({ kind: "job", group: "request", job: j, key: `j${j.id}`, search: text(j.customer, j.service, j.address, j.num) });
  }
  const order = READY_GROUPS.map((g) => g.group);
  return out.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
}
