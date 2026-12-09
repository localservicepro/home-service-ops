import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertCircle, AtSign, Check, Copy, RefreshCw, Send, Trash2 } from "lucide-react";
import { getEmailDomain, type OutputType as DomainStatus } from "../endpoints/email/domain_GET.schema";
import { postEmailDomain } from "../endpoints/email/domain_POST.schema";
import type { DnsRecord } from "../helpers/mailDomainShared";
import { useMe } from "../helpers/useMe";
import { opsFormat } from "../helpers/opsFormat";
import { Button } from "./Button";
import { Input } from "./Input";
import { Skeleton } from "./Skeleton";
import { ConfirmSheet } from "./ConfirmSheet";
import card from "./XeroCard.module.css";
import styles from "./BusinessEmailCard.module.css";

export const EMAIL_DOMAIN_KEY = ["email", "domain"];

const stateLabel = (s: string) => (s === "verified" ? "Verified" : s === "failed" || s === "temporary_failure" ? "Not found" : "Waiting");
const stateClass = (s: string) => (s === "verified" ? styles.ok : s === "failed" || s === "temporary_failure" ? styles.bad : "");

function CopyBtn({ text, label }: { text: string; label: string }) {
  return (
    <button
      type="button"
      className={styles.copy}
      aria-label={`Copy ${label}`}
      onClick={() => {
        navigator.clipboard.writeText(text).then(
          () => toast.success(`${label} copied`),
          () => toast.error("Couldn't copy"),
        );
      }}
    >
      <Copy size={13} />
    </button>
  );
}

function Records({ title, hint, rows, done }: { title: string; hint: string; rows: DnsRecord[]; done: boolean }) {
  if (!rows.length) return null;
  if (done)
    return (
      <div className={styles.groupHead}>
        {title}{" "}
        <span className={`${styles.state} ${styles.ok}`}>
          <Check size={11} /> Verified
        </span>
      </div>
    );
  return (
    <div className={styles.group}>
      <div className={styles.groupHead}>
        {title} <small>{hint}</small>
      </div>
      {rows.map((r, i) => (
        <div key={`${r.type}-${r.host}-${i}`} className={styles.rec}>
          <span className={styles.type}>{r.type}</span>
          <div className={styles.kv}>
            <span>Name</span>
            <code>{r.host}</code>
            <CopyBtn text={r.host} label="Name" />
          </div>
          <div className={styles.kv}>
            <span>Value</span>
            <code>{r.value}</code>
            <CopyBtn text={r.value} label="Value" />
          </div>
          {r.priority != null && (
            <div className={styles.kv}>
              <span>Priority</span>
              <code>{r.priority}</code>
            </div>
          )}
          <span className={`${styles.state} ${stateClass(r.status)}`}>{stateLabel(r.status)}</span>
        </div>
      ))}
    </div>
  );
}

