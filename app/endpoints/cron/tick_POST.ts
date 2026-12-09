import superjson from "superjson";
import { db } from "../../helpers/db";
import { rejectUnlessCron } from "../../helpers/cronAuth";
import { processReminders } from "../../helpers/reminders";
import { processReviewRequests } from "../../helpers/reviews";
import { syncAllAccounts } from "../../helpers/salesBrain";
import { locateUpcomingJobs } from "../../helpers/geocode";
import { pruneRoadCache } from "../../helpers/roads";
import { syncDueGbpReviews } from "../../helpers/gbpGoogle";
import { bookDueRepeats } from "../../helpers/repeatJobs";
import { processAllAutoBilling } from "../../helpers/autoBill";
import { maybeSyncXero } from "../../helpers/xero";
import { syncAllQbo } from "../../helpers/quickbooks";
import { checkPendingDomains } from "../../helpers/mailDomain";
import type { OutputType } from "./tick_POST.schema";

// Every 15 minutes (pg_cron): job reminders, delayed review requests, and Sales Brain account
// state (changes no hook saw, like a trial running out, plus the daily usage snapshot), and
// upcoming jobs placed on the Dispatch map.
export async function handle(request: Request) {
  const refused = await rejectUnlessCron(request);
  if (refused) return refused;

  const rows = await db
    .selectFrom("settings")
    .select(["businessId", "remindersEnabled", "reviewRequestsEnabled"])
    .where((eb) => eb.or([eb("remindersEnabled", "=", true), eb("reviewRequestsEnabled", "=", true)]))
    .execute();
  let reminders = 0;
  let reviews = 0;
  for (const r of rows) {
    if (r.remindersEnabled) reminders += await processReminders(r.businessId);
    if (r.reviewRequestsEnabled) reviews += await processReviewRequests(r.businessId).catch(() => 0);
  }
  const accounts = await syncAllAccounts().catch((e) => {
    console.error("[salesbrain] account sync failed", e instanceof Error ? e.message : e);
    return { queued: 0 };
  });
  // Dispatch map: place upcoming jobs' addresses ahead of time (lookups are rate limited).
  const geocodePending = await locateUpcomingJobs().catch((e) => {
    console.error("[geocode] tick failed", e instanceof Error ? e.message : e);
    return -1;
  });
  await pruneRoadCache().catch(() => undefined);
  // Google reviews for listings connected by sign-in (new ones alert the office).
  await syncDueGbpReviews().catch((e) => console.error("[gbp] tick failed", e instanceof Error ? e.message : e));
  // Repeating jobs whose next visit a status change didn't book (e.g. paid by a webhook).
  const repeats = await bookDueRepeats().catch((e) => {
    console.error("[repeat] tick failed", e instanceof Error ? e.message : e);
    return 0;
  });
  // Xero: raise invoices for finished jobs and pick up payments made in Xero (backup for the
  // webhook, which isn't always set up).
  const xeroBiz = await db.selectFrom("xeroConnection").select("businessId").where("autoSync", "=", true).execute().catch(() => []);
  for (const x of xeroBiz) await maybeSyncXero(x.businessId);
  // QuickBooks: the same, for businesses connected to QuickBooks.
  await syncAllQbo().catch((e) => console.error("[qbo] tick failed", e instanceof Error ? e.message : e));
  // Business email domains still waiting on DNS: checked about hourly so they verify on their own.
  await checkPendingDomains().catch((e) => console.error("[mail-domain] tick failed", e instanceof Error ? e.message : e));
  // Automatic billing: invoices and direct debit for finished visits, after each business's delay.
  const billed = await processAllAutoBilling().catch((e) => {
    console.error("[autobill] tick failed", e instanceof Error ? e.message : e);
    return 0;
  });
  const out: OutputType = { ok: true, businesses: rows.length, reminders, reviews, accountsQueued: accounts.queued, geocodePending, repeats, billed };
  return new Response(superjson.stringify(out));
}
