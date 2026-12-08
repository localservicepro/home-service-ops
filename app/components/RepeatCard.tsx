import { useState } from "react";
import { Link } from "react-router-dom";
import { Repeat, CalendarCheck, TriangleAlert, Loader2 } from "lucide-react";
import type { Job } from "../endpoints/ops/snapshot_GET.schema";
import { postJobsRepeat } from "../endpoints/jobs/repeat_POST.schema";
import { useOpsMutation } from "../helpers/useOpsMutation";
import { isRepeating, nextVisitDate, repeatLabel } from "../helpers/repeatShared";
import { opsFormat } from "../helpers/opsFormat";
import { Button } from "./Button";
import { ConfirmSheet } from "./ConfirmSheet";
import styles from "./RepeatCard.module.css";

/**
 * Job page: a repeating job's series. Shows the next visit (booked automatically when this one is
 * finished), the visit it follows, and lets the office book the next one now or stop repeating.
 */
export function RepeatCard({ job, jobs, office }: { job: Job; jobs: Job[]; office: boolean }) {
  const [stopping, setStopping] = useState(false);
  const act = useOpsMutation(postJobsRepeat, (_o, i) => (i.action === "stop" ? "This job won't repeat any more" : "Next visit booked"));
  const freq = isRepeating(job.freq) ? job.freq : null;
  const repeating = !!freq;
  if (!repeating && !job.repeatOfId && !job.nextJobId) return null;
  const next = job.nextJobId ? jobs.find((j) => j.id === job.nextJobId) : undefined;
  const prev = job.repeatOfId ? jobs.find((j) => j.id === job.repeatOfId) : undefined;
  const finished = job.status === "Done" || job.status === "Paid";
  const planned = freq && job.scheduledDate && !finished ? nextVisitDate(job.scheduledDate, freq, opsFormat.todayISO()) : null;

  return (
    <div className={styles.card}>
      <div className={styles.head}>
        <span className={styles.icon}>
          <Repeat size={17} />
        </span>
        <div className={styles.text}>
          <b>{freq ? `Repeats ${repeatLabel(freq)}` : "Was part of a repeating job"}</b>
          <small>
            {next ? (
              <>
                Next visit booked:{" "}
                <Link to={`/jobs/${next.id}`}>
                  {next.scheduledDate ? opsFormat.dateLabel(next.scheduledDate) : "no date"} · #{next.num}
                </Link>
              </>
            ) : job.repeatNote ? (
              "The next visit couldn't be booked automatically."
            ) : finished && repeating ? (
              // Just finished: the server books it within moments (or on its next check-in).
              Date.now() - new Date(job.statusChangedAt).getTime() < 30 * 60_000 ? (
                "Booking the next visit…"
              ) : (
                "No next visit is booked yet."
              )
            ) : planned ? (
              `When this visit is finished, the next one is booked for ${opsFormat.dateLabel(planned)}.`
            ) : repeating ? (
              "The next visit is booked when this one is finished."
            ) : (
              "No more visits are booked after this one."
            )}
          </small>
          {prev && (
            <small>
              Follows <Link to={`/jobs/${prev.id}`}>#{prev.num}</Link>
              {prev.scheduledDate ? ` on ${opsFormat.dateLabel(prev.scheduledDate)}` : ""}
            </small>
          )}
        </div>
      </div>
      {job.repeatNote && !next && (
        <p className={styles.warn}>
          <TriangleAlert size={14} /> {job.repeatNote}
        </p>
      )}
      {office && repeating && (
        <div className={styles.actions}>
          {finished && !next && (
            <Button size="sm" onClick={() => act.mutate({ id: job.id, action: "book" })} disabled={act.isPending}>
              {act.isPending ? <Loader2 size={14} className={styles.spin} /> : <CalendarCheck size={14} />} Book next visit
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => setStopping(true)} disabled={act.isPending}>
            Stop repeating
          </Button>
        </div>
      )}
      <ConfirmSheet
        open={stopping}
        onOpenChange={setStopping}
        title="Stop repeating?"
        body={`No more visits will be booked after this one.${next ? ` The visit already booked (#${next.num}) stays; cancel it from its page if you don't need it.` : ""}`}
        confirmLabel="Stop repeating"
        pending={act.isPending}
        onConfirm={() => act.mutate({ id: job.id, action: "stop" }, { onSuccess: () => setStopping(false) })}
      />
    </div>
  );
}
