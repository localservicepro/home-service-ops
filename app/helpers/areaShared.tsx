// Shared (app and server): areas traced on a satellite map for a client's property.

export type LatLng = [number, number];
export type AreaShape = {
  id: string;
  /** e.g. "Front lawn", "Back lawn", "Driveway". */
  label: string;
  path: LatLng[];
  m2: number;
  perimeterM: number;
};
export type PropertyArea = {
  id: string;
  /** The client address it belongs to. */
  address: string;
  /** e.g. "Mowing area", "Garden beds", "Pressure washing". */
  name: string;
  shapes: AreaShape[];
  updatedAt: string;
};

const R = 6_378_137; // Earth radius used by Google Maps, metres
const rad = (d: number) => (d * Math.PI) / 180;

/** Area of a polygon on the sphere in m² (same method as Google's computeArea). */
export function polygonAreaM2(path: LatLng[]): number {
  if (path.length < 3) return 0;
  let total = 0;
  for (let i = 0; i < path.length; i++) {
    const [lat1, lng1] = path[i];
    const [lat2, lng2] = path[(i + 1) % path.length];
    total += rad(lng2 - lng1) * (2 + Math.sin(rad(lat1)) + Math.sin(rad(lat2)));
  }
  return Math.abs((total * R * R) / 2);
}

export function distanceM(a: LatLng, b: LatLng) {
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Distance around a closed shape in metres (for edging). */
export function perimeterM(path: LatLng[]): number {
  if (path.length < 2) return 0;
  let t = 0;
  for (let i = 0; i < path.length; i++) t += distanceM(path[i], path[(i + 1) % path.length]);
  return t;
}

export const totalM2 = (a: Pick<PropertyArea, "shapes">) => a.shapes.reduce((n, s) => n + s.m2, 0);

export const fmtM2 = (n: number) => `${Math.round(n).toLocaleString("en-AU")} m²`;
export const fmtM = (n: number) => `${Math.round(n).toLocaleString("en-AU")} m`;

/** Checks and rounds what the browser sends: valid coordinates, at least 3 points, sizes worked out here. */
export function cleanArea(a: { id: string; address: string; name: string; shapes: { id: string; label: string; path: LatLng[] }[] }): PropertyArea {
  const shapes = a.shapes
    .map((s) => {
      const path = s.path
        .filter((p) => Array.isArray(p) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180)
        .map(([lat, lng]) => [Math.round(lat * 1e7) / 1e7, Math.round(lng * 1e7) / 1e7] as LatLng)
        .slice(0, 300);
      return { id: s.id, label: s.label.trim().slice(0, 60), path, m2: Math.round(polygonAreaM2(path) * 10) / 10, perimeterM: Math.round(perimeterM(path) * 10) / 10 };
    })
    .filter((s) => s.path.length >= 3)
    .slice(0, 40);
  return { id: a.id, address: a.address.trim().slice(0, 300), name: a.name.trim().slice(0, 60) || "Area", shapes, updatedAt: new Date().toISOString() };
}

/** JSON columns saved as text by mistake come back as a string: read through that too. */
export function unwrapJson(v: unknown): unknown {
  if (typeof v !== "string") return v;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
}

/** A stored area, or null if it isn't one. */
export function readArea(v: unknown): PropertyArea | null {
  const a = unwrapJson(v) as PropertyArea | null;
  return a && typeof a === "object" && Array.isArray(a.shapes) ? a : null;
}

export function readAreas(v: unknown): PropertyArea[] {
  const list = unwrapJson(v);
  return (Array.isArray(list) ? list : []).filter((a): a is PropertyArea => !!a && typeof a === "object" && Array.isArray((a as PropertyArea).shapes));
}
