import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet";
import { Search, Clock, ChevronRight, LifeBuoy, PlayCircle, BookOpen } from "lucide-react";
import { GUIDES, searchGuides } from "../guides";
import { CATEGORIES } from "../guides/categories";
import type { Guide } from "../guides/types";
import { useRole } from "../helpers/useRole";
import { PageHeader } from "../components/PageHeader";
import { Input } from "../components/Input";
import styles from "./guides.module.css";

// The in-app knowledge base: every feature, how it works and how to use it.
const START_HERE = ["app-tour", "setup-checklist", "quote-to-paid", "schedule-overview", "collect-payment", "crew-day"];
const START_CREW = ["crew-day", "collect-payment", "card-qr", "bank-proof", "directions", "android-app"];

export function useGuidesForMe() {
  const { role } = useRole();
  const crew = role === "crew";
  // Crew see the guides for their part of the app; the office sees everything.
  return useMemo(() => (crew ? GUIDES.filter((g) => g.audience !== "office") : GUIDES), [crew]);
}

export const hasDemo = (g: Guide) => g.blocks.some((b) => "video" in b);

export function GuideCard({ g, showCategory }: { g: Guide; showCategory?: boolean }) {
  const cat = CATEGORIES.find((c) => c.key === g.category)!;
  return (
    <Link to={`/guides/${g.slug}`} className={styles.card}>
      {g.cover && <img src={`/guides/${g.cover}`} alt="" loading="lazy" className={styles.cardImg} />}
      <span className={styles.cardBody}>
        {showCategory && <span className={styles.cardCat}>{cat.title}</span>}
        <b>{g.title}</b>
        <small>{g.summary}</small>
        <span className={styles.cardMeta}>
          <Clock size={12} /> {g.minutes} min
          {hasDemo(g) && (
            <>
              <PlayCircle size={12} /> Demo
            </>
          )}
          {g.audience === "crew" && <em>Crew</em>}
        </span>
      </span>
    </Link>
  );
}

export default function GuidesPage() {
  const mine = useGuidesForMe();
  const { role } = useRole();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const cat = params.get("c");
  const results = useMemo(() => (q.trim() ? searchGuides(mine, q) : []), [mine, q]);
  const start = (role === "crew" ? START_CREW : START_HERE).map((s) => mine.find((g) => g.slug === s)).filter((g): g is Guide => !!g);
  const cats = CATEGORIES.map((c) => ({ ...c, guides: mine.filter((g) => g.category === c.key) })).filter((c) => c.guides.length);
  const shown = cat ? cats.filter((c) => c.key === cat) : cats;

  return (
    <div>
      <Helmet>
        <title>Guides · Local Service Pro</title>
      </Helmet>
      <PageHeader title="Guides" subtitle="How every part of the app works, step by step, with screenshots and demos" />
      <div className={styles.page}>
        <div className={styles.hero}>
          <BookOpen size={22} className={styles.heroIcon} />
          <div className={styles.heroText}>
            <h2>How can we help?</h2>
            <p>Search {mine.length} guides, or pick a topic below.</p>
          </div>
          <div className={styles.search}>
            <Search size={18} />
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setParams(e.target.value ? { q: e.target.value } : cat ? { c: cat } : {}, { replace: true });
              }}
              placeholder="Search: invoice, route, reminder, crew login…"
              // Not on phones: it would open the keyboard over the page.
              autoFocus={!cat && typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches}
              aria-label="Search the guides"
            />
          </div>
        </div>

        {q.trim() ? (
          <section>
            <h3 className={styles.sectionTitle}>
              {results.length ? `${results.length} guide${results.length === 1 ? "" : "s"} for “${q.trim()}”` : `Nothing found for “${q.trim()}”`}
            </h3>
            {results.length ? (
              <div className={styles.grid}>
                {results.map((g) => (
                  <GuideCard key={g.slug} g={g} showCategory />
                ))}
              </div>
            ) : (
              <p className={styles.empty}>
                Try another word, or <Link to="/support">ask our team</Link>.
              </p>
            )}
          </section>
        ) : (
          <>
            {!cat && start.length > 0 && (
              <section>
                <h3 className={styles.sectionTitle}>Start here</h3>
                <div className={styles.grid}>
                  {start.map((g) => (
                    <GuideCard key={g.slug} g={g} showCategory />
                  ))}
                </div>
              </section>
            )}

            <div className={styles.cats} role="tablist" aria-label="Topics">
              <button type="button" role="tab" aria-selected={!cat} className={!cat ? styles.catOn : ""} onClick={() => setParams({}, { replace: true })}>
                All topics
              </button>
              {cats.map((c) => (
                <button key={c.key} type="button" role="tab" aria-selected={cat === c.key} className={cat === c.key ? styles.catOn : ""} onClick={() => setParams({ c: c.key }, { replace: true })}>
                  <c.icon size={14} /> {c.title}
                </button>
              ))}
            </div>

            <div className={styles.topics}>
              {shown.map((c) => (
                <section key={c.key} className={styles.topic} id={c.key}>
                  <header>
                    <span className={styles.topicIcon}>
                      <c.icon size={18} />
                    </span>
                    <div>
                      <h3>{c.title}</h3>
                      <p>{c.blurb}</p>
                    </div>
                  </header>
                  <ul>
                    {c.guides.map((g) => (
                      <li key={g.slug}>
                        <Link to={`/guides/${g.slug}`}>
                          <span>
                            <b>{g.title}</b>
                            <small>{g.summary}</small>
                          </span>
                          {hasDemo(g) && <PlayCircle size={15} className={styles.demoIcon} aria-label="Has a demo" />}
                          <ChevronRight size={15} className={styles.chev} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}

        <div className={styles.help}>
          <LifeBuoy size={20} />
          <div>
            <b>Can't find what you need?</b>
            <span>Message the Local Service Pro team. We usually reply within one business day.</span>
          </div>
          <Link to="/support" className={styles.helpBtn}>
            Message support
          </Link>
        </div>
      </div>
    </div>
  );
}
