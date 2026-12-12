import superjson from "superjson";
import { db } from "../../helpers/db";
import type { Json } from "../../helpers/schema";
import { businessBrand } from "../../helpers/mailer";
import { readPrefs, sendSms, toE164 } from "../../helpers/sms";
import { checkSenderId } from "../../helpers/smsShared";
import { ForbiddenError, errorResponse, requireMember } from "../../helpers/tenant";
import { schema, type OutputType } from "./builtin_POST.schema";

async function upsert(businessId: number, set: { enabled?: boolean; senderId?: string | null; prefs?: Json }) {
  await db
    .insertInto("smsBuiltin")
    .values({ businessId, ...set })
    .onConflict((oc) => oc.column("businessId").doUpdateSet(set))
    .execute();
}

export async function handle(request: Request) {
  try {
    const ctx = await requireMember(request, ["owner", "admin"]);
    const input = schema.parse(superjson.parse(await request.text()));
    let out: OutputType = { ok: true };
    if (input.action === "enable") {
      await upsert(ctx.businessId, { enabled: input.enabled });
    } else if (input.action === "alerts") {
      const phone = input.ownerPhone ? toE164(input.ownerPhone) : "";
      if (input.ownerAlerts && !phone) throw new Error("Enter the mobile number to text.");
      const row = await db.selectFrom("smsBuiltin").select("prefs").where("businessId", "=", ctx.businessId).executeTakeFirst();
      const prefs = { ...readPrefs(row?.prefs), ownerAlerts: input.ownerAlerts, ownerPhone: phone ?? "" };
      await upsert(ctx.businessId, { prefs: JSON.stringify(prefs) as unknown as Json });
    } else if (input.action === "sender") {
      // Only platform admins: the name must be registered with the ACMA through ClickSend first.
      if (ctx.user.role !== "admin") throw new ForbiddenError();
      let senderId: string | null = null;
      if (input.senderId) {
        const c = checkSenderId(input.senderId);
        if (!c.ok) throw new Error(c.error);
        senderId = c.value;
      }
      await upsert(ctx.businessId, { senderId });
    } else {
      const brand = await businessBrand(ctx.businessId);
      const r = await sendSms(ctx.businessId, { to: input.to, kind: "test", message: `Test from ${brand.name}: texts from Home Service Ops are working.` });
      if (!r.ok) throw new Error(r.error);
      out = { ok: true, to: r.to };
    }
    return new Response(superjson.stringify(out));
  } catch (error) {
    return errorResponse(error);
  }
}
