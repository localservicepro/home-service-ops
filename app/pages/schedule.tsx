import { useMemo, useState } from "react";
import { Helmet } from "react-helmet";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { CalendarDays, CircleDollarSign, UserRoundX, Briefcase, Map as MapIcon, Plus, ClipboardCheck } from "lucide-react";
import type { Job } from "../endpoints/ops/snapshot_GET.schema";
import { useOpsData } from "../helpers/useOpsData";
import { useRole } from "../helpers/useRole";
import { opsFormat } from "../helpers/opsFormat";
import { pricing } from "../helpers/pricing";
import { PageHeader } from "../components/PageHeader";
import { MonthCalendar } from "../components/MonthCalendar";
import { ScheduleMonth, JOB_DRAG, canMove } from "../components/ScheduleMonth";
import { JobFormSheet } from "../components/JobFormSheet";
import { BookingSheet } from "../components/BookingSheet";
import { ReadyToBookSheet, type ReadyPick } from "../components/ReadyToBookSheet";
import { readyToBook } from "../helpers/readyToBook";
import type { Quote } from "../endpoints/ops/snapshot_GET.schema";
import { postJobsSave } from "../endpoints/jobs/save_POST.schema";
import { useOpsMutation } from "../helpers/useOpsMutation";
import { JobDrawer } from "../components/JobDrawer";
import { StatusBadge } from "../components/StatusBadge";
import { Initials } from "../components/Initials";
import { EmptyState } from "../components/EmptyState";
import { Skeleton } from "../components/Skeleton";
import { Button } from "../components/Button";
import styles from "./schedule.module.css";

const byTime = (a: Job, b: Job) => opsFormat.timeMinutes(a.scheduledTime) - opsFormat.timeMinutes(b.scheduledTime);

