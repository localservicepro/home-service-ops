import { Link } from "react-router-dom";
import { ArrowRight, Phone, UserRound } from "lucide-react";
import type { Job, Quote } from "../endpoints/ops/snapshot_GET.schema";
import { opsFormat } from "../helpers/opsFormat";
import { pricing } from "../helpers/pricing";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "./Sheet";
import { StatusBadge } from "./StatusBadge";
import { Button } from "./Button";
import { ReviewAsk } from "./GbpCard";
import { ProofOfPayment } from "./ProofOfPayment";
import base from "./JobDrawer.module.css";
import styles from "./PaymentDrawer.module.css";

export type PaymentItem = { kind: "job"; job: Job } | { kind: "quote"; quote: Quote };

const when = (d: Date | string | null | undefined) =>
  d ? `${new Date(d).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" })}, ${new Date(d).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" })}` : "";
const PROVIDER: Record<string, string> = { stripe: "Stripe", square: "Square", gocardless: "GoCardless direct debit" };

/** Paid / Sent / Due, as shown in the list and the panel. */
export const payLabel = (j: Job) => (j.status === "Paid" ? "Paid" : j.payState === "awaiting" || j.invoiceSentAt ? "Sent" : "Due");

/** A payment's status pill: green paid, blue sent, amber due. */
export function PayPill({ job, solid }: { job: Job; solid?: boolean }) {
  const label = payLabel(job);
  return <span className={`${styles.pill} ${styles[`pill${label}`]} ${solid ? styles.pillSolid : ""}`}>{label}</span>;
}

// Slide-out panel for a payment, an invoice or a quote: the money, where it's up to, and the work.
export function PaymentDrawer({ item, onOpenChange }: { item: PaymentItem | null; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={!!item} onOpenChange={onOpenChange}>
      <SheetContent side="right" className={base.drawer}>
        {item?.kind === "job" && <JobPayment job={item.job} />}
        {item?.kind === "quote" && <QuotePayment quote={item.quote} />}
      </SheetContent>
    </Sheet>
  );
}

