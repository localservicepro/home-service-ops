import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, AtSign, Mail, Plug, Search, Send, UserRound } from "lucide-react";
import { getEmailThread } from "../endpoints/email/thread_GET.schema";
import { postEmailRead } from "../endpoints/email/read_POST.schema";
import { postEmailReply } from "../endpoints/email/reply_POST.schema";
import type { EmailMessage, EmailThread } from "../helpers/emailInbox";
import { EMAIL_INBOX_KEY, useEmailThreads } from "../helpers/useInbox";
import { useMe } from "../helpers/useMe";
import { Initials } from "./Initials";
import { Input } from "./Input";
import { Button } from "./Button";
import { Skeleton } from "./Skeleton";
import styles from "../pages/inbox.module.css";

const when = (d: Date) => {
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" });
  const days = (today.getTime() - d.getTime()) / 86_400_000;
  if (days < 6) return d.toLocaleDateString("en-AU", { weekday: "short" });
  return d.toLocaleDateString("en-AU", { day: "numeric", month: "short" });
};
const stamp = (d: Date) => d.toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const KIND: Record<string, string> = { quote: "Quote", invoice: "Invoice", reminder: "Reminder", review: "Review request", reply: "Reply" };

/** Inbox → Email: client replies to the business's own address, with replies sent from it. */
export function EmailInbox() {
  const [params, setParams] = useSearchParams();
  const selected = params.get("e");
  const { data, isLoading, error } = useEmailThreads({ poll: 20_000 });
  const { data: me } = useMe();
  const [q, setQ] = useState("");

  const threads = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data?.threads ?? []).filter((t) => !needle || `${t.name ?? ""} ${t.email} ${t.subject} ${t.lastText}`.toLowerCase().includes(needle));
  }, [data, q]);
  const current = (data?.threads ?? []).find((t) => t.email === selected) ?? (selected ? { email: selected, name: null, clientId: null } : null);
  const open = (email: string | null) => setParams(email ? { tab: "email", e: email } : { tab: "email" }, { replace: !!selected });

  if (error) return <div className={styles.notice}>{error instanceof Error ? error.message : "Couldn't load your email."}</div>;
  if (data && !data.ready && !data.threads.length) {
    return (
      <div className={styles.setup}>
        <span className={styles.setupIcon}>
          <AtSign size={22} />
        </span>
        <b>See and answer client emails here</b>
        <p>Add your business email and its DNS records. Clients' replies to your quotes, invoices and reminders then show up here, and a copy still goes to your email.</p>
        {me?.role === "owner" || me?.role === "admin" ? (
          <Link to="/settings/integrations#messaging" className={styles.setupBtn}>
            <Plug size={15} /> Set up your business email
          </Link>
        ) : null}
      </div>
    );
  }

  return (
    <div className={styles.split}>
      <aside className={styles.list} aria-label="Email conversations">
        <div className={styles.search}>
          <Search size={15} />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or message" aria-label="Search email" />
        </div>
        {isLoading ? (
          [0, 1, 2, 3].map((i) => <Skeleton key={i} className={styles.skelRow} />)
        ) : !threads.length ? (
          <p className={styles.empty}>{q ? "No conversations match." : "No replies yet. When a client answers one of your emails, it shows up here."}</p>
        ) : (
          threads.map((t) => <Row key={t.email} t={t} active={t.email === selected} onOpen={() => open(t.email)} />)
        )}
      </aside>
      <section className={styles.thread} aria-label="Email conversation">
        {current ? (
          <Conversation key={current.email} email={current.email} name={current.name} clientId={current.clientId} canReply={!!data?.canReply} onBack={() => open(null)} />
        ) : (
          <div className={styles.pick}>
            <Mail size={28} />
            <p>Choose a conversation</p>
          </div>
        )}
      </section>
    </div>
  );
}

function Row({ t, active, onOpen }: { t: EmailThread; active: boolean; onOpen: () => void }) {
  return (
    <button type="button" className={`${styles.row} ${active ? styles.rowActive : ""} ${t.unread ? styles.rowUnread : ""}`} onClick={onOpen}>
      <Initials name={t.name || t.email} size={40} />
      <span className={styles.rowText}>
        <span className={styles.rowTop}>
          <b>{t.name || t.email}</b>
          <small>{when(new Date(t.lastAt))}</small>
        </span>
        <span className={styles.rowBottom}>
          <span className={styles.preview}>
            {t.lastDirection === "out" ? "You: " : ""}
            {t.lastText || t.subject}
          </span>
          {t.unread > 0 && <span className={styles.count}>{t.unread}</span>}
        </span>
      </span>
    </button>
  );
}

