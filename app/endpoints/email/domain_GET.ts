import superjson from "superjson";
import { domainStatus } from "../../helpers/mailDomain";
import { errorResponse, requireMember } from "../../helpers/tenant";
import type { OutputType } from "./domain_GET.schema";

export async function handle(request: Request) {
  try {
    const ctx = await requireMember(request);
    const out: OutputType = await domainStatus(ctx.businessId);
    return new Response(superjson.stringify(out));
  } catch (error) {
    return errorResponse(error);
  }
}
