import { describe, expect, test } from "bun:test";
import { gridForBounds, hexCorners, hexToPixel, neighbors, pixelToHex } from "../../shared/hexgrid";

const hexDistance = (a: [number, number], b: [number, number]) =>
  (Math.abs(a[0] - b[0]) + Math.abs(a[0] + a[1] - b[0] - b[1]) + Math.abs(a[1] - b[1])) / 2;

describe("hexgrid", () => {
  test("pixelToHex inverts hexToPixel", () => {
    for (let i = 0; i < 50; i++) {
      const q = Math.floor(Math.random() * 200) - 100;
      const r = Math.floor(Math.random() * 200) - 100;
      const [x, y] = hexToPixel(q, r, 10);
      expect(pixelToHex(x, y, 10)).toEqual([q, r]);
      // a point well inside the hex still maps back to it
      expect(pixelToHex(x + 4, y - 3, 10)).toEqual([q, r]);
    }
  });

  test("neighbors returns 6 adjacent cells at distance 1", () => {
    const n = neighbors(3, -2);
    expect(n.length).toBe(6);
    expect(new Set(n.map((c) => c.join())).size).toBe(6);
    for (const c of n) expect(hexDistance(c, [3, -2])).toBe(1);
  });

  test("pointy-top corners lie on the radius, one straight up", () => {
    const cs = hexCorners(0, 0, 10);
    expect(cs.length).toBe(6);
    for (const [x, y] of cs) expect(Math.hypot(x, y)).toBeCloseTo(10, 9);
    expect(cs.some(([x, y]) => Math.abs(x) < 1e-9 && Math.abs(Math.abs(y) - 10) < 1e-9)).toBe(true);
  });

  test("gridForBounds covers every point of the bounds", () => {
    const cells = gridForBounds({ minX: -50, minY: -30, maxX: 80, maxY: 40 }, 10);
    const keys = new Set(cells.map((c) => `${c.q},${c.r}`));
    for (let x = -50; x <= 80; x += 7) for (let y = -30; y <= 40; y += 7) {
      const [q, r] = pixelToHex(x, y, 10);
      expect(keys.has(`${q},${r}`)).toBe(true);
    }
    const c = cells[0]!;
    expect([c.x, c.y]).toEqual(hexToPixel(c.q, c.r, 10));
  });
});