function Bubble({ m }: { m: EmailMessage }) {
  const long = m.body.length > 600;
  const [full, setFull] = useState(!long || m.direction === "in");
  const link = m.quoteId ? `/quotes/${m.quoteId}` : m.jobId ? `/jobs/${m.jobId}` : null;
  return (
    <div className={`${styles.mail} ${m.direction === "out" ? styles.mailOut : ""}`}>
      {m.subject && <span className={styles.mailSubject}>{m.subject}</span>}
      <span className={`${styles.mailBody} ${full ? "" : styles.clamp}`}>{m.body || "(No message text)"}</span>
      {!full && (
        <button type="button" className={styles.more} onClick={() => setFull(true)}>
          Show all
        </button>
      )}
      <span className={styles.mailMeta}>
        {m.direction === "out" ? `You · ${KIND[m.kind] ?? "Email"}` : "Client"}
        {link && <Link to={link}>{m.quoteId ? "Open quote" : "Open job"}</Link>}
      </span>
    </div>
  );
}

function Conversation({ email, name, clientId, canReply, onBack }: { email: string; name: string | null; clientId: number | null; canReply: boolean; onBack: () => void }) {
  const qc = useQueryClient();
  const key = ["email", "thread", email];
  const { data, isLoading, error } = useQuery({ queryKey: key, queryFn: () => getEmailThread({ email }), refetchInterval: 20_000 });
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement | null>(null);

  const lastIn = data?.messages.filter((m) => m.direction === "in").at(-1)?.id;
  useEffect(() => {
    postEmailRead({ email })
      .then(() => qc.invalidateQueries({ queryKey: EMAIL_INBOX_KEY }))
      .catch(() => {});
  }, [email, lastIn, qc]);

  const messages = data?.messages ?? [];
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  const send = useMutation({
    mutationFn: (message: string) => postEmailReply({ email, message }),
    onSuccess: () => {
      setText("");
      toast.success("Email sent");
      qc.invalidateQueries({ queryKey: key });
      qc.invalidateQueries({ queryKey: EMAIL_INBOX_KEY });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't send"),
  });
  const submit = () => {
    const m = text.trim();
    if (m && !send.isPending) send.mutate(m);
  };

  const title = data?.name || name || email;
  const cid = data?.clientId ?? clientId;
  return (
    <div className={styles.conv}>
      <header className={styles.convHead}>
        <button type="button" className={styles.back} onClick={onBack} aria-label="Back to conversations">
          <ArrowLeft size={18} />
        </button>
        <Initials name={title} size={36} />
        <div className={styles.convTitle}>
          <b>{title}</b>
          <small>{data?.name || name ? email : "Not a saved client"}</small>
        </div>
        <a className={styles.iconBtn} href={`mailto:${email}`} aria-label="Email from your mail app">
          <Mail size={16} />
        </a>
        {cid && (
          <Link className={styles.iconBtn} to={`/clients/${cid}`} aria-label="View client">
            <UserRound size={16} />
          </Link>
        )}
      </header>

      <div className={styles.messages}>
        {isLoading ? (
          <>
            <Skeleton className={styles.skelIn} />
            <Skeleton className={styles.skelOut} />
          </>
        ) : error ? (
          <p className={styles.empty}>{error instanceof Error ? error.message : "Couldn't load this conversation."}</p>
        ) : !messages.length ? (
          <p className={styles.empty}>No emails with this address yet.</p>
        ) : (
          messages.map((m, i) => {
            const prev = messages[i - 1];
            const at = new Date(m.at);
            const gap = !prev || at.getTime() - new Date(prev.at).getTime() > 60 * 60 * 1000;
            return (
              <div key={m.id} className={styles.msgWrap}>
                {gap && <div className={styles.dayStamp}>{stamp(at)}</div>}
                <Bubble m={m} />
              </div>
            );
          })
        )}
        <div ref={end} />
      </div>

      {canReply ? (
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
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder={`Email ${title.split(/[ @]/)[0]}…`}
            rows={2}
            maxLength={10_000}
            aria-label="Reply by email"
          />
          <Button type="submit" disabled={!text.trim() || send.isPending} aria-label="Send email">
            <Send size={16} />
          </Button>
        </form>
      ) : (
        <p className={styles.empty}>Verify your business email in Settings to reply from here.</p>
      )}
    </div>
  );
}