export default function SchedulePage() {
  const { data } = useOpsData();
  const { role, crewId } = useRole();
  const today = opsFormat.todayISO();
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState(today);
  const [crewFilter, setCrewFilter] = useState<number | "none" | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  // Booking form: a new job on a day, or editing the open one.
  const [form, setForm] = useState<{ date: string; job?: Job; book?: boolean } | null>(null);
  // Booking starts by picking who's waiting (accepted quotes, requests…), or a new job.
  const [ready, setReady] = useState<string | null>(null);
  const [quoteBook, setQuoteBook] = useState<{ quote: Quote; date: string } | null>(null);

  const mine = role === "crew" && crewId != null;
  const staff = data?.staff ?? [];
  const staffById = useMemo(() => new Map(staff.map((s) => [s.id, s])), [staff]);

  const jobs = useMemo(
    () =>
      (data?.jobs ?? []).filter(
        (j) =>
          j.status !== "Cancelled" &&
          j.scheduledDate &&
          (!mine || j.staffId === crewId) &&
          (crewFilter == null || (crewFilter === "none" ? !j.staffId : j.staffId === crewFilter)),
      ),
    [data, mine, crewId, crewFilter],
  );
  const jobsByDay = useMemo(() => {
    const m = new Map<string, Job[]>();
    for (const j of jobs) m.set(j.scheduledDate!, [...(m.get(j.scheduledDate!) ?? []), j]);
    for (const list of m.values()) list.sort(byTime);
    return m;
  }, [jobs]);
  const counts = useMemo(() => Object.fromEntries([...jobsByDay].map(([d, l]) => [d, l.length])), [jobsByDay]);

  const monthKey = month.slice(0, 7);
  const monthJobs = jobs.filter((j) => j.scheduledDate!.startsWith(monthKey));
  const monthValue = monthJobs.reduce((a, j) => a + j.price, 0);
  const unassigned = monthJobs.filter((j) => !j.staffId && j.status !== "Done" && j.status !== "Paid").length;
  const busyDays = new Set(monthJobs.map((j) => j.scheduledDate)).size;

  const day = jobsByDay.get(selected) ?? [];
  const dayValue = day.reduce((a, j) => a + j.price, 0);
  const openJob = openId ? (data?.jobs.find((j) => j.id === openId) ?? null) : null;
  const goToday = () => { setSelected(today); setMonth(today); };
  const canBook = !mine && role !== "crew";
  const waiting = useMemo(() => (data ? readyToBook(data.jobs, data.quotes) : []), [data]);
  // With no one waiting, go straight to a new job.
  const newBooking = (date: string) => (waiting.length ? setReady(date) : setForm({ date }));
  const pick = (p: ReadyPick) => {
    const date = ready ?? selected;
    setReady(null);
    if (p.kind === "new") setForm({ date });
    else if (p.kind === "job") setForm({ date, job: p.job, book: true });
    else setQuoteBook({ quote: p.quote, date });
  };
  const crewPick = typeof crewFilter === "number" ? crewFilter : null;

  // Drag a job to another day: keeps its time and crew, with an Undo.
  const move = useOpsMutation(postJobsSave);
  const moveJob = (jobId: number, date: string) => {
    const j = data?.jobs.find((x) => x.id === jobId);
    if (!j || j.scheduledDate === date || !canMove(j)) return;
    const from = j.scheduledDate;
    move.mutate(
      { id: j.id, scheduledDate: date },
      {
        onSuccess: () => {
          setSelected(date);
          toast.success(`${j.service || "Job"} moved to ${opsFormat.dateLabel(date)}`, {
            description: `${j.customer}${j.scheduledTime ? ` · ${j.scheduledTime}` : ""}. Reminders are re-sent for the new day.`,
            action: from ? { label: "Undo", onClick: () => move.mutate({ id: j.id, scheduledDate: from }) } : undefined,
          });
        },
      },
    );
  };

  return (
    <div>
      <Helmet>
        <title>Schedule · Local Service Pro</title>
      </Helmet>
      <PageHeader
        title="Schedule"
        subtitle={mine ? "Your booked jobs" : "All crew bookings"}
        right={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
            {(selected !== today || monthKey !== today.slice(0, 7)) && (
              <Button variant="secondary" size="sm" onClick={goToday}>
                Today
              </Button>
            )}
            {!mine && (
              <Button asChild variant="outline" size="sm">
                <Link to={selected === today ? "/dispatch" : `/dispatch?date=${selected}`}>
                  <MapIcon size={14} /> Map & routes
                </Link>
              </Button>
            )}
            {canBook && data && (
              <Button size="sm" onClick={() => newBooking(selected)}>
                <Plus size={15} /> New<span className={styles.wideOnly}>&nbsp;booking</span>
              </Button>
            )}
          </div>
        }
      />

      <div className={styles.page}>
        {!mine && (
          <div className={styles.toolbar}>
            <div className={styles.stats}>
              <span><Briefcase size={15} /> <b>{monthJobs.length}</b> jobs this month</span>
              <span><CircleDollarSign size={15} /> <b>{pricing.moneyShort(monthValue)}</b> booked</span>
              <span><CalendarDays size={15} /> <b>{busyDays}</b> working days</span>
              {canBook && waiting.length > 0 && (
                <button type="button" className={styles.ready} onClick={() => setReady(selected)}>
                  <ClipboardCheck size={15} /> <b>{waiting.length}</b> ready to book
                </button>
              )}
              {unassigned > 0 && (
                <button type="button" className={styles.warn} onClick={() => setCrewFilter("none")}>
                  <UserRoundX size={15} /> <b>{unassigned}</b> unassigned
                </button>
              )}
            </div>
            {staff.length > 0 && (
              <div className={styles.crew} role="group" aria-label="Filter by crew">
                <button type="button" className={crewFilter == null ? styles.crewOn : styles.crewChip} onClick={() => setCrewFilter(null)}>All crew</button>
                {staff.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={crewFilter === s.id ? styles.crewOn : styles.crewChip}
                    onClick={() => setCrewFilter(crewFilter === s.id ? null : s.id)}
                  >
                    <span className={styles.dot} style={{ background: s.color }} /> {s.name.split(" ")[0]}
                  </button>
                ))}
                <button type="button" className={crewFilter === "none" ? styles.crewOn : styles.crewChip} onClick={() => setCrewFilter(crewFilter === "none" ? null : "none")}>
                  <span className={styles.dot} /> Unassigned
                </button>
              </div>
            )}
          </div>
        )}

        <div className={styles.body}>
          <div className={styles.calCol}>
            {data ? (
              <>
                <ScheduleMonth
                  className={styles.bigCal}
                  month={month}
                  onMonthChange={setMonth}
                  selected={selected}
                  onSelect={setSelected}
                  jobsByDay={jobsByDay}
                  staffById={staffById}
                  onOpenJob={(j) => setOpenId(j.id)}
                  onAdd={canBook ? newBooking : undefined}
                  onMoveJob={canBook ? moveJob : undefined}
                />
                <MonthCalendar className={styles.smallCal} month={month} onMonthChange={setMonth} selected={selected} onSelect={setSelected} counts={counts} />
              </>
            ) : (
              <Skeleton className={styles.calSkel} />
            )}
          </div>

          <aside className={styles.agenda}>
            <div className={styles.agendaHead}>
              <div>
                <span className={styles.eyebrow}>{selected === today ? "Today" : opsFormat.dateLabel(selected)}</span>
                <h2>{opsFormat.longDate(selected)}</h2>
              </div>
              <div className={styles.headRight}>
                {day.length > 0 && (
                  <div className={styles.dayMeta}>
                    <span className={styles.dayCount}>
                      <b>{day.length}</b> job{day.length === 1 ? "" : "s"}
                    </span>
                    <span>{pricing.moneyShort(dayValue)}</span>
                  </div>
                )}
                {canBook && data && (
                  <Button variant="outline" size="sm" onClick={() => newBooking(selected)} aria-label={`Book a job on ${opsFormat.longDate(selected)}`}>
                    <Plus size={14} /> Book
                  </Button>
                )}
              </div>
            </div>
            <div className={styles.list}>
              {!data ? (
                <Skeleton className={styles.cardSkel} />
              ) : day.length ? (
                day.map((j) => {
                  const st = j.staffId ? staffById.get(j.staffId) : undefined;
                  const t = opsFormat.splitTime(j.scheduledTime);
                  return (
                    <button
                      key={j.id}
                      type="button"
                      className={styles.item}
                      style={{ ["--c" as string]: st?.color ?? "var(--border)" }}
                      onClick={() => setOpenId(j.id)}
                      draggable={canBook && canMove(j)}
                      onDragStart={(e) => {
                        e.dataTransfer.setData(JOB_DRAG, String(j.id));
                        e.dataTransfer.effectAllowed = "move";
                      }}
                    >
                      <span className={styles.time}><b>{t.time}</b><small>{t.ampm}</small></span>
                      <span className={styles.itemText}>
                        <b>{j.service || "Job"}</b>
                        <small>{j.customer}{j.address ? ` · ${j.address.split(",").slice(-1)[0].trim()}` : ""}</small>
                        <span className={styles.itemFoot}>
                          <StatusBadge status={j.status} />
                          {st ? (
                            <span className={styles.who}><Initials name={st.name} color={st.color} size={20} /> {st.name.split(" ")[0]}</span>
                          ) : (
                            <span className={styles.who}>Unassigned</span>
                          )}
                        </span>
                      </span>
                      <span className={styles.amount}>{pricing.moneyShort(j.price)}</span>
                    </button>
                  );
                })
              ) : (
                <EmptyState
                  title="Nothing booked"
                  body={canBook ? `Book a job on ${opsFormat.dateLabel(selected)}, or pick another day.` : "Pick another day."}
                  action={
                    canBook && data ? (
                      <Button size="sm" onClick={() => newBooking(selected)}>
                        <Plus size={15} /> Book a job
                      </Button>
                    ) : undefined
                  }
                />
              )}
            </div>
          </aside>
        </div>
      </div>

      <JobDrawer
        job={openJob}
        staff={openJob?.staffId ? staffById.get(openJob.staffId) : undefined}
        client={openJob?.clientId ? data?.clients.find((c) => c.id === openJob.clientId) : undefined}
        onOpenChange={(o) => !o && setOpenId(null)}
        onEdit={
          canBook && openJob
            ? () => {
                setForm({ date: openJob.scheduledDate ?? selected, job: openJob });
                setOpenId(null);
              }
            : undefined
        }
      />

      {data && (
        <JobFormSheet
          open={!!form}
          onOpenChange={(o) => !o && setForm(null)}
          job={form?.job}
          data={data}
          book={form?.book}
          initialDate={form?.date}
          initialStaffId={crewPick}
          onCreated={(id) => {
            if (form?.date) setSelected(form.date);
            setOpenId(id);
          }}
        />
      )}

      {data && canBook && (
        <ReadyToBookSheet open={!!ready} onOpenChange={(o) => !o && setReady(null)} date={ready ?? selected} jobs={data.jobs} quotes={data.quotes} onPick={pick} />
      )}
      {data && quoteBook && (
        <BookingSheet
          open={!!quoteBook}
          onOpenChange={(o) => !o && setQuoteBook(null)}
          quote={quoteBook.quote}
          data={data}
          initialDate={quoteBook.date}
          initialStaffId={crewPick}
          onBooked={(id) => {
            setSelected(quoteBook.date);
            setMonth(quoteBook.date);
            setOpenId(id);
          }}
        />
      )}
    </div>
  );
}
