import superjson from "superjson";
import { smsRouteFor } from "../../helpers/sms";
import { builtinStatus } from "../../helpers/smsBuiltin";
import { errorResponse, requireMember } from "../../helpers/tenant";
import type { OutputType } from "./builtin_GET.schema";

export async function handle(request: Request) {
  try {
    const ctx = await requireMember(request);
    const [s, r] = await Promise.all([builtinStatus(ctx.businessId), smsRouteFor(ctx.businessId)]);
    const out: OutputType = { ...s, route: r.route, prefs: { ownerAlerts: r.prefs.ownerAlerts, ownerPhone: r.prefs.ownerPhone } };
    return new Response(superjson.stringify(out));
  } catch (error) {
    return errorResponse(error);
  }
}
