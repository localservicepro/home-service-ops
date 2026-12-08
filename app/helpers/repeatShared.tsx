// Shared by the browser and the api: how repeating jobs space their visits.

export type RepeatFreq = "Weekly" | "Bi-weekly" | "Monthly" | "Seasonal";

/** Frequencies that book the next visit when a visit is finished ("One-time" doesn't). */
export const REPEAT_FREQS: RepeatFreq[] = ["Weekly", "Bi-weekly", "Monthly", "Seasonal"];
export const isRepeating = (freq: string | null | undefined): freq is RepeatFreq => REPEAT_FREQS.includes(freq as RepeatFreq);

/** How each frequency is spaced: days, or calendar months (same day of the month). */
const STEP: Record<RepeatFreq, { days?: number; months?: number }> = {
  Weekly: { days: 7 },
  "Bi-weekly": { days: 14 },
  Monthly: { months: 1 },
  Seasonal: { months: 3 },
};

export const repeatLabel = (freq: RepeatFreq) =>
  ({ Weekly: "every week", "Bi-weekly": "every 2 weeks", Monthly: "every month", Seasonal: "every 3 months" })[freq];

const parse = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m, d };
};
const fmt = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** One step on from `iso` (YYYY-MM-DD). Months keep the day, or the month's last day if shorter. */
export function stepDate(iso: string, freq: RepeatFreq, anchorDay?: number): string {
  const s = STEP[freq];
  const { y, m, d } = parse(iso);
  if (s.days) {
    const t = new Date(Date.UTC(y, m - 1, d + s.days));
    return fmt(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
  }
  const total = y * 12 + (m - 1) + s.months!;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return fmt(ny, nm, Math.min(anchorDay ?? d, daysIn(ny, nm)));
}

/**
 * The next visit after one on `fromIso`: one step on, then further steps until it isn't before
 * `todayIso` (a visit finished late doesn't book one in the past).
 */
export function nextVisitDate(fromIso: string, freq: RepeatFreq, todayIso: string): string {
  const anchor = parse(fromIso).d;
  let next = stepDate(fromIso, freq, anchor);
  for (let i = 0; next < todayIso && i < 400; i++) next = stepDate(next, freq, anchor);
  return next;
}