function Rows({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className={styles.rows}>
      {rows
        .filter(([, v]) => v !== "" && v != null && v !== false)
        .map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
    </dl>
  );
}

function Lines({ lines, discount, gst }: { lines: { id: string | number; name: string; qty: number; price: number; kind?: string }[]; discount: number; gst: boolean }) {
  if (!lines.length) return null;
  const t = pricing.calcTotals(lines, discount, gst);
  return (
    <section className={base.block}>
      <h3>Items</h3>
      <ul className={base.lines}>
        {lines.map((l) => (
          <li key={l.id} className={l.kind === "addon" ? base.addon : undefined}>
            <span>
              {l.name}
              {l.qty > 1 ? ` × ${l.qty}` : ""}
            </span>
            <b>{pricing.fmtMoney(l.price * l.qty)}</b>
          </li>
        ))}
        {discount > 0 && (
          <li>
            <span>Discount</span>
            <b>−{pricing.fmtMoney(discount)}</b>
          </li>
        )}
        {gst && t.gst > 0 && (
          <li>
            <span>GST</span>
            <b>{pricing.fmtMoney(t.gst)}</b>
          </li>
        )}
      </ul>
    </section>
  );
}

function JobPayment({ job }: { job: Job }) {
  const label = payLabel(job);
  const paid = job.status === "Paid";
  const tel = job.phone.replace(/\s/g, "");
  const method = [opsFormat.methodLabel(job.payMethod), job.payProvider ? PROVIDER[job.payProvider] ?? job.payProvider : ""].filter(Boolean).join(" · ");
  return (
    <>
      <header className={`${base.hero} ${styles.hero}`} style={{ ["--crew" as string]: paid ? "#16a34a" : "#d97706" }}>
        <div className={base.heroTop}>
          <span className={base.num}>{opsFormat.invoiceNum(job.num)}</span>
          <PayPill job={job} solid />
        </div>
        <SheetTitle className={styles.amount}>{pricing.fmtMoney(job.price)}</SheetTitle>
        <SheetDescription className={styles.sub}>
          {job.customer}
          {paid ? ` · paid ${opsFormat.timeAgo(job.statusChangedAt)}` : label === "Sent" ? " · payment requested" : " · not requested yet"}
        </SheetDescription>
      </header>
      <div className={base.body}>
        <section className={base.block}>
          <h3>Payment</h3>
          <Rows
            rows={[
              ["Status", paid ? "Paid" : label === "Sent" ? "Waiting for the customer to pay" : "Job done, payment not requested"],
              ["Method", method],
              [paid ? "Paid" : "Job done", when(job.statusChangedAt)],
              ["Invoice sent", job.invoiceSentAt ? `${when(job.invoiceSentAt)}${job.invoiceSentTo ? ` to ${job.invoiceSentTo}` : ""}` : ""],
              ["Viewed", when(job.invoiceViewedAt)],
              ["Direct debit", job.gcPaymentStatus ? job.gcPaymentStatus.replace(/_/g, " ") : ""],
              ["Xero", job.xeroStatus ? job.xeroStatus[0].toUpperCase() + job.xeroStatus.slice(1) : ""],
              ["QuickBooks", job.qboStatus ? job.qboStatus[0].toUpperCase() + job.qboStatus.slice(1) : ""],
            ]}
          />
        </section>
        <ProofOfPayment job={job} readOnly compact />
        <ReviewAsk jobId={job.id} customer={job.customer} status={job.reviewStatus} at={job.reviewRequestedAt} paidAt={job.statusChangedAt} compact />
        <section className={base.block}>
          <h3>Job</h3>
          <Rows
            rows={[
              ["Job", `#${job.num}`],
              ["Service", job.service || "—"],
              ["Date", job.scheduledDate ? `${opsFormat.longDate(job.scheduledDate)}${job.scheduledTime ? `, ${job.scheduledTime}` : ""}` : "Not scheduled"],
              ["Address", job.address],
            ]}
          />
        </section>
        <Lines lines={job.lines} discount={job.discount} gst={job.gst} />
      </div>
      <footer className={base.footer}>
        {tel && (
          <Button asChild variant="outline" className={base.iconOnly}>
            <a href={`tel:${tel}`} aria-label="Call" title="Call">
              <Phone size={15} />
            </a>
          </Button>
        )}
        {job.clientId && (
          <Button asChild variant="outline">
            <Link to={`/clients?c=${job.clientId}`}>
              <UserRound size={15} /> Client
            </Link>
          </Button>
        )}
        <Button asChild>
          <Link to={`/jobs/${job.id}`}>
            {paid ? "Open job" : "Collect payment"} <ArrowRight size={16} />
          </Link>
        </Button>
      </footer>
    </>
  );
}

function QuotePayment({ quote }: { quote: Quote }) {
  return (
    <>
      <header className={`${base.hero} ${styles.hero}`} style={{ ["--crew" as string]: "var(--primary)" }}>
        <div className={base.heroTop}>
          <span className={base.num}>{quote.num}</span>
          <StatusBadge quote={quote.status} solid />
        </div>
        <SheetTitle className={styles.amount}>{pricing.fmtMoney(quote.price)}</SheetTitle>
        <SheetDescription className={styles.sub}>
          {quote.customer} · {quote.service || "Quote"}
        </SheetDescription>
      </header>
      <div className={base.body}>
        <section className={base.block}>
          <h3>Quote</h3>
          <Rows
            rows={[
              ["Sent", quote.sentAt ? `${when(quote.sentAt)}${quote.sentTo ? ` to ${quote.sentTo}` : ""}` : "Not sent yet"],
              ["Viewed", quote.viewedAt ? when(quote.viewedAt) : "Not opened yet"],
              ["Waiting", opsFormat.timeAgo(quote.statusChangedAt)],
              ["Address", quote.address],
            ]}
          />
        </section>
        <Lines lines={quote.lines} discount={quote.discount} gst={quote.gst} />
      </div>
      <footer className={base.footer}>
        {quote.clientId && (
          <Button asChild variant="outline">
            <Link to={`/clients?c=${quote.clientId}`}>
              <UserRound size={15} /> Client
            </Link>
          </Button>
        )}
        <Button asChild>
          <Link to={`/quotes/${quote.id}`}>
            Open quote <ArrowRight size={16} />
          </Link>
        </Button>
      </footer>
    </>
  );
}
