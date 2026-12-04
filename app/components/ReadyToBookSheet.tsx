import { useEffect, useMemo, useState } from "react";
import { Plus, Search, FileCheck2, CalendarClock, FileText, Inbox } from "lucide-react";
import type { Job, Quote } from "../endpoints/ops/snapshot_GET.schema";
import { READY_GROUPS, readyToBook, type ReadyItem } from "../helpers/readyToBook";
import { opsFormat } from "../helpers/opsFormat";
import { pricing } from "../helpers/pricing";
import { BottomSheet } from "./BottomSheet";
import { Input } from "./Input";
import { Button } from "./Button";
import styles from "./ReadyToBookSheet.module.css";

const ICONS = { accepted: FileCheck2, unscheduled: CalendarClock, awaiting: FileText, request: Inbox };

export type ReadyPick = { kind: "quote"; quote: Quote } | { kind: "job"; job: Job } | { kind: "new" };

// First step of booking from the Schedule: customers already waiting to be booked (accepted
// quotes, jobs without a date, quotes not yet accepted, new requests), or a brand-new job.
export function ReadyToBookSheet({
  open,
  onOpenChange,
  date,
  jobs,
  quotes,
  onPick,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  date: string;
  jobs: Job[];
  quotes: Quote[];
  onPick: (p: ReadyPick) => void;
}) {
  const [q, setQ] = useState("");
  useEffect(() => {
    if (open) setQ("");
  }, [open]);
  const items = useMemo(() => readyToBook(jobs, quotes), [jobs, quotes]);
  const needle = q.trim().toLowerCase();
  const shown = needle ? items.filter((i) => i.search.includes(needle)) : items;

  const row = (i: ReadyItem) => {
    const Icon = ICONS[i.group];
    const name = i.kind === "quote" ? i.quote.customer : i.job.customer;
    const service = i.kind === "quote" ? i.quote.service : i.job.service;
    const address = i.kind === "quote" ? i.quote.address : i.job.address;
    const price = i.kind === "quote" ? i.quote.price : i.job.price;
    const ref = i.kind === "quote" ? i.quote.num : i.job.num;
    const since = i.kind === "quote" ? i.quote.statusChangedAt : i.job.statusChangedAt;
    return (
      <button key={i.key} type="button" className={styles.row} onClick={() => onPick(i.kind === "quote" ? { kind: "quote", quote: i.quote } : { kind: "job", job: i.job })}>
        <span className={`${styles.icon} ${styles[i.group]}`}>
          <Icon size={16} />
        </span>
        <span className={styles.text}>
          <b>{name || "Customer"}</b>
          <small>
            {[service, address?.split(",").slice(-1)[0]?.trim()].filter(Boolean).join(" · ") || ref}
          </small>
          <small className={styles.meta}>
            #{ref} · {opsFormat.timeAgo(since)}
          </small>
        </span>
        <span className={styles.side}>
          {price > 0 && <b>{pricing.moneyShort(price)}</b>}
          <span className={styles.bookIt}>Book</span>
        </span>
      </button>
    );
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={`Book a job · ${opsFormat.dateLabel(date)}`}
      description="Pick a customer who's waiting, or start a new job."
    >
      <div className={styles.wrap}>
        <Button variant="outline" className={styles.newBtn} onClick={() => onPick({ kind: "new" })}>
          <Plus size={16} /> New customer or job
        </Button>
        {items.length > 0 && (
          <label className={styles.search}>
            <Search size={15} />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, service or suburb" aria-label="Search customers ready to book" />
          </label>
        )}
        {items.length === 0 ? (
          <p className={styles.none}>No one is waiting to be booked. Accepted quotes and new requests show here.</p>
        ) : shown.length === 0 ? (
          <p className={styles.none}>No one matches "{q}".</p>
        ) : (
          READY_GROUPS.map(({ group, title, hint }) => {
            const list = shown.filter((i) => i.group === group);
            if (!list.length) return null;
            return (
              <section key={group} className={styles.group}>
                <h4>
                  {title} <span>{list.length}</span>
                  <small>{hint}</small>
                </h4>
                {list.map(row)}
              </section>
            );
          })
        )}
      </div>
    </BottomSheet>
  );
}
