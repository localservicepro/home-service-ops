import { createHash, randomBytes } from "node:crypto";
import { db } from "./db";
import { API_URL } from "./serverEnv";
import { gcalCredentials, isGcalConfigured } from "./googleCalendar";
import { buildMime, toBase64Url } from "./mailMime";

// Server-only. Customer emails (quotes, invoices, reminders, review requests) sent from the
// business's own mailbox: Gmail / Google Workspace (gmail.send) or Outlook / Microsoft 365
// (Graph Mail.Send). The app can only send; it never reads their mail. If the mailbox can't
// send (access removed, limit reached), the email still goes out the usual way (mailer.tsx).

export type MailProvider = "google" | "microsoft";
export const MAIL_CALLBACK_PATH: Record<MailProvider, string> = { google: "/mail/google_callback", microsoft: "/mail/microsoft_callback" };
const STATE_TTL_MS = 15 * 60 * 1000;

const GOOGLE_SCOPES = ["openid", "email", "profile", "https://www.googleapis.com/auth/gmail.send"];
const MS_SCOPES = ["offline_access", "openid", "email", "profile", "https://graph.microsoft.com/User.Read", "https://graph.microsoft.com/Mail.Send"];
const MS_AUTH = "https://login.microsoftonline.com/common/oauth2/v2.0";

function msCreds() {
  const e = process.env as Record<string, string | undefined>;
  return { id: e.MS_CLIENT_ID?.trim(), secret: e.MS_CLIENT_SECRET?.trim() };
}
export const isMailConfigured = (p: MailProvider) => (p === "google" ? isGcalConfigured() : !!msCreds().id && !!msCreds().secret);

function creds(p: MailProvider) {
  if (p === "google") {
    const c = gcalCredentials();
    return { id: c.clientId, secret: c.clientSecret };
  }
  const c = msCreds();
  if (!c.id || !c.secret) throw new Error("Outlook sending isn't set up for this app yet.");
  return { id: c.id, secret: c.secret };
}
const redirectUri = (p: MailProvider) => `${API_URL}${MAIL_CALLBACK_PATH[p]}`;
const b64url = (buf: Buffer) => buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

// ---------- connect ----------

export async function startMailAuth(provider: MailProvider, businessId: number) {
  const { id } = creds(provider);
  const state = b64url(randomBytes(24));
  const verifier = b64url(randomBytes(48));
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  await db.deleteFrom("mailOauthStates").where("createdAt", "<", new Date(Date.now() - STATE_TTL_MS)).execute();
  await db.insertInto("mailOauthStates").values({ state, businessId, provider, codeVerifier: verifier }).execute();
  const common = { client_id: id, redirect_uri: redirectUri(provider), response_type: "code", state, code_challenge: challenge, code_challenge_method: "S256" };
  if (provider === "google") {
    const q = new URLSearchParams({ ...common, scope: GOOGLE_SCOPES.join(" "), access_type: "offline", prompt: "consent" });
    return { authorizeUrl: `https://accounts.google.com/o/oauth2/v2/auth?${q}` };
  }
  const q = new URLSearchParams({ ...common, scope: MS_SCOPES.join(" "), response_mode: "query", prompt: "select_account" });
  return { authorizeUrl: `${MS_AUTH}/authorize?${q}` };
}

type Tokens = { access_token: string; refresh_token?: string; expires_in: number; scope?: string; error?: string; error_description?: string };

async function tokenCall(provider: MailProvider, body: Record<string, string>): Promise<Tokens> {
  const { id, secret } = creds(provider);
  const url = provider === "google" ? "https://oauth2.googleapis.com/token" : `${MS_AUTH}/token`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ client_id: id, client_secret: secret, ...body, ...(provider === "microsoft" ? { scope: MS_SCOPES.join(" ") } : {}) }),
  });
  const json = (await res.json().catch(() => ({}))) as Tokens;
  if (!res.ok || json.error) {
    const name = provider === "google" ? "Gmail" : "Outlook";
    if (json.error === "invalid_grant") throw new MailAuthError(`${name} access has expired or was removed. Connect it again in Settings → Integrations.`);
    throw new Error(`${name}: ${json.error_description || json.error || `sign-in failed (${res.status})`}`);
  }
  return json;
}

export class MailAuthError extends Error {}

export async function finishMailAuth(provider: MailProvider, code: string, state: string) {
  const row = await db.deleteFrom("mailOauthStates").where("state", "=", state).returningAll().executeTakeFirst();
  if (!row || row.provider !== provider || row.createdAt.getTime() < Date.now() - STATE_TTL_MS)
    throw new Error("This sign-in link has expired. Please try connecting again.");
  const tok = await tokenCall(provider, { grant_type: "authorization_code", code, redirect_uri: redirectUri(provider), code_verifier: row.codeVerifier });
  if (!tok.refresh_token) throw new Error("Offline access wasn't granted. Please try connecting again.");
  if (provider === "google" && !(tok.scope ?? "").includes("gmail.send")) {
    throw new Error("Permission to send email wasn't granted. Please tick “Send email on your behalf” when connecting.");
  }
  let email = "";
  let displayName = "";
  if (provider === "google") {
    const r = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${tok.access_token}` } });
    const j = (await r.json().catch(() => ({}))) as { email?: string; name?: string };
    email = j.email ?? "";
    displayName = j.name ?? "";
  } else {
    const r = await fetch("https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName,displayName", { headers: { Authorization: `Bearer ${tok.access_token}` } });
    const j = (await r.json().catch(() => ({}))) as { mail?: string | null; userPrincipalName?: string; displayName?: string };
    email = j.mail || j.userPrincipalName || "";
    displayName = j.displayName ?? "";
  }
  if (!email.includes("@")) throw new Error("Couldn't read the mailbox's email address. Please try again.");
  const values = {
    provider,
    email,
    displayName,
    accessToken: tok.access_token,
    refreshToken: tok.refresh_token,
    expiresAt: new Date(Date.now() + (tok.expires_in - 60) * 1000),
    connectedAt: new Date(),
    lastError: null,
    failingSince: null,
  };
  await db
    .insertInto("mailConnection")
    .values({ businessId: row.businessId, ...values })
    .onConflict((oc) => oc.column("businessId").doUpdateSet(values))
    .execute();
  return { email };
}

export async function disconnectMail(businessId: number) {
  const c = await db.selectFrom("mailConnection").select(["provider", "refreshToken"]).where("businessId", "=", businessId).executeTakeFirst();
  if (!c) return;
  if (c.provider === "google") {
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(c.refreshToken)}`, { method: "POST" }).catch(() => undefined);
  }
  await db.deleteFrom("mailConnection").where("businessId", "=", businessId).execute();
}

