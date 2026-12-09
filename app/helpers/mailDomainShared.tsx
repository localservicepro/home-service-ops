// Shared (app and server) bits for a business's own email address on its own domain.
// No server imports, so it can be tested.

export type DnsRecord = {
  /** "send": lets the app send as the business. "reply": brings client replies into the app. */
  purpose: "send" | "reply";
  type: string;
  /** Host relative to the business's domain, as most DNS editors want it ("@" = the domain itself). */
  host: string;
  /** The full name, for DNS editors that want it. */
  fqdn: string;
  value: string;
  priority?: number | null;
  status: string;
};

/** Free and ISP mailboxes: the business doesn't own these domains, so they can't add DNS records. */
const NOT_OWNED = [
  "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com", "msn.com", "outlook.com.au", "hotmail.com.au", "live.com.au",
  "yahoo.com", "yahoo.com.au", "ymail.com", "icloud.com", "me.com", "mac.com", "aol.com", "proton.me", "protonmail.com", "gmx.com",
  "bigpond.com", "bigpond.net.au", "optusnet.com.au", "iinet.net.au", "tpg.com.au", "internode.on.net", "westnet.com.au", "dodo.com.au",
];

export type AddressCheck = { ok: true; email: string; domain: string } | { ok: false; error: string };

/** appDomain: the app's own sending domain (EMAIL_DOMAIN), which no business can take over. */
export function checkBusinessAddress(raw: string, appDomain = "home.localservicepro.com.au"): AddressCheck {
  const email = raw.trim().toLowerCase();
  const m = /^([a-z0-9._%+-]+)@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/.exec(email);
  if (!m) return { ok: false, error: "Enter a full email address, like office@yourbusiness.com.au." };
  const domain = m[2];
  if (NOT_OWNED.includes(domain)) {
    return { ok: false, error: `You can't add records for ${domain}. Use an address on your own domain, or connect Gmail or Outlook instead.` };
  }
  if (domain === appDomain || domain.endsWith(`.${appDomain}`)) return { ok: false, error: `${domain} is the app's own sending address. Use your business's domain.` };
  if (domain.startsWith("reply.")) return { ok: false, error: "Use the address you send from, not a reply address." };
  return { ok: true, email, domain };
}

/** Resend gives names relative to the zone it verifies; turn them into host + full name for the business's domain. */
export function toDnsRecord(purpose: DnsRecord["purpose"], zone: string, domain: string, r: { type: string; name?: string; value: string; priority?: number | null; status?: string }): DnsRecord {
  const name = (r.name ?? "").trim().replace(/\.$/, "");
  const fqdn = !name || name === "@" ? zone : name.endsWith(zone) ? name : `${name}.${zone}`;
  const host = fqdn === domain ? "@" : fqdn.endsWith(`.${domain}`) ? fqdn.slice(0, -(domain.length + 1)) : fqdn;
  return { purpose, type: r.type, host, fqdn, value: r.value, priority: r.priority ?? null, status: r.status ?? "not_started" };
}

/**
 * The client's own words from an email reply: drops quoted lines ("> …") and everything from
 * the usual "On … wrote:" / "From: …" / "-----Original Message-----" markers down.
 */
export function replyText(text: string): string {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const next = lines[i + 1] ?? "";
    if (/^\s*-{2,}\s*original message\s*-{2,}/i.test(l)) break;
    if (/^\s*on .{3,200}wrote:\s*$/i.test(l) || (/^\s*on .{3,200}$/i.test(l) && /wrote:\s*$/i.test(next))) break;
    if (/^\s*from:\s.+/i.test(l) && /^\s*(sent|date):\s/i.test(next)) break;
    if (/^\s*>/.test(l)) continue;
    out.push(l);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** "Jo Smith <jo@x.com>" → { name: "Jo Smith", email: "jo@x.com" }. */
export function parseAddress(raw: string): { name: string; email: string } {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(raw);
  if (m) return { name: m[1].trim(), email: m[2].trim().toLowerCase() };
  return { name: "", email: raw.trim().toLowerCase() };
}

/** The reply token from one of the app's reply addresses: r-<token>@reply.<domain>. */
export function replyTarget(addresses: string[]): { token: string | null; domain: string } | null {
  for (const a of addresses) {
    const { email } = parseAddress(a);
    const m = /^(?:r-([a-z0-9]{6,32})|[^@]+)@reply\.([a-z0-9.-]+)$/.exec(email);
    if (m) return { token: m[1] ?? null, domain: m[2] };
  }
  return null;
}

/** Plain text from an HTML email, for when a client's mail app sends no text part. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(style|script|head)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h[1-6]|blockquote)>/gi, "\n")
    .replace(/<blockquote[\s\S]*$/i, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
