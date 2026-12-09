import { finishQboAuth } from "../../helpers/quickbooks";
import { oauthPopupPage } from "../../helpers/onlinePay";

export async function handle(request: Request) {
  const url = new URL(request.url);
  const fail = (message: string) => oauthPopupPage({ ok: false, name: "QuickBooks", message, type: "QBO_ERROR" });
  const error = url.searchParams.get("error");
  if (error) return fail(error === "access_denied" ? "You cancelled the QuickBooks connection." : url.searchParams.get("error_description") || `QuickBooks returned: ${error}`);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const realmId = url.searchParams.get("realmId");
  if (!code || !state || !realmId) return fail("The connection response was incomplete. Please try again.");
  try {
    const { name } = await finishQboAuth(code, state, realmId);
    return oauthPopupPage({ ok: true, name: "QuickBooks", message: `Linked to ${name}.`, type: "QBO_CONNECTED" });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Something went wrong.");
  }
}
