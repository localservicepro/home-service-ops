import superjson from "superjson";
import { db } from "../../helpers/db";
import { errorResponse, requireMember } from "../../helpers/tenant";
import { InboxNotReady, clientsByPhone, fetchMessages, toInboxMessage, counterpart, type InboxMessage } from "../../helpers/inbox";
import { schema, type OutputType } from "./thread_GET.schema";

export async function handle(request: Request) {
  try {
    const ctx = await requireMember(request, undefined, { allowExpired: true });
    const input = schema.parse({ phone: new URL(request.url).searchParams.get("phone") ?? "" });
    const [msgs, clients, sentBuiltin] = await Promise.all([
      // Own SMS Gateway: the conversation as the gateway has it (none when it isn't connected).
      fetchMessages(ctx.businessId, { phone: input.phone, pages: 2 }).catch((e) => {
        if (e instanceof InboxNotReady) return [];
        throw e;
      }),
      clientsByPhone(ctx.businessId),
      // Built-in texting: what the app sent, from its own log.
      db
        .selectFrom("smsLog")
        .select(["id", "body", "status", "createdAt"])
        .where("businessId", "=", ctx.businessId)
        .where("provider", "=", "clicksend")
        .where("toPhone", "=", input.phone)
        .orderBy("createdAt", "desc")
        .limit(100)
        .execute(),
    ]);
    const match = clients.get(input.phone);
    const client = match
      ? await db.selectFrom("clients").select(["id", "name", "email"]).where("id", "=", match.id).executeTakeFirst()
      : undefined;
    const out: OutputType = {
      phone: input.phone,
      client: client ? { id: client.id, name: client.name, email: client.email ?? "" } : null,
      // The gateway's phone filter is the source of truth, but keep only this number to be safe.
      messages: [
        ...msgs.filter((m) => counterpart(m) === input.phone).map(toInboxMessage),
        ...sentBuiltin.map(
          (r): InboxMessage => ({ id: `cs-${r.id}`, direction: "out", text: r.body, media: [], status: r.status, channel: "sms", at: r.createdAt.toISOString() }),
        ),
      ].sort((a, b) => Date.parse(a.at ?? "") - Date.parse(b.at ?? "")),
    };
    return new Response(superjson.stringify(out));
  } catch (error) {
    return errorResponse(error);
  }
}
