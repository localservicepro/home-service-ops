import { sql } from "kysely";
import { db } from "./db";
import { assertJobCapacity, todayIso } from "./billing";
import { syncJobsToCalendar } from "./calendarSync";
import { isRepeating, nextVisitDate } from "./repeatShared";

// Server-only. Repeating jobs (Weekly, Bi-weekly, Monthly, Seasonal): when a visit is finished
// (Done or Paid), the next visit is booked: same client, property, work, price, crew, time and
// frequency, one step on (never in the past). Each visit books at most one next visit
// (jobs.next_job_id). If it can't (e.g. the plan's monthly job limit), jobs.repeat_note says why
// and the office can retry from the job.

/** Only visits finished from this date are picked up by the sweep (no backfill of old jobs). */
const SWEEP_FROM = new Date("2026-12-08T00:00:00Z");

const isoOf = (d: Date | string) => (typeof d === "string" ? d.slice(0, 10) : d.toISOString().slice(0, 10));

/** Books the next visit after this one, if it repeats and hasn't already. Returns the new job's id. */
export async function bookNextVisit(jobId: number): Promise<number | null> {
  const made = await db.transaction().execute(async (trx) => {
    // Lock the visit so two status changes at once can't both book a next visit.
    const job = await trx.selectFrom("jobs").selectAll().where("id", "=", jobId).forUpdate().executeTakeFirst();
    if (!job || !isRepeating(job.freq) || job.nextJobId || (job.status !== "Done" && job.status !== "Paid") || !job.scheduledDate) return null;
    const date = nextVisitDate(isoOf(job.scheduledDate), job.freq, todayIso());
    try {
      await assertJobCapacity(job.businessId, date);
    } catch (e) {
      const why = e instanceof Error ? e.message : "The next visit couldn't be booked.";
      await trx.updateTable("jobs").set({ repeatNote: why }).where("id", "=", job.id).execute();
      return null;
    }
    const next = await trx
      .insertInto("jobs")
      .values({
        businessId: job.businessId,
        clientId: job.clientId,
        customer: job.customer,
        address: job.address,
        phone: job.phone,
        service: job.service,
        lines: sql`${JSON.stringify(job.lines ?? [])}::jsonb`,
        discount: job.discount,
        gst: job.gst,
        price: job.price,
        staffId: job.staffId,
        crewPay: job.crewPay,
        crewPayType: job.crewPayType,
        scheduledDate: date,
        scheduledTime: job.scheduledTime,
        freq: job.freq,
        notes: job.notes,
        customFields: sql`${JSON.stringify(job.customFields ?? [])}::jsonb`,
        source: job.source,
        status: "Job Scheduled",
        repeatOfId: job.id,
      } as never)
      .returning("id")
      .executeTakeFirstOrThrow();
    await trx.updateTable("jobs").set({ nextJobId: next.id, repeatNote: null }).where("id", "=", job.id).execute();
    return next.id;
  });
  if (made) await syncJobsToCalendar([made]).catch(() => undefined);
  return made;
}

/** Fire-and-forget for status-change hooks: never throws. */
export async function maybeBookNextVisit(jobId: number) {
  await bookNextVisit(jobId).catch((e) => console.error("[repeat] next visit", jobId, e instanceof Error ? e.message : e));
}

/** Tick: book next visits that a status change didn't (e.g. paid through a provider's webhook). */
export async function bookDueRepeats(limit = 50) {
  const due = await db
    .selectFrom("jobs")
    .select("id")
    .where("nextJobId", "is", null)
    .where("repeatNote", "is", null)
    .where("status", "in", ["Done", "Paid"])
    .where("freq", "in", ["Weekly", "Bi-weekly", "Monthly", "Seasonal"])
    .where("statusChangedAt", ">=", SWEEP_FROM)
    .orderBy("statusChangedAt")
    .limit(limit)
    .execute();
  let booked = 0;
  for (const j of due) if (await bookNextVisit(j.id).catch(() => null)) booked++;
  return booked;
}
