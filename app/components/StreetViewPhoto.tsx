import { useQuery } from "@tanstack/react-query";
import { Eye } from "lucide-react";
import { getDispatchStreetView } from "../endpoints/dispatch/streetview_GET.schema";
import { useMapEngine } from "./DispatchMap";
import { streetViewUrl } from "../helpers/googleMaps";
import styles from "./StreetViewPhoto.module.css";

/**
 * A Street View photo of a place, facing it (fetched server-side, so the Google key stays there).
 * Shows nothing when there's no Street View there or it isn't set up.
 */
export function StreetViewPhoto({ at, label, onOpen, className }: { at: { lat: number; lng: number } | null; label?: string; onOpen?: () => void; className?: string }) {
  const q = useQuery({
    queryKey: ["streetview", at?.lat, at?.lng],
    queryFn: () => getDispatchStreetView(at!),
    enabled: !!at,
    staleTime: Infinity,
    gcTime: 30 * 60_000,
    retry: false,
  });
  if (!at || !q.data) return null;
  return (
    <button type="button" className={`${styles.photo} ${className ?? ""}`} onClick={onOpen} aria-label="Open Street View">
      <img src={q.data} alt={label ? `Street View of ${label}` : "Street View"} />
      <span>
        <Eye size={13} /> Street View{label ? ` · ${label}` : ""}
      </span>
    </button>
  );
}

/**
 * Opens Street View at a spot: on the map when it's Google Maps, otherwise Google Maps in a new tab.
 * `show` is given the spot (with a fresh key) for the map to open.
 */
export function useOpenStreetView(show: (sv: { lat: number; lng: number; key: number }) => void) {
  const engine = useMapEngine();
  return (at: { lat: number; lng: number } | null, address?: string) => {
    if (at && engine === "google") return show({ ...at, key: Date.now() });
    const url = at ? streetViewUrl(at.lat, at.lng) : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address ?? "")}`;
    window.open(url, "_blank", "noopener");
  };
}

