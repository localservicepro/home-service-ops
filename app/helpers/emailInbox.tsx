import { sql } from "kysely";
import { db } from "./db";
import { businessBrand, esc, layout, linkBase, sendAppEmail } from "./mailer";
import { fetchReceived, sendingIdentity } from "./mailDomain";
import { htmlToText, parseAddress, replyTarget, replyText } from "./mailDomainShared";
import { pushOffice } from "./push";

// Server-only. Client email replies that come back to reply.<domain>: stored for the app's
// Inbox (Email tab), with a copy forwarded to the business's own address.

export type EmailThread = {
  email: string;
  name: string | null;
  clientId: number | null;
  subject: string;
  lastText: string;
  lastAt: Date;
  lastDirection: "in" | "out";
  unread: number;
};

export type EmailMessage = {
  id: number;
  direction: "in" | "out";
  kind: string;
  subject: string;
  body: string;
  at: Date;
  jobId: number | null;
  quoteId: number | null;
};

type ReceivedEvent = { type?: string; data?: { email_id?: string; from?: string; to?: string[]; cc?: string[]; subject?: string } };

/** Handles Resend's email.received webhook. Returns what happened, for the logs. */
export async function handleInbound(evt: ReceivedEvent) {
  if (evt.type !== "email.received" || !evt.data?.email_id) return "ignored";
  const target = replyTarget([...(evt.data.to ?? []), ...(evt.data.cc ?? [])]);
  if (!target) return "not ours";
  const dom = await db
    .selectFrom("mailDomain")
    .select(["businessId", "fromEmail"])
    .where((eb) => eb(eb.fn("lower", ["domain"]), "=", target.domain))
    .executeTakeFirst();
  if (!dom) return "unknown domain";
  const businessId = dom.businessId;

  const dupe = await db.selectFrom("emailMessages").select("id").where("resendId", "=", evt.data.email_id).executeTakeFirst();
  if (dupe) return "duplicate";

  const full = await fetchReceived(evt.data.email_id);
  const from = parseAddress(full.from || evt.data.from || "");
  if (!from.email.includes("@")) return "no sender";
  const raw = (full.text && full.text.trim()) || htmlToText(full.html ?? "");
  const body = (replyText(raw) || raw).slice(0, 20_000);
  const subject = (full.subject ?? evt.data.subject ?? "").slice(0, 300);

  // The email it answers (from the reply token), else the client with this address.
  const sent = target.token
    ? await db
        .selectFrom("emailMessages")
        .select(["clientId", "jobId", "quoteId", "kind", "counterpartName"])
        .where("replyToken", "=", target.token)
        .where("businessId", "=", businessId)
        .executeTakeFirst()
    : undefined;
  const client = sent?.clientId
    ? await db.selectFrom("clients").select(["id", "name"]).where("id", "=", sent.clientId).executeTakeFirst()
    : await db
        .selectFrom("clients")
        .select(["id", "name"])
        .where("businessId", "=", businessId)
        .where((eb) => eb(eb.fn("lower", ["email"]), "=", from.email))
        .orderBy("id", "desc")
        .executeTakeFirst();
  const name = client?.name || from.name || sent?.counterpartName || "";

  const row = await db
    .insertInto("emailMessages")
    .values({
      businessId,
      clientId: client?.id ?? null,
      jobId: sent?.jobId ?? null,
      quoteId: sent?.quoteId ?? null,
      direction: "in",
      kind: sent?.kind ?? "reply",
      counterpart: from.email,
      counterpartName: name.slice(0, 120),
      subject,
      bodyText: body,
      resendId: evt.data.email_id,
    })
    .onConflict((oc) => oc.column("resendId").doNothing())
    .returning("id")
    .executeTakeFirst();
  if (!row) return "duplicate";

  const who = name || from.email;
  const inboxUrl = `${linkBase()}/inbox?c=${encodeURIComponent(client ? `client:${client.id}` : from.email)}`;
  // A copy to the business's own address, so nothing is missed if they never open the app.
  try {
    const brand = await businessBrand(businessId);
    await sendAppEmail({
      to: dom.fromEmail,
      fromName: `${who} via ${brand.name}`.slice(0, 60),
      replyTo: from.email,
      subject: subject || `Email from ${who}`,
      html: layout({
        brand,
        heading: `${who} replied`,
        paragraphs: [
          `<span style="color:#64748b">${esc(from.email)}</span>`,
          esc(body || "(No message text)").replace(/\n/g, "<br>"),
        ],
        cta: { label: "Open in Inbox", url: inboxUrl },
        footer: "Reply to this email to answer them directly, or from the Inbox in the app.",
      }),
      text: `${who} (${from.email}) replied:\n\n${body}\n\nOpen in Inbox: ${inboxUrl}`,
    });
  } catch (e) {
    console.error("[email-inbound] forward failed:", e instanceof Error ? e.message : e);
  }
  await pushOffice(businessId, sent?.kind === "quote" ? "quotes" : "jobs", {
    title: `Email from ${who}`,
    body: (body || subject).slice(0, 140),
    url: `/inbox?c=${encodeURIComponent(client ? `client:${client.id}` : from.email)}`,
  });
  return "stored";
}

