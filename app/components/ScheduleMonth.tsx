import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import type { Job, StaffMember } from "../endpoints/ops/snapshot_GET.schema";
import { opsFormat } from "../helpers/opsFormat";
import styles from "./ScheduleMonth.module.css";

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MAX_CHIPS = 3;

// Large month view for the Schedule page: each day lists its jobs as crew-coloured chips.
// Office: "+" books a job on that day, and a job can be dragged to another day to move it.

/** Drag data type for moving a job between days. */
export const JOB_DRAG = "application/x-hso-job";
export const canMove = (j: Job) => j.status !== "Done" && j.status !== "Paid" && j.status !== "Cancelled";
export function ScheduleMonth({
  month,
  onMonthChange,
  selected,
  onSelect,
  jobsByDay,
  staffById,
  onOpenJob,
  onAdd,
  onMoveJob,
  className,
}: {
  month: string;
  onMonthChange: (iso: string) => void;
  selected: string;
  onSelect: (iso: string) => void;
  jobsByDay: Map<string, Job[]>;
  staffById: Map<number, StaffMember>;
  onOpenJob: (job: Job) => void;
  /** Book a new job on this day. */
  onAdd?: (iso: string) => void;
  /** A job was dropped on this day. */
  onMoveJob?: (jobId: number, iso: string) => void;
  className?: string;
}) {
  const [dropOn, setDropOn] = useState<string | null>(null);
  const first = opsFormat.fromISO(month.slice(0, 8) + "01");
  const y = first.getFullYear();
  const m = first.getMonth();
  const lead = (first.getDay() + 6) % 7;
  const daysIn = new Date(y, m + 1, 0).getDate();
  const total = Math.ceil((lead + daysIn) / 7) * 7;
  const today = opsFormat.todayISO();
  const cells = Array.from({ length: total }, (_, i) => opsFormat.toISO(new Date(y, m, i - lead + 1)));
  const title = first.toLocaleDateString("en-AU", { month: "long", year: "numeric" });
  const shift = (n: number) => onMonthChange(opsFormat.toISO(new Date(y, m + n, 1)));

  return (
    <div className={`${styles.wrap} ${className ?? ""}`}>
      <div className={styles.head}>
        <h2>{title}</h2>
        <div className={styles.nav}>
          <button type="button" onClick={() => shift(-1)} aria-label="Previous month"><ChevronLeft size={18} /></button>
          <button type="button" onClick={() => shift(1)} aria-label="Next month"><ChevronRight size={18} /></button>
        </div>
      </div>
      <div className={styles.grid} role="grid" aria-label={title}>
        {DOW.map((d) => (
          <div key={d} className={styles.dow} role="columnheader">{d}</div>
        ))}
        {cells.map((iso) => {
          const inMonth = iso.slice(5, 7) === String(m + 1).padStart(2, "0");
          const list = jobsByDay.get(iso) ?? [];
          const cls = [
            styles.cell,
            !inMonth && styles.out,
            iso === today && styles.today,
            iso === selected && styles.selected,
            iso === dropOn && styles.dropOn,
            [0, 6].includes(opsFormat.fromISO(iso).getDay()) && styles.weekend,
          ].filter(Boolean).join(" ");
          return (
            <div
              key={iso}
              className={cls}
              role="gridcell"
              aria-selected={iso === selected}
              onClick={() => onSelect(iso)}
              onDragOver={
                onMoveJob
                  ? (e) => {
                      if (!e.dataTransfer.types.includes(JOB_DRAG)) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      if (dropOn !== iso) setDropOn(iso);
                    }
                  : undefined
              }
              onDragLeave={onMoveJob ? () => setDropOn((d) => (d === iso ? null : d)) : undefined}
              onDrop={
                onMoveJob
                  ? (e) => {
                      const id = Number(e.dataTransfer.getData(JOB_DRAG));
                      setDropOn(null);
                      if (id) {
                        e.preventDefault();
                        onMoveJob(id, iso);
                      }
                    }
                  : undefined
              }
            >
              <div className={styles.cellTop}>
                <span className={styles.date}>{Number(iso.slice(8))}</span>
                <span className={styles.cellTopRight}>
                  {list.length > 0 && <span className={styles.count}>{list.length}</span>}
                  {onAdd && (
                    <button
                      type="button"
                      className={styles.add}
                      aria-label={`Book a job on ${opsFormat.longDate(iso)}`}
                      title="Book a job on this day"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelect(iso);
                        onAdd(iso);
                      }}
                    >
                      <Plus size={14} />
                    </button>
                  )}
                </span>
              </div>
              <div className={styles.chips}>
                {list.slice(0, MAX_CHIPS).map((j) => {
                  const st = j.staffId ? staffById.get(j.staffId) : undefined;
                  return (
                    <button
                      key={j.id}
                      type="button"
                      draggable={!!onMoveJob && canMove(j)}
                      onDragStart={(e) => {
                        e.dataTransfer.setData(JOB_DRAG, String(j.id));
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      onDragEnd={() => setDropOn(null)}
                      className={`${styles.chip} ${j.status === "Done" || j.status === "Paid" ? styles.chipDone : ""} ${onMoveJob && canMove(j) ? styles.chipDrag : ""}`}
                      style={{ ["--c" as string]: st?.color ?? "var(--muted-foreground)" }}
                      onClick={(e) => { e.stopPropagation(); onSelect(iso); onOpenJob(j); }}
                      title={`${j.scheduledTime} · ${j.service} · ${j.customer}${onMoveJob && canMove(j) ? " (drag to another day to move it)" : ""}`}
                    >
                      <span className={styles.chipTime}>{j.scheduledTime.replace(/:00/, "").replace(" ", "").toLowerCase()}</span>
                      <span className={styles.chipName}>{j.service || j.customer}</span>
                    </button>
                  );
                })}
                {list.length > MAX_CHIPS && <span className={styles.more}>+{list.length - MAX_CHIPS} more</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
