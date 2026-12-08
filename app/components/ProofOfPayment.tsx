import { useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Camera, ImagePlus, Loader2, X, ShieldCheck } from "lucide-react";
import type { Job } from "../endpoints/ops/snapshot_GET.schema";
import { postJobsPhoto } from "../endpoints/jobs/photo_POST.schema";
import { postJobsPayment } from "../endpoints/jobs/payment_POST.schema";
import { useRole } from "../helpers/useRole";
import { PhotoGallery } from "./PhotoGallery";
import styles from "./ProofOfPayment.module.css";

/**
 * Proof of payment for a job: a photo of a bank transfer confirmation, a screenshot from the
 * customer's banking app, or a cash receipt. Crew can add them on their own jobs; the office can
 * remove one added by mistake. `readOnly` shows them without the add buttons.
 */
export function ProofOfPayment({ job, readOnly, compact, className }: { job: Job; readOnly?: boolean; compact?: boolean; className?: string }) {
  const qc = useQueryClient();
  const { role } = useRole();
  const office = role === "admin";
  const camera = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const proof = job.payProof ?? [];

  const add = useMutation({
    mutationFn: async (list: File[]) => {
      for (const f of list) {
        const type = f.type || "image/jpeg";
        const { presignedUrl, url } = await postJobsPhoto({ jobId: job.id, contentType: type, sizeBytes: f.size, purpose: "proof" });
        const put = await fetch(presignedUrl, { method: "PUT", body: f, headers: { "Content-Type": type } });
        if (!put.ok) throw new Error("The photo didn't upload. Check the connection and try again.");
        await postJobsPayment({ action: "addProof", id: job.id, url });
      }
      return list.length;
    },
    onSuccess: (n) => {
      qc.invalidateQueries({ queryKey: ["ops"] });
      toast.success(n === 1 ? "Proof of payment saved" : `${n} proof photos saved`);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't save the photo"),
  });
  const remove = useMutation({
    mutationFn: (url: string) => postJobsPayment({ action: "removeProof", id: job.id, url }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ops"] }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't remove it"),
  });

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = [...(e.target.files ?? [])].filter((f) => f.type.startsWith("image/") || !f.type);
    e.target.value = "";
    if (list.length) add.mutate(list);
  };

  if (readOnly && !proof.length) return null;
  return (
    <div className={`${styles.wrap} ${compact ? styles.compact : ""} ${className ?? ""}`}>
      <div className={styles.head}>
        <ShieldCheck size={16} />
        <b>Proof of payment</b>
        {proof.length > 0 && <span className={styles.count}>{proof.length}</span>}
      </div>
      {proof.length > 0 ? (
        <div className={styles.items}>
          <PhotoGallery photos={proof.map((p) => p.url)} size="sm" />
          <ul className={styles.meta}>
            {proof.map((p) => (
              <li key={p.url}>
                <span>
                  {new Date(p.at).toLocaleDateString("en-AU", { day: "numeric", month: "short" })},{" "}
                  {new Date(p.at).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" })} · {p.by}
                </span>
                {office && !readOnly && (
                  <button type="button" onClick={() => remove.mutate(p.url)} disabled={remove.isPending} aria-label="Remove this photo" title="Remove">
                    <X size={13} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        !readOnly && <p className={styles.hint}>Take a photo of the transfer confirmation or the customer's banking app, or upload a screenshot.</p>
      )}
      {!readOnly && (
        <div className={styles.actions}>
          <button type="button" className={styles.btn} onClick={() => camera.current?.click()} disabled={add.isPending}>
            {add.isPending ? <Loader2 size={15} className={styles.spin} /> : <Camera size={15} />} Take photo
          </button>
          <button type="button" className={styles.btn} onClick={() => files.current?.click()} disabled={add.isPending}>
            <ImagePlus size={15} /> Upload screenshot
          </button>
          <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
          <input ref={files} type="file" accept="image/*" multiple hidden onChange={pick} />
        </div>
      )}
    </div>
  );
}
