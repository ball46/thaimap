import { describe, expect, test } from "bun:test";
import { processGeoBoundaries } from "../../../pipeline/sources/geoboundaries-adm1";
import { processNaturalEarth } from "../../../pipeline/sources/natural-earth";
import { processCensus } from "../../../pipeline/sources/nso-census-workers";
import gb from "../../fixtures/geoboundaries-mini.json";
import ne from "../../fixtures/natural-earth-mini.json";
import trade from "../../fixtures/census-trade.json";
import manu from "../../fixtures/census-manufacturing.json";

describe("geoboundaries-adm1", () => {
  test("geoboundaries process tags tis", () => {
    const out = processGeoBoundaries(gb as any);
    expect(out.features.map((f) => f.properties.tis)).toEqual(["10", "12", "83"]);
    expect(out.features[2]!.geometry.type).toBe("MultiPolygon");
  });

  test("geoboundaries throws on an unmatched shapeName", () => {
    const bad = structuredClone(gb) as any;
    bad.features[0].properties.shapeName = "Atlantis Province";
    expect(() => processGeoBoundaries(bad)).toThrow(/Atlantis/);
  });
});

describe("natural-earth", () => {
  test("natural-earth keeps neighbours only", () => {
    const out = processNaturalEarth(ne as any);
    expect(out.features.map((f) => f.properties.iso3)).toEqual(["MMR"]);
  });

  test("natural-earth keeps far neighbours that show when zoomed out", () => {
    const fc = structuredClone(ne) as any;
    const square = (x0: number, y0: number, x1: number, y1: number) => ({ type: "Polygon", coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]] });
    fc.features.push({ type: "Feature", properties: { ADM0_A3: "NPL" }, geometry: square(80, 26.4, 88.2, 30.4) });
    fc.features.push({ type: "Feature", properties: { ADM0_A3: "PHL" }, geometry: square(117, 5, 126.6, 18.5) });
    const out = processNaturalEarth(fc);
    expect(out.features.map((f) => f.properties.iso3).sort()).toEqual(["MMR", "NPL", "PHL"]);
  });
});

describe("nso-census-workers", () => {
  test("census joins both layers", () => {
    const out = processCensus(trade as any, manu as any);
    expect(out.censusYearBE).toBe(2565);
    expect(out.provinces["56"]).toEqual({ trade: 30435, manufacturing: 13819 });
    expect(out.provinces["10"]).toEqual({ trade: 1338351, manufacturing: 464565 });
  });

  test("census missing layer gives nulls", () => {
    const out = processCensus(trade as any, { features: [] });
    expect(out.provinces["56"]).toEqual({ trade: 30435, manufacturing: null });
  });

  test("census throws on an unknown province code", () => {
    const bad = structuredClone(trade) as any;
    bad.features[0].attributes.pro_code = "99";
    expect(() => processCensus(bad, manu as any)).toThrow(/99/);
  });
});
