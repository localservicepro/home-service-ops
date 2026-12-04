import { useEffect, useRef, useState } from "react";
import { loadGoogleMaps } from "../helpers/googleMaps";
import { DEPOT_HTML, FALLBACK, ME_HTML, pinHtml, type DispatchMapProps, type MapPin } from "./DispatchMap";
import styles from "./DispatchMap.module.css";

// The Dispatch map on Google Maps: map or satellite, live traffic, and Street View (the yellow
// person, or opened from a job). Pins are the same HTML pins as the OpenStreetMap map, drawn with
// an OverlayView, so no Map ID is needed.

type HtmlMarker = google.maps.OverlayView & { setHtml(html: string, z: number): void; position: google.maps.LatLng };

function markerClass(g: typeof google.maps) {
  return class extends g.OverlayView {
    position: google.maps.LatLng;
    private div: HTMLDivElement;
    constructor(
      at: google.maps.LatLngLiteral,
      html: string,
      private anchor: [number, number],
      z: number,
      title: string,
      onClick?: () => void,
    ) {
      super();
      this.position = new g.LatLng(at);
      this.div = document.createElement("div");
      this.div.className = styles.gPin;
      this.div.title = title;
      this.setHtml(html, z);
      if (onClick) {
        this.div.style.cursor = "pointer";
        this.div.addEventListener("click", (e) => {
          e.stopPropagation();
          onClick();
        });
        g.OverlayView.preventMapHitsAndGesturesFrom(this.div);
      } else this.div.style.pointerEvents = "none";
    }
    setHtml(html: string, z: number) {
      this.div.innerHTML = html;
      this.div.style.zIndex = String(z);
    }
    onAdd() {
      this.getPanes()?.overlayMouseTarget.appendChild(this.div);
    }
    draw() {
      const p = this.getProjection()?.fromLatLngToDivPixel(this.position);
      if (!p) return;
      this.div.style.left = `${p.x - this.anchor[0]}px`;
      this.div.style.top = `${p.y - this.anchor[1]}px`;
    }
    onRemove() {
      this.div.remove();
    }
  };
}

