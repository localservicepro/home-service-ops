import { handleInbound } from "../../helpers/emailInbox";
import { verifyResendWebhook } from "../../helpers/mailDomain";

// Resend's email.received webhook: a client replied to reply.<business domain>.
// Signed (Svix); anything unsigned is refused. Errors return 500 so Resend retries.
export async function handle(request: Request) {
  const raw = await request.text();
  if (!verifyResendWebhook(raw, request.headers)) return new Response("", { status: 401 });
  try {
    const result = await handleInbound(JSON.parse(raw));
    return new Response(JSON.stringify({ ok: true, result }), { status: 200, headers: { "Content-Type": "application/json" } });
  } catch (e) {
    console.error("[email-inbound]", e instanceof Error ? e.message : e);
    return new Response("", { status: 500 });
  }
}
