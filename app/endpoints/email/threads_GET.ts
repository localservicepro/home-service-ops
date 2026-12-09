import superjson from "superjson";
import { listEmailThreads } from "../../helpers/emailInbox";
import { sendingIdentity } from "../../helpers/mailDomain";
import { errorResponse, requireMember } from "../../helpers/tenant";
import type { OutputType } from "./threads_GET.schema";

export async function handle(request: Request) {
  try {
    const ctx = await requireMember(request, undefined, { allowExpired: true });
    const [id, threads] = await Promise.all([sendingIdentity(ctx.businessId), listEmailThreads(ctx.businessId)]);
    const out: OutputType = {
      ready: !!id?.replyDomain,
      canReply: !!id?.fromEmail,
      threads,
      unread: threads.reduce((n, t) => n + (t.unread ? 1 : 0), 0),
    };
    return new Response(superjson.stringify(out));
  } catch (error) {
    return errorResponse(error);
  }
}