export function GoogleDispatchMap({
  pins,
  lines,
  depot,
  selectedId,
  onSelect,
  fitKey,
  fitPoints,
  focus,
  me,
  traffic,
  streetView,
  onStreetViewClose,
  className,
  onUnavailable,
}: DispatchMapProps & { onUnavailable: () => void }) {
  const el = useRef<HTMLDivElement>(null);
  const [g, setG] = useState<typeof google.maps | null>(null);
  const map = useRef<google.maps.Map | null>(null);
  const Marker = useRef<ReturnType<typeof markerClass> | null>(null);
  const pinMarks = useRef(new Map<number, HtmlMarker>());
  const otherMarks = useRef<google.maps.OverlayView[]>([]);
  const lineObjs = useRef<google.maps.Polyline[]>([]);
  const meObjs = useRef<(google.maps.OverlayView | google.maps.Circle)[]>([]);
  const trafficLayer = useRef<google.maps.TrafficLayer | null>(null);
  const select = useRef(onSelect);
  select.current = onSelect;
  const svClose = useRef(onStreetViewClose);
  svClose.current = onStreetViewClose;
  const gone = useRef(onUnavailable);
  gone.current = onUnavailable;
  const [ready, setReady] = useState(0);

  // Load Google, then make the map.
  useEffect(() => {
    let live = true;
    loadGoogleMaps().then((gm) => {
      if (!live) return;
      if (!gm || !el.current) return gone.current();
      Marker.current = markerClass(gm);
      const m = new gm.Map(el.current, {
        center: { lat: FALLBACK[0], lng: FALLBACK[1] },
        zoom: 10,
        mapTypeControl: true,
        mapTypeControlOptions: { style: gm.MapTypeControlStyle.HORIZONTAL_BAR, position: gm.ControlPosition.TOP_LEFT, mapTypeIds: ["roadmap", "hybrid"] },
        streetViewControl: true,
        fullscreenControl: true,
        clickableIcons: false,
        gestureHandling: "greedy",
        // Keep the map calm: no shop and business icons competing with the job pins.
        styles: [
          { featureType: "poi.business", stylers: [{ visibility: "off" }] },
          { featureType: "poi", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
          { featureType: "transit", stylers: [{ visibility: "off" }] },
        ],
      });
      m.addListener("click", () => select.current(null));
      m.getStreetView().addListener("visible_changed", () => {
        if (!m.getStreetView().getVisible()) svClose.current?.();
      });
      trafficLayer.current = new gm.TrafficLayer();
      map.current = m;
      setG(gm);
      setReady((n) => n + 1);
    });
    return () => {
      live = false;
    };
  }, []);

  // Routes: a white casing under each line; dashed lines for routes as booked.
  useEffect(() => {
    const m = map.current;
    if (!g || !m) return;
    lineObjs.current.forEach((l) => l.setMap(null));
    lineObjs.current = [];
    for (const l of [...lines].sort((a, b) => Number(!!b.muted) - Number(!!a.muted))) {
      if (l.points.length < 2) continue;
      const path = l.points.map(([lat, lng]) => ({ lat, lng }));
      const w = l.muted ? 5 : (l.weight ?? 4);
      const color = l.muted ? "#8a9bb0" : l.color;
      const z = l.muted ? 1 : 2;
      lineObjs.current.push(new g.Polyline({ map: m, path, strokeColor: "#ffffff", strokeOpacity: 0.85, strokeWeight: w + 3, clickable: false, zIndex: z }));
      const line = l.dashed
        ? new g.Polyline({
            map: m,
            path,
            strokeOpacity: 0,
            clickable: !!l.onClick,
            zIndex: z,
            icons: [{ icon: { path: "M 0,-1 0,1", strokeOpacity: 0.92, strokeColor: color, strokeWeight: w, scale: 2 }, offset: "0", repeat: "14px" }],
          })
        : new g.Polyline({ map: m, path, strokeColor: color, strokeOpacity: l.muted ? 0.75 : 0.92, strokeWeight: w, clickable: !!l.onClick, zIndex: z });
      lineObjs.current.push(line);
      if (l.onClick) {
        const hit = new g.Polyline({ map: m, path, strokeOpacity: 0, strokeWeight: 18, clickable: true, zIndex: 3 });
        lineObjs.current.push(hit);
        for (const x of [line, hit]) x.addListener("click", () => l.onClick!());
      }
    }
  }, [g, lines]);

  // Pins and the yard.
  useEffect(() => {
    const m = map.current;
    const M = Marker.current;
    if (!g || !m || !M) return;
    pinMarks.current.forEach((x) => x.setMap(null));
    pinMarks.current.clear();
    otherMarks.current.forEach((x) => x.setMap(null));
    otherMarks.current = [];
    if (depot) {
      const d = new M(depot, DEPOT_HTML, [16, 16], 1, "Yard");
      d.setMap(m);
      otherMarks.current.push(d);
    }
    const zOf = (p: MapPin) => (p.id === selectedId ? 1000 : p.faded ? 2 : 10);
    for (const p of pins) {
      const mk = new M({ lat: p.lat, lng: p.lng }, pinHtml(p, p.id === selectedId), [15, 36], zOf(p), p.title, () => select.current(p.id)) as unknown as HtmlMarker;
      mk.setMap(m);
      pinMarks.current.set(p.id, mk);
    }
  }, [g, pins, depot, selectedId]);

  // The viewer's position.
  useEffect(() => {
    const m = map.current;
    const M = Marker.current;
    if (!g || !m || !M) return;
    meObjs.current.forEach((x) => x.setMap(null));
    meObjs.current = [];
    if (!me) return;
    if (me.accuracy && me.accuracy > 25)
      meObjs.current.push(new g.Circle({ map: m, center: me, radius: me.accuracy, strokeColor: "#1a73e8", strokeOpacity: 0.3, strokeWeight: 1, fillColor: "#1a73e8", fillOpacity: 0.08, clickable: false }));
    const dot = new M(me, ME_HTML, [9, 9], 900, "You");
    dot.setMap(m);
    meObjs.current.push(dot);
  }, [g, me?.lat, me?.lng, me?.accuracy]);

  // Live traffic.
  useEffect(() => {
    trafficLayer.current?.setMap(traffic && map.current ? map.current : null);
  }, [g, traffic]);

  // Street View at a job, turned to face it.
  useEffect(() => {
    const m = map.current;
    if (!g || !m || !streetView) return;
    const sv = m.getStreetView();
    new g.StreetViewService()
      .getPanorama({ location: streetView, radius: 80, source: g.StreetViewSource.OUTDOOR, preference: g.StreetViewPreference.NEAREST })
      .then(({ data }) => {
        const from = data.location?.latLng;
        if (!from) return;
        const heading = bearing(from.toJSON(), streetView);
        sv.setPano(data.location!.pano);
        sv.setPov({ heading, pitch: 4 });
        sv.setZoom(0);
        sv.setVisible(true);
      })
      .catch(() => {
        // No panorama nearby: show the spot from above instead.
        m.setMapTypeId("hybrid");
        m.setCenter(streetView);
        m.setZoom(19);
        svClose.current?.();
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, streetView?.key]);

  // Zoom in on a point when asked.
  useEffect(() => {
    const m = map.current;
    if (!m || !focus) return;
    m.setCenter(focus);
    m.setZoom(Math.max(m.getZoom() ?? 15, 17));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.key, ready]);

  // Zoom to fit when asked.
  useEffect(() => {
    const m = map.current;
    if (!g || !m) return;
    const pts: [number, number][] = fitPoints?.length ? [...fitPoints] : pins.filter((p) => !p.faded).map((p) => [p.lat, p.lng]);
    if (depot && !fitPoints?.length) pts.push([depot.lat, depot.lng]);
    if (pts.length === 1) {
      m.setCenter({ lat: pts[0][0], lng: pts[0][1] });
      m.setZoom(14);
    } else if (pts.length > 1) {
      const b = new g.LatLngBounds();
      pts.forEach(([lat, lng]) => b.extend({ lat, lng }));
      m.fitBounds(b, 40);
      g.event.addListenerOnce(m, "idle", () => {
        if ((m.getZoom() ?? 0) > 15) m.setZoom(15);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, ready]);

  // Bring the selected job into view.
  useEffect(() => {
    const m = map.current;
    const mk = selectedId != null ? pinMarks.current.get(selectedId) : undefined;
    if (!m || !mk) return;
    if (!m.getBounds()?.contains(mk.position)) m.panTo(mk.position);
  }, [selectedId]);

  return <div ref={el} className={`${styles.map} ${className ?? ""}`} role="application" aria-label="Map of jobs" />;
}

function bearing(from: google.maps.LatLngLiteral, to: google.maps.LatLngLiteral) {
  const r = Math.PI / 180;
  const y = Math.sin((to.lng - from.lng) * r) * Math.cos(to.lat * r);
  const x = Math.cos(from.lat * r) * Math.sin(to.lat * r) - Math.sin(from.lat * r) * Math.cos(to.lat * r) * Math.cos((to.lng - from.lng) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}
