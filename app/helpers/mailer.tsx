import { db } from "./db";
import { APP_URL, env } from "./serverEnv";
import { DEFAULT_BRAND_COLOR, normalizeDocBrand, textOn } from "./docBrand";

// Server-only. Branded transactional email via Resend. Sends from hello@EMAIL_DOMAIN with the
// business's name as the sender and replies going to the business's own inbox.
// The domain must be verified in Resend (SPF + DKIM) before mail reaches real inboxes.

export const SEND_DOMAIN = env("EMAIL_DOMAIN") ?? "home.localservicepro.com.au";

// Customer-facing links always use the configured app URL, never the request's origin,
// so a preview build or localhost can't leak into a customer email.
export const PUBLIC_APP_URL = APP_URL;
export function linkBase(_origin?: string) {
  return APP_URL;
}

export const esc = (s: string) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function isValidOrigin(o: string) {
  return /^https:\/\/[^/]+$/.test(o) || /^http:\/\/localhost(:\d+)?$/.test(o);
}

export type Brand = {
  name: string;
  email: string;
  phone: string;
  /** From Branding & documents: shown in the header of customer emails. */
  logoUrl: string | null;
  color: string;
  /** Copied on quote and invoice emails. */
  cc: string[];
};

export async function businessBrand(businessId: number): Promise<Brand> {
  const [b, s, owner] = await Promise.all([
    db.selectFrom("businesses").select("name").where("id", "=", businessId).executeTakeFirstOrThrow(),
    db.selectFrom("settings").select(["business", "docs"]).where("businessId", "=", businessId).executeTakeFirst(),
    db
      .selectFrom("memberships")
      .innerJoin("users", "users.id", "memberships.userId")
      .select("users.email")
      .where("memberships.businessId", "=", businessId)
      .where("memberships.role", "=", "owner")
      .executeTakeFirst(),
  ]);
  const info = (s?.business ?? {}) as { name?: string; email?: string; phone?: string };
  const docs = normalizeDocBrand(s?.docs);
  return {
    name: info.name || b.name,
    email: info.email || owner?.email || "",
    phone: info.phone || "",
    logoUrl: docs.logoUrl,
    color: docs.color,
    cc: docs.cc,
  };
}

/**
 * Simple, mobile-friendly email body with an optional call-to-action button.
 * `brand` as a plain name is the app's own look (account emails). Pass the business's
 * Brand for customer emails: their logo, name and colour.
 */
export function layout(opts: {
  brand: string | Pick<Brand, "name" | "logoUrl" | "color">;
  heading: string;
  paragraphs: string[];
  cta?: { label: string; url: string };
  footer?: string;
}) {
  const custom = typeof opts.brand === "object";
  const name = typeof opts.brand === "string" ? opts.brand : opts.brand.name;
  const color = custom ? (opts.brand as Brand).color || DEFAULT_BRAND_COLOR : DEFAULT_BRAND_COLOR;
  const logo = custom ? (opts.brand as Brand).logoUrl : null;
  const ps = opts.paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#33475e">${p}</p>`).join("");
  const btnBg = custom ? `background:${color}` : `background:#0C6FD0;background-image:linear-gradient(135deg,#0C6FD0,#35C6F4)`;
  const cta = opts.cta
    ? `<p style="margin:22px 0"><a href="${esc(opts.cta.url)}" style="display:inline-block;${btnBg};color:${custom ? textOn(color) : "#fff"};text-decoration:none;font-weight:700;font-size:15px;padding:13px 22px;border-radius:12px">${esc(opts.cta.label)}</a></p>` +
      `<p style="margin:0 0 14px;font-size:12px;color:#7a8ba0">Or open this link: <a href="${esc(opts.cta.url)}" style="color:${custom ? color : "#0C6FD0"};word-break:break-all">${esc(opts.cta.url)}</a></p>`
    : "";
  const header = custom
    ? `<tr><td style="border-top:5px solid ${color};padding:20px 24px 14px;border-bottom:1px solid #eef3f9">` +
      (logo ? `<img src="${esc(logo)}" alt="${esc(name)}" height="56" style="display:block;height:56px;max-width:220px;width:auto;border:0;margin:0 0 8px">` : "") +
      `<div style="font-weight:800;font-size:17px;color:#08172B">${esc(name)}</div></td></tr>`
    : `<tr><td style="background:#08172B;padding:18px 24px;color:#fff;font-weight:800;font-size:17px">${esc(name)}</td></tr>`;
  return [
    `<!doctype html><html><body style="margin:0;background:#F4F8FC;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F8FC;padding:24px 12px"><tr><td align="center">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:18px;overflow:hidden;border:1px solid #DCE6F2">`,
    header,
    `<tr><td style="padding:26px 24px 10px">${opts.heading ? `<h1 style="margin:0 0 16px;font-size:21px;color:#08172B">${esc(opts.heading)}</h1>` : ""}${ps}${cta}</td></tr>`,
    `<tr><td style="padding:14px 24px 22px;font-size:12px;color:#8fa3bc;border-top:1px solid #eef3f9">${opts.footer ? `${opts.footer}<br>` : ""}Sent with Home Service Ops by Local Service Pro</td></tr>`,
    `</table></td></tr></table></body></html>`,
  ].join("\n");
}

