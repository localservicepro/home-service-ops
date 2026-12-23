import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ChevronDown, ChevronUp, Pencil, Ruler, Trash2 } from "lucide-react";
import { postClientsAreas } from "../endpoints/clients/areas_POST.schema";
import type { Client } from "../endpoints/ops/snapshot_GET.schema";
import { fmtM2, totalM2, type PropertyArea } from "../helpers/areaShared";
import { useOpsMutation } from "../helpers/useOpsMutation";
import { prefetchLocation } from "../helpers/locateOne";
import { AreaMapView } from "./AreaMapView";
import { AreaTracerSheet, type TracedArea } from "./AreaTracer";
import { Button } from "./Button";
import { ConfirmSheet } from "./ConfirmSheet";
import styles from "./PropertyAreas.module.css";

/** A client's measured areas (lawn, garden beds…), with buttons to measure a property. */
export function PropertyAreas({ client }: { client: Client }) {
  const areas = client.areas ?? [];
  const save = useOpsMutation(postClientsAreas);
  const [tracing, setTracing] = useState<{ address: string; area?: PropertyArea } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<PropertyArea | null>(null);
  // Look the properties up now, so the measuring map opens straight onto them.
  useEffect(() => prefetchLocation(...client.addresses), [client.addresses]);

  const onSave = (a: TracedArea) =>
    save.mutate(
      { action: "save", clientId: client.id, area: a },
      {
        onSuccess: (out) => {
          toast.success(`Saved · ${fmtM2(out.saved ? totalM2(out.saved) : 0)}`);
          setTracing(null);
          setOpenId(a.id);
        },
      },
    );

  return (
    <div className={styles.wrap}>
      {areas.map((a) => (
        <div key={a.id} className={styles.item}>
          <div className={styles.top}>
            <span className={styles.icon}>
              <Ruler size={16} />
            </span>
            <div className={styles.text}>
              <b>{a.name}</b>
              <small>
                {a.shapes.length} part{a.shapes.length === 1 ? "" : "s"}
                {client.addresses.length > 1 ? ` · ${a.address}` : ""}
              </small>
            </div>
            <span className={styles.size}>{fmtM2(totalM2(a))}</span>
            <div className={styles.btns}>
              <button type="button" className={styles.btn} onClick={() => setOpenId(openId === a.id ? null : a.id)} aria-label={openId === a.id ? "Hide map" : "Show map"}>
                {openId === a.id ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>
              <button type="button" className={styles.btn} onClick={() => setTracing({ address: a.address, area: a })} aria-label={`Edit ${a.name}`}>
                <Pencil size={15} />
              </button>
              <button type="button" className={styles.btn} onClick={() => setDeleting(a)} aria-label={`Delete ${a.name}`}>
                <Trash2 size={15} />
              </button>
            </div>
          </div>
          {openId === a.id && <AreaMapView area={a} />}
        </div>
      ))}
      {client.addresses.length > 0 ? (
        <div className={styles.add}>
          {client.addresses.map((addr) => (
            <Button key={addr} variant="outline" size="sm" onClick={() => setTracing({ address: addr })}>
              <Ruler size={14} /> Measure {client.addresses.length > 1 ? addr.split(",")[0] : "an area"}
            </Button>
          ))}
        </div>
      ) : (
        <p className={styles.muted}>Add a property to measure its lawn or other areas.</p>
      )}

      <AreaTracerSheet
        open={!!tracing}
        onOpenChange={(v) => !v && setTracing(null)}
        address={tracing?.address ?? ""}
        initial={tracing?.area}
        saving={save.isPending}
        onSave={onSave}
      />
      <ConfirmSheet
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        title={`Delete ${deleting?.name ?? "this area"}?`}
        body="Quotes that already show this area keep their copy."
        confirmLabel="Delete"
        pending={save.isPending}
        onConfirm={() =>
          deleting && save.mutate({ action: "delete", clientId: client.id, areaId: deleting.id }, { onSuccess: () => setDeleting(null) })
        }
      />
    </div>
  );
}
