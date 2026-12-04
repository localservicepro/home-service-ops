import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet";
import { Settings2, Banknote, CreditCard, Landmark, Clock, ChevronRight, Search, FileText } from "lucide-react";
import type { Job, Quote } from "../endpoints/ops/snapshot_GET.schema";
import { useOpsData } from "../helpers/useOpsData";
import { opsFormat } from "../helpers/opsFormat";
import { pricing } from "../helpers/pricing";
import { PageHeader } from "../components/PageHeader";
import { StatusBadge } from "../components/StatusBadge";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { EmptyState } from "../components/EmptyState";
import { Skeleton } from "../components/Skeleton";
import { PaymentDrawer, PayPill, payLabel, type PaymentItem } from "../components/PaymentDrawer";
import ui from "../components/ListPage.module.css";
import styles from "./payments.module.css";

type Tab = "transactions" | "invoices" | "pending" | "quotes";
const METHOD_ICON = { cash: Banknote, online: CreditCard, bank: Landmark } as const;
const TABS: { k: Tab; label: string }[] = [
  { k: "transactions", label: "Payments received" },
  { k: "pending", label: "To collect" },
  { k: "invoices", label: "All invoices" },
  { k: "quotes", label: "Quotes" },
];

const byChanged = (a: { statusChangedAt: Date }, b: { statusChangedAt: Date }) => new Date(b.statusChangedAt).getTime() - new Date(a.statusChangedAt).getTime();
const shortDate = (d: Date | string) => new Date(d).toLocaleDateString("en-AU", { day: "numeric", month: "short" });

