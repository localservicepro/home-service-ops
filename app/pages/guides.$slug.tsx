import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { Helmet } from "react-helmet";
import { ArrowLeft, ArrowRight, Clock, LifeBuoy, ListTree } from "lucide-react";
import { guideBySlug } from "../guides";
import { CATEGORIES } from "../guides/categories";
import type { Guide } from "../guides/types";
import { GuideBody, slugOf } from "../components/GuideBody";
import { EmptyState } from "../components/EmptyState";
import { Button } from "../components/Button";
import { GuideCard, useGuidesForMe } from "./guides";
import styles from "./guides.module.css";

const AUDIENCE = { everyone: "Everyone", office: "Owners & office", crew: "Crew" } as const;

export default function GuidePage() {
  const { slug = "" } = useParams();
  const mine = useGuidesForMe();
  const g: Guide | undefined = guideBySlug.get(slug);
  useEffect(() => window.scrollTo(0, 0), [slug]);

  if (!g || !mine.includes(g))
    return (
      <div className={styles.page}>
        <EmptyState
          title="Guide not found"
          body="It may have moved."
          action={
            <Button asChild size="sm">
              <Link to="/guides">All guides</Link>
            </Button>
          }
        />
      </div>
    );

  const cat = CATEGORIES.find((c) => c.key === g.category)!;
  const siblings = mine.filter((x) => x.category === g.category);
  const i = siblings.indexOf(g);
  const prev = siblings[i - 1];
  const next = siblings[i + 1];
  const toc = g.blocks.flatMap((b) => ("h" in b ? [b.h] : []));
  const related = (g.related ?? []).map((s) => guideBySlug.get(s)).filter((x): x is Guide => !!x && mine.includes(x));

  return (
    <div className={styles.page}>
      <Helmet>
        <title>{g.title} · Guides</title>
      </Helmet>
      <nav className={styles.crumbs} aria-label="Breadcrumb">
        <Link to="/guides">
          <ArrowLeft size={14} /> Guides
        </Link>
        <span>/</span>
        <Link to={`/guides?c=${cat.key}`}>{cat.title}</Link>
      </nav>

      <div className={styles.article}>
        <article className={styles.main}>
          <header className={styles.head}>
            <span className={styles.headCat}>
              <cat.icon size={14} /> {cat.title}
            </span>
            <h1>{g.title}</h1>
            <p>{g.summary}</p>
            <span className={styles.headMeta}>
              <Clock size={13} /> {g.minutes} min read · For {AUDIENCE[g.audience].toLowerCase()}
            </span>
          </header>
          <GuideBody blocks={g.blocks} />

          {related.length > 0 && (
            <section className={styles.related}>
              <h3>Related guides</h3>
              <div className={styles.grid}>
                {related.map((r) => (
                  <GuideCard key={r.slug} g={r} showCategory />
                ))}
              </div>
            </section>
          )}

          <div className={styles.pager}>
            {prev ? (
              <Link to={`/guides/${prev.slug}`} className={styles.pagerBtn}>
                <small>
                  <ArrowLeft size={13} /> Previous
                </small>
                <b>{prev.title}</b>
              </Link>
            ) : (
              <span />
            )}
            {next && (
              <Link to={`/guides/${next.slug}`} className={`${styles.pagerBtn} ${styles.pagerNext}`}>
                <small>
                  Next <ArrowRight size={13} />
                </small>
                <b>{next.title}</b>
              </Link>
            )}
          </div>

          <div className={styles.help}>
            <LifeBuoy size={20} />
            <div>
              <b>Still stuck?</b>
              <span>Tell us what you were trying to do and we'll help.</span>
            </div>
            <Link to="/support" className={styles.helpBtn}>
              Message support
            </Link>
          </div>
        </article>

        <aside className={styles.side}>
          {toc.length > 1 && (
            <div className={styles.sideBox}>
              <h4>
                <ListTree size={14} /> On this page
              </h4>
              <ul>
                {toc.map((h) => (
                  <li key={h}>
                    <a href={`#${slugOf(h)}`}>{h}</a>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className={styles.sideBox}>
            <h4>
              <cat.icon size={14} /> {cat.title}
            </h4>
            <ul>
              {siblings.map((s) => (
                <li key={s.slug}>
                  <Link to={`/guides/${s.slug}`} className={s.slug === g.slug ? styles.sideOn : ""}>
                    {s.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
