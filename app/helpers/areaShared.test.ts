import { describe, expect, it } from "vitest";
import { cleanArea, perimeterM, polygonAreaM2, type LatLng } from "./areaShared";

// A roughly 20 m x 10 m rectangle in Canberra.
const lat = -35.28;
const dLat = 20 / 111_320;
const dLng = 10 / (111_320 * Math.cos((lat * Math.PI) / 180));
const rect: LatLng[] = [
  [lat, 149.13],
  [lat + dLat, 149.13],
  [lat + dLat, 149.13 + dLng],
  [lat, 149.13 + dLng],
];

describe("area maths", () => {
  it("measures a rectangle within half a percent", () => {
    expect(polygonAreaM2(rect)).toBeGreaterThan(199);
    expect(polygonAreaM2(rect)).toBeLessThan(201);
    expect(perimeterM(rect)).toBeGreaterThan(59.7);
    expect(perimeterM(rect)).toBeLessThan(60.3);
  });
  it("doesn't care which way it's traced", () => {
    expect(polygonAreaM2([...rect].reverse())).toBeCloseTo(polygonAreaM2(rect), 6);
  });
  it("needs three points", () => {
    expect(polygonAreaM2(rect.slice(0, 2))).toBe(0);
  });
  it("cleans what the browser sends and works sizes out itself", () => {
    const a = cleanArea({ id: "a", address: " 1 Main St ", name: "", shapes: [
      { id: "s1", label: " Front ", path: rect },
      { id: "s2", label: "bad", path: [[1, 2], [999, 2], [1, 3]] },
    ] });
    expect(a.name).toBe("Area");
    expect(a.address).toBe("1 Main St");
    expect(a.shapes).toHaveLength(1);
    expect(a.shapes[0].label).toBe("Front");
    expect(Math.round(a.shapes[0].m2)).toBe(200);
  });
});
