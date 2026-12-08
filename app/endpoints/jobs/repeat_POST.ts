import superjson from "superjson";
import { db } from "../../helpers/db";
import { bookNextVisit } from "../../helpers/repeatJobs";
import { isRepeating } from "../../helpers/repeatShared";
import { errorResponse, requireMember } from "../../helpers/tenant";
import { schema, type OutputType } from "./repeat_POST.schema";

export async function handle(request: Request) {
  try {
    const ctx = await requireMember(request);
    const input = schema.parse(superjson.parse(await request.text()));
    const job = await db
      .selectFrom("jobs")
      .select(["id", "status", "freq", "nextJobId"])
      .where("id", "=", input.id)
      .where("businessId", "=", ctx.businessId)
      .executeTakeFirst();
    if (!job) throw new Error("Job not found");

    if (input.action === "stop") {
      await db.updateTable("jobs").set({ freq: "One-time", repeatNote: null }).where("id", "=", job.id).execute();
      return new Response(superjson.stringify({ ok: true, nextJobId: job.nextJobId } satisfies OutputType));
    }

    if (!isRepeating(job.freq)) throw new Error("This job doesn't repeat. Set how often it repeats first.");
    if (job.nextJobId) return new Response(superjson.stringify({ ok: true, nextJobId: job.nextJobId } satisfies OutputType));
    if (job.status !== "Done" && job.status !== "Paid") throw new Error("The next visit is booked when this one is finished.");
    await db.updateTable("jobs").set({ repeatNote: null }).where("id", "=", job.id).execute();
    const next = await bookNextVisit(job.id);
    if (!next) {
      const why = await db.selectFrom("jobs").select("repeatNote").where("id", "=", job.id).executeTakeFirst();
      throw new Error(why?.repeatNote || "The next visit couldn't be booked.");
    }
    return new Response(superjson.stringify({ ok: true, nextJobId: next } satisfies OutputType));
  } catch (error) {
    return errorResponse(error);
  }
}
