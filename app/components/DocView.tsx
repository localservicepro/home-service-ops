import { CSSProperties, ReactNode } from "react";
import type { PublicDoc, PublicLine } from "../helpers/publicDocs";
import { pricing } from "../helpers/pricing";
import { groupForDisplay, isChoice, isChosen } from "../helpers/lineOptions";
import { AreaMapView } from "./AreaMapView";
import { DEFAULT_DOC_BRAND, textOn } from "../helpers/docBrand";
import styles from "./DocView.module.css";

const longDate = (d: Date | string) => new Date(d).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" });

// Printable customer-facing quote / invoice in the business's branding.
// `actions` renders under the totals. `compact` is the settings preview (no page padding).
// `chosen` + `onPick`: the customer is picking options, so choice lines get a tick box or radio
// and the totals follow what they pick.
export function DocView({
  doc,
  badge,
  actions,
  className,
  compact,
  chosen,
  onPick,
}: {
  doc: PublicDoc;
  badge?: ReactNode;
  actions?: ReactNode;
  className?: string;
  compact?: boolean;
  chosen?: Set<string>;
  onPick?: (line: PublicLine) => void;
}) {
  const b = doc.business;
  const st = doc.style ?? { ...DEFAULT_DOC_BRAND, terms: "" };
  const fg = textOn(st.color);
  // Buttons and accents inside the document use the business's colour.
  const vars = {
    "--brand": st.color,
    "--primary": st.color,
    "--primary-foreground": fg,
    "--signal-gradient": st.color,
    "--shadow-glow": "none",
  } as CSSProperties;
  const cols = [st.showQty, st.showUnitPrice, st.showLineTotals];
  const contact = [b.phone, b.email, b.website.replace(/^https?:\/\//, "")].filter(Boolean);
  const picking = !!chosen && !!onPick;
  const lines = chosen ? doc.lines.map((l) => (isChoice(l) ? { ...l, selected: chosen.has(l.id) } : l)) : doc.lines;
  const t = chosen ? pricing.calcTotals(lines, doc.discount, doc.gstOn) : { sub: doc.sub, disc: doc.disc, gst: doc.gst, total: doc.total };
  const span = 1 + cols.filter(Boolean).length;

  const row = (l: PublicLine, key: string) => {
    const on = isChosen(l);
    const choice = isChoice(l);
    const mark = choice ? (
      picking ? (
        <input
          type={l.group ? "radio" : "checkbox"}
          name={l.group ? `grp-${l.group}` : undefined}
          checked={on}
          onChange={() => onPick!(l)}
          className={styles.pick}
          aria-label={l.name}
        />
      ) : (
        <span className={styles.mark} aria-hidden>{l.group ? (on ? "●" : "○") : on ? "☑" : "☐"}</span>
      )
    ) : null;
    return (
      <tr key={key} className={`${l.addon ? styles.addon : ""} ${choice && !on ? styles.off : ""}`}>
        <td>
          <label className={styles.lineName}>
            {mark}
            <span>
              <span>
                {l.addon ? "+ " : ""}
                {l.name}
                {l.optional && <em className={styles.optTag}>Optional</em>}
              </span>
              {l.description && <span className={styles.desc}>{l.description}</span>}
            </span>
          </label>
        </td>
        {cols[0] && <td className={styles.num}>{l.qty}</td>}
        {cols[1] && <td className={styles.money}>{pricing.fmtMoney(l.price)}</td>}
        {cols[2] && <td className={styles.money}>{choice && !on ? <small className={styles.notSel}>Not selected</small> : pricing.fmtMoney(l.qty * l.price)}</td>}
      </tr>
    );
  };

  return (
    <div className={`${styles.page} ${compact ? styles.compact : ""} ${className ?? ""}`} style={vars}>
      <div className={styles.sheet}>
        <header className={styles.head}>
          <div className={styles.from}>
            {st.logoUrl && <img className={styles.logo} src={st.logoUrl} alt={b.name} />}
            <div className={styles.biz}>{b.name}</div>
            <div className={styles.bizMeta}>
              {b.address && <>{b.address}<br /></>}
              {contact.join(" · ")}
              {b.abn && <><br />ABN {b.abn}</>}
            </div>
          </div>
          <div className={styles.docType}>
            <span>{doc.kind === "quote" ? "Quote" : "Tax invoice"}</span>
            <b>{doc.num}</b>
            <small>{longDate(doc.date)}</small>
            {doc.kind === "quote" && doc.validUntil && doc.quoteStatus === "Awaiting" && (
              <small className={doc.expired ? styles.late : ""}>{doc.expired ? "Expired" : "Valid until"} {longDate(doc.validUntil)}</small>
            )}
            {doc.kind === "invoice" && !doc.invoice?.paid && (
              <small className={styles.due}>{doc.dueDate ? `Due ${longDate(doc.dueDate)}` : "Due on receipt"}</small>
            )}
          </div>
        </header>
        {badge}
        <div className={styles.to}>
          <span>{doc.kind === "quote" ? "Prepared for" : "Billed to"}</span>
          <b>{doc.customer}</b>
          {doc.address && <small>{doc.address}</small>}
        </div>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Description</th>
              {cols[0] && <th className={styles.num}>Qty</th>}
              {cols[1] && <th className={styles.money}>Price</th>}
              {cols[2] && <th className={styles.money}>Amount</th>}
            </tr>
          </thead>
          <tbody>
            {groupForDisplay(lines).map((g, i) =>
              g.type === "line" ? (
                row(g.line, `l${i}`)
              ) : (
                [
                  <tr key={`g${i}`} className={styles.groupRow}>
                    <td colSpan={span}>
                      {g.title} <small>{picking ? "Choose one" : "One option"}</small>
                    </td>
                  </tr>,
                  ...g.lines.map((l, j) => row(l, `g${i}-${j}`)),
                ]
              ),
            )}
          </tbody>
        </table>
        <div className={styles.totals}>
          {st.showTotals && (
            <>
              <div><span>Subtotal</span><span>{pricing.fmtMoney(t.sub)}</span></div>
              {t.disc > 0 && <div><span>Discount</span><span>−{pricing.fmtMoney(t.disc)}</span></div>}
              {t.gst > 0 && <div><span>GST (10%)</span><span>{pricing.fmtMoney(t.gst)}</span></div>}
            </>
          )}
          <div className={styles.grand}><span>Total{t.gst > 0 ? " inc GST" : ""}</span><span>{pricing.fmtMoney(t.total)}</span></div>
        </div>
        {doc.note && <p className={styles.note}>{doc.note}</p>}
        {doc.area && doc.area.shapes.length > 0 && <AreaMapView area={doc.area} title={doc.area.name} />}
        {actions && <div className={styles.actions}>{actions}</div>}
        {st.terms && (
          <section className={styles.terms}>
            <h3>{doc.kind === "quote" ? "Terms" : "Payment terms"}</h3>
            <p>{st.terms}</p>
          </section>
        )}
      </div>
      {!compact && <p className={styles.footer}>Sent with Home Service Ops by Local Service Pro</p>}
    </div>
  );
}
