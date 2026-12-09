import superjson from "superjson";
import { checkQboInvoices, disconnectQbo, invoiceJobInQbo, pushJobToQbo, startQboAuth, syncJobsToQbo, updateQboSettings } from "../../helpers/quickbooks";
import { errorResponse, requireMember } from "../../helpers/tenant";
import { schema, type OutputType } from "./connect_POST.schema";

export async function handle(request: Request) {
  try {
    const ctx = await requireMember(request, ["owner", "admin"], { allowExpired: true });
    const input = schema.parse(superjson.parse(await request.text()));
    let out: OutputType = { ok: true };
    switch (input.action) {
      case "authorize":
        out = { ok: true, ...(await startQboAuth(ctx.businessId)) };
        break;
      case "disconnect":
        await disconnectQbo(ctx.businessId);
        break;
      case "settings": {
        const { action: _a, ...patch } = input;
        await updateQboSettings(ctx.businessId, patch);
        break;
      }
      case "push":
        out = { ok: true, status: (await pushJobToQbo(ctx.businessId, input.jobId)).status };
        break;
      case "invoice":
        out = { ok: true, ...(await invoiceJobInQbo(ctx.businessId, input.jobId)) };
        break;
      case "check":
        out = { ok: true, count: await checkQboInvoices(ctx.businessId, [input.jobId]) };
        break;
      case "sync":
        out = { ok: true, count: await syncJobsToQbo(ctx.businessId) };
        break;
    }
    return new Response(superjson.stringify(out));
  } catch (error) {
    return errorResponse(error);
  }
}
