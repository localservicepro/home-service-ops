import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet";
import { Plus, Search, ChevronRight } from "lucide-react";
import { useOpsData } from "../helpers/useOpsData";
import { pricing } from "../helpers/pricing";
import { opsFormat } from "../helpers/opsFormat";
import { clientStats } from "../helpers/clientStats";
import { PageHeader } from "../components/PageHeader";
import { Initials } from "../components/Initials";
import { Input } from "../components/Input";
import { Button } from "../components/Button";
import { EmptyState } from "../components/EmptyState";
import { Skeleton } from "../components/Skeleton";
import { ClientSheet } from "../components/ClientSheet";
import { ClientDrawer } from "../components/ClientDrawer";
import { ClientQuickCreate, type QuickCreate } from "../components/ClientQuickCreate";
import ui from "../components/ListPage.module.css";
import styles from "./clients.module.css";

type Sort = "name" | "value" | "recent" | "owing";
const SORTS: [Sort, string][] = [
  ["name", "A–Z"],
  ["recent", "Recent"],
  ["value", "Top paying"],
  ["owing", "Owing"],
];

export default function ClientsPage() {
  const { data } = useOpsData();
  const [create, setCreate] = useState<QuickCreate>(null);
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("name");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const today = opsFormat.todayISO();

  // The open client lives in the address (?c=12), so Back closes the panel.
  const openId = Number(params.get("c")) || null;
  const open = (id: number | null) => setParams(id ? { c: String(id) } : {}, { replace: !id });

  const all = useMemo(() => {
    if (!data) return [];
    return data.clients.map((c) => ({ client: c, stats: clientStats(c, data.jobs, data.quotes, today) }));
  }, [data, today]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = all.filter(({ client: c }) => !needle || `${c.name} ${c.phone} ${c.email} ${c.addresses.join(" ")}`.toLowerCase().includes(needle));
    return list.sort((a, b) =>
      sort === "value"
        ? b.stats.paid - a.stats.paid
        : sort === "owing"
          ? b.stats.owing - a.stats.owing || a.client.name.localeCompare(b.client.name)
          : sort === "recent"
            ? (b.stats.lastVisit ?? "").localeCompare(a.stats.lastVisit ?? "")
            : a.client.name.localeCompare(b.client.name),
    );
  }, [all, q, sort]);

  const totals = useMemo(() => {
    const cutoff = opsFormat.addDays(today, -90);
    return {
      active: all.filter(({ stats: s }) => s.next || (s.lastVisit && s.lastVisit >= cutoff)).length,
      owing: all.reduce((n, r) => n + r.stats.owing, 0),
      owingCount: all.filter((r) => r.stats.owing > 0).length,
      paid: all.reduce((n, r) => n + r.stats.paid, 0),
    };
  }, [all, today]);

  const current = openId ? all.find((r) => r.client.id === openId) ?? null : null;

  return (
    <div>
      <Helmet>
        <title>Clients · Local Service Pro</title>
      </Helmet>
      <PageHeader
        title="Clients"
        subtitle={data ? `${data.clients.length} on the books` : " "}
        right={
          <Button onClick={() => setAdding(true)}>
            <Plus size={17} /> Add client
          </Button>
        }
      />
      <div className={ui.page}>
        <div className={ui.kpis}>
          <div className={ui.kpi}>
            <span className={ui.kpiLbl}>Clients</span>
            <span className={ui.kpiNum}>{data ? data.clients.length : "–"}</span>
            <span className={ui.kpiSub}>on the books</span>
          </div>
          <div className={ui.kpi}>
            <span className={ui.kpiLbl}>Active</span>
            <span className={ui.kpiNum}>{data ? totals.active : "–"}</span>
            <span className={ui.kpiSub}>visited in 90 days or booked</span>
          </div>
          <button type="button" className={ui.kpi} onClick={() => setSort("owing")}>
            <span className={ui.kpiLbl}>Owing</span>
            <span className={`${ui.kpiNum} ${totals.owing ? ui.warn : ""}`}>{pricing.moneyShort(totals.owing)}</span>
            <span className={ui.kpiSub}>
              {totals.owingCount} client{totals.owingCount === 1 ? "" : "s"}
            </span>
          </button>
          <button type="button" className={ui.kpi} onClick={() => setSort("value")}>
            <span className={ui.kpiLbl}>Paid all time</span>
            <span className={`${ui.kpiNum} ${ui.good}`}>{pricing.moneyShort(totals.paid)}</span>
            <span className={ui.kpiSub}>from every client</span>
          </button>
        </div>

        <div className={ui.toolbar}>
          <div className={ui.seg} role="radiogroup" aria-label="Sort clients">
            {SORTS.map(([k, label]) => (
              <button key={k} type="button" role="radio" aria-checked={sort === k} className={sort === k ? ui.segOn : ""} onClick={() => setSort(k)}>
                {label}
              </button>
            ))}
          </div>
          <div className={ui.search}>
            <Search size={16} />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search clients" />
          </div>
        </div>

        <div className={`${ui.table} ${styles.table}`}>
          <div className={ui.head}>
            <span>Client</span>
            <span>Property</span>
            <span className={`${ui.right} ${ui.mid}`}>Jobs</span>
            <span>Last visit</span>
            <span className={ui.mid}>Next visit</span>
            <span className={ui.right}>Owing</span>
            <span className={ui.right}>Paid</span>
            <span />
          </div>
          {!data ? (
            [0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className={ui.skel} />)
          ) : rows.length ? (
            rows.map(({ client: c, stats: s }) => (
              <button key={c.id} type="button" className={`${ui.row} ${openId === c.id ? ui.rowOn : ""}`} onClick={() => open(c.id)}>
                <span className={ui.who}>
                  <Initials name={c.name} size={34} />
                  <span>
                    <b>{c.name}</b>
                    <small>{c.phone || c.email || "No contact details"}</small>
                    <small className={styles.addrSm}>{c.addresses[0] || "No address"}</small>
                  </span>
                </span>
                <span className={`${ui.cell} ${ui.wide}`} title={c.addresses.join("\n")}>
                  {c.addresses[0] || "—"}
                  {c.addresses.length > 1 && <em className={styles.more}>+{c.addresses.length - 1}</em>}
                </span>
                <span className={`${ui.cell} ${ui.right} ${ui.wide} ${ui.mid}`}>{s.jobCount}</span>
                <span className={`${ui.cell} ${ui.wide}`}>{s.lastVisit ? opsFormat.dateLabel(s.lastVisit) : "—"}</span>
                <span className={`${ui.cell} ${ui.wide} ${ui.mid}`}>{s.next?.scheduledDate ? opsFormat.dateLabel(s.next.scheduledDate) : "—"}</span>
                <span className={`${ui.cell} ${ui.right} ${ui.wide} ${s.owing ? ui.moneyDue : ""}`}>{s.owing ? pricing.fmtMoney(s.owing) : "—"}</span>
                <span className={`${ui.cell} ${ui.right} ${ui.wide} ${ui.money}`}>{s.paid ? pricing.fmtMoney(s.paid) : "—"}</span>
                <ChevronRight size={16} className={`${ui.chev} ${ui.wide}`} />
                <span className={ui.narrow}>
                  <b className={ui.money}>{s.paid ? pricing.moneyShort(s.paid) : ""}</b>
                  {s.owing ? <span className={ui.moneyDue}>{pricing.moneyShort(s.owing)} owing</span> : <span>{s.jobCount} job{s.jobCount === 1 ? "" : "s"}</span>}
                </span>
              </button>
            ))
          ) : (
            <EmptyState
              title={q ? "No clients match" : "No clients yet"}
              action={
                <Button size="sm" onClick={() => setAdding(true)}>
                  Add a client
                </Button>
              }
            />
          )}
          {data && rows.length > 0 && (
            <div className={ui.foot}>
              {rows.length === data.clients.length ? `${rows.length} client${rows.length === 1 ? "" : "s"}` : `${rows.length} of ${data.clients.length} clients`}
            </div>
          )}
        </div>
      </div>

      <ClientDrawer
        client={current?.client ?? null}
        stats={current?.stats ?? null}
        onOpenChange={(o) => !o && open(null)}
        onEdit={() => setEditing(true)}
        onNewQuote={() => setCreate("quote")}
        onNewJob={() => setCreate("job")}
      />
      {data && current && <ClientQuickCreate data={data} clientId={current.client.id} open={create} onClose={() => setCreate(null)} />}
      <ClientSheet open={adding} onOpenChange={setAdding} />
      {current && <ClientSheet open={editing} onOpenChange={setEditing} client={current.client} />}
    </div>
  );
}
