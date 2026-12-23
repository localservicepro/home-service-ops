import { useEffect, useRef, useState } from "react";
import { Check, Pencil, Trash2, Undo2, X } from "lucide-react";
import { locateOne } from "../helpers/locateOne";
import { fmtM, fmtM2, perimeterM, polygonAreaM2, type LatLng, type PropertyArea } from "../helpers/areaShared";
import { googleMapsAvailable, loadGoogleMaps } from "../helpers/googleMaps";
import { AREA_COLORS } from "./AreaMapView";
import { Button } from "./Button";
import { Input } from "./Input";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "./Sheet";
import styles from "./AreaTracer.module.css";

type Shape = { id: string; label: string; path: LatLng[] };
export type TracedArea = { id: string; address: string; name: string; shapes: Shape[] };

const sid = () => `s${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const toLL = (p: google.maps.LatLng): LatLng => [p.lat(), p.lng()];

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
      p.setOptions({ strokeColor: color, fillColor: color, editable: active === s.id && !drawing, clickable: !drawing, zIndex: active === s.id ? 2 : 1 });
    });
  }, [shapes, active, drawing, status]);

  // The shape being drawn.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!drawing) {
      draft.current?.setMap(null);
      draft.current = null;
      map.setOptions({ draggableCursor: undefined });
      return;
    }
    map.setOptions({ draggableCursor: "crosshair" });
    const path = drawing.map(([lat, lng]) => ({ lat, lng }));
    if (!draft.current) {
      draft.current = new google.maps.Polyline({
        map,
        strokeColor: "#ffffff",
        strokeWeight: 2,
        clickable: false,
        icons: [{ icon: { path: google.maps.SymbolPath.CIRCLE, scale: 4, fillColor: "#fff", fillOpacity: 1, strokeColor: "#08172b", strokeWeight: 1 }, repeat: "0", offset: "0" }],
      });
    }
    draft.current.setPath(drawing.length > 2 ? [...path, path[0]] : path);
  }, [drawing]);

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
  const removeShape = (id: string) => {
    setShapes((cur) => cur.filter((s) => s.id !== id));
    if (active === id) setActive(null);
  };

  const total = shapes.reduce((n, s) => n + polygonAreaM2(s.path), 0);
  const tip = drawing
    ? drawing.length < 3
      ? "Tap each corner of the area on the map."
      : "Keep tapping corners, then press Finish. Undo removes the last point."
    : active
      ? "Drag the white dots to adjust. Drag a small dot between corners to add one."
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