export async function listEmailThreads(businessId: number): Promise<EmailThread[]> {
  const rows = await sql<{
    counterpart: string;
    counterpart_name: string;
    client_id: number | null;
    subject: string;
    body_text: string;
    created_at: Date;
    direction: string;
    unread: string;
  }>`
    select distinct on (m.counterpart) m.counterpart, m.counterpart_name, m.subject, m.body_text, m.created_at, m.direction,
      (select max(x.client_id) from hso.email_messages x where x.business_id = m.business_id and x.counterpart = m.counterpart) as client_id,
      (select count(*) from hso.email_messages u where u.business_id = m.business_id and u.counterpart = m.counterpart and u.direction = 'in' and u.read_at is null) as unread
    from hso.email_messages m
    where m.business_id = ${businessId}
      and exists (select 1 from hso.email_messages i where i.business_id = m.business_id and i.counterpart = m.counterpart and i.direction = 'in')
    order by m.counterpart, m.created_at desc
  `.execute(db);
  const ids = [...new Set(rows.rows.map((r) => r.client_id).filter((x): x is number => !!x))];
  const names = ids.length ? await db.selectFrom("clients").select(["id", "name"]).where("id", "in", ids).execute() : [];
  const nameOf = new Map(names.map((c) => [c.id, c.name]));
  return rows.rows
    .map((r) => ({
      email: r.counterpart,
      name: (r.client_id && nameOf.get(r.client_id)) || r.counterpart_name || null,
      clientId: r.client_id,
      subject: r.subject,
      lastText: r.body_text.replace(/\s+/g, " ").slice(0, 160),
      lastAt: new Date(r.created_at),
      lastDirection: (r.direction === "out" ? "out" : "in") as "in" | "out",
      unread: Number(r.unread) || 0,
    }))
    .sort((a, b) => b.lastAt.getTime() - a.lastAt.getTime())
    .slice(0, 200);
}

export async function emailThread(businessId: number, email: string) {
  const e = email.trim().toLowerCase();
  const rows = await db
    .selectFrom("emailMessages")
    .select(["id", "direction", "kind", "subject", "bodyText", "createdAt", "jobId", "quoteId", "clientId", "counterpartName"])
    .where("businessId", "=", businessId)
    .where("counterpart", "=", e)
    .orderBy("createdAt", "desc")
    .limit(100)
    .execute();
  const clientId = rows.find((r) => r.clientId)?.clientId ?? null;
  const client = clientId ? await db.selectFrom("clients").select(["id", "name"]).where("id", "=", clientId).executeTakeFirst() : undefined;
  return {
    email: e,
    name: client?.name ?? rows.find((r) => r.counterpartName)?.counterpartName ?? null,
    clientId: client?.id ?? null,
    messages: rows.reverse().map(
      (r): EmailMessage => ({
        id: r.id,
        direction: r.direction === "out" ? "out" : "in",
        kind: r.kind,
        subject: r.subject,
        body: r.bodyText,
        at: r.createdAt,
        jobId: r.jobId,
        quoteId: r.quoteId,
      }),
    ),
  };
}

export async function markEmailRead(businessId: number, email: string) {
  await db
    .updateTable("emailMessages")
    .set({ readAt: new Date() })
    .where("businessId", "=", businessId)
    .where("counterpart", "=", email.trim().toLowerCase())
    .where("direction", "=", "in")
    .where("readAt", "is", null)
    .execute();
}

export async function unreadEmailCount(businessId: number) {
  const r = await db
    .selectFrom("emailMessages")
    .select((eb) => eb.fn.countAll<string>().as("n"))
    .where("businessId", "=", businessId)
    .where("direction", "=", "in")
    .where("readAt", "is", null)
    .executeTakeFirst();
  return Number(r?.n ?? 0);
}

/** Replies from the Inbox: sent from the business's verified address, threaded so the answer comes back. */
export async function replyByEmail(businessId: number, email: string, message: string) {
  const id = await sendingIdentity(businessId);
  if (!id?.fromEmail) throw new Error("Verify your business email in Settings → Integrations to reply by email.");
  const t = await emailThread(businessId, email);
  const lastIn = [...t.messages].reverse().find((m) => m.direction === "in");
  const lastAny = t.messages[t.messages.length - 1];
  const base = (lastIn?.subject || lastAny?.subject || "").replace(/^(re:\s*)+/i, "");
  const brand = await businessBrand(businessId);
  await sendAppEmail({
    businessId,
    thread: { kind: "reply", clientId: t.clientId, jobId: lastIn?.jobId ?? null, quoteId: lastIn?.quoteId ?? null, name: t.name },
    to: t.email,
    fromName: brand.name,
    subject: base ? `Re: ${base}` : `Message from ${brand.name}`,
    html: layout({ brand, heading: "", paragraphs: [esc(message).replace(/\n/g, "<br>")] }),
    text: message,
  });
  await markEmailRead(businessId, t.email);
}
