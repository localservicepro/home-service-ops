import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertCircle, Check, Copy, ExternalLink, RefreshCw, Unlink, BookOpen } from "lucide-react";
import { getQboStatus } from "../endpoints/qbo/status_GET.schema";
import { postQboConnect } from "../endpoints/qbo/connect_POST.schema";
import { Button } from "./Button";
import { Switch } from "./Switch";
import { Skeleton } from "./Skeleton";
import { ConfirmSheet } from "./ConfirmSheet";
import styles from "./XeroCard.module.css";
import { openPopupWindow } from "../helpers/nativeApp";
import { useMe } from "../helpers/useMe";

export const QBO_STATUS_KEY = ["qbo", "status"];
// OAuth popups finish on this app's own /done page, so only same-origin messages count.
const APP_ORIGINS: string[] = [];

/** Settings: connect QuickBooks Online and choose how invoices and payments flow. */
export function QuickBooksCard() {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const { data, isLoading } = useQuery({ queryKey: QBO_STATUS_KEY, queryFn: () => getQboStatus({ accounts: "1" }), staleTime: 60_000 });
  const [connecting, setConnecting] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const popupRef = useRef<Window | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: QBO_STATUS_KEY });
    qc.invalidateQueries({ queryKey: ["ops"] });
  };

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin && !APP_ORIGINS.includes(e.origin)) return;
      if (!e.data || typeof e.data !== "object") return;
      if (e.data.type === "QBO_CONNECTED") {
        setConnecting(false);
        toast.success("QuickBooks connected");
        refresh();
      } else if (e.data.type === "QBO_ERROR") {
        setConnecting(false);
        toast.error(e.data.message || "Couldn't connect QuickBooks");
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
        setConnecting(false);
        refresh();
      }
    }, 700);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connecting]);

  const connect = async () => {
    const popup = openPopupWindow("qbo-connect", "width=600,height=780", "QuickBooks");
    if (!popup) return;
    popupRef.current = popup;
    popup.document.body.innerHTML = `<p style="font-family:system-ui;padding:24px;color:#51637A">Opening QuickBooks…</p>`;
    setConnecting(true);
    try {
      const r = await postQboConnect({ action: "authorize" });
      if (!r.authorizeUrl) throw new Error("No sign-in link was returned");
      popup.location.href = r.authorizeUrl;
    } catch (e) {
      popup.close();
      setConnecting(false);
      toast.error(e instanceof Error ? e.message : "Couldn't start QuickBooks sign-in");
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
    } finally {
      setBusy(null);
    }
  };

  // Businesses don't see it until the app's keys are set; the platform admin does, with what's missing.
  if (!isLoading && data && !data.configured && !data.connected && !me?.platformAdmin) return null;
  const ready = !!data?.incomeAccountId && !!data?.depositAccountId;

  return (
    <div className={styles.card}>
      <div className={styles.head}>
        <span className={`${styles.icon} ${data?.connected ? styles.iconOn : ""}`}>
          <BookOpen size={18} />
        </span>
        <div className={styles.text}>
          <b>
            QuickBooks{data?.sandbox && <span className={styles.sandbox}> · sandbox</span>}
          </b>
          {isLoading ? (
            <Skeleton className={styles.skel} />
          ) : data?.connected ? (
            <small>
              <strong>{data.companyName}</strong> · {data.synced} paid job{data.synced === 1 ? "" : "s"} sent
            </small>
          ) : (
            <small>Raise invoices in QuickBooks and mark jobs paid when they're paid there, or record paid jobs.</small>
          )}
        </div>
        {data?.connected && (
          <span className={`${styles.badge} ${ready ? "" : styles.warnBadge}`}>
            {ready ? <Check size={12} /> : <AlertCircle size={12} />} {ready ? "Connected" : "Finish setup"}
          </span>
        )}
      </div>

      {data?.connected ? (
        <>
          <div className={styles.fields}>
            <div className={`${styles.field} ${styles.full}`}>
              <span>How you use QuickBooks</span>
              <div className={styles.segment}>
                {(
                  [
                    ["invoice", "Invoice & collect in QuickBooks"],
                    ["paid", "Record paid jobs only"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    className={data.invoiceMode === k ? styles.segOn : styles.seg}
                    disabled={busy === "settings"}
                    onClick={() => run("settings", () => postQboConnect({ action: "settings", invoiceMode: k }), "Saved")}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <small className={styles.hint}>
                {data.invoiceMode === "invoice"
                  ? "When a job is marked Done, the invoice is raised in QuickBooks and your customer pays it there. Payment in QuickBooks marks the job Paid here."
                  : "Jobs are sent to QuickBooks once they're paid (cash, card, bank), as paid invoices."}
              </small>
            </div>
            <label className={styles.field}>
              <span>Income account</span>
              <select
                value={data.incomeAccountId ?? ""}
                disabled={!data.accounts || busy === "settings"}
                onChange={(e) => {
                  const opt = data.accounts?.income.find((a) => a.id === e.target.value);
                  run("settings", () => postQboConnect({ action: "settings", incomeAccountId: opt?.id ?? null, incomeAccountName: opt?.name ?? null }), "Saved");
                }}
              >
                <option value="">Choose…</option>
                {data.accounts?.income.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span>Payments go into</span>
              <select
                value={data.depositAccountId ?? ""}
                disabled={!data.accounts || busy === "settings"}
                onChange={(e) => {
                  const opt = data.accounts?.deposit.find((b) => b.id === e.target.value);
                  run("settings", () => postQboConnect({ action: "settings", depositAccountId: opt?.id ?? null, depositAccountName: opt?.name ?? null }), "Saved");
                }}
              >
                <option value="">Choose…</option>
                {data.accounts?.deposit.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className={styles.toggleRow}>
            <div className={styles.text}>
              <b className={styles.small}>Sync automatically</b>
              <small>
                {data.invoiceMode === "invoice" ? "Raise QuickBooks invoices for jobs finished from now on." : "Jobs paid from now on become paid invoices in QuickBooks."} GST is included when the job has GST.
              </small>
            </div>
            <Switch
              checked={data.autoSync}
              disabled={busy === "settings"}
              onCheckedChange={(v) => run("settings", () => postQboConnect({ action: "settings", autoSync: v }))}
              aria-label="Send paid jobs automatically"
            />
          </div>
          {data.invoiceMode === "invoice" && (
            <div className={styles.toggleRow}>
              <div className={styles.text}>
                <b className={styles.small}>Email the invoice from QuickBooks</b>
                <small>QuickBooks emails the customer its invoice. To let them pay it by card, set up the Accept Card Payments with PayPal app in QuickBooks.</small>
              </div>
              <Switch
                checked={data.emailInvoices}
                disabled={busy === "settings"}
                onCheckedChange={(v) => run("settings", () => postQboConnect({ action: "settings", emailInvoices: v }))}
                aria-label="Email the invoice from QuickBooks"
              />
            </div>
          )}
          {data.invoiceMode === "invoice" && !data.webhook && (
            <p className={styles.info}>Payments made in QuickBooks are picked up within 15 minutes.</p>
          )}
          {data.lastError && (
            <p className={styles.warn}>
              <AlertCircle size={14} /> {data.lastError}
            </p>
          )}
          <div className={styles.actions}>
            <Button variant="outline" disabled={!ready || busy === "sync"} onClick={() => run("sync", () => postQboConnect({ action: "sync" }), "QuickBooks is up to date")}>
              <RefreshCw size={14} /> Sync now
            </Button>
            <Button variant="outline" onClick={connect} disabled={connecting}>
              {connecting ? "Waiting…" : "Change company"}
            </Button>
            <Button variant="outline" onClick={() => setConfirm(true)}>
              <Unlink size={14} /> Disconnect
            </Button>
          </div>
        </>
      ) : (
        data && (
          <>
          {!data.configured && (
            <p className={styles.warn}>
              <AlertCircle size={14} /> Not set up for the app yet, so businesses can't see this. Add QBO_CLIENT_ID, QBO_CLIENT_SECRET and QBO_ENV in Supabase → Edge Functions → Secrets (see docs/INTEGRATIONS.md, section 5b). Only platform admins see this card until then.
            </p>
          )}
          <Button className={styles.connect} onClick={connect} disabled={connecting || !data.configured}>
            {connecting ? "Waiting for QuickBooks…" : "Connect QuickBooks"}
          </Button>
          </>
        )
      )}

      <ConfirmSheet
        open={confirm}
        onOpenChange={setConfirm}
        title="Disconnect QuickBooks?"
        body="Paid jobs stop being sent to QuickBooks. Invoices already in QuickBooks stay there."
        confirmLabel="Disconnect"
        pending={busy === "disconnect"}
        onConfirm={() => run("disconnect", () => postQboConnect({ action: "disconnect" }), "QuickBooks disconnected").then(() => setConfirm(false))}
      />
    </div>
  );
}

/** Job page (office): QuickBooks sync status + manual send. */
export function JobQboPanel({ jobId, paid, status, invoiceId, error }: { jobId: number; paid: boolean; status?: string | null; invoiceId?: string | null; error?: string | null }) {
  return <JobQboPanelInner jobId={jobId} paid={paid} done={false} status={status} invoiceId={invoiceId} error={error} url={null} />;
}

export function JobQboPanelInner({
  jobId,
  paid,
  done,
  status,
  invoiceId,
  error,
  url,
}: {
  jobId: number;
  paid: boolean;
  done: boolean;
  status?: string | null;
  invoiceId?: string | null;
  error?: string | null;
  url?: string | null;
}) {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: QBO_STATUS_KEY, queryFn: () => getQboStatus(), staleTime: 60_000 });
  const [sending, setSending] = useState(false);
  if (!data?.connected || (!paid && !done && !status)) return null;
  const invoiceMode = data.invoiceMode === "invoice";
  const act = async (action: "push" | "invoice" | "check") => {
    setSending(true);
    try {
      const r = await postQboConnect({ action, jobId });
      if (action === "check") toast.success(r.count ? "Paid in QuickBooks. Job marked Paid" : "Not paid in QuickBooks yet");
      else if (action === "invoice") toast.success(r.emailed ? "Invoice raised in QuickBooks and emailed" : "Invoice raised in QuickBooks");
      else toast.success(r.status === "paid" ? "Sent to QuickBooks as a paid invoice" : "Invoice created in QuickBooks");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't send to QuickBooks");
    } finally {
      setSending(false);
      qc.invalidateQueries({ queryKey: ["ops"] });
      qc.invalidateQueries({ queryKey: QBO_STATUS_KEY });
    }
  };
  const label =
    status === "paid"
      ? "In QuickBooks · paid invoice"
      : status === "awaiting"
        ? "Invoice in QuickBooks · awaiting payment"
        : status === "invoiced"
          ? "In QuickBooks · invoice not marked paid yet"
          : status === "failed"
            ? "Couldn't send to QuickBooks"
            : done && !invoiceMode
              ? "Sent to QuickBooks once paid"
              : data.autoSync
                ? "Waiting to send"
                : "Not sent (automatic sync is off)";
  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("QuickBooks invoice link copied");
    } catch {
      toast.error("Couldn't copy");
    }
  };
  return (
    <div className={styles.card}>
      <div className={styles.head}>
        <span className={`${styles.icon} ${status === "paid" ? styles.iconOn : ""}`}>
          <BookOpen size={17} />
        </span>
        <div className={styles.text}>
          <b>QuickBooks</b>
          <small>
            {label}
            {error && status !== "paid" ? `: ${error}` : ""}
          </small>
        </div>
        {invoiceId && (
          <a className={styles.link} href={`https://app.${data.sandbox ? "sandbox." : ""}qbo.intuit.com/app/invoice?txnId=${invoiceId}`} target="_blank" rel="noreferrer">
            <ExternalLink size={13} /> Open
          </a>
        )}
        {url && status === "awaiting" && (
          <button type="button" className={styles.link} onClick={copy}>
            <Copy size={13} /> Pay link
          </button>
        )}
        {done && invoiceMode && !status && (
          <Button size="sm" onClick={() => act("invoice")} disabled={sending}>
            {sending ? "Raising…" : "Invoice in QuickBooks"}
          </Button>
        )}
        {done && status === "awaiting" && (
          <Button size="sm" variant="outline" onClick={() => act("check")} disabled={sending}>
            {sending ? "Checking…" : "Check payment"}
          </Button>
        )}
        {done && status === "failed" && invoiceMode && (
          <Button size="sm" onClick={() => act("invoice")} disabled={sending}>
            {sending ? "…" : "Retry"}
          </Button>
        )}
        {paid && status !== "paid" && (
          <Button size="sm" onClick={() => act("push")} disabled={sending}>
            {sending ? "Sending…" : status ? "Retry" : "Send now"}
          </Button>
        )}
      </div>
    </div>
  );
}

