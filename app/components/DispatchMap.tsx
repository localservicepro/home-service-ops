import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { googleMapsAvailable, onGoogleMapsRefused } from "../helpers/googleMaps";
import { GoogleDispatchMap } from "./GoogleDispatchMap";
import styles from "./DispatchMap.module.css";

// The Dispatch tab's map, also used for crew directions. Pins are coloured by crew member and
// numbered in route order; routes follow the roads when a road route is known.
//
// Google Maps (with satellite, traffic and Street View) when VITE_GOOGLE_MAPS_BROWSER_KEY is set;
// otherwise, or if Google refuses the key, Leaflet with OpenStreetMap tiles (or VITE_MAP_TILE_URL
// with VITE_MAP_ATTRIBUTION, e.g. for a paid tile provider on a busy account).

export type MapPin = {
  id: number;
  lat: number;
  lng: number;
  color: string;
  /** Route position, or "" for none. */
  label: string;
  /** An unscheduled request: drawn hollow. */
  hollow?: boolean;
  /** Dimmed (filtered out but kept for context). */
  faded?: boolean;
  /** done = finished (a tick); live = the crew are there now (pulses). */
  state?: "done" | "live";
  title: string;
};
export type MapLine = {
  key: string;
  color: string;
  points: [number, number][];
  dashed?: boolean;
  /** Line width (default 4). */
  weight?: number;
  /** A route not chosen: drawn grey and thinner, under the others. */
  muted?: boolean;
  onClick?: () => void;
  title?: string;
};

const TILE_URL = (import.meta.env.VITE_MAP_TILE_URL as string | undefined) || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION =
  (import.meta.env.VITE_MAP_ATTRIBUTION as string | undefined) || '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';
// Brisbane, until there's something to show.
export const FALLBACK: [number, number] = [-27.47, 153.02];

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** A pin's HTML (shared by both maps). Anchor: bottom centre, [15, 36]. */
export function pinHtml(p: MapPin, selected: boolean) {
  const cls = [
    styles.pin,
    p.hollow ? styles.hollow : "",
    p.faded ? styles.faded : "",
    p.state === "done" ? styles.done : "",
    p.state === "live" ? styles.live : "",
    selected ? styles.selected : "",
    p.label.length > 1 ? styles.wideLabel : "",
  ].join(" ");
  const label = p.state === "done" ? "✓" : p.label;
  return `<span class="${cls}" style="--pin:${esc(p.color)}"><b>${esc(label)}</b></span>`;
}
export const DEPOT_HTML = `<span class="${styles.depot}" title="Yard"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 4l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg></span>`;
export const ME_HTML = `<span class="${styles.me}"></span>`;

function pinIcon(p: MapPin, selected: boolean) {
  return L.divIcon({ className: styles.pinWrap, html: pinHtml(p, selected), iconSize: [30, 38], iconAnchor: [15, 36] });
}

const depotIcon = L.divIcon({ className: styles.pinWrap, html: DEPOT_HTML, iconSize: [32, 32], iconAnchor: [16, 16] });

export type DispatchMapProps = {
  pins: MapPin[];
  lines: MapLine[];
  depot: { lat: number; lng: number } | null;
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  /** Change it to zoom the map to everything on it (e.g. a new day). */
  fitKey: string;
  /** Fit to these instead of the pins (e.g. a route being shown). */
  fitPoints?: [number, number][];
  /** Zoom in on a point (e.g. a turn); change `key` to go there again. */
  focus?: { lat: number; lng: number; key: string | number } | null;
  /** The viewer's own position: a blue dot. */
  me?: { lat: number; lng: number; accuracy?: number } | null;
  /** Live traffic on the roads (Google only). */
  traffic?: boolean;
  /** Open Street View at this spot, facing it (Google only); change `key` to open it again. */
  streetView?: { lat: number; lng: number; key: string | number } | null;
  /** Street View was closed on the map. */
  onStreetViewClose?: () => void;
  className?: string;
};

/** Which map is showing: "google" has traffic and in-map Street View. */
export function useMapEngine(): "google" | "osm" {
  const [ok, setOk] = useState(googleMapsAvailable);
  useEffect(() => onGoogleMapsRefused(() => setOk(false)), []);
  return ok ? "google" : "osm";
}

export function DispatchMap(props: DispatchMapProps) {
  const engine = useMapEngine();
  const [failed, setFailed] = useState(false);
  if (engine === "google" && !failed) return <GoogleDispatchMap {...props} onUnavailable={() => setFailed(true)} />;
  return <LeafletMap {...props} />;
}

