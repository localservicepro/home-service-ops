import { Receipt } from "lucide-react";
import type { Client, Settings } from "../endpoints/ops/snapshot_GET.schema";
import { postClientsAutoBill } from "../endpoints/clients/auto_bill_POST.schema";
import { useOpsMutation } from "../helpers/useOpsMutation";
import type { ClientAutoBill as Choice } from "../helpers/autoBillShared";
import styles from "./ClientAutoBill.module.css";

const LABEL: Record<Choice, string> = { default: "As in Settings", on: "Always", off: "Never" };

/** On a client's page: whether their finished visits are billed automatically. */
export function ClientAutoBill({ client, settings }: { client: Client; settings: Settings }) {
  const s = settings.autoBill;
  const save = useOpsMutation(postClientsAutoBill, "Billing updated");
  if (!s || (!s.invoice && !s.debit)) return null;
  const v: Choice = client.autoBill ?? "default";
  const what = [s.debit && client.hasDirectDebit ? "charged by direct debit" : null, s.invoice ? "sent the invoice" : null].filter(Boolean).join(" and ");
  const sub =
    v === "off"
      ? "Their visits aren't billed automatically. Collect payment on each job."
      : v === "on"
        ? `Every finished visit is ${what}, repeating or not.`
        : s.scope === "all"
          ? `Every finished visit is ${what}.`
          : `Finished repeating visits are ${what}.`;
  return (
    <div className={styles.card}>
      <div className={styles.head}>
        <span className={styles.icon}>
          <Receipt size={17} />
        </span>
        <div className={styles.text}>
          <b>Bill automatically</b>
          <small>{sub}</small>
        </div>
      </div>
      <div className={styles.seg} role="radiogroup" aria-label="Bill automatically">
        {(["default", "on", "off"] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={v === k}
            className={v === k ? styles.on : ""}
            disabled={save.isPending}
            onClick={() => v !== k && save.mutate({ clientId: client.id, autoBill: k })}
          >
            {LABEL[k]}
          </button>
        ))}
      </div>
    </div>
  );
}
