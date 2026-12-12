import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Mail, MessageSquare, Phone, Plug, Search, Send, UserRound } from "lucide-react";
import { getInboxThread } from "../endpoints/inbox/thread_GET.schema";
import { getInboxContact } from "../endpoints/inbox/contact_GET.schema";
import { postInboxRead } from "../endpoints/inbox/read_POST.schema";
import { postInboxReply } from "../endpoints/inbox/reply_POST.schema";
import { getEmailThread } from "../endpoints/email/thread_GET.schema";
import { postEmailRead } from "../endpoints/email/read_POST.schema";
import { postEmailReply } from "../endpoints/email/reply_POST.schema";
import { EMAIL_INBOX_KEY, INBOX_KEY, fmtPhone, useEmailThreads, useInboxThreads } from "../helpers/useInbox";
import { defaultChannel, findContact, mergeThreads, type Channel, type Contact } from "../helpers/inboxMerge";
import { useMe } from "../helpers/useMe";
import { PageHeader } from "../components/PageHeader";
import { Initials } from "../components/Initials";
import { Input } from "../components/Input";
import { Button } from "../components/Button";
import { Skeleton } from "../components/Skeleton";
import styles from "./inbox.module.css";

const when = (t: number) => {
  if (!t) return "";
  const d = new Date(t);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" });
  const days = (today.getTime() - t) / 86_400_000;
  if (days < 6) return d.toLocaleDateString("en-AU", { weekday: "short" });
  return d.toLocaleDateString("en-AU", { day: "numeric", month: "short" });
};
const stamp = (t: number) =>
  t ? new Date(t).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";
const contactLabel = (c: { name: string | null; phone: string | null; email: string | null }) => c.name || (c.phone ? fmtPhone(c.phone) : c.email) || "Unknown";
const CH: Record<Channel, { label: string; Icon: typeof Mail }> = { sms: { label: "SMS", Icon: MessageSquare }, email: { label: "Email", Icon: Mail } };

function ChannelTag({ ch, className }: { ch: Channel; className?: string }) {
  const { label, Icon } = CH[ch];
  return (
    <span className={`${styles.chan} ${ch === "email" ? styles.chanEmail : styles.chanSms} ${className ?? ""}`} title={label}>
      <Icon size={11} /> {label}
    </span>
  );
}

/** A contact from a link that isn't in the list yet (a client's number from their page, say). */
function stubFor(ref: string): Contact {
  const clientId = /^client:(\d+)$/.exec(ref)?.[1];
  return {
    key: ref,
    clientId: clientId ? Number(clientId) : null,
    name: null,
    phone: ref.startsWith("+") ? ref : null,
    email: ref.includes("@") ? ref.toLowerCase() : null,
    channels: [],
    lastText: "",
    lastAt: 0,
    lastDirection: "out",
    lastChannel: ref.includes("@") ? "email" : "sms",
    unread: 0,
    lastInChannel: null,
  };
}

