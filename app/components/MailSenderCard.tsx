import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertCircle, Check, Mail, Send, Unlink } from "lucide-react";
import { getMailStatus } from "../endpoints/mail/status_GET.schema";
import { postMailConnect } from "../endpoints/mail/connect_POST.schema";
import { openPopupWindow } from "../helpers/nativeApp";
import { useMe } from "../helpers/useMe";
import { opsFormat } from "../helpers/opsFormat";
import { Button } from "./Button";
import { Skeleton } from "./Skeleton";
import { ConfirmSheet } from "./ConfirmSheet";
import styles from "./XeroCard.module.css";

export const MAIL_STATUS_KEY = ["mail", "status"];
const NAME = { google: "Gmail", microsoft: "Outlook" } as const;

/** Settings: send client emails from the business's own Gmail / Outlook address. */
export function MailSenderCard() {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const { data, isLoading } = useQuery({ queryKey: MAIL_STATUS_KEY, queryFn: () => getMailStatus(), staleTime: 60_000 });
  const [connecting, setConnecting] = useState<null | "google" | "microsoft">(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const popupRef = useRef<Window | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: MAIL_STATUS_KEY });

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || !e.data || typeof e.data !== "object") return;
      if (e.data.type === "MAIL_CONNECTED") {
        setConnecting(null);
        toast.success(e.data.message || "Connected");
        refresh();
      } else if (e.data.type === "MAIL_ERROR") {
        setConnecting(null);
        toast.error(e.data.message || "Couldn't connect");
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!connecting) return;
    const t = setInterval(() => {
      if (popupRef.current?.closed) {
        setConnecting(null);
        refresh();
      }
    }, 700);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connecting]);

  const connect = async (provider: "google" | "microsoft") => {
    const popup = openPopupWindow(`mail-${provider}`, "width=560,height=720", NAME[provider]);
    if (!popup) return;
    popupRef.current = popup;
    popup.document.body.innerHTML = `<p style="font-family:system-ui;padding:24px;color:#51637A">Opening ${NAME[provider]}…</p>`;
    setConnecting(provider);
    try {
      const r = await postMailConnect({ action: "authorize", provider });
      if (!r.authorizeUrl) throw new Error("No sign-in link was returned");
      popup.location.href = r.authorizeUrl;
    } catch (e) {
      popup.close();
      setConnecting(null);
      toast.error(e instanceof Error ? e.message : "Couldn't start sign-in");
    }
  };
  const run = async (key: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(key);
    try {
      await fn();
      if (ok) toast.success(ok);
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
      refresh();
    } finally {
      setBusy(null);
    }
  };

  const anyConfigured = !!data && (data.googleConfigured || data.microsoftConfigured);
  if (!isLoading && data && !anyConfigured && !data.connected && !me?.platformAdmin) return null;
  const provider = data?.provider ?? null;

  return (
    <div className={styles.card}>
      <div className={styles.head}>
        <span className={`${styles.icon} ${data?.connected ? styles.iconOn : ""}`}>
          <Mail size={18} />
        </span>
        <div className={styles.text}>
          <b>Send emails from your own address</b>
          {isLoading ? (
            <Skeleton className={styles.skel} />
          ) : data?.connected && provider ? (
            <small>
              From <strong>{data.email}</strong> via {NAME[provider]}
              {data.lastSentAt ? ` · last sent ${opsFormat.timeAgo(data.lastSentAt)}` : ""}
            </small>
          ) : (
            <small>Quotes, invoices, reminders and review requests come from your Gmail or Outlook, and sit in your Sent folder.</small>
          )}
        </div>
        {data?.connected && (
          <span className={`${styles.badge} ${data.failing ? styles.warnBadge : ""}`}>
            {data.failing ? <AlertCircle size={12} /> : <Check size={12} />} {data.failing ? "Needs attention" : "Connected"}
          </span>
        )}
      </div>

      {data?.connected ? (
        <>
          {data.failing && data.lastError && (
            <p className={styles.warn}>
              <AlertCircle size={14} /> {data.lastError} Emails are going out the usual way (your business name, replies to your inbox) until it's fixed.
            </p>
          )}
          <p className={styles.info}>Clients' replies come straight to your inbox. The app can only send; it never reads your email.</p>
          <div className={styles.actions}>
            <Button variant="outline" disabled={busy === "test"} onClick={() => run("test", () => postMailConnect({ action: "test" }), "Test email sent. Check your inbox")}>
              <Send size={14} /> {busy === "test" ? "Sending…" : "Send a test"}
            </Button>
            {provider && (
              <Button variant="outline" onClick={() => connect(provider)} disabled={!!connecting}>
                {connecting ? "Waiting…" : data.failing ? "Reconnect" : "Change account"}
              </Button>
            )}
            <Button variant="outline" onClick={() => setConfirm(true)}>
              <Unlink size={14} /> Disconnect
            </Button>
          </div>
        </>
      ) : (
        data && (
          <>
            {!anyConfigured && (
              <p className={styles.warn}>
                <AlertCircle size={14} /> Not set up for the app yet, so businesses can't see this. Gmail uses the Google client (GCAL_CLIENT_ID and GCAL_CLIENT_SECRET) with the Gmail send permission; Outlook needs MS_CLIENT_ID and MS_CLIENT_SECRET. See docs/INTEGRATIONS.md, section 7.6. Only platform admins see this card until then.
              </p>
            )}
            <p className={styles.info}>Not connected: emails come from your business name, and replies still go to your inbox.</p>
            <div className={styles.actions}>
              <Button onClick={() => connect("google")} disabled={!!connecting || !data.googleConfigured}>
                {connecting === "google" ? "Waiting for Google…" : "Connect Gmail"}
              </Button>
              <Button variant="outline" onClick={() => connect("microsoft")} disabled={!!connecting || !data.microsoftConfigured}>
                {connecting === "microsoft" ? "Waiting for Microsoft…" : "Connect Outlook"}
              </Button>
            </div>
          </>
        )
      )}

      <ConfirmSheet
        open={confirm}
        onOpenChange={setConfirm}
        title="Stop sending from your mailbox?"
        body="Client emails will come from your business name again, and replies will still go to your inbox."
        confirmLabel="Disconnect"
        pending={busy === "disconnect"}
        onConfirm={() => run("disconnect", () => postMailConnect({ action: "disconnect" }), "Disconnected").then(() => setConfirm(false))}
      />
    </div>
  );
}
