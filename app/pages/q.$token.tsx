import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Helmet } from "react-helmet";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, XCircle, Printer } from "lucide-react";
import { getPublicDoc } from "../endpoints/public/doc_GET.schema";
import { postQuoteRespond } from "../endpoints/public/quote_respond_POST.schema";
import { DocView } from "../components/DocView";
import { isChoice, isChosen } from "../helpers/lineOptions";
import { pricing } from "../helpers/pricing";
import type { PublicLine } from "../helpers/publicDocs";
import { Button } from "../components/Button";
import { Textarea } from "../components/Textarea";
import { Skeleton } from "../components/Skeleton";
import styles from "./q.$token.module.css";

// Public page a customer opens from the quote email: view, accept or decline.
export default function PublicQuotePage() {
  const { token = "" } = useParams();
  const qc = useQueryClient();
  const key = ["public", "quote", token];
  const { data: doc, error, isLoading } = useQuery({ queryKey: key, queryFn: () => getPublicDoc({ kind: "quote", token }), retry: false });
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  // Options the customer has picked, starting from what the business pre-selected.
  const [chosen, setChosen] = useState<Set<string> | null>(null);
  useEffect(() => {
    if (doc && !chosen) setChosen(new Set(doc.lines.filter((l) => isChoice(l) && isChosen(l)).map((l) => l.id)));
  }, [doc, chosen]);
  const pick = (l: PublicLine) =>
    setChosen((cur) => {
      const next = new Set(cur ?? []);
      if (l.group) {
        doc?.lines.filter((x) => x.group === l.group).forEach((x) => next.delete(x.id));
        next.add(l.id);
      } else if (next.has(l.id)) next.delete(l.id);
      else next.add(l.id);
      return next;
    });
  const respond = useMutation({
    mutationFn: (action: "accept" | "decline") =>
      postQuoteRespond({ token, action, reason: reason.trim() || undefined, ...(action === "accept" && chosen ? { chosen: [...chosen] } : {}) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });

  if (isLoading) return <div className={styles.center}><Skeleton className={styles.skel} /></div>;
  if (error || !doc) return <div className={styles.center}><h1>This link isn't available</h1><p>Please contact the business that sent it.</p></div>;

  const s = doc.quoteStatus;
  const open = s === "Awaiting" && !doc.expired;
  const hasOptions = doc.lines.some(isChoice);
  const liveTotal =
    chosen && hasOptions ? pricing.calcTotals(doc.lines.map((l) => (isChoice(l) ? { ...l, selected: chosen.has(l.id) } : l)), doc.discount, doc.gstOn).total : doc.total;
  const badge =
    s === "Accepted" || s === "Converted" ? (
      <div className={`${styles.banner} ${styles.ok}`}><CheckCircle2 size={18} /> Quote accepted. {doc.business.name} will be in touch to book it in.</div>
    ) : s === "Declined" ? (
      <div className={`${styles.banner} ${styles.no}`}><XCircle size={18} /> This quote was declined.</div>
    ) : doc.expired ? (
      <div className={`${styles.banner} ${styles.no}`}>
        <Clock size={18} /> This quote has expired. Please contact {doc.business.name}{doc.business.phone ? ` on ${doc.business.phone}` : ""} for an updated quote.
      </div>
    ) : null;

  const actions =
    s === "Awaiting" && !doc.expired ? (
      declining ? (
        <>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="Anything we should know? (optional)" />
          <Button variant="outline" size="lg" onClick={() => respond.mutate("decline")} disabled={respond.isPending}>Decline quote</Button>
          <Button variant="ghost" onClick={() => setDeclining(false)}>Back</Button>
        </>
      ) : (
        <>
          <Button size="lg" onClick={() => respond.mutate("accept")} disabled={respond.isPending}>
            <CheckCircle2 size={18} /> {respond.isPending ? "Accepting…" : hasOptions ? `Accept quote · ${pricing.fmtMoney(liveTotal)}` : "Accept quote"}
          </Button>
          <div className={styles.row}>
            <Button variant="ghost" onClick={() => setDeclining(true)}>Decline</Button>
            <Button variant="ghost" onClick={() => window.print()}><Printer size={15} /> Print / save PDF</Button>
          </div>
        </>
      )
    ) : (
      <Button variant="ghost" onClick={() => window.print()}><Printer size={15} /> Print / save PDF</Button>
    );

  return (
    <>
      <Helmet><title>{`Quote ${doc.num} · ${doc.business.name}`}</title></Helmet>
      {respond.error && <div className={styles.err}>{respond.error instanceof Error ? respond.error.message : "Something went wrong"}</div>}
      <DocView doc={doc} badge={badge} actions={actions} {...(open && hasOptions && chosen ? { chosen, onPick: pick } : {})} />
    </>
  );
}
