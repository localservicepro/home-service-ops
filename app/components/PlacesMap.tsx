import { useQuery } from "@tanstack/react-query";
import { MapPin } from "lucide-react";
import { postAddressLocate } from "../endpoints/address/locate_POST.schema";
import { DispatchMap, type MapPin as Pin } from "./DispatchMap";
import styles from "./PlacesMap.module.css";

// A small map of a few addresses (a client's properties), numbered in order. Uses the same map as
// Dispatch: Google Maps when the browser key is set, otherwise OpenStreetMap.
export function PlacesMap({ addresses, color = "#1479d6", className }: { addresses: string[]; color?: string; className?: string }) {
  const list = addresses.filter((a) => a.trim().length >= 4).slice(0, 20);
  const q = useQuery({
    queryKey: ["places", list],
    queryFn: () => postAddressLocate({ addresses: list }),
    enabled: list.length > 0,
    staleTime: 30 * 60_000,
    refetchInterval: (x) => (x.state.data?.pending ? 4000 : false),
  });
  const pins: Pin[] = (q.data?.at ?? []).flatMap((p, i) =>
    p ? [{ id: i + 1, lat: p.lat, lng: p.lng, color, label: list.length > 1 ? String(i + 1) : "", title: list[i] }] : [],
  );
  const missing = q.data && !q.data.pending ? list.length - pins.length : 0;

  if (!list.length)
    return (
      <div className={`${styles.empty} ${className ?? ""}`}>
        <MapPin size={18} /> No address on file
      </div>
    );
  return (
    <div className={`${styles.wrap} ${className ?? ""}`}>
      <DispatchMap pins={pins} lines={[]} depot={null} selectedId={null} onSelect={() => {}} fitKey={`${list.join("|")}:${pins.length}`} className={styles.map} />
      {q.isLoading && <span className={styles.note}>Finding on the map…</span>}
      {missing > 0 && (
        <span className={styles.note}>
          {missing === list.length ? "Couldn't place this address on the map" : `${missing} address${missing === 1 ? "" : "es"} couldn't be placed`}
        </span>
      )}
    </div>
  );
}
