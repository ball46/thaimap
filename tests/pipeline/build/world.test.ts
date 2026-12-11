import { describe, expect, test } from "bun:test";
import { assignHexes, landUnderlay } from "../../../pipeline/build/world";
import { hexToPixel } from "../../../shared/hexgrid";
import { worldSchema } from "../../../shared/contracts";

const rect = (x0: number, y0: number, x1: number, y1: number) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]];
const [cx, cy] = hexToPixel(2, 2, 10);

describe("assignHexes", () => {
  test("assignHexes gives every province at least one hex", () => {
    const A = { tis: "A", mp: [rect(0, 0, 100, 100)], areaKm2: 10000 };
    const B = { tis: "B", mp: [rect(cx + 3, cy + 3, cx + 8, cy + 8)], areaKm2: 25 };
    const without = assignHexes([A], [], 10);
    const w = assignHexes([A, B], [], 10);
    expect(w.provinces.B!.hexes.length).toBe(1);
    expect(w.provinces.B!.usedFallback).toBe(true);
    expect(w.provinces.A!.usedFallback).toBe(false);
    const bCell = w.provinces.B!.hexes[0]!;
    expect(w.cells.x[bCell]).toBeCloseTo(cx, 1);
    expect(w.cells.y[bCell]).toBeCloseTo(cy, 1);
    expect(w.cells.province[bCell]).toBe("B");
    expect(w.provinces.A!.hexes.length).toBe(without.provinces.A!.hexes.length - 1);
    expect(w.provinces.A!.hexes).not.toContain(bCell);
  });

  test("assignHexes never steals an only hex", () => {
    const P = { tis: "P", mp: [rect(cx + 1, cy + 1, cx + 5, cy + 5)], areaKm2: 16 };
    const Q = { tis: "Q", mp: [rect(cx - 5, cy - 5, cx - 1, cy - 1)], areaKm2: 16 };
    const w = assignHexes([P, Q], [], 10);
    expect(w.provinces.P!.hexes.length).toBe(1);
    expect(w.provinces.Q!.hexes.length).toBe(1);
    expect(w.provinces.P!.hexes[0]).not.toBe(w.provinces.Q!.hexes[0]);
  });

  test("cells are water, Thai land or foreign land", () => {
    const A = { tis: "A", mp: [rect(0, 0, 60, 60)], areaKm2: 3600 };
    const foreign = [[rect(70, 0, 130, 60)]];
    const w = assignHexes([A], foreign, 10);
    const kinds = new Set(w.cells.kind);
    expect([...kinds].sort()).toEqual([0, 1, 2]);
    w.cells.kind.forEach((k, i) => expect(k === 1).toBe(w.cells.province[i] !== null));
  });

  test("output matches the world contract", () => {
    const A = { tis: "10", mp: [rect(0, 0, 60, 60)], areaKm2: 3600 };
    expect(() => worldSchema.parse(assignHexes([A], [], 10))).not.toThrow();
  });
});

describe("landUnderlay", () => {
  const area = (ring: [number, number][]) =>
    Math.abs(ring.reduce((a, [x, y], i) => { const [x2, y2] = ring[(i + 1) % ring.length]!; return a + x * y2 - x2 * y; }, 0)) / 2;
  const window = { minX: 0, minY: -1000, maxX: 1000, maxY: 1000 };

  test("clips neighbouring land to the window", () => {
    const rings = landUnderlay([[rect(-50, -50, 50, 50)]], window, 1, 10);
    expect(rings.length).toBe(1);
    expect(rings[0]!.every(([x]) => x >= 0 && x <= 50)).toBe(true);
    expect(area(rings[0]!)).toBeCloseTo(5000, 0);
  });

  test("simplifies straight runs and rounds to 0.1 km", () => {
    const ring = [[10, 10], [55.55, 10], [100, 10], [100, 55.55], [100, 100], [10, 100], [10, 10]];
    const [out] = landUnderlay([[[ring]]], window, 1, 10);
    expect(out!.length).toBe(4);
    expect(out!.every(([x, y]) => Math.round(x * 10) === x * 10 && Math.round(y * 10) === y * 10)).toBe(true);
  });

  test("drops islands smaller than the minimum area and keeps holes as rings", () => {
    const islet = rect(500, 500, 502, 502)[0]!;
    const withHole = [rect(100, 100, 300, 300)[0]!, rect(150, 150, 250, 250)[0]!];
    const rings = landUnderlay([[[islet]], [withHole]], window, 1, 10);
    expect(rings.length).toBe(2);
  });

  test("assignHexes carries the underlay and passes the contract", () => {
    const land = landUnderlay([[rect(200, 0, 300, 100)]], { minX: -1000, minY: -1000, maxX: 1000, maxY: 1000 }, 1, 10);
    const w = assignHexes([{ tis: "10", mp: [rect(0, 0, 100, 100)], areaKm2: 10000 }], [], 10, land);
    expect(worldSchema.safeParse(w).success).toBe(true);
    expect(w.land.length).toBe(1);
  });
});
