import { describe, expect, test } from "bun:test";
import { hitTestWorld } from "../../web/src/map";
import { Camera } from "../../web/src/camera";
import { assignHexes } from "../../pipeline/build/world";
import { hexToPixel } from "../../shared/hexgrid";

const rect = (x0: number, y0: number, x1: number, y1: number) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]];
// B is a one-hex province on A's coast: land hexes to its left, sea to its right
const [cx, cy] = hexToPixel(4, 4, 10); // (103.9, 60)
const world = assignHexes(
  [{ tis: "A", mp: [rect(0, 0, 100, 100)], areaKm2: 10000 }, { tis: "B", mp: [rect(cx - 2, cy - 2, cx + 2, cy + 2)], areaKm2: 16 }],
  [],
  10,
);
// 1 px per km: hexes are 10 px across the radius, smaller than a fingertip
const cam = () => new Camera({ x: 50, y: 50, zoom: 1, width: 400, height: 400, baseScale: 1 });

describe("hitTestWorld", () => {
  test("tap in the sea near a one-hex province selects it", () => {
    const c = cam();
    const [sx, sy] = c.worldToScreen([cx, cy]);
    expect(hitTestWorld(world, c, sx + 15, sy)).toBe("B");
    expect(hitTestWorld(world, c, sx + 40, sy)).toBeNull();
  });

  test("a tap on another province is never pulled away to a small one", () => {
    const c = cam();
    const [sx, sy] = c.worldToScreen([cx, cy]);
    expect(hitTestWorld(world, c, sx - 15, sy)).toBe("A");
    expect(hitTestWorld(world, c, sx - 10, sy)).toBe("A");
  });

  test("direct hit on land, null on sea", () => {
    const c = cam();
    const [sx, sy] = c.worldToScreen([70, 70]);
    expect(hitTestWorld(world, c, sx, sy)).toBe("A");
    const [wx, wy] = c.worldToScreen([-30, -30]);
    expect(hitTestWorld(world, c, wx, wy)).toBeNull();
  });

  test("zoomed in, only direct hits count", () => {
    const c = cam();
    c.zoomAt(c.worldToScreen([cx, cy]), 4); // hexes now 40 px
    const [sx, sy] = c.worldToScreen([cx, cy]);
    expect(hitTestWorld(world, c, sx - 50, sy)).toBe("A");
    expect(hitTestWorld(world, c, sx + 5, sy)).toBe("B");
    expect(hitTestWorld(world, c, sx + 50, sy)).toBeNull();
  });
});
