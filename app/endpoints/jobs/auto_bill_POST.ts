import superjson from "superjson";
import { db } from "../../helpers/db";
import { autoBillJobNow } from "../../helpers/autoBill";
import { errorResponse, requireMember } from "../../helpers/tenant";
import { schema, OutputType } from "./auto_bill_POST.schema";

export async function handle(request: Request) {
  try {
    const ctx = await requireMember(request);
    const input = schema.parse(superjson.parse(await request.text()));
    if (input.action === "skip") {
      const r = await db
        .updateTable("jobs")
        .set({ autoBilledAt: new Date(), autoBillNote: `Not billed automatically (${ctx.user.displayName.split(" ")[0] || "office"} chose to skip it)` })
        .where("id", "=", input.id)
        .where("businessId", "=", ctx.businessId)
        .where("autoBilledAt", "is", null)
        .executeTakeFirst();
      if (!Number(r.numUpdatedRows)) throw new Error("This visit has already been billed.");
      return new Response(superjson.stringify({ ok: true, note: "Skipped" } satisfies OutputType));
    }
    const note = await autoBillJobNow(ctx.businessId, input.id);
    return new Response(superjson.stringify({ ok: true, note } satisfies OutputType));
  } catch (error) {
    return errorResponse(error);
  }
}
