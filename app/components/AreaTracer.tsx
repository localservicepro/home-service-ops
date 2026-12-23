import { useEffect, useRef, useState } from "react";
import { Check, Pencil, Trash2, Undo2, X } from "lucide-react";
import { locateOne } from "../helpers/locateOne";
import { distanceM, fmtM, fmtM2, perimeterM, polygonAreaM2, type LatLng, type PropertyArea } from "../helpers/areaShared";
import { googleMapsAvailable, loadGoogleMaps } from "../helpers/googleMaps";
import { AREA_COLORS } from "./AreaMapView";
import { Button } from "./Button";
import { Input } from "./Input";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "./Sheet";
import styles from "./AreaTracer.module.css";

type Shape = { id: string; label: string; path: LatLng[] };
export type TracedArea = { id: string; address: string; name: string; shapes: Shape[] };

const NEON = "#39ff14";
const sid = () => `s${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const toLL = (p: google.maps.LatLng): LatLng => [p.lat(), p.lng()];
const lenText = (m: number) => (m < 10 ? `${m.toFixed(1)} m` : `${Math.round(m)} m`);
const mid = (a: LatLng, b: LatLng) => ({ lat: (a[0] + b[0]) / 2, lng: (a[1] + b[1]) / 2 });

/** Side panel with a satellite map: trace the lawn, garden beds or driveway and get the size. */
export function AreaTracerSheet({
  open,
  onOpenChange,
  address,
  initial,
  saving,
  onSave,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  address: string;
  initial?: PropertyArea | null;
  saving?: boolean;
  onSave: (a: TracedArea) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className={styles.panel}>
        <SheetTitle className={styles.title}>{initial ? "Edit area" : "Measure an area"}</SheetTitle>
        <SheetDescription className={styles.sub}>{address || "No address"}</SheetDescription>
        {open && <AreaTracer address={address} initial={initial} saving={saving} onSave={onSave} onCancel={() => onOpenChange(false)} />}
      </SheetContent>
    </Sheet>
  );
}

function AreaTracer({ address, initial, saving, onSave, onCancel }: { address: string; initial?: PropertyArea | null; saving?: boolean; onSave: (a: TracedArea) => void; onCancel: () => void }) {
  const el = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const polys = useRef(new Map<string, google.maps.Polygon>());
  const draft = useRef<google.maps.Polyline | null>(null);
  const drawingRef = useRef<LatLng[] | null>(null);
  // Drawing layer: neon line, draggable corner points, the line to the cursor and edge lengths.
  const rubber = useRef<google.maps.Polyline | null>(null);
  const closer = useRef<google.maps.Polyline | null>(null);
  const cursorLabel = useRef<google.maps.Marker | null>(null);
  const corners = useRef<google.maps.Marker[]>([]);
  const drawLabels = useRef<google.maps.Marker[]>([]);
  const shapeLabels = useRef<google.maps.Marker[]>([]);
  const finishRef = useRef<() => void>(() => undefined);
  const [name, setName] = useState(initial?.name ?? "Mowing area");
  const [shapes, setShapes] = useState<Shape[]>(initial?.shapes.map((s) => ({ id: s.id, label: s.label, path: s.path })) ?? []);
  const [active, setActive] = useState<string | null>(null);
  const [drawing, setDrawing] = useState<LatLng[] | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "nomap">(googleMapsAvailable() ? "loading" : "nomap");
  const [notFound, setNotFound] = useState(false);
  drawingRef.current = drawing;

  // Map, opened straight onto the property (or on what was traced before). The map script and
  // the address lookup run at the same time; the lookup is usually remembered from earlier.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const where = !initial?.shapes.length && address ? locateOne(address) : Promise.resolve(null);
      // Don't wait forever on a slow lookup: open on Australia after a few seconds and say so.
      const at = await Promise.race([where, new Promise<null>((r) => setTimeout(() => r(null), 8000))]);
      const maps = await loadGoogleMaps();
      if (cancelled || !el.current) return;
      if (!maps) return setStatus("nomap");
      const map = new maps.Map(el.current, {
        mapTypeId: "hybrid",
        tilt: 0,
        zoom: at ? 20 : 4,
        center: at ?? { lat: -27, lng: 134 },
        maxZoom: 22,
        disableDefaultUI: true,
        zoomControl: true,
        mapTypeControl: false,
        fullscreenControl: true,
        gestureHandling: "greedy",
        clickableIcons: false,
        draggableCursor: "crosshair",
        // Street names help find the property; business and place pins just get in the way.
        styles: [{ featureType: "poi", stylers: [{ visibility: "off" }] }, { featureType: "transit", stylers: [{ visibility: "off" }] }],
      });
      mapRef.current = map;
      map.addListener("click", (e: google.maps.MapMouseEvent) => {
        if (!drawingRef.current || !e.latLng) return;
        setDrawing([...drawingRef.current, toLL(e.latLng)]);
      });
      // A live neon line from the last point to the cursor, with its length.
      map.addListener("mousemove", (e: google.maps.MapMouseEvent) => {
        const d = drawingRef.current;
        if (!d?.length || !e.latLng) return;
        const last = d[d.length - 1];
        const cur = toLL(e.latLng);
        if (!rubber.current)
          rubber.current = new google.maps.Polyline({
            map,
            clickable: false,
            strokeOpacity: 0,
            zIndex: 40,
            icons: [{ icon: { path: "M 0,-1 0,1", strokeOpacity: 1, strokeColor: NEON, strokeWeight: 3, scale: 3 }, offset: "0", repeat: "12px" }],
          });
        rubber.current.setPath([
          { lat: last[0], lng: last[1] },
          { lat: cur[0], lng: cur[1] },
        ]);
        if (!cursorLabel.current) cursorLabel.current = lengthLabel(map, mid(last, cur), "");
        cursorLabel.current.setPosition(mid(last, cur));
        cursorLabel.current.setLabel(labelOf(lenText(distanceM(last, cur))));
      });
      setStatus("ready");
      if (initial?.shapes.length) {
        const b = new maps.LatLngBounds();
        initial.shapes.forEach((s) => s.path.forEach(([lat, lng]) => b.extend({ lat, lng })));
        map.fitBounds(b, 40);
        return;
      }
      if (at) return;
      if (!address) return setNotFound(true);
      // The lookup was slow: move to the property when it arrives.
      const late = await where;
      if (cancelled) return;
      if (late) {
        map.setCenter(late);
        map.setZoom(20);
      } else setNotFound(true);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // One editable polygon per shape. The polygon owns its points once drawn; edits flow back here.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || status !== "ready") return;
    const keep = new Set(shapes.map((s) => s.id));
    for (const [id, p] of polys.current) {
      if (!keep.has(id)) {
        p.setMap(null);
        polys.current.delete(id);
      }
    }
    shapes.forEach((s, i) => {
      const color = AREA_COLORS[i % AREA_COLORS.length];
      let p = polys.current.get(s.id);
      if (!p) {
        p = new google.maps.Polygon({ map, paths: s.path.map(([lat, lng]) => ({ lat, lng })), strokeWeight: 2, fillOpacity: 0.35 });
        const poly = p;
        const sync = () => {
          const path = poly.getPath().getArray().map(toLL);
          setShapes((cur) => cur.map((x) => (x.id === s.id ? { ...x, path } : x)));
        };
        const path = p.getPath();
        path.addListener("set_at", sync);
        path.addListener("insert_at", sync);
        path.addListener("remove_at", sync);
        p.addListener("click", () => {
          if (!drawingRef.current) setActive(s.id);
        });
        // Right-click (or long-press on some phones) a corner to remove it.
        p.addListener("rightclick", (e: google.maps.PolyMouseEvent) => {
          if (e.vertex != null && poly.getPath().getLength() > 3) poly.getPath().removeAt(e.vertex);
        });
        polys.current.set(s.id, p);
      }
      const on = active === s.id && !drawing;
      p.setOptions({ strokeColor: on ? NEON : color, strokeWeight: on ? 3 : 2, fillColor: color, editable: on, clickable: !drawing, zIndex: on ? 2 : 1 });
    });
  }, [shapes, active, drawing, status]);

  // The shape being drawn: neon line, a draggable point at each corner (the first one closes
  // the shape), a faint closing line, and the length of every edge.
  useEffect(() => {
    const map = mapRef.current;
    const clear = () => {
      draft.current?.setMap(null);
      draft.current = null;
      closer.current?.setMap(null);
      closer.current = null;
      rubber.current?.setMap(null);
      rubber.current = null;
      cursorLabel.current?.setMap(null);
      cursorLabel.current = null;
      corners.current.forEach((m) => m.setMap(null));
      corners.current = [];
      drawLabels.current.forEach((m) => m.setMap(null));
      drawLabels.current = [];
    };
    if (!map || !drawing) {
      clear();
      map?.setOptions({ draggableCursor: undefined });
      return;
    }
    map.setOptions({ draggableCursor: "crosshair" });
    if (!draft.current) draft.current = new google.maps.Polyline({ map, strokeColor: NEON, strokeWeight: 3, clickable: false, zIndex: 30 });
    if (!closer.current)
      closer.current = new google.maps.Polyline({
        map,
        clickable: false,
        strokeOpacity: 0,
        zIndex: 29,
        icons: [{ icon: { path: "M 0,-1 0,1", strokeOpacity: 0.6, strokeColor: NEON, strokeWeight: 2, scale: 2 }, offset: "0", repeat: "10px" }],
      });
    if (!drawing.length) {
      rubber.current?.setMap(null);
      rubber.current = null;
      cursorLabel.current?.setMap(null);
      cursorLabel.current = null;
    }

    const paint = (pts: LatLng[]) => {
      draft.current!.setPath(pts.map(([lat, lng]) => ({ lat, lng })));
      closer.current!.setPath(pts.length > 2 ? [pts[pts.length - 1], pts[0]].map(([lat, lng]) => ({ lat, lng })) : []);
      drawLabels.current.forEach((m) => m.setMap(null));
      drawLabels.current = pts.slice(1).map((p, i) => lengthLabel(map, mid(pts[i], p), lenText(distanceM(pts[i], p))));
    };
    paint(drawing);

    corners.current.forEach((m) => m.setMap(null));
    let live = [...drawing];
    corners.current = drawing.map((p, i) => {
      const first = i === 0 && drawing.length > 2;
      const m = new google.maps.Marker({
        map,
        position: { lat: p[0], lng: p[1] },
        draggable: true,
        zIndex: 60 + i,
        title: first ? "Tap to close the shape" : "Drag to move this corner",
        cursor: first ? "pointer" : "move",
        icon: { path: google.maps.SymbolPath.CIRCLE, scale: first ? 9 : 7, fillColor: NEON, fillOpacity: 1, strokeColor: "#0b1f05", strokeWeight: 2 },
      });
      m.addListener("drag", (e: google.maps.MapMouseEvent) => {
        if (!e.latLng) return;
        live = live.map((x, k) => (k === i ? toLL(e.latLng!) : x));
        paint(live);
      });
      m.addListener("dragend", () => setDrawing(live));
      m.addListener("click", () => {
        if (i === 0 && (drawingRef.current?.length ?? 0) > 2) finishRef.current();
      });
      return m;
    });
  }, [drawing]);

  // The selected shape shows each edge's length while you adjust it.
  useEffect(() => {
    const map = mapRef.current;
    shapeLabels.current.forEach((m) => m.setMap(null));
    shapeLabels.current = [];
    if (!map || drawing || !active) return;
    const s = shapes.find((x) => x.id === active);
    if (!s || s.path.length < 2) return;
    shapeLabels.current = s.path.map((p, i) => {
      const q = s.path[(i + 1) % s.path.length];
      return lengthLabel(map, mid(p, q), lenText(distanceM(p, q)));
    });
  }, [shapes, active, drawing]);

  const startDrawing = () => {
    setActive(null);
    setDrawing([]);
  };
  const finish = () => {
    if (!drawing || drawing.length < 3) return;
    const id = sid();
    setShapes((cur) => [...cur, { id, label: cur.length ? `Area ${cur.length + 1}` : "Front lawn", path: drawing }]);
    setDrawing(null);
    setActive(id);
  };
  finishRef.current = finish;
  const removeShape = (id: string) => {
    setShapes((cur) => cur.filter((s) => s.id !== id));
    if (active === id) setActive(null);
  };

  const total = shapes.reduce((n, s) => n + polygonAreaM2(s.path), 0);
  const tip = drawing
    ? drawing.length < 3
      ? "Tap each corner of the area. The neon line shows where the next point goes."
      : "Keep tapping corners. Drag any point to move it. Tap the first point or Finish to close."
    : active
      ? "Drag the white corner dots to adjust. Drag a small dot between corners to add one."
      : shapes.length
        ? "Tap a shape to adjust it, or add another area."
        : "Press Add area, then tap the corners of the lawn or area.";

  if (status === "nomap") {
    return (
      <>
        <p className={styles.empty}>Measuring needs the Google map, which isn't available right now. Check your connection, or ask Local Service Pro support to switch on Google Maps for the app.</p>
        <div className={styles.footer}>
          <Button variant="outline" onClick={onCancel}>Close</Button>
        </div>
      </>
    );
  }

  return (
    <>
      <div className={styles.mapWrap}>
        <div ref={el} className={styles.map} />
        {status === "loading" && <div className={styles.finding}>Finding the property…</div>}
        <div className={styles.toolbar}>
          {drawing ? (
            <>
              <button type="button" className={`${styles.tool} ${styles.toolOn}`} onClick={finish} disabled={drawing.length < 3}>
                <Check size={15} /> Finish
              </button>
              <button type="button" className={styles.tool} onClick={() => setDrawing(drawing.slice(0, -1))} disabled={!drawing.length}>
                <Undo2 size={15} /> Undo
              </button>
              <button type="button" className={styles.tool} onClick={() => setDrawing(null)}>
                <X size={15} /> Cancel
              </button>
            </>
          ) : (
            <button type="button" className={styles.tool} onClick={startDrawing} disabled={status !== "ready"}>
              <Pencil size={15} /> {shapes.length ? "Add another area" : "Add area"}
            </button>
          )}
        </div>
        <div className={styles.banner}>{notFound && !shapes.length && !drawing ? "Couldn't find the address on the map. Zoom and drag to the property." : tip}</div>
      </div>

      <div className={styles.row}>
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Name, e.g. Mowing area" aria-label="Area name" />
      </div>

      {shapes.length > 0 ? (
        <div className={styles.shapes}>
          {shapes.map((s, i) => (
            <div key={s.id} className={`${styles.shape} ${active === s.id ? styles.shapeOn : ""}`}>
              <span className={styles.swatch} style={{ background: AREA_COLORS[i % AREA_COLORS.length] }} onClick={() => setActive(s.id)} title="Select" />
              <Input
                value={s.label}
                onChange={(e) => setShapes((cur) => cur.map((x) => (x.id === s.id ? { ...x, label: e.target.value } : x)))}
                onFocus={() => setActive(s.id)}
                maxLength={60}
                aria-label="Part name"
              />
              <span className={styles.size}>{fmtM2(polygonAreaM2(s.path))}</span>
              <span className={styles.edge}>{fmtM(perimeterM(s.path))} edge</span>
              <button type="button" className={styles.del} onClick={() => removeShape(s.id)} aria-label={`Remove ${s.label}`}>
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          <div className={styles.total}>
            <span>Total</span>
            <span>{fmtM2(total)}</span>
          </div>
        </div>
      ) : (
        <p className={styles.empty}>No areas yet. Each part (front lawn, back lawn, nature strip) can be its own shape.</p>
      )}

      <div className={styles.footer}>
        <Button variant="outline" onClick={onCancel}>Cancel</Button>
        <Button
          disabled={!shapes.length || !!drawing || saving}
          onClick={() => onSave({ id: initial?.id ?? sid(), address, name: name.trim() || "Area", shapes: shapes.map((s) => ({ ...s, label: s.label.trim() })) })}
        >
          {saving ? "Saving…" : "Save area"}
        </Button>
      </div>
    </>
  );
}

const labelOf = (text: string): google.maps.MarkerLabel => ({ text: text || " ", color: "#ffffff", fontSize: "11px", fontWeight: "700", className: styles.len });

/** A small dark pill with a length, sitting on an edge. Not clickable, so it never gets in the way. */
function lengthLabel(map: google.maps.Map, at: google.maps.LatLngLiteral, text: string) {
  return new google.maps.Marker({ map, position: at, clickable: false, zIndex: 50, icon: { path: google.maps.SymbolPath.CIRCLE, scale: 0 }, label: labelOf(text) });
}
