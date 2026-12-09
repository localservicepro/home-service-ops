import { handleQboWebhook, verifyQboSignature } from "../../helpers/quickbooks";
import { schema } from "./webhook_POST.schema";

// Intuit expects a quick 200 for a correctly signed request; anything else is retried.
export async function handle(request: Request) {
  const raw = await request.text();
  if (!verifyQboSignature(raw, request.headers.get("intuit-signature"))) return new Response("", { status: 401 });
  try {
    await handleQboWebhook(schema.parse(JSON.parse(raw)));
  } catch {
    /* acknowledge anyway; the 15-minute check is the backup */
  }
  return new Response("", { status: 200 });
}
