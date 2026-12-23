import { useEffect, useRef, useState } from "react";
import { fmtM2, totalM2, type PropertyArea } from "../helpers/areaShared";
import { loadGoogleMaps } from "../helpers/googleMaps";
import styles from "./AreaMapView.module.css";

export const AREA_COLORS = ["#22c55e", "#3b82f6", "#f59e0b", "#ec4899", "#8b5cf6", "#14b8a6", "#ef4444", "#84cc16"];

/** Read-only satellite map of a traced area, with each part's size listed under it. */
export function AreaMapView({ area, title }: { area: PropertyArea; title?: string }) {
  const el = useRef<HTMLDivElement | null>(null);
  const [mapOk, setMapOk] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let ro: ResizeObserver | null = null;
    const polys: google.maps.Polygon[] = [];
    loadGoogleMaps().then((maps) => {
      if (cancelled || !el.current) return;
      if (!maps || !area.shapes.length) return setMapOk(false);
      const map = new maps.Map(el.current, {
        mapTypeId: "satellite",
        tilt: 0,
        disableDefaultUI: true,
        gestureHandling: "cooperative",
        zoomControl: true,
        keyboardShortcuts: false,
      });
      const bounds = new maps.LatLngBounds();
      area.shapes.forEach((s, i) => {
        const path = s.path.map(([lat, lng]) => ({ lat, lng }));
        path.forEach((p) => bounds.extend(p));
        const c = AREA_COLORS[i % AREA_COLORS.length];
        polys.push(new maps.Polygon({ map, paths: path, strokeColor: c, strokeWeight: 2, fillColor: c, fillOpacity: 0.35, clickable: false }));
      });
      map.fitBounds(bounds, 24);
      // The box may still be sizing up on first draw (or a phone rotates): fit again when it changes size.
      let last = "";
      ro = new ResizeObserver(([e]) => {
        const size = `${Math.round(e.contentRect.width)}x${Math.round(e.contentRect.height)}`;
        if (size === last || !e.contentRect.width) return;
        last = size;
        map.fitBounds(bounds, 16);
      });
      ro.observe(el.current);
    });
    return () => {
      cancelled = true;
      ro?.disconnect();
      polys.forEach((p) => p.setMap(null));
    };
  }, [area]);

  return (
    <div className={styles.wrap}>
      {title && <h3 style={{ margin: 0, fontSize: 15 }}>{title}</h3>}
      {mapOk && <div ref={el} className={styles.map} role="img" aria-label={`Map of ${area.name}`} />}
      <div className={styles.legend}>
        {area.shapes.map((s, i) => (
          <span key={s.id}>
            <i style={{ background: AREA_COLORS[i % AREA_COLORS.length] }} />
            {s.label || `Area ${i + 1}`} <b>{fmtM2(s.m2)}</b>
          </span>
        ))}
      </div>
      {area.shapes.length > 1 && <div className={styles.total}>Total {fmtM2(totalM2(area))}</div>}
    </div>
  );
}
