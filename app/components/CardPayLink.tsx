import { useEffect, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, MessageSquare, Share2, RefreshCw, CheckCircle2, Mail, QrCode as QrIcon } from "lucide-react";
import type { Job, Settings } from "../endpoints/ops/snapshot_GET.schema";
import { postPayLink } from "../endpoints/payments/link_POST.schema";
import { postPayCheck } from "../endpoints/payments/check_POST.schema";
import { pricing } from "../helpers/pricing";
import { opsFormat } from "../helpers/opsFormat";
import { Button } from "./Button";
import { QrCode } from "./QrCode";
import styles from "./CardPayLink.module.css";

// Card pay-now link for one job through the business's card provider (Stripe or Square), for
// taking the money now: the customer scans the QR code on the crew's screen, or gets the link by
// text or email. Polls the provider while open and closes itself once the job is paid.
export function CardPayLink({
  job,
  settings,
  provider,
  email,
  onPaid,
  className,
}: {
  job: Job;
  settings: Settings;
  provider: "stripe" | "square";
  /** The customer's email, for sending the link. */
  email?: string;
  onPaid?: () => void;
  className?: string;
}) {
  const qc = useQueryClient();
  const refreshOps = () => qc.invalidateQueries({ queryKey: ["ops"] });
  const url = (provider === "square" ? job.squareLinkUrl : job.stripeLinkUrl) ?? "";
  const amt = provider === "square" ? job.squareLinkAmount : job.stripeLinkAmount;
  const linkValid = !!url && amt != null && Math.round(amt * 100) === Math.round(job.price * 100);
  const paidRef = useRef(false);
  const name = provider === "square" ? "Square" : "Stripe";

  const create = useMutation({
    mutationFn: () => postPayLink({ jobId: job.id }),
    onSuccess: () => {
      toast.success("Payment link ready");
      refreshOps();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't create the payment link"),
  });

  const check = useMutation({
    mutationFn: (_manual: boolean) => postPayCheck({ jobId: job.id }),
    onSuccess: (r, manual) => {
      if (r.paid && !paidRef.current) {
        paidRef.current = true;
        toast.success(`${pricing.fmtMoney(job.price)} paid by card`);
        refreshOps();
        onPaid?.();
      } else if (!r.paid && manual) toast("Not paid yet");
    },
    onError: (e, manual) => {
      if (manual) toast.error(e instanceof Error ? e.message : `Couldn't check with ${name}`);
    },
  });

  useEffect(() => {
    if (!linkValid) return;
    check.mutate(false);
    const t = setInterval(() => check.mutate(false), 10_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkValid, job.id]);

  const inv = opsFormat.invoiceNum(job.num);
  const first = job.customer.split(" ")[0];
  const biz = settings.business.name || "us";
  const message = `Hi ${first}, here's the payment link for ${inv} (${pricing.fmtMoney(job.price)}): ${url} Thanks, ${biz}`;
  const tel = (job.phone || "").replace(/\s/g, "");
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied");
    } catch {
      toast.error("Couldn't copy the link");
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: `${inv} payment`, text: message });
    } catch {
      /* cancelled */
    }
  };

  if (!linkValid) {
    return (
      <div className={`${styles.wrap} ${className ?? ""}`}>
        <p className={styles.note}>
          {url ? "The job total changed since the last link. " : ""}
          Create a secure {name} card payment for {first}. They scan a QR code on your screen, or you text or email them the link. The job is marked paid
          automatically when the money comes through.
        </p>
        <Button size="lg" onClick={() => create.mutate()} disabled={create.isPending}>
          {create.isPending ? "Creating link…" : `Create ${pricing.fmtMoney(job.price)} payment link`}
        </Button>
      </div>
    );
  }

  return (
    <div className={`${styles.wrap} ${className ?? ""}`}>
      {/* On site: the customer scans this with their phone camera and pays there and then. */}
      <div className={styles.qrBox}>
        <QrCode value={url} size={196} className={styles.qr} />
        <div className={styles.qrText}>
          <span className={styles.linkLabel}>
            <QrIcon size={13} /> Scan to pay
          </span>
          <b className={styles.qrAmt}>{pricing.fmtMoney(job.price)}</b>
          <span>
            Ask {first} to point their phone camera at the code. It opens a secure {name} checkout for {inv}.
          </span>
          <a href={url} target="_blank" rel="noreferrer" className={styles.url}>
            {url.replace(/^https:\/\//, "")}
          </a>
        </div>
      </div>
      <div className={styles.grid3}>
        {tel ? (
          <Button asChild variant="outline">
            <a href={`sms:${tel}?&body=${encodeURIComponent(message)}`}>
              <MessageSquare size={15} /> Text
            </a>
          </Button>
        ) : canShare ? (
          <Button variant="outline" onClick={share}>
            <Share2 size={15} /> Share
          </Button>
        ) : null}
        <Button asChild variant="outline">
          <a href={`mailto:${email ?? ""}?subject=${encodeURIComponent(`${inv} payment link`)}&body=${encodeURIComponent(message)}`}>
            <Mail size={15} /> Email
          </a>
        </Button>
        <Button variant="outline" onClick={copy}>
          <Copy size={15} /> Copy link
        </Button>
      </div>
      <div className={styles.waiting}>
        <span className={styles.pulse} />
        Waiting for payment. This updates automatically.
      </div>
      <Button variant="secondary" onClick={() => check.mutate(true)} disabled={check.isPending}>
        {check.isPending ? <RefreshCw size={15} className={styles.spin} /> : <CheckCircle2 size={15} />} Check payment now
      </Button>
    </div>
  );
}
