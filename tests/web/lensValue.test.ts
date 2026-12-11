import { describe, expect, test } from "bun:test";
import { lensValue, timeline } from "../../web/src/lensValue";
import type { Lens } from "../../shared/contracts";

const base: Lens = { id: "x", th: "x", unit: "", scale: "sequential", domain: [0, 1], perYear: true, values: { "10": [1, 2, 3] }, caveat: "", sources: [] };
const gpp = [2022, 2023, 2024];

describe("lensValue", () => {
  test("a per-year lens reads the value for the year on the GPP axis", () => {
    expect(lensValue(base, "10", 2023, gpp)).toBe(2);
    expect(lensValue(base, "10", 2025, gpp)).toBeNull();
    expect(lensValue(base, "99", 2023, gpp)).toBeNull();
  });

  test("a lens with its own years reads on its own axis", () => {
    const own: Lens = { ...base, years: [2024, 2025], values: { "10": [7, 8] } };
    expect(lensValue(own, "10", 2025, gpp)).toBe(8);
    expect(lensValue(own, "10", 2024, gpp)).toBe(7);
    expect(lensValue(own, "10", 2023, gpp)).toBeNull();
  });

  test("a single-year lens shows its one value in every year", () => {
    expect(lensValue({ ...base, perYear: false, values: { "10": [5] } }, "10", 1995, gpp)).toBe(5);
  });
});

describe("timeline", () => {
  test("the year slider covers the GPP years and every lens's own years", () => {
    expect(timeline(gpp, [base, { ...base, years: [2020, 2025] }])).toEqual([2020, 2022, 2023, 2024, 2025]);
    expect(timeline(gpp, [base])).toEqual(gpp);
  });
});