/** Settings: send from the business's own address on its own domain, with replies coming into the app. */
export function BusinessEmailCard() {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const { data, isLoading } = useQuery({ queryKey: EMAIL_DOMAIN_KEY, queryFn: () => getEmailDomain(), staleTime: 30_000 });
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [editing, setEditing] = useState(false);

  const run = async (key: string, body: Parameters<typeof postEmailDomain>[0], ok?: (s: DomainStatus, sentTo?: string) => string) => {
    setBusy(key);
    try {
      const r = await postEmailDomain(body);
      qc.setQueryData(EMAIL_DOMAIN_KEY, r.status);
      if (ok) toast.success(ok(r.status, r.sentTo));
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
      qc.invalidateQueries({ queryKey: EMAIL_DOMAIN_KEY });
      return false;
    } finally {
      setBusy(null);
    }
  };

  if (!isLoading && data && !data.configured && !data.added && !me?.platformAdmin) return null;
  const both = !!data?.sendVerified && !!data?.replyVerified;
  const send = (data?.records ?? []).filter((r) => r.purpose === "send");
  const reply = (data?.records ?? []).filter((r) => r.purpose === "reply");

  const form = (
    <form
      className={styles.form}
      onSubmit={async (e) => {
        e.preventDefault();
        const ok = await run("add", { action: "add", email }, () => "Added. Now add the DNS records below");
        if (ok) setEditing(false);
      }}
    >
      <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="office@yourbusiness.com.au" aria-label="Business email" required />
      <Button type="submit" disabled={busy === "add" || !data?.configured}>
        {busy === "add" ? "Adding…" : data?.added ? "Change" : "Add"}
      </Button>
    </form>
  );

  return (
    <div className={card.card}>
      <div className={card.head}>
        <span className={`${card.icon} ${both ? card.iconOn : ""}`}>
          <AtSign size={18} />
        </span>
        <div className={card.text}>
          <b>Your business email</b>
          {isLoading ? (
            <Skeleton className={card.skel} />
          ) : data?.added ? (
            <small>
              From <strong>{data.fromEmail}</strong>
              {data.lastCheckedAt ? ` · checked ${opsFormat.timeAgo(data.lastCheckedAt)}` : ""}
            </small>
          ) : (
            <small>Client emails come from your own address, like office@yourbusiness.com.au. Replies land in the Inbox here and in your email.</small>
          )}
        </div>
        {data?.added && (
          <span className={`${card.badge} ${both ? "" : card.warnBadge}`}>
            {both ? <Check size={12} /> : <AlertCircle size={12} />} {both ? "Verified" : data.sendVerified ? "Replies pending" : "Add DNS records"}
          </span>
        )}
      </div>

      {data && !data.configured && (
        <p className={card.warn}>
          <AlertCircle size={14} /> Not set up for the app yet: add RESEND_API_KEY to the Supabase Edge Function secrets. Only platform admins see this card until then.
        </p>
      )}
      {data?.configured && !data.inboundReady && me?.platformAdmin && (
        <p className={card.warn}>
          <AlertCircle size={14} /> Replies can't come into the app yet: add the Resend webhook (email.received) and RESEND_WEBHOOK_SECRET. See docs/INTEGRATIONS.md, section 7.7. Only platform admins see this note.
        </p>
      )}

      {data && !data.added && data.configured && (
        <>
          {form}
          <p className={card.hint}>Use an address on a domain you own. You'll get a few DNS records to add where your domain is managed (GoDaddy, Crazy Domains, VentraIP, Cloudflare and so on). Your normal mailbox keeps working.</p>
        </>
      )}

      {data?.added && (
        <>
          {data.lastError && (
            <p className={card.warn}>
              <AlertCircle size={14} /> {data.lastError}
            </p>
          )}
          {!both && (
            <ol className={styles.steps}>
              <li>Open the DNS settings where {data.domain} is managed.</li>
              <li>Add each record below. Copy the name and value exactly.</li>
              <li>Come back and press Check DNS. It can take up to an hour; we also check on our own.</li>
            </ol>
          )}
          {both ? (
            <p className={card.info}>
              Quotes, invoices, reminders and review requests now come from {data.fromEmail}. Client replies show up in the Inbox next to their texts, and a copy goes to {data.fromEmail}.
            </p>
          ) : null}
          {!both && (
            <>
              <Records title="To send from your address" hint="DKIM and SPF" rows={send} done={data.sendVerified} />
              <Records title="To get replies in the app" hint={`On ${data.replyAddress?.replace("…@", "")}, your mailbox is untouched`} rows={reply} done={data.replyVerified} />
            </>
          )}
          {editing && form}
          <div className={card.actions}>
            {!both && (
              <Button disabled={busy === "check"} onClick={() => run("check", { action: "check" }, (s) => (s.sendVerified && s.replyVerified ? "All verified" : "Not all found yet. DNS can take up to an hour"))}>
                <RefreshCw size={14} /> {busy === "check" ? "Checking…" : "Check DNS"}
              </Button>
            )}
            {data.sendVerified && (
              <Button variant="outline" disabled={busy === "test"} onClick={() => run("test", { action: "test" }, (_s, to) => `Test sent to ${to}`)}>
                <Send size={14} /> {busy === "test" ? "Sending…" : "Send a test"}
              </Button>
            )}
            {!editing && (
              <Button variant="outline" onClick={() => { setEmail(data.fromEmail ?? ""); setEditing(true); }}>
                Change
              </Button>
            )}
            <Button variant="outline" onClick={() => setConfirm(true)}>
              <Trash2 size={14} /> Remove
            </Button>
          </div>
        </>
      )}

      <ConfirmSheet
        open={confirm}
        onOpenChange={setConfirm}
        title="Remove your business email?"
        body="Client emails will come from your business name on our address again. Past email conversations stay in the Inbox. You can delete the DNS records afterwards."
        confirmLabel="Remove"
        pending={busy === "remove"}
        onConfirm={() => run("remove", { action: "remove" }, () => "Removed").then(() => setConfirm(false))}
      />
    </div>
  );
}
