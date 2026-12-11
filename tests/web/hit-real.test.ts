import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { hitTestWorld } from "../../web/src/map";
import { Camera } from "../../web/src/camera";
import type { WorldJson } from "../../shared/contracts";

// Real pipeline output; present after `bun run pipeline all`, so this runs wherever the map is built.
const WORLD = join(import.meta.dir, "../../web/data/world.json");
const has = existsSync(WORLD);

describe.skipIf(!has)("hit test on the real map", () => {
  const world: WorldJson = has ? JSON.parse(readFileSync(WORLD, "utf8")) : (null as never);
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  if (has) world.cells.kind.forEach((k, i) => {
    if (k !== 1) return;
    b.minX = Math.min(b.minX, world.cells.x[i]!); b.maxX = Math.max(b.maxX, world.cells.x[i]!);
    b.minY = Math.min(b.minY, world.cells.y[i]!); b.maxY = Math.max(b.maxY, world.cells.y[i]!);
  });

  for (const [name, w, h, margin] of [["phone", 390, 707, 12], ["desktop", 1366, 676, 40]] as const) {
    test(`every province's own hexes select it at the default ${name} view`, () => {
      const cam = Camera.fit(b, w, h, margin);
      const wrong: string[] = [];
      for (const [tis, p] of Object.entries(world.provinces)) {
        for (const i of p.hexes) {
          const [sx, sy] = cam.worldToScreen([world.cells.x[i]!, world.cells.y[i]!]);
          const got = hitTestWorld(world, cam, sx, sy);
          if (got !== tis) wrong.push(`${tis}→${got}`);
        }
      }
      expect(wrong).toEqual([]);
    });
  }
});