function LeafletMap({
  pins,
  lines,
  depot,
  selectedId,
  onSelect,
  fitKey,
  fitPoints,
  focus,
  me,
  className,
}: DispatchMapProps) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const pinLayer = useRef<L.LayerGroup | null>(null);
  const lineLayer = useRef<L.LayerGroup | null>(null);
  const meLayer = useRef<L.LayerGroup | null>(null);
  const markers = useRef(new Map<number, L.Marker>());
  const select = useRef(onSelect);
  select.current = onSelect;

  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current, { zoomControl: true, attributionControl: true }).setView(FALLBACK, 10);
    L.tileLayer(TILE_URL, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(m);
    lineLayer.current = L.layerGroup().addTo(m);
    pinLayer.current = L.layerGroup().addTo(m);
    meLayer.current = L.layerGroup().addTo(m);
    m.on("click", () => select.current(null));
    map.current = m;
    // The container can change size after layout (side panel, mobile); keep tiles filling it.
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      m.remove();
      map.current = null;
    };
  }, []);

  // Routes.
  useEffect(() => {
    const g = lineLayer.current;
    if (!g) return;
    g.clearLayers();
    // Routes not chosen go underneath.
    for (const l of [...lines].sort((a, b) => Number(!!b.muted) - Number(!!a.muted))) {
      if (l.points.length < 2) continue;
      const w = l.muted ? 5 : (l.weight ?? 4);
      L.polyline(l.points, { color: "#ffffff", weight: w + 3, opacity: 0.85, interactive: false }).addTo(g);
      const line = L.polyline(l.points, {
        color: l.muted ? "#8a9bb0" : l.color,
        weight: w,
        opacity: l.muted ? 0.75 : 0.92,
        dashArray: l.dashed ? "6 8" : undefined,
        interactive: !!l.onClick,
      }).addTo(g);
      if (l.title) line.bindTooltip(l.title, { sticky: true });
      if (l.onClick) {
        // A wider invisible line makes thin routes easy to tap.
        const hit = L.polyline(l.points, { color: "#000", weight: 18, opacity: 0, interactive: true }).addTo(g);
        for (const x of [line, hit])
          x.on("click", (e) => {
            L.DomEvent.stopPropagation(e);
            l.onClick!();
          });
      }
    }
  }, [lines]);

  // Pins and the yard.
  useEffect(() => {
    const g = pinLayer.current;
    if (!g) return;
    g.clearLayers();
    markers.current.clear();
    if (depot) L.marker([depot.lat, depot.lng], { icon: depotIcon, keyboard: false, title: "Yard", zIndexOffset: -100 }).addTo(g);
    for (const p of pins) {
      const mk = L.marker([p.lat, p.lng], { icon: pinIcon(p, p.id === selectedId), title: p.title, riseOnHover: true, zIndexOffset: p.id === selectedId ? 1000 : p.faded ? -50 : 0 });
      mk.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        select.current(p.id);
      });
      mk.addTo(g);
      markers.current.set(p.id, mk);
    }
  }, [pins, depot, selectedId]);

  // The viewer's position.
  useEffect(() => {
    const g = meLayer.current;
    if (!g) return;
    g.clearLayers();
    if (!me) return;
    if (me.accuracy && me.accuracy > 25) L.circle([me.lat, me.lng], { radius: me.accuracy, color: "#1a73e8", weight: 1, opacity: 0.3, fillOpacity: 0.08, interactive: false }).addTo(g);
    L.circleMarker([me.lat, me.lng], { radius: 8, color: "#ffffff", weight: 3, fillColor: "#1a73e8", fillOpacity: 1, interactive: false }).addTo(g);
  }, [me?.lat, me?.lng, me?.accuracy]);

  // Zoom in on a point when asked.
  useEffect(() => {
    const m = map.current;
    if (!m || !focus) return;
    m.setView([focus.lat, focus.lng], Math.max(m.getZoom(), 17), { animate: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.key]);

  // Zoom to fit when asked.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const pts: [number, number][] = fitPoints?.length ? [...fitPoints] : pins.filter((p) => !p.faded).map((p) => [p.lat, p.lng]);
    if (depot && !fitPoints?.length) pts.push([depot.lat, depot.lng]);
    if (pts.length === 1) m.setView(pts[0], 14);
    else if (pts.length > 1) m.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 15 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);

  // Bring the selected job into view.
  useEffect(() => {
    const m = map.current;
    const mk = selectedId != null ? markers.current.get(selectedId) : undefined;
    if (!m || !mk) return;
    if (!m.getBounds().pad(-0.1).contains(mk.getLatLng())) m.panTo(mk.getLatLng());
  }, [selectedId]);

  return <div ref={el} className={`${styles.map} ${className ?? ""}`} role="application" aria-label="Map of jobs" />;
}
