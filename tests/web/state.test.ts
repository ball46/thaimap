import { describe, expect, test } from "bun:test";
import { decodeHash, encodeHash, mapExtent, type AppState } from "../../web/src/state";

const defaults: AppState = { lens: "science_lq", year: 2024, selected: null, cam: { x: 0, y: 0, zoom: 1 } };
const valid = { lenses: ["science_lq", "specialty"], years: [1995, 2010, 2024], tis: ["10", "38"], bounds: { minX: -1000, minY: -1000, maxX: 1000, maxY: 1000 } };

describe("hash state", () => {
  test("decodes invalid hash to defaults", () => {
    expect(decodeHash("#lens=nope&year=1990&p=99&at=a,b,c", defaults, valid)).toEqual(defaults);
    expect(decodeHash("#%%%&&==garbage", defaults, valid)).toEqual(defaults);
    expect(decodeHash("", defaults, valid)).toEqual(defaults);
  });

  test("round-trips a valid hash", () => {
    const s: AppState = { lens: "specialty", year: 2010, selected: "38", cam: { x: 12.5, y: -40.25, zoom: 3 } };
    expect(decodeHash(encodeHash(s), defaults, valid)).toEqual(s);
  });

  test("each field falls back on its own", () => {
    const s = decodeHash("#lens=specialty&year=1990&p=10&at=1,2,99", defaults, valid);
    expect(s).toEqual({ lens: "specialty", year: 2024, selected: "10", cam: defaults.cam });
  });

  test("a camera centre off the map falls back to the default view", () => {
    const v = { ...valid, bounds: { minX: -100, minY: -100, maxX: 100, maxY: 100 } };
    expect(decodeHash("#at=99999,99999,1", defaults, v).cam).toEqual(defaults.cam);
    expect(decodeHash("#at=-101,0,1", defaults, v).cam).toEqual(defaults.cam);
    expect(decodeHash("#at=50,-50,2", defaults, v).cam).toEqual({ x: 50, y: -50, zoom: 2 });
  });

  test("links may point anywhere on the drawn map, including neighbouring land beyond the hex grid", () => {
    const e = mapExtent({ bounds: { minX: 0, minY: 0, maxX: 100, maxY: 100 }, land: [[[150, 50], [300, 60], [200, -40]]] });
    expect(e).toEqual({ minX: 0, minY: -40, maxX: 300, maxY: 100 });
  });
});
