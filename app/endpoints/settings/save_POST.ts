import superjson from "superjson";
import { db } from "../../helpers/db";
import { errorResponse, requireMember } from "../../helpers/tenant";
import { queueAccountSync } from "../../helpers/salesBrain";
import { STORAGE_URL } from "../../helpers/serverEnv";
import { normalizeAutoBill, type AutoBill } from "../../helpers/autoBillShared";
import { schema, OutputType } from "./save_POST.schema";

const logoPrefix = (biz: number) => `${STORAGE_URL}/object/public/hso-public/brand/${biz}/`;

export async function handle(request: Request) {
  try {
    const ctx = await requireMember(request);
    const input = schema.parse(superjson.parse(await request.text()));
    const { autoBill, ...rest } = input;
    const patch: typeof rest & { updatedAt: Date; reviewEnabledAt?: Date; autoBill?: AutoBill } = { ...rest, updatedAt: new Date() };
    // Automatic billing starts its clock when switched on: visits finished before then are left alone.
    if (autoBill) {
      const cur = await db.selectFrom("settings").select("autoBill").where("businessId", "=", ctx.businessId).executeTakeFirst();
      const prev = normalizeAutoBill(cur?.autoBill);
      const on = autoBill.invoice || autoBill.debit;
      patch.autoBill = { ...autoBill, enabledAt: on ? (prev.enabledAt && (prev.invoice || prev.debit) ? prev.enabledAt : new Date().toISOString()) : null };
    }
    // Turning review requests on starts the clock: only jobs finished from now on are asked.
    if (input.reviewRequestsEnabled) {
      const cur = await db.selectFrom("settings").select("reviewRequestsEnabled").where("businessId", "=", ctx.businessId).executeTakeFirst();
      if (!cur?.reviewRequestsEnabled) patch.reviewEnabledAt = new Date();
    }
    // The logo must be one this business uploaded (not any link on the internet).
    if (input.docs?.logoUrl && !input.docs.logoUrl.startsWith(logoPrefix(ctx.businessId))) throw new Error("Please upload the logo again.");
    if (patch.reviewMessage === "") patch.reviewMessage = null;
    if (patch.reminderMessage === "") patch.reminderMessage = null;
    await db.transaction().execute(async (trx) => {
      await trx
        .insertInto("settings")
        .values({ businessId: ctx.businessId, ...patch })
        .onConflict((oc) => oc.column("businessId").doUpdateSet(patch))
        .execute();
      // Keep the business record's name in step with the business details.
      const name = (input.business as { name?: string } | undefined)?.name?.trim();
      if (name) await trx.updateTable("businesses").set({ name }).where("id", "=", ctx.businessId).execute();
      // Name, owner or contact details changed: Sales Brain's copy too (only if something it shows changed).
      if (input.business || input.owner) await queueAccountSync(trx, ctx.businessId);
    });
    return new Response(superjson.stringify({ ok: true } satisfies OutputType));
  } catch (error) {
    return errorResponse(error);
  }
}
