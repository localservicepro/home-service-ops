import superjson from "superjson";
import { db } from "../../helpers/db";
import { clientsByPhone } from "../../helpers/inbox";
import { sendingIdentity } from "../../helpers/mailDomain";
import { toE164 } from "../../helpers/phone";
import { smsState } from "../../helpers/sms";
import { errorResponse, requireMember } from "../../helpers/tenant";
import { schema, type OutputType } from "./contact_GET.schema";

export async function handle(request: Request) {
  try {
    const ctx = await requireMember(request, undefined, { allowExpired: true });
    const sp = new URL(request.url).searchParams;
    const input = schema.parse({
      clientId: sp.get("clientId") || undefined,
      phone: sp.get("phone") || undefined,
      email: sp.get("email") || undefined,
    });
    let clientId = input.clientId ?? null;
    if (!clientId && input.phone) clientId = (await clientsByPhone(ctx.businessId)).get(input.phone)?.id ?? null;
    if (!clientId && input.email) {
      const c = await db
        .selectFrom("clients")
        .select("id")
        .where("businessId", "=", ctx.businessId)
        .where((eb) => eb(eb.fn("lower", ["email"]), "=", input.email!))
        .orderBy("id", "desc")
        .executeTakeFirst();
      clientId = c?.id ?? null;
    }
    const client = clientId
      ? await db.selectFrom("clients").select(["id", "name", "phone", "email"]).where("id", "=", clientId).where("businessId", "=", ctx.businessId).executeTakeFirst()
      : undefined;
    const [sms, id] = await Promise.all([smsState(ctx.businessId), sendingIdentity(ctx.businessId)]);
    const savedEmail = client?.email?.trim().toLowerCase();
    const out: OutputType = {
      client: client ? { id: client.id, name: client.name } : null,
      phone: input.phone ?? (client?.phone ? toE164(client.phone) : null),
      email: input.email ?? (savedEmail && savedEmail.includes("@") ? savedEmail : null),
      smsReady: sms.ready,
      emailReady: !!id?.fromEmail,
    };
    return new Response(superjson.stringify(out));
  } catch (error) {
    return errorResponse(error);
  }
}