export class EmailNotConfiguredError extends Error {
  constructor() {
    super("Email isn't set up yet. Add RESEND_API_KEY to the Supabase Edge Function secrets.");
    this.name = "EmailNotConfiguredError";
  }
}

export async function sendAppEmail(opts: {
  to: string;
  subject: string;
  html: string;
  text: string;
  fromName: string;
  replyTo?: string;
  cc?: string[];
  /** Customer emails: send from this business's own Gmail / Outlook or verified address. */
  businessId?: number;
  /** Customer emails: logs the email so the client's reply lands in the app's Inbox. */
  thread?: { kind: string; clientId?: number | null; jobId?: number | null; quoteId?: number | null; name?: string | null };
}) {
  // The business's own address (verified domain), and a reply address that comes back into the app.
  let identity: Awaited<ReturnType<typeof import("./mailDomain").sendingIdentity>> = null;
  let replyToken: string | null = null;
  if (opts.businessId) {
    try {
      const md = await import("./mailDomain");
      identity = await md.sendingIdentity(opts.businessId);
      if (identity?.replyDomain && opts.thread) {
        replyToken = md.newReplyToken();
        opts = { ...opts, replyTo: `r-${replyToken}@${identity.replyDomain}` };
      } else if (identity?.fromEmail && !opts.replyTo) {
        opts = { ...opts, replyTo: identity.fromEmail };
      }
    } catch (e) {
      console.error("[mail-domain]", e instanceof Error ? e.message : e);
    }
  }
  const id = await deliver(opts, identity?.fromEmail ?? null);
  if (opts.businessId && opts.thread) {
    await db
      .insertInto("emailMessages")
      .values({
        businessId: opts.businessId,
        clientId: opts.thread.clientId ?? null,
        jobId: opts.thread.jobId ?? null,
        quoteId: opts.thread.quoteId ?? null,
        direction: "out",
        kind: opts.thread.kind,
        counterpart: opts.to.toLowerCase(),
        counterpartName: (opts.thread.name ?? "").slice(0, 120),
        subject: opts.subject.slice(0, 300),
        bodyText: opts.text.slice(0, 20_000),
        replyToken,
      })
      .execute()
      .catch((e) => console.error("[email-log]", e instanceof Error ? e.message : e));
  }
  return id;
}

async function deliver(
  opts: { to: string; subject: string; html: string; text: string; fromName: string; replyTo?: string; cc?: string[]; businessId?: number },
  fromEmail: string | null,
) {
  if (opts.businessId) {
    try {
      const { sendFromMailbox } = await import("./mailbox");
      const from = await sendFromMailbox(opts.businessId, {
        fromName: opts.fromName.replace(/[<>"]/g, "").slice(0, 60),
        to: opts.to,
        cc: opts.cc?.filter((c) => c.toLowerCase() !== opts.to.toLowerCase()).slice(0, 5),
        replyTo: opts.replyTo,
        subject: opts.subject,
        html: opts.html,
        text: opts.text,
      });
      if (from) return `mailbox:${from}`;
    } catch (e) {
      // The mailbox couldn't send: the email still goes out the usual way (the card shows why).
      console.error("[mailbox] fell back to Resend:", e instanceof Error ? e.message : e);
    }
  }
  const cc = (opts.cc ?? []).filter((c) => c.toLowerCase() !== opts.to.toLowerCase()).slice(0, 5);
  const fromName = opts.fromName.replace(/[<>"]/g, "").slice(0, 60) || "Home Service Ops";
  const message = {
    from: `${fromName} <${fromEmail ?? `hello@${SEND_DOMAIN}`}>`,
    to: [opts.to],
    ...(cc.length ? { cc } : {}),
    subject: opts.subject,
    html: opts.html,
    text: opts.text,
    ...(opts.replyTo ? { reply_to: opts.replyTo } : {}),
  };
  const key = env("RESEND_API_KEY");
  if (!key) {
    if (env("EMAIL_DEV_LOG")) {
      console.log("[email]", JSON.stringify({ ...message, html: undefined }));
      return `dev-${Date.now()}`;
    }
    throw new EmailNotConfiguredError();
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(message),
  });
  const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!res.ok || !body.id) throw new Error(`Email couldn't be sent: ${body.message ?? res.statusText}`);
  return body.id;
}
