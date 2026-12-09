import superjson from "superjson";
import { isValidOrigin } from "../../helpers/mailer";
import { sendJobInvoice } from "../../helpers/sendInvoice";
import { errorResponse, requireMember } from "../../helpers/tenant";
import { schema, OutputType } from "./send_invoice_POST.schema";

export async function handle(request: Request) {
  try {
    const ctx = await requireMember(request);
    const input = schema.parse(superjson.parse(await request.text()));
    if (!isValidOrigin(input.origin)) throw new Error("Invalid origin");
    const { sentTo, emailedTo, textedTo, smsError } = await sendJobInvoice(ctx.businessId, input.jobId, input);
    return new Response(superjson.stringify({ ok: true, sentTo, emailedTo, textedTo, smsError } satisfies OutputType));
  } catch (error) {
    return errorResponse(error);
  }
}
