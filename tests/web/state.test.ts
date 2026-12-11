import { describe, expect, test } from "bun:test";
import { decodeHash, encodeHash, type AppState } from "../../web/src/state";

const defaults: AppState = { lens: "science_lq", year: 2024, selected: null, cam: { x: 0, y: 0, zoom: 1 } };
const valid = { lenses: ["science_lq", "specialty"], years: [1995, 2010, 2024], tis: ["10", "38"] };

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
});
