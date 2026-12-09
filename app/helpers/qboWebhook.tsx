// Shared parsing for QuickBooks webhooks (no server imports, so it can be tested).

/** Company ids with Invoice/Payment changes, from either webhook format Intuit sends. */
export function realmsFromWebhook(body: unknown): string[] {
  const out = new Set<string>();
  const relevant = (name: unknown) => typeof name === "string" && /invoice|payment/i.test(name);
  const b = body as { eventNotifications?: { realmId?: string; dataChangeEvent?: { entities?: { name?: string }[] } }[] };
  for (const n of b?.eventNotifications ?? []) {
    if (n.realmId && (n.dataChangeEvent?.entities ?? []).some((e) => relevant(e.name))) out.add(String(n.realmId));
  }
  // CloudEvents format: an array of events with the company in intuitaccountid.
  if (Array.isArray(body)) {
    for (const e of body as { type?: string; intuitaccountid?: string }[]) {
      if (e?.intuitaccountid && relevant(e.type)) out.add(String(e.intuitaccountid));
    }
  }
  return [...out];
}
