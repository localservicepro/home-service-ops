import superjson from "superjson";
import { markEmailRead } from "../../helpers/emailInbox";
import { errorResponse, requireMember } from "../../helpers/tenant";
import { schema, type OutputType } from "./read_POST.schema";

export async function handle(request: Request) {
  try {
    const ctx = await requireMember(request, undefined, { allowExpired: true });
    const input = schema.parse(superjson.parse(await request.text()));
    await markEmailRead(ctx.businessId, input.email);
    return new Response(superjson.stringify({ ok: true } satisfies OutputType));
  } catch (error) {
    return errorResponse(error);
  }
}
