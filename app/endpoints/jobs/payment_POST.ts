import superjson from "superjson";
import { db } from "../../helpers/db";
import { STORAGE_URL } from "../../helpers/serverEnv";
import { syncJobsToCalendar } from "../../helpers/calendarSync";
import { pushToLc } from "../../helpers/lcSync";
import { maybeSendReviews } from "../../helpers/reviews";
import { maybeSyncXero } from "../../helpers/xero";
import { maybeSyncQbo } from "../../helpers/quickbooks";
import { maybeBookNextVisit } from "../../helpers/repeatJobs";
import type { Json } from "../../helpers/schema";
import type { PayProof } from "../ops/snapshot_GET.schema";
import { ANY_MEMBER, ForbiddenError, assertJobAccess, errorResponse, isOffice, requireMember } from "../../helpers/tenant";
import { schema, type OutputType } from "./payment_POST.schema";

// Only photos uploaded for this job's proof folder can be attached (not any link).
const proofPrefix = (biz: number, jobId: number) => `${STORAGE_URL}/object/public/hso-public/pay-proof/${biz}/${jobId}/`;
const asProof = (v: unknown): PayProof[] => (Array.isArray(v) ? v.filter((p): p is PayProof => !!p && typeof (p as PayProof).url === "string") : []);

export async function handle(request: Request) {
  try {
    // Collecting payment keeps working after a trial ends.
    const ctx = await requireMember(request, ANY_MEMBER, { allowExpired: true });
    const input = schema.parse(superjson.parse(await request.text()));
    await assertJobAccess(ctx, input.id);
    const biz = ctx.businessId;
    const job = await db.selectFrom("jobs").select(["id", "status", "payProof"]).where("id", "=", input.id).where("businessId", "=", biz).executeTakeFirst();
    if (!job) throw new Error("Job not found");
    const by = ctx.user.displayName || ctx.user.email || "Staff";
    const prefix = proofPrefix(biz, job.id);
    const proof = asProof(job.payProof);
    const add = (urls: string[]) => {
      for (const url of urls) {
        if (!url.startsWith(prefix)) throw new Error("That photo wasn't uploaded for this job.");
        if (!proof.some((p) => p.url === url)) proof.push({ url, at: new Date().toISOString(), by });
      }
    };

    if (input.action === "paid") {
      if (job.status !== "Done" && job.status !== "Paid") throw new Error("Finish the job before recording the payment.");
      add(input.proof ?? []);
      await db
        .updateTable("jobs")
        .set({
          status: "Paid",
          payMethod: input.method,
          payState: "paid",
          payProof: proof as unknown as Json,
          ...(job.status !== "Paid" ? { statusChangedAt: new Date() } : {}),
        })
        .where("id", "=", job.id)
        .execute();
      if (job.status !== "Paid") {
        await syncJobsToCalendar([job.id]);
        await pushToLc(biz, { jobIds: [job.id] });
        await maybeSendReviews(biz);
        await maybeSyncXero(biz);
        await maybeSyncQbo(biz);
        await maybeBookNextVisit(job.id);
      }
    } else if (input.action === "sent") {
      if (job.status !== "Done") throw new Error("Only a finished job that isn't paid yet can be waiting for payment.");
      await db.updateTable("jobs").set({ payMethod: input.method, payState: "awaiting" }).where("id", "=", job.id).execute();
    } else if (input.action === "addProof") {
      add([input.url]);
      if (proof.length > 10) throw new Error("A job can have up to 10 proof photos.");
      await db.updateTable("jobs").set({ payProof: proof as unknown as Json }).where("id", "=", job.id).execute();
    } else {
      if (!isOffice(ctx)) throw new ForbiddenError("Only the office can remove proof of payment.");
      await db.updateTable("jobs").set({ payProof: proof.filter((p) => p.url !== input.url) as unknown as Json }).where("id", "=", job.id).execute();
    }
    return new Response(superjson.stringify({ ok: true } satisfies OutputType));
  } catch (error) {
    return errorResponse(error);
  }
}
