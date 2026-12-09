import superjson from "superjson";
import { disconnectMail, sendFromMailbox, startMailAuth } from "../../helpers/mailbox";
import { businessBrand, esc, layout } from "../../helpers/mailer";
import { errorResponse, requireMember } from "../../helpers/tenant";
import { schema, type OutputType } from "./connect_POST.schema";

export async function handle(request: Request) {
  try {
    const ctx = await requireMember(request, ["owner", "admin"], { allowExpired: true });
    const input = schema.parse(superjson.parse(await request.text()));
    let out: OutputType = { ok: true };
    if (input.action === "authorize") {
      out = { ok: true, ...(await startMailAuth(input.provider, ctx.businessId)) };
    } else if (input.action === "disconnect") {
      await disconnectMail(ctx.businessId);
    } else {
      const brand = await businessBrand(ctx.businessId);
      const first = ctx.user.displayName.split(" ")[0] || "there";
      const from = await sendFromMailbox(ctx.businessId, {
        fromName: brand.name,
        to: ctx.user.email,
        subject: `Test from ${brand.name}`,
        html: layout({
          brand,
          heading: "Your emails now come from you",
          paragraphs: [
            `Hi ${esc(first)},`,
            "This test was sent from your own mailbox. Quotes, invoices, reminders and review requests to your clients will come from this address too, and appear in your Sent folder.",
            "When a client replies, it lands in your inbox like any other email.",
          ],
        }),
        text: `Hi ${first}, this test was sent from your own mailbox. Quotes, invoices, reminders and review requests to your clients will come from this address too.`,
      });
      if (!from) throw new Error("Connect Gmail or Outlook first.");
      out = { ok: true, sentTo: ctx.user.email };
    }
    return new Response(superjson.stringify(out));
  } catch (error) {
    return errorResponse(error);
  }
}
