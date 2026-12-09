import superjson from "superjson";
import { assertNotReadOnly } from "../../helpers/billing";
import { replyByEmail } from "../../helpers/emailInbox";
import { errorResponse, requireMember } from "../../helpers/tenant";
import { schema, type OutputType } from "./reply_POST.schema";

export async function handle(request: Request) {
  try {
    const ctx = await requireMember(request);
    await assertNotReadOnly(ctx.businessId);
    const input = schema.parse(superjson.parse(await request.text()));
    await replyByEmail(ctx.businessId, input.email, input.message);
    return new Response(superjson.stringify({ ok: true } satisfies OutputType));
  } catch (error) {
    return errorResponse(error);
  }
}