export default function PaymentsPage() {
  const { data } = useOpsData();
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some((t) => t.k === params.get("tab")) ? params.get("tab") : "transactions") as Tab;
  const setTab = (t: Tab) => setParams(t === "transactions" ? {} : { tab: t }, { replace: true });
  const [q, setQ] = useState("");
  const [item, setItem] = useState<PaymentItem | null>(null);

  const d = useMemo(() => {
    if (!data) return null;
    const paid = data.jobs.filter((j) => j.status === "Paid").sort(byChanged);
    const pending = data.jobs.filter((j) => j.status === "Done").sort(byChanged);
    const invoices = [...pending, ...paid].sort(byChanged);
    const quotes = data.quotes.filter((x) => x.status === "Awaiting").sort(byChanged);
    const month = opsFormat.todayISO().slice(0, 7);
    const lastMonth = opsFormat.addDays(`${month}-01`, -1).slice(0, 7);
    const inMonth = (m: string) => paid.filter((j) => opsFormat.toISO(new Date(j.statusChangedAt)).startsWith(m)).reduce((a, j) => a + j.price, 0);
    return {
      paid,
      pending,
      invoices,
      quotes,
      collectedMonth: inMonth(month),
      collectedLast: inMonth(lastMonth),
      allTime: paid.reduce((a, j) => a + j.price, 0),
      outstanding: pending.reduce((a, j) => a + j.price, 0),
      quoted: quotes.reduce((a, x) => a + x.price, 0),
    };
  }, [data]);

  const needle = q.trim().toLowerCase();
  const match = (s: string) => !needle || s.toLowerCase().includes(needle);
  const jobs = !d ? [] : (tab === "transactions" ? d.paid : tab === "pending" ? d.pending : d.invoices).filter((j) => match(`${j.customer} ${j.num} ${opsFormat.invoiceNum(j.num)} ${j.service} ${j.address}`));
  const quotes = !d ? [] : d.quotes.filter((x) => match(`${x.customer} ${x.num} ${x.service} ${x.address}`));
  const count = tab === "quotes" ? quotes.length : jobs.length;
  const total = tab === "quotes" ? quotes.reduce((a, x) => a + x.price, 0) : jobs.reduce((a, j) => a + j.price, 0);
  const isOpen = (k: "job" | "quote", id: number) => item?.kind === k && (k === "job" ? item.kind === "job" && item.job.id === id : item.kind === "quote" && item.quote.id === id);

  const trend = d && d.collectedLast > 0 && d.collectedMonth > 0 ? Math.round(((d.collectedMonth - d.collectedLast) / d.collectedLast) * 100) : null;

  const jobRow = (j: Job) => {
    const Icon = j.payMethod ? METHOD_ICON[j.payMethod] : Clock;
    const label = payLabel(j);
    const paid = j.status === "Paid";
    return (
      <button key={j.id} type="button" className={`${ui.row} ${isOpen("job", j.id) ? ui.rowOn : ""}`} onClick={() => setItem({ kind: "job", job: j })}>
        <span className={ui.who}>
          <span className={`${ui.icon} ${paid ? styles.iconPaid : styles.iconDue}`}>
            <Icon size={16} />
          </span>
          <span>
            <b>{j.customer}</b>
            <small>
              {opsFormat.invoiceNum(j.num)}
              <span className={styles.sm}> · {j.service || "Service"}</span>
            </small>
          </span>
        </span>
        <span className={`${ui.cell} ${ui.wide}`}>{j.service || "—"}</span>
        <span className={`${ui.cell} ${ui.wide} ${ui.mid}`}>{paid ? opsFormat.methodLabel(j.payMethod) || "Payment" : label === "Sent" ? `${opsFormat.methodLabel(j.payMethod) || "Payment"} requested` : "Not requested"}</span>
        <span className={`${ui.cell} ${ui.wide}`} title={new Date(j.statusChangedAt).toLocaleString("en-AU")}>
          {shortDate(j.statusChangedAt)}
        </span>
        <span className={`${ui.cell} ${ui.wide}`}>
          <PayPill job={j} />
        </span>
        <span className={`${ui.cell} ${ui.right} ${ui.wide} ${ui.money} ${paid ? ui.moneyGood : ""}`}>{pricing.fmtMoney(j.price)}</span>
        <ChevronRight size={16} className={`${ui.chev} ${ui.wide}`} />
        <span className={ui.narrow}>
          <b className={`${ui.money} ${paid ? ui.moneyGood : ""}`}>{pricing.fmtMoney(j.price)}</b>
          <span>
            {label === "Paid" ? "" : `${label} · `}
            {shortDate(j.statusChangedAt)}
          </span>
        </span>
      </button>
    );
  };

  const quoteRow = (x: Quote) => (
    <button key={x.id} type="button" className={`${ui.row} ${isOpen("quote", x.id) ? ui.rowOn : ""}`} onClick={() => setItem({ kind: "quote", quote: x })}>
      <span className={ui.who}>
        <span className={`${ui.icon} ${styles.iconQuote}`}>
          <FileText size={16} />
        </span>
        <span>
          <b>{x.customer}</b>
          <small>
            {x.num}
            <span className={styles.sm}> · {x.service || "Quote"}</span>
          </small>
        </span>
      </span>
      <span className={`${ui.cell} ${ui.wide}`}>{x.service || "—"}</span>
      <span className={`${ui.cell} ${ui.wide} ${ui.mid}`}>{x.viewedAt ? `Viewed ${opsFormat.timeAgo(x.viewedAt)}` : x.sentAt ? "Not opened yet" : "Not sent"}</span>
      <span className={`${ui.cell} ${ui.wide}`}>{shortDate(x.sentAt ?? x.statusChangedAt)}</span>
      <span className={`${ui.cell} ${ui.wide}`}>
        <StatusBadge quote={x.status} />
      </span>
      <span className={`${ui.cell} ${ui.right} ${ui.wide} ${ui.money}`}>{pricing.fmtMoney(x.price)}</span>
      <ChevronRight size={16} className={`${ui.chev} ${ui.wide}`} />
      <span className={ui.narrow}>
        <b className={ui.money}>{pricing.fmtMoney(x.price)}</b>
        <span>Sent {shortDate(x.sentAt ?? x.statusChangedAt)}</span>
      </span>
    </button>
  );

  const empty =
    tab === "transactions"
      ? { title: needle ? "No payments match" : "No payments yet", body: "Jobs marked as paid show up here." }
      : tab === "pending"
        ? { title: needle ? "Nothing matches" : "All paid up", body: "Nothing waiting to be collected." }
        : tab === "invoices"
          ? { title: needle ? "No invoices match" : "No invoices yet", body: "An invoice is ready once a job is marked done." }
          : { title: needle ? "No quotes match" : "No quotes waiting for a reply", body: "" };

  return (
    <div>
      <Helmet>
        <title>Payments · Local Service Pro</title>
      </Helmet>
      <PageHeader
        title="Payments"
        subtitle="Money in, invoices to collect and quotes out"
        right={
          <Button asChild variant="outline">
            <Link to="/settings/payments">
              <Settings2 size={16} /> Payment settings
            </Link>
          </Button>
        }
      />
      <div className={ui.page}>
        <div className={ui.kpis}>
          <button type="button" className={`${ui.kpi} ${styles.kpiHero}`} onClick={() => setTab("transactions")}>
            <span className={ui.kpiLbl}>Collected this month</span>
            <span className={ui.kpiNum}>{d ? pricing.fmtMoney(d.collectedMonth) : "–"}</span>
            <span className={ui.kpiSub}>
              {trend == null ? `${pricing.moneyShort(d?.collectedLast ?? 0)} last month` : `${trend >= 0 ? "Up" : "Down"} ${Math.abs(trend)}% on last month`}
            </span>
          </button>
          <button type="button" className={ui.kpi} onClick={() => setTab("pending")}>
            <span className={ui.kpiLbl}>To collect</span>
            <span className={`${ui.kpiNum} ${d?.outstanding ? ui.warn : ""}`}>{d ? pricing.moneyShort(d.outstanding) : "–"}</span>
            <span className={ui.kpiSub}>
              {d?.pending.length ?? 0} invoice{d?.pending.length === 1 ? "" : "s"}
            </span>
          </button>
          <button type="button" className={ui.kpi} onClick={() => setTab("quotes")}>
            <span className={ui.kpiLbl}>Quoted</span>
            <span className={ui.kpiNum}>{d ? pricing.moneyShort(d.quoted) : "–"}</span>
            <span className={ui.kpiSub}>{d?.quotes.length ?? 0} awaiting a reply</span>
          </button>
          <button type="button" className={ui.kpi} onClick={() => setTab("transactions")}>
            <span className={ui.kpiLbl}>Paid all time</span>
            <span className={`${ui.kpiNum} ${ui.good}`}>{d ? pricing.moneyShort(d.allTime) : "–"}</span>
            <span className={ui.kpiSub}>
              {d?.paid.length ?? 0} paid job{d?.paid.length === 1 ? "" : "s"}
            </span>
          </button>
        </div>

        <div className={ui.toolbar}>
          <div className={ui.seg} role="tablist" aria-label="Show">
            {TABS.map((t) => {
              const n = !d ? 0 : t.k === "transactions" ? d.paid.length : t.k === "pending" ? d.pending.length : t.k === "invoices" ? d.invoices.length : d.quotes.length;
              return (
                <button key={t.k} type="button" role="tab" aria-selected={tab === t.k} className={tab === t.k ? ui.segOn : ""} onClick={() => setTab(t.k)}>
                  {t.label} <b>{n}</b>
                </button>
              );
            })}
          </div>
          <div className={ui.search}>
            <Search size={16} />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search client, invoice or service" />
          </div>
        </div>

        <div className={`${ui.table} ${styles.table}`}>
          <div className={ui.head}>
            <span>{tab === "quotes" ? "Quote" : tab === "transactions" ? "Payment" : "Invoice"}</span>
            <span>Service</span>
            <span className={ui.mid}>{tab === "quotes" ? "Seen" : "Method"}</span>
            <span>{tab === "quotes" ? "Sent" : tab === "transactions" ? "Paid" : "Updated"}</span>
            <span>Status</span>
            <span className={ui.right}>Amount</span>
            <span />
          </div>
          {!d ? (
            [0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className={ui.skel} />)
          ) : count ? (
            tab === "quotes" ? quotes.map(quoteRow) : jobs.map(jobRow)
          ) : (
            <EmptyState
              title={empty.title}
              body={empty.body || undefined}
              action={
                tab === "quotes" && !needle ? (
                  <Button asChild size="sm">
                    <Link to="/quotes/new">New quote</Link>
                  </Button>
                ) : undefined
              }
            />
          )}
          {d && count > 0 && (
            <div className={`${ui.foot} ${styles.foot}`}>
              <span>
                {count} {tab === "quotes" ? "quote" : tab === "transactions" ? "payment" : "invoice"}
                {count === 1 ? "" : "s"}
              </span>
              <b>{pricing.fmtMoney(total)}</b>
            </div>
          )}
        </div>
      </div>

      <PaymentDrawer item={item} onOpenChange={(o) => !o && setItem(null)} />
    </div>
  );
}
