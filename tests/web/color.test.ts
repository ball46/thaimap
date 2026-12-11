import { describe, expect, test } from "bun:test";
import { colorFor, DIVERGING_MID, NODATA, SECTOR_COLORS, SEQUENTIAL_RAMP } from "../../web/src/color";
import type { Lens } from "../../shared/contracts";

const lens = (scale: Lens["scale"], domain: Lens["domain"]): Lens =>
  ({ id: "x", th: "x", unit: "", scale, domain, perYear: true, values: {}, caveat: "", sources: [] });

describe("colorFor", () => {
  test("colorFor null is nodata", () => {
    expect(colorFor(lens("sequential", [0, 10]), null)).toBe(NODATA);
    expect(colorFor(lens("diverging", [0.5, 2]), undefined)).toBe(NODATA);
  });

  test("diverging LQ 1 maps to the neutral midpoint colour", () => {
    expect(colorFor(lens("diverging", [0.25, 4]), 1)).toBe(DIVERGING_MID);
  });

  test("diverging low and high sides differ and saturate beyond the domain", () => {
    const l = lens("diverging", [0.25, 4]);
    expect(colorFor(l, 0.5)).not.toBe(colorFor(l, 2));
    expect(colorFor(l, 100)).toBe(colorFor(l, 4));
    expect(colorFor(l, 0.001)).toBe(colorFor(l, 0.25));
  });

  test("sequential clamps to the ramp ends", () => {
    const l = lens("sequential", [10, 20]);
    expect(colorFor(l, -5)).toBe(SEQUENTIAL_RAMP[0]!);
    expect(colorFor(l, 99)).toBe(SEQUENTIAL_RAMP.at(-1)!);
  });

  test("categorical uses the sector colour; unknown is nodata", () => {
    const l = lens("categorical", null);
    expect(colorFor(l, "J")).toBe(SECTOR_COLORS.J);
    expect(colorFor(l, "Z")).toBe(NODATA);
  });
});