export async function mailStatus(businessId: number) {
  const c = await db
    .selectFrom("mailConnection")
    .select(["provider", "email", "connectedAt", "lastSentAt", "lastError", "failingSince"])
    .where("businessId", "=", businessId)
    .executeTakeFirst();
  return {
    googleConfigured: isMailConfigured("google"),
    microsoftConfigured: isMailConfigured("microsoft"),
    connected: !!c,
    provider: (c?.provider as MailProvider | undefined) ?? null,
    email: c?.email ?? null,
    connectedAt: c?.connectedAt ?? null,
    lastSentAt: c?.lastSentAt ?? null,
    lastError: c?.lastError ?? null,
    failing: !!c?.failingSince,
  };
}

// ---------- sending ----------

async function accessToken(businessId: number) {
  const c = await db.selectFrom("mailConnection").selectAll().where("businessId", "=", businessId).executeTakeFirst();
  if (!c) return null;
  if (c.expiresAt.getTime() > Date.now() + 30_000) return { c, token: c.accessToken };
  const provider = c.provider as MailProvider;
  const tok = await tokenCall(provider, { grant_type: "refresh_token", refresh_token: c.refreshToken });
  await db
    .updateTable("mailConnection")
    .set({ accessToken: tok.access_token, refreshToken: tok.refresh_token ?? c.refreshToken, expiresAt: new Date(Date.now() + (tok.expires_in - 60) * 1000) })
    .where("businessId", "=", businessId)
    .execute();
  return { c, token: tok.access_token };
}

export type OwnMail = { fromName: string; to: string; cc?: string[]; replyTo?: string; subject: string; html: string; text: string };

/**
 * Sends from the business's connected mailbox. Returns the address it was sent from, or null
 * when no mailbox is connected. Throws if the mailbox is connected but couldn't send (the
 * caller then sends it the usual way); the problem is shown on the Settings card.
 */
export async function sendFromMailbox(businessId: number, m: OwnMail): Promise<string | null> {
  let got: Awaited<ReturnType<typeof accessToken>>;
  try {
    got = await accessToken(businessId);
  } catch (e) {
    await markFailed(businessId, e);
    throw e;
  }
  if (!got) return null;
  const { c, token } = got;
  try {
    if (c.provider === "google") {
      const raw = toBase64Url(buildMime({ ...m, fromEmail: c.email }));
      const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ raw }),
      });
      if (!res.ok) throw await apiError("Gmail", res);
    } else {
      const addr = (a: string) => ({ emailAddress: { address: a } });
      const res = await fetch("https://graph.microsoft.com/v1.0/me/sendMail", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          message: {
            subject: m.subject,
            body: { contentType: "HTML", content: m.html },
            toRecipients: [addr(m.to)],
            ...(m.cc?.length ? { ccRecipients: m.cc.map(addr) } : {}),
            ...(m.replyTo && m.replyTo.toLowerCase() !== c.email.toLowerCase() ? { replyTo: [addr(m.replyTo)] } : {}),
          },
          saveToSentItems: true,
        }),
      });
      if (!res.ok) throw await apiError("Outlook", res);
    }
  } catch (e) {
    await markFailed(businessId, e);
    throw e;
  }
  await db.updateTable("mailConnection").set({ lastSentAt: new Date(), lastError: null, failingSince: null }).where("businessId", "=", businessId).execute();
  return c.email;
}

async function apiError(name: string, res: Response) {
  const j = (await res.json().catch(() => ({}))) as { error?: { message?: string } | string; error_description?: string };
  const msg = typeof j.error === "string" ? j.error_description || j.error : j.error?.message;
  if (res.status === 401 || res.status === 403) return new MailAuthError(`${name} access was removed or isn't allowed to send. Connect it again in Settings → Integrations.`);
  if (res.status === 429) return new Error(`${name} sending limit reached for now. Emails go out the usual way until it resets.`);
  return new Error(`${name}: ${msg || `couldn't send (${res.status})`}`);
}

async function markFailed(businessId: number, e: unknown) {
  const msg = (e instanceof Error ? e.message : String(e)).slice(0, 300);
  await db
    .updateTable("mailConnection")
    .set((eb) => ({ lastError: msg, failingSince: eb.fn.coalesce("failingSince", eb.val(new Date())) }))
    .where("businessId", "=", businessId)
    .execute()
    .catch(() => undefined);
}
