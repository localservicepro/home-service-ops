import { finishMailAuth } from "../../helpers/mailbox";
import { oauthPopupPage } from "../../helpers/onlinePay";

export async function handle(request: Request) {
  const url = new URL(request.url);
  const fail = (message: string) => oauthPopupPage({ ok: false, name: "Outlook", message, type: "MAIL_ERROR" });
  const error = url.searchParams.get("error");
  if (error) return fail(error === "access_denied" ? "You cancelled the Outlook connection." : url.searchParams.get("error_description") || `Outlook returned: ${error}`);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) return fail("The connection response was incomplete. Please try again.");
  try {
    const { email } = await finishMailAuth("microsoft", code, state);
    return oauthPopupPage({ ok: true, name: "Outlook", message: `Emails to clients now come from ${email}.`, type: "MAIL_CONNECTED" });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Something went wrong.");
  }
}
