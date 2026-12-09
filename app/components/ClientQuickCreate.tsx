import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import type { OutputType as Snapshot } from "../endpoints/ops/snapshot_GET.schema";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "./Sheet";
import { QuoteBuilder } from "./QuoteBuilder";
import { SendDocSheet } from "./SendDocCard";
import { JobFormSheet } from "./JobFormSheet";
import styles from "./ClientQuickCreate.module.css";

export type QuickCreate = "quote" | "job" | null;

/**
 * New quote or new job for a client without leaving their page: the quote builder opens in a
 * side panel and the job form in a sheet, both filled in for the client. Sending a quote opens
 * the send screen right here; afterwards the user is back where they were.
 */
export function ClientQuickCreate({ data, clientId, open, onClose }: { data: Snapshot; clientId: number; open: QuickCreate; onClose: () => void }) {
  const navigate = useNavigate();
  const client = data.clients.find((c) => c.id === clientId);
  const [sendId, setSendId] = useState<number | null>(null);
  // A fresh builder each time the panel opens.
  const [round, setRound] = useState(0);
  const sent = useRef(false);
  if (!client) return null;

  const viewAction = (to: string) => ({ label: "Open", onClick: () => navigate(to) });

  return (
    <>
      <Sheet
        open={open === "quote"}
        onOpenChange={(o) => {
          if (!o) {
            onClose();
            setRound((r) => r + 1);
          }
        }}
      >
        <SheetContent side="right" className={styles.panel}>
          <div className={styles.head}>
            <SheetTitle className={styles.title}>New quote</SheetTitle>
            <SheetDescription className={styles.sub}>For {client.name}</SheetDescription>
          </div>
          <div className={styles.body}>
            <QuoteBuilder
              key={round}
              data={data}
              forClientId={client.id}
              inSheet
              onSaved={(id, how) => {
                onClose();
                setRound((r) => r + 1);
                if (how === "send") {
                  sent.current = false;
                  setSendId(id);
                }
                else toast.success("Quote saved as a draft", { action: viewAction(`/quotes/${id}`) });
              }}
            />
          </div>
        </SheetContent>
      </Sheet>

      {sendId !== null && (
        <SendDocSheet
          open
          onOpenChange={(o) => {
            if (!o) {
              const id = sendId;
              setSendId(null);
              // Closed without sending: it's kept as a draft.
              if (!sent.current) toast("Quote saved as a draft. Send it whenever you're ready.", { action: viewAction(`/quotes/${id}`) });
            }
          }}
          kind="quote"
          id={sendId}
          defaultEmail={client.email}
          defaultPhone={client.phone}
          onSent={() => {
            sent.current = true;
          }}
        />
      )}

      <JobFormSheet
        open={open === "job"}
        onOpenChange={(o) => !o && onClose()}
        data={data}
        initialClientId={client.id}
        onCreated={(id) => toast.success("Job created", { action: viewAction(`/jobs/${id}`) })}
      />
    </>
  );
}
