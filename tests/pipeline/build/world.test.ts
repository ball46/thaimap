import { describe, expect, test } from "bun:test";
import { assignHexes } from "../../../pipeline/build/world";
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
