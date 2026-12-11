import { describe, expect, test } from "bun:test";
import { Camera, MAX_ZOOM, MIN_ZOOM } from "../../web/src/camera";

const cam = () => new Camera({ x: 100, y: 50, zoom: 1, width: 800, height: 600, baseScale: 0.5 });

describe("Camera", () => {
  test("screenToWorld inverts worldToScreen", () => {
    const c = cam();
    const [sx, sy] = c.worldToScreen([130, 20]);
    const [wx, wy] = c.screenToWorld([sx, sy]);
    expect(wx).toBeCloseTo(130, 9);
    expect(wy).toBeCloseTo(20, 9);
    expect(c.worldToScreen([100, 50])).toEqual([400, 300]);
  });

  test("zoomAt keeps the point under the cursor fixed", () => {
    const c = cam();
    const before = c.screenToWorld([123, 456]);
    c.zoomAt([123, 456], 2.5);
    const after = c.screenToWorld([123, 456]);
    expect(after[0]).toBeCloseTo(before[0], 6);
    expect(after[1]).toBeCloseTo(before[1], 6);
    expect(c.zoom).toBeCloseTo(2.5, 9);
  });

  test("zoom is clamped", () => {
    const c = cam();
    c.zoomAt([0, 0], 1000);
    expect(c.zoom).toBe(MAX_ZOOM);
    c.zoomAt([0, 0], 1e-6);
    expect(c.zoom).toBe(MIN_ZOOM);
  });

  test("pan moves the world with the pointer", () => {
    const c = cam();
    const w = c.screenToWorld([200, 200]);
    c.pan(30, -10);
    const s = c.worldToScreen(w);
    expect(s[0]).toBeCloseTo(230, 9);
    expect(s[1]).toBeCloseTo(190, 9);
  });

  test("fit centres the bounds and fits them at zoom 1", () => {
    const c = Camera.fit({ minX: -500, minY: -800, maxX: 500, maxY: 800 }, 800, 600, 20);
    expect(c.zoom).toBe(1);
    expect([c.x, c.y]).toEqual([0, 0]);
    const [, top] = c.worldToScreen([0, -800]);
    const [, bottom] = c.worldToScreen([0, 800]);
    expect(top).toBeGreaterThanOrEqual(19.999);
    expect(bottom).toBeLessThanOrEqual(580.001);
  });
});
