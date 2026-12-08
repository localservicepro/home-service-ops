import { Fragment, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { Lightbulb, Info, TriangleAlert, PlayCircle, X, ZoomIn } from "lucide-react";
import type { Block } from "../guides/types";
import styles from "./GuideBody.module.css";

/** **bold** and [label](/path or https://…); in-app paths open in the app. */
export function inline(text: string): ReactNode {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<b key={i++}>{m[1]}</b>);
    else if (m[3].startsWith("/"))
      out.push(
        <Link key={i++} to={m[3]}>
          {m[2]}
        </Link>,
      );
    else
      out.push(
        <a key={i++} href={m[3]} target="_blank" rel="noreferrer">
          {m[2]}
        </a>,
      );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out.length === 1 ? out[0] : <>{out}</>;
}

export const slugOf = (h: string) =>
  h
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Renders a guide's blocks. Headings get ids for the "On this page" links. */
export function GuideBody({ blocks }: { blocks: Block[] }) {
  return (
    <div className={styles.body}>
      {blocks.map((b, i) => (
        <Fragment key={i}>
          {"h" in b && (
            <h2 id={slugOf(b.h)} className={styles.h}>
              {b.h}
            </h2>
          )}
          {"p" in b && <p className={styles.p}>{inline(b.p)}</p>}
          {"steps" in b && (
            <ol className={styles.steps}>
              {b.steps.map((s, k) => (
                <li key={k}>
                  <span className={styles.num}>{k + 1}</span>
                  <span>{inline(s)}</span>
                </li>
              ))}
            </ol>
          )}
          {"list" in b && (
            <ul className={styles.list}>
              {b.list.map((s, k) => (
                <li key={k}>{inline(s)}</li>
              ))}
            </ul>
          )}
          {"tip" in b && (
            <div className={`${styles.callout} ${styles.tip}`}>
              <Lightbulb size={17} />
              <div>
                <b>Tip</b> {inline(b.tip)}
              </div>
            </div>
          )}
          {"note" in b && (
            <div className={`${styles.callout} ${styles.note}`}>
              <Info size={17} />
              <div>{inline(b.note)}</div>
            </div>
          )}
          {"warn" in b && (
            <div className={`${styles.callout} ${styles.warn}`}>
              <TriangleAlert size={17} />
              <div>{inline(b.warn)}</div>
            </div>
          )}
          {"img" in b && (
            <figure className={`${styles.figure} ${b.wide ? styles.wide : ""}`}>
              <Screenshot src={`/guides/${b.img}`} alt={b.caption.replace(/\*\*|\[|\]\([^)]*\)/g, "")} />
              <figcaption>{inline(b.caption)}</figcaption>
            </figure>
          )}
          {"video" in b && (
            <figure className={`${styles.figure} ${styles.wide}`}>
              <video className={styles.video} src={`/guides/${b.video}`} poster={`/guides/${b.poster}`} controls muted playsInline preload="none" />
              <figcaption>
                <PlayCircle size={14} /> {inline(b.caption)}
              </figcaption>
            </figure>
          )}
          {"table" in b && (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                {b.head && (
                  <thead>
                    <tr>
                      <th>{b.head[0]}</th>
                      <th>{b.head[1]}</th>
                    </tr>
                  </thead>
                )}
                <tbody>
                  {b.table.map(([k, v]) => (
                    <tr key={k}>
                      <th scope="row">{inline(k)}</th>
                      <td>{inline(v)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Fragment>
      ))}
    </div>
  );
}

/** A screenshot that opens full size. */
function Screenshot({ src, alt }: { src: string; alt: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <>
      <button type="button" className={styles.shot} onClick={() => setOpen(true)} aria-label={`Enlarge: ${alt}`}>
        <img src={src} alt={alt} loading="lazy" />
        <span className={styles.zoom}>
          <ZoomIn size={14} />
        </span>
      </button>
      {open &&
        createPortal(
          <div className={styles.viewer} role="dialog" aria-modal="true" aria-label={alt} onClick={() => setOpen(false)}>
            <button type="button" className={styles.close} aria-label="Close">
              <X size={20} />
            </button>
            <img src={src} alt={alt} />
          </div>,
          document.body,
        )}
    </>
  );
}
