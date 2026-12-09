import superjson from "superjson";
import { emailThread } from "../../helpers/emailInbox";
import { errorResponse, requireMember } from "../../helpers/tenant";
import { schema, type OutputType } from "./thread_GET.schema";

export async function handle(request: Request) {
  try {
    const ctx = await requireMember(request, undefined, { allowExpired: true });
    const input = schema.parse({ email: new URL(request.url).searchParams.get("email") ?? "" });
    const out: OutputType = await emailThread(ctx.businessId, input.email);
    return new Response(superjson.stringify(out));
  } catch (error) {
    return errorResponse(error);
  }
}
