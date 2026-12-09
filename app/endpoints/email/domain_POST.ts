import superjson from "superjson";
import { checkDomain, domainStatus, removeDomain, setupDomain } from "../../helpers/mailDomain";
import { businessBrand, esc, layout, sendAppEmail } from "../../helpers/mailer";
import { errorResponse, requireMember } from "../../helpers/tenant";
import { schema, type OutputType } from "./domain_POST.schema";

export async function handle(request: Request) {
  try {
    const ctx = await requireMember(request, ["owner", "admin"], { allowExpired: true });
    const input = schema.parse(superjson.parse(await request.text()));
    let out: OutputType;
    if (input.action === "add") out = { status: await setupDomain(ctx.businessId, input.email) };
    else if (input.action === "check") out = { status: await checkDomain(ctx.businessId) };
    else if (input.action === "remove") {
      await removeDomain(ctx.businessId);
      out = { status: await domainStatus(ctx.businessId) };
    } else {
      const status = await domainStatus(ctx.businessId);
      if (!status.sendVerified) throw new Error("Your business email isn't verified yet. Add the DNS records, then check again.");
      const brand = await businessBrand(ctx.businessId);
      const first = ctx.user.displayName.split(" ")[0] || "there";
      await sendAppEmail({
        businessId: ctx.businessId,
        to: ctx.user.email,
        fromName: brand.name,
        subject: `Test from ${brand.name}`,
        html: layout({
          brand,
          heading: "Your emails now come from your business address",
          paragraphs: [
            `Hi ${esc(first)},`,
            `This test came from ${esc(status.fromEmail ?? "")}. Quotes, invoices, reminders and review requests to your clients will come from this address too.`,
            status.replyVerified
              ? "When a client replies, it shows up in the app's Inbox and a copy comes to your business email."
              : "Replies go to your business email for now. Once the reply record checks out, they'll show up in the app's Inbox too.",
          ],
        }),
        text: `Hi ${first}, this test came from ${status.fromEmail}. Your client emails will come from this address too.`,
      });
      out = { status, sentTo: ctx.user.email };
    }
    return new Response(superjson.stringify(out));
  } catch (error) {
    return errorResponse(error);
  }
}
