import { Receipt, CheckCircle2, Clock } from "lucide-react";
import type { Client, Job, Settings } from "../endpoints/ops/snapshot_GET.schema";
import { postJobsAutoBill } from "../endpoints/jobs/auto_bill_POST.schema";
import { useOpsMutation } from "../helpers/useOpsMutation";
import { autoBillApplies } from "../helpers/autoBillShared";
import { isRepeating } from "../helpers/repeatShared";
import { opsFormat } from "../helpers/opsFormat";
import { Button } from "./Button";
import styles from "./RepeatCard.module.css";

const at = (d: Date) => new Date(d).toLocaleString("en-AU", { weekday: "short", hour: "numeric", minute: "2-digit" });

/**
 * Job page (office): automatic billing for this visit. Before it runs: when, and what will
 * happen, with Bill now / Don't bill automatically. After: what it did.
 */
export function AutoBillCard({ job, client, settings }: { job: Job; client?: Client; settings: Settings }) {
  const s = settings.autoBill;
  const act = useOpsMutation(postJobsAutoBill, (o, i) => (i.action === "skip" ? "This visit won't be billed automatically" : o.note));
  if (job.autoBilledAt && job.autoBillNote) {
    return (
      <div className={styles.card}>
        <div className={styles.head}>
          <span className={styles.icon}><CheckCircle2 size={17} /></span>
          <div className={styles.text}>
            <b>Billed automatically</b>
            <small>{job.autoBillNote} · {opsFormat.timeAgo(job.autoBilledAt)}</small>
          </div>
        </div>
      </div>
    );
  }
  if (!s || (!s.invoice && !s.debit) || !s.enabledAt || job.status !== "Done" || job.autoBilledAt) return null;
  if (new Date(job.statusChangedAt).getTime() < Date.parse(s.enabledAt)) return null;
  if (!autoBillApplies(s, client?.autoBill, isRepeating(job.freq)) || job.price <= 0) return null;
  const when = new Date(new Date(job.statusChangedAt).getTime() + s.delayMinutes * 60_000);
  const what = [s.debit && client?.hasDirectDebit ? "charged by direct debit" : null, s.invoice && !job.invoiceSentAt ? "sent the invoice" : null].filter(Boolean);
  if (!what.length) return null;
  const soon = when.getTime() <= Date.now();
  return (
    <div className={styles.card}>
      <div className={styles.head}>
        <span className={styles.icon}>{soon ? <Receipt size={17} /> : <Clock size={17} />}</span>
        <div className={styles.text}>
          <b>{soon ? "Being billed automatically now" : `Bills automatically ${at(when)}`}</b>
          <small>{job.customer.split(" ")[0]} will be {what.join(" and ")}.</small>
        </div>
      </div>
      <div className={styles.actions}>
        <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => act.mutate({ id: job.id, action: "now" })}>
          Bill now
        </Button>
        <Button size="sm" variant="ghost" disabled={act.isPending} onClick={() => act.mutate({ id: job.id, action: "skip" })}>
          Don't bill automatically
        </Button>
      </div>
    </div>
  );
}