// Team inbox: one conversation per client, texts and emails together, newest first.
export default function InboxPage() {
  const [params, setParams] = useSearchParams();
  const ref = params.get("c") ?? params.get("e");
  const texts = useInboxThreads({ poll: 20_000 });
  const emails = useEmailThreads({ poll: 20_000 });
  const { data: me } = useMe();
  const [q, setQ] = useState("");

  const all = useMemo(() => mergeThreads(texts.data?.threads ?? [], emails.data?.threads ?? []), [texts.data, emails.data]);
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return all.filter((c) => !needle || `${c.name ?? ""} ${c.phone ?? ""} ${c.phone ? fmtPhone(c.phone) : ""} ${c.email ?? ""} ${c.lastText}`.toLowerCase().includes(needle));
  }, [all, q]);
  const current = findContact(all, ref) ?? (ref ? stubFor(ref) : null);
  const open = (key: string | null) => setParams(key ? { c: key } : {}, { replace: !!ref });

  const smsReady = !!texts.data?.ready;
  const smsCanSend = !!texts.data?.canSend;
  const emailReady = !!emails.data?.canReply;
  const loading = (texts.isLoading || emails.isLoading) && !all.length;
  const nothingSetUp = !!texts.data && !!emails.data && !smsCanSend && !emails.data.ready && !all.length;
  const office = me?.role === "owner" || me?.role === "admin";

  return (
    <div className={`${styles.page} ${current ? styles.hasThread : ""}`}>
      <Helmet>
        <title>Inbox · Home Service Ops</title>
      </Helmet>
      <div className={styles.listHead}>
        <PageHeader title="Inbox" subtitle="Texts and emails from your clients, together" />
      </div>

      {nothingSetUp ? (
        <div className={styles.setup}>
          <span className={styles.setupIcon}>
            <MessageSquare size={22} />
          </span>
          <b>See and reply to client texts and emails here</b>
          <p>Switch on texting, and add your business email for email replies. Each client's messages show in one conversation.</p>
          {office && (
            <Link to="/settings/integrations#messaging" className={styles.setupBtn}>
              <Plug size={15} /> Set up messaging
            </Link>
          )}
        </div>
      ) : (
        <div className={styles.split}>
          <aside className={styles.list} aria-label="Conversations">
            <div className={styles.search}>
              <Search size={15} />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, number, email or message" aria-label="Search conversations" />
            </div>
            {loading ? (
              [0, 1, 2, 3].map((i) => <Skeleton key={i} className={styles.skelRow} />)
            ) : !list.length ? (
              <p className={styles.empty}>{q ? "No conversations match." : "No messages yet. Replies to your quotes, invoices and reminders show up here."}</p>
            ) : (
              list.map((c) => <Row key={c.key} c={c} active={c.key === current?.key} onOpen={() => open(c.key)} />)
            )}
            {(texts.error || emails.error) && <p className={styles.empty}>Some messages couldn't load. They'll retry shortly.</p>}
          </aside>
          <section className={styles.thread} aria-label="Conversation">
            {current ? (
              <Conversation key={current.key} contact={current} smsReady={smsReady} smsCanSend={smsCanSend} emailReady={emailReady} onBack={() => open(null)} />
            ) : (
              <div className={styles.pick}>
                <MessageSquare size={28} />
                <p>Choose a conversation</p>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function Row({ c, active, onOpen }: { c: Contact; active: boolean; onOpen: () => void }) {
  return (
    <button type="button" className={`${styles.row} ${active ? styles.rowActive : ""} ${c.unread ? styles.rowUnread : ""}`} onClick={onOpen}>
      <Initials name={c.name || "#"} size={40} />
      <span className={styles.rowText}>
        <span className={styles.rowTop}>
          <b>{contactLabel(c)}</b>
          <small>{when(c.lastAt)}</small>
        </span>
        <span className={styles.rowBottom}>
          <ChannelTag ch={c.lastChannel} />
          <span className={styles.preview}>
            {c.lastDirection === "out" ? "You: " : ""}
            {c.lastText}
          </span>
          {c.unread > 0 && <span className={styles.count}>{c.unread}</span>}
        </span>
      </span>
    </button>
  );
}

type Msg = {
  id: string;
  channel: Channel;
  direction: "in" | "out";
  text: string;
  subject?: string;
  media: { url: string; type: string }[];
  status: string;
  at: number;
  jobId?: number | null;
  quoteId?: number | null;
};

function Conversation({ contact, smsReady, smsCanSend, emailReady, onBack }: { contact: Contact; smsReady: boolean; smsCanSend: boolean; emailReady: boolean; onBack: () => void }) {
  const qc = useQueryClient();
  const info = useQuery({
    queryKey: ["inbox", "contact", contact.key],
    queryFn: () => getInboxContact({ clientId: contact.clientId ?? undefined, phone: contact.phone ?? undefined, email: contact.email ?? undefined }),
    staleTime: 60_000,
  });
  const phone = contact.phone ?? info.data?.phone ?? null;
  const email = contact.email ?? info.data?.email ?? null;
  const smsKey = ["inbox", "thread", phone];
  const mailKey = ["email", "thread", email];
  const sms = useQuery({ queryKey: smsKey, queryFn: () => getInboxThread({ phone: phone! }), enabled: !!phone && (smsReady || smsCanSend), refetchInterval: 15_000 });
  const mail = useQuery({ queryKey: mailKey, queryFn: () => getEmailThread({ email: email! }), enabled: !!email, refetchInterval: 20_000 });

  const can: Record<Channel, boolean> = { sms: !!phone && smsCanSend, email: !!email && emailReady };
  const [channel, setChannel] = useState<Channel | null>(null);
  const picked = channel && can[channel] ? channel : defaultChannel(contact, can);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const end = useRef<HTMLDivElement | null>(null);

  const messages = useMemo(() => {
    const out: Msg[] = [];
    for (const m of sms.data?.messages ?? [])
      out.push({ id: `s-${m.id}`, channel: "sms", direction: m.direction, text: m.text, media: m.media, status: m.status, at: m.at ? Date.parse(m.at) : 0 });
    for (const m of mail.data?.messages ?? [])
      out.push({ id: `e-${m.id}`, channel: "email", direction: m.direction, text: m.body, subject: m.subject, media: [], status: "sent", at: new Date(m.at).getTime(), jobId: m.jobId, quoteId: m.quoteId });
    return out.sort((a, b) => a.at - b.at);
  }, [sms.data, mail.data]);

  // Opening (and every new message while open) marks it read for the team.
  const lastSmsIn = sms.data?.messages.filter((m) => m.direction === "in").at(-1)?.id;
  const lastMailIn = mail.data?.messages.filter((m) => m.direction === "in").at(-1)?.id;
  useEffect(() => {
    if (phone && smsReady) postInboxRead({ phone }).then(() => qc.invalidateQueries({ queryKey: INBOX_KEY })).catch(() => {});
  }, [phone, smsReady, lastSmsIn, qc]);
  useEffect(() => {
    if (email) postEmailRead({ email }).then(() => qc.invalidateQueries({ queryKey: EMAIL_INBOX_KEY })).catch(() => {});
  }, [email, lastMailIn, qc]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  const submit = async () => {
    const m = text.trim();
    if (!m || sending || !picked) return;
    setSending(true);
    try {
      if (picked === "sms") {
        await postInboxReply({ phone: phone!, message: m });
        setTimeout(() => qc.invalidateQueries({ queryKey: smsKey }), 2500);
        qc.invalidateQueries({ queryKey: INBOX_KEY });
      } else {
        await postEmailReply({ email: email!, message: m });
        qc.invalidateQueries({ queryKey: mailKey });
        qc.invalidateQueries({ queryKey: EMAIL_INBOX_KEY });
      }
      setText("");
      toast.success(picked === "sms" ? "Text sent" : "Email sent");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't send");
    } finally {
      setSending(false);
    }
  };

  const name = info.data?.client?.name || contact.name;
  const title = contactLabel({ name, phone, email });
  const clientId = info.data?.client?.id ?? contact.clientId;
  const subtitle = [phone && fmtPhone(phone), email].filter(Boolean).join(" · ") || "Not a saved client";
  const loading = (sms.isLoading && sms.fetchStatus !== "idle") || (mail.isLoading && mail.fetchStatus !== "idle");
  const why: Record<Channel, string> = {
    sms: !smsCanSend ? "Switch on texting in Settings to text" : !phone ? "No mobile number saved for this client" : "",
    email: !emailReady ? "Verify your business email in Settings to email" : !email ? "No email saved for this client" : "",
  };

  return (
    <div className={styles.conv}>
      <header className={styles.convHead}>
        <button type="button" className={styles.back} onClick={onBack} aria-label="Back to conversations">
          <ArrowLeft size={18} />
        </button>
        <Initials name={name || "#"} size={36} />
        <div className={styles.convTitle}>
          <b>{title}</b>
          <small>{subtitle}</small>
        </div>
        {phone && (
          <a className={styles.iconBtn} href={`tel:${phone}`} aria-label="Call">
            <Phone size={16} />
          </a>
        )}
        {clientId && (
          <Link className={styles.iconBtn} to={`/clients/${clientId}`} aria-label="View client">
            <UserRound size={16} />
          </Link>
        )}
      </header>

      <div className={styles.messages}>
        {loading && !messages.length ? (
          <>
            <Skeleton className={styles.skelIn} />
            <Skeleton className={styles.skelOut} />
            <Skeleton className={styles.skelIn} />
          </>
        ) : !messages.length ? (
          <p className={styles.empty}>No messages with {title} yet.</p>
        ) : (
          messages.map((m, i) => {
            const prev = messages[i - 1];
            const gap = !prev || m.at - prev.at > 60 * 60 * 1000;
            const link = m.quoteId ? `/quotes/${m.quoteId}` : m.jobId ? `/jobs/${m.jobId}` : null;
            return (
              <div key={m.id} className={styles.msgWrap}>
                {gap && <div className={styles.dayStamp}>{stamp(m.at)}</div>}
                {m.channel === "email" ? (
                  <EmailBubble m={m} />
                ) : (
                  <div className={`${styles.bubble} ${m.direction === "out" ? styles.out : styles.in} ${m.status === "failed" ? styles.failed : ""}`}>
                    {m.media.map((x) =>
                      x.type.startsWith("image/") ? (
                        <a key={x.url} href={x.url} target="_blank" rel="noreferrer">
                          <img src={x.url} alt="Attachment" className={styles.media} />
                        </a>
                      ) : (
                        <a key={x.url} href={x.url} target="_blank" rel="noreferrer" className={styles.file}>
                          📎 Attachment
                        </a>
                      ),
                    )}
                    {m.text && m.text !== "📎 Attachment" && <span>{m.text}</span>}
                  </div>
                )}
                <span className={`${styles.msgMeta} ${m.direction === "out" ? styles.metaOut : ""}`}>
                  <ChannelTag ch={m.channel} />
                  {m.direction === "out" && m.status === "failed" && <span>Not delivered</span>}
                  {link && <Link to={link}>{m.quoteId ? "Open quote" : "Open job"}</Link>}
                </span>
              </div>
            );
          })
        )}
        <div ref={end} />
      </div>

      <div className={styles.composeWrap}>
        <div className={styles.channelPick} role="radiogroup" aria-label="Reply by">
          {(["sms", "email"] as Channel[]).map((ch) => {
            const { label, Icon } = CH[ch];
            return (
              <button
                key={ch}
                type="button"
                role="radio"
                aria-checked={picked === ch}
                disabled={!can[ch]}
                title={why[ch] || `Reply by ${label}`}
                className={picked === ch ? styles.pickOn : styles.pickOff}
                onClick={() => setChannel(ch)}
              >
                <Icon size={13} /> {label}
              </button>
            );
          })}
          {!picked && <small className={styles.pickWhy}>{why.sms || why.email}</small>}
          {picked && !can[picked === "sms" ? "email" : "sms"] && <small className={styles.pickWhy}>{why[picked === "sms" ? "email" : "sms"]}</small>}
        </div>
        <form
          className={styles.composer}
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && picked === "sms" && window.matchMedia("(pointer: fine)").matches) {
                e.preventDefault();
                submit();
              } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder={picked ? `${picked === "sms" ? "Text" : "Email"} ${title.split(/[ @]/)[0]}…` : "Can't reply here yet"}
            rows={picked === "email" ? 2 : 1}
            maxLength={picked === "email" ? 10_000 : 1500}
            disabled={!picked}
            aria-label="Reply"
          />
          <Button type="submit" disabled={!text.trim() || sending || !picked} aria-label="Send">
            <Send size={16} />
          </Button>
        </form>
      </div>
    </div>
  );
}

function EmailBubble({ m }: { m: Msg }) {
  const long = m.text.length > 600;
  const [full, setFull] = useState(!long || m.direction === "in");
  return (
    <div className={`${styles.mail} ${m.direction === "out" ? styles.mailOut : ""}`}>
      {m.subject && <span className={styles.mailSubject}>{m.subject}</span>}
      <span className={`${styles.mailBody} ${full ? "" : styles.clamp}`}>{m.text || "(No message text)"}</span>
      {!full && (
        <button type="button" className={styles.more} onClick={() => setFull(true)}>
          Show all
        </button>
      )}
    </div>
  );
}
