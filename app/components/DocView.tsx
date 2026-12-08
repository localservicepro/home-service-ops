import { CSSProperties, ReactNode } from "react";
import type { PublicDoc } from "../helpers/publicDocs";
import { pricing } from "../helpers/pricing";
import { DEFAULT_DOC_BRAND, textOn } from "../helpers/docBrand";
import styles from "./DocView.module.css";

const longDate = (d: Date | string) => new Date(d).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" });

// Printable customer-facing quote / invoice in the business's branding.
// `actions` renders under the totals. `compact` is the settings preview (no page padding).
export function DocView({ doc, badge, actions, className, compact }: { doc: PublicDoc; badge?: ReactNode; actions?: ReactNode; className?: string; compact?: boolean }) {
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
            {doc.lines.map((l, i) => (
              <tr key={i} className={l.addon ? styles.addon : ""}>
                <td>{l.addon ? "+ " : ""}{l.name}</td>
                {cols[0] && <td className={styles.num}>{l.qty}</td>}
                {cols[1] && <td className={styles.money}>{pricing.fmtMoney(l.price)}</td>}
                {cols[2] && <td className={styles.money}>{pricing.fmtMoney(l.qty * l.price)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        <div className={styles.totals}>
          {st.showTotals && (
            <>
              <div><span>Subtotal</span><span>{pricing.fmtMoney(doc.sub)}</span></div>
              {doc.disc > 0 && <div><span>Discount</span><span>−{pricing.fmtMoney(doc.disc)}</span></div>}
              {doc.gst > 0 && <div><span>GST (10%)</span><span>{pricing.fmtMoney(doc.gst)}</span></div>}
            </>
          )}
          <div className={styles.grand}><span>Total{doc.gst > 0 ? " inc GST" : ""}</span><span>{pricing.fmtMoney(doc.total)}</span></div>
        </div>
        {doc.note && <p className={styles.note}>{doc.note}</p>}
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
