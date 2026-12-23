import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CalendarDays, Eye, FileText, Mail, MapPin, MessageSquare, Navigation, Pencil, Phone, Plus } from "lucide-react";
import type { Client, Job, Quote } from "../endpoints/ops/snapshot_GET.schema";
import type { ClientStats } from "../helpers/clientStats";
import { opsFormat } from "../helpers/opsFormat";
import { pricing } from "../helpers/pricing";
import { inboxLink } from "../helpers/useInbox";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "./Sheet";
import { Initials } from "./Initials";
import { StatusBadge } from "./StatusBadge";
import { Button } from "./Button";
import { PropertyAreas } from "./PropertyAreas";
import { PlacesMap } from "./PlacesMap";
import { StreetViewPhoto, useOpenStreetView } from "./StreetViewPhoto";
import { usePlaces } from "../helpers/usePlaces";
import base from "./JobDrawer.module.css";
import styles from "./ClientDrawer.module.css";

// Slide-out panel with a client at a glance: contact, their properties on a map, money, the next
// visit and recent jobs. "Full details" opens the client page.
export function ClientDrawer({
  client,
  stats,
  onOpenChange,
  onEdit,
  onNewQuote,
  onNewJob,
}: {
  client: Client | null;
  stats: ClientStats | null;
  onOpenChange: (open: boolean) => void;
  onEdit: () => void;
  /** New quote / job for this client, opened over the list (no page change). */
  onNewQuote: () => void;
  onNewJob: () => void;
}) {
  const tel = client?.phone.replace(/\s/g, "");
  const addresses = client?.addresses ?? [];
  const places = usePlaces(addresses);
  // Street View: which property's photo shows, and the map's Street View when opened.
  const [sel, setSel] = useState(0);
  const [sv, setSv] = useState<{ lat: number; lng: number; key: number } | null>(null);
  useEffect(() => {
    setSel(0);
    setSv(null);
  }, [client?.id]);
  const mapRef = useRef<HTMLDivElement>(null);
  const openSv = useOpenStreetView((x) => {
    setSv(x);
    mapRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  });
  const selAddr = addresses[Math.min(sel, Math.max(0, addresses.length - 1))] ?? "";
  const selAt = selAddr ? places.at(selAddr) : null;
  const chat = client?.phone ? inboxLink(client.phone) : null;
  return (
    <Sheet open={!!client} onOpenChange={onOpenChange}>
      <SheetContent side="right" className={`${base.drawer} ${styles.drawer}`}>
        {client && stats && (
          <>
            <header className={`${base.hero} ${styles.hero}`} style={{ ["--crew" as string]: "var(--primary)" }}>
              <div className={styles.heroTop}>
                <Initials name={client.name} size={48} />
                <div className={styles.heroText}>
                  <SheetTitle className={styles.name}>{client.name}</SheetTitle>
                  <SheetDescription className={styles.sub}>
                    {stats.lastVisit ? `Last visit ${opsFormat.dateLabel(stats.lastVisit)}` : stats.jobCount ? "No visits yet" : "New client"}
                    {client.hasDirectDebit ? " · Direct debit" : ""}
                  </SheetDescription>
                </div>
              </div>
              <dl className={styles.kpis}>
                <div>
                  <dt>Jobs</dt>
                  <dd>{stats.jobCount}</dd>
                </div>
                <div>
                  <dt>Paid</dt>
                  <dd>{pricing.moneyShort(stats.paid)}</dd>
                </div>
                <div>
                  <dt>Owing</dt>
                  <dd className={stats.owing ? styles.owing : ""}>{pricing.moneyShort(stats.owing)}</dd>
                </div>
                <div>
                  <dt>Quotes</dt>
                  <dd>{stats.openQuotes ? `${stats.openQuotes} open` : "None"}</dd>
                </div>
              </dl>
            </header>

            <div className={base.body}>
              <section className={base.block}>
                <h3>Contact</h3>
                <div className={styles.contact}>
                  <span>
                    <Phone size={14} /> {client.phone || "No phone"}
                  </span>
                  <span>
                    <Mail size={14} /> {client.email || "No email"}
                  </span>
                </div>
                {(tel || client.email) && (
                  <div className={base.quick}>
                    {tel && (
                      <a href={`tel:${tel}`}>
                        <Phone size={15} /> Call
                      </a>
                    )}
                    {chat ? (
                      <Link to={chat} className={styles.quickLink}>
                        <MessageSquare size={15} /> Message
                      </Link>
                    ) : (
                      tel && (
                        <a href={`sms:${tel}`}>
                          <MessageSquare size={15} /> Text
                        </a>
                      )
                    )}
                    {client.email && (
                      <a href={`mailto:${client.email}`}>
                        <Mail size={15} /> Email
                      </a>
                    )}
                  </div>
                )}
              </section>

              <section className={base.block}>
                <h3>
                  {client.addresses.length > 1 ? `${client.addresses.length} properties` : "Property"}
                </h3>
                <div ref={mapRef}>
                  <PlacesMap addresses={client.addresses} streetView={sv} onStreetViewClose={() => setSv(null)} />
                </div>
                <StreetViewPhoto at={selAt} label={addresses.length > 1 ? `${sel + 1}` : undefined} onOpen={() => openSv(selAt, selAddr)} className={styles.photo} />
                {client.addresses.length > 0 && (
                  <ol className={styles.props}>
                    {client.addresses.map((a, i) => (
                      <li key={`${a}-${i}`} className={addresses.length > 1 && i === sel ? styles.propOn : undefined}>
                        {client.addresses.length > 1 ? <b>{i + 1}</b> : <MapPin size={15} />}
                        <span>{a}</span>
                        <a href={opsFormat.dirUrl(a)} target="_blank" rel="noreferrer" aria-label="Directions" title="Directions">
                          <Navigation size={14} />
                        </a>
                        <button
                          type="button"
                          aria-label="Street View"
                          title="Street View"
                          onClick={() => {
                            setSel(i);
                            openSv(places.at(a), a);
                          }}
                        >
                          <Eye size={14} />
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              </section>

              <section className={base.block}>
                <h3>Measured areas</h3>
                <PropertyAreas client={client} />
              </section>

              {stats.next && (
                <section className={base.block}>
                  <h3>Next visit</h3>
                  <JobLine job={stats.next} />
                </section>
              )}

              <section className={base.block}>
                <h3>Recent jobs</h3>
                {stats.jobs.length ? (
                  <ul className={styles.jobs}>
                    {stats.jobs.slice(0, 6).map((j) => (
                      <li key={j.id}>
                        <JobLine job={j} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={base.muted}>No jobs yet.</p>
                )}
                {stats.jobs.length > 6 && <p className={styles.more}>And {stats.jobs.length - 6} more on the full page.</p>}
              </section>

              {stats.quotes.length > 0 && (
                <section className={base.block}>
                  <h3>Quotes</h3>
                  <ul className={styles.jobs}>
                    {stats.quotes.slice(0, 4).map((q) => (
                      <li key={q.id}>
                        <QuoteLine quote={q} />
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>

            <footer className={base.footer}>
              <Button variant="outline" aria-label="Edit client" title="Edit client" onClick={onEdit}>
                <Pencil size={15} />
              </Button>
              <Button variant="outline" onClick={onNewQuote}>
                <FileText size={15} /> Quote
              </Button>
              <Button variant="outline" onClick={onNewJob}>
                <Plus size={15} /> Job
              </Button>
              <Button asChild>
                <Link to={`/clients/${client.id}`}>
                  Details <ArrowRight size={16} />
                </Link>
              </Button>
            </footer>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function JobLine({ job }: { job: Job }) {
  return (
    <Link to={`/jobs/${job.id}`} className={styles.line}>
      <span className={styles.lineDate}>
        <CalendarDays size={13} /> {job.scheduledDate ? opsFormat.dateLabel(job.scheduledDate) : "Not booked"}
      </span>
      <span className={styles.lineMain}>{job.service || `Job #${job.num}`}</span>
      <StatusBadge status={job.status} />
      <b>{pricing.fmtMoney(job.price)}</b>
    </Link>
  );
}

function QuoteLine({ quote }: { quote: Quote }) {
  return (
    <Link to={`/quotes/${quote.id}`} className={styles.line}>
      <span className={styles.lineDate}>{quote.num}</span>
      <span className={styles.lineMain}>{quote.service || "Quote"}</span>
      <StatusBadge quote={quote.status} />
      <b>{pricing.fmtMoney(quote.price)}</b>
    </Link>
  );
}
