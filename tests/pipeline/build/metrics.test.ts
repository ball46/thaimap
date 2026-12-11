import { describe, expect, test } from "bun:test";
import { engineerCapital, locationQuotient, RULES, ruleTexts, specialty, yieldValue } from "../../../pipeline/build/metrics";
import { SECTOR_KEYS, type SectorKey } from "../../../shared/sectors";
import type { SeriesSet } from "../../../pipeline/sources/nesdc-gpp";

const mk = (gpp: number | null, vals: Partial<Record<SectorKey, number | null>>, fill: number | null = 0): SeriesSet => ({
  gpp: [gpp],
  population: [1],
  sectors: Object.fromEntries(SECTOR_KEYS.map((k) => [k, [k in vals ? vals[k]! : fill]])) as SeriesSet["sectors"],
});

describe("locationQuotient", () => {
  test("LQ basic", () => expect(locationQuotient(10, 100, 50, 1000)).toBe(2));
  test("LQ null-safe", () => {
    expect(locationQuotient(null, 100, 50, 1000)).toBeNull();
    expect(locationQuotient(10, null, 50, 1000)).toBeNull();
    expect(locationQuotient(10, 0, 50, 1000)).toBeNull();
    expect(locationQuotient(10, 100, 0, 1000)).toBeNull();
  });
});

describe("yieldValue", () => {
  test("sums the yield's sectors and uses GPP for gold", () => {
    const s = mk(100, { J: 3, M: 4, B: 1, C: 2, F: 5 });
    expect(yieldValue(s, "science", 0)).toBe(7);
    expect(yieldValue(s, "production", 0)).toBe(8);
    expect(yieldValue(s, "gold", 0)).toBe(100);
  });
  test("null if any component is null", () => {
    expect(yieldValue(mk(100, { J: 3, M: null }), "science", 0)).toBeNull();
  });
});

describe("engineerCapital", () => {
  test("engineer capital respects the 0.5% floor", () => {
    const r = engineerCapital(
      [{ tis: "X", science: 1, gpp: 2 }, { tis: "Y", science: 40, gpp: 200 }],
      { science: 1000, gdp: 10000 },
      RULES.engineerCapital.minShareOfNationalScience,
    );
    expect(r.top.map((t) => t.tis)).toEqual(["Y"]);
    expect(r.top[0]!.lq).toBeCloseTo(2, 9);
    expect(r.top[0]!.share).toBeCloseTo(0.04, 9);
    expect(r.gap).toBeNull();
  });

  test("engineer capital gap", () => {
    const r = engineerCapital(
      [{ tis: "P2", science: 233, gpp: 1000 }, { tis: "P1", science: 235, gpp: 1000 }, { tis: "N", science: null, gpp: 5 }],
      { science: 1000, gdp: 10000 },
      0.005,
    );
    expect(r.top.map((t) => t.tis)).toEqual(["P1", "P2"]);
    expect(r.gap).toBeCloseTo(0.02, 9);
  });

  test("keeps at most three", () => {
    const rows = [1, 2, 3, 4].map((i) => ({ tis: `T${i}`, science: 100 + i, gpp: 1000 }));
    expect(engineerCapital(rows, { science: 1000, gdp: 10000 }, 0.005).top.map((t) => t.tis)).toEqual(["T4", "T3", "T2"]);
  });
});

describe("specialty", () => {
  // national: GDP 1000; B is 0.1% of GDP, C is 1.5%
  const nat = mk(1000, { B: 1, C: 15 }, 50);
  test("specialty requires both thresholds", () => {
    expect(specialty(mk(100, { B: 0.5 }), nat, 0, 1.25, 0.01)).toBeNull(); // LQ 5 but 0.5% of GPP
    expect(specialty(mk(100, { C: 1.8 }), nat, 0, 1.25, 0.01)).toBeNull(); // 1.8% of GPP but LQ 1.2
    expect(specialty(mk(100, { C: 2 }), nat, 0, 1.25, 0.01)).toBe("C"); // LQ 1.33 and 2%
  });
  test("the highest of two passing sectors wins", () => {
    expect(specialty(mk(100, { B: 1.5, C: 2 }), nat, 0, 1.25, 0.01)).toBe("B");
  });
  test("null GPP gives no specialty", () => {
    expect(specialty(mk(null, { C: 2 }), nat, 0, 1.25, 0.01)).toBeNull();
  });
});

describe("rule texts", () => {
  test("rule texts carry the thresholds", () => {
    const t = ruleTexts(RULES);
    expect(t.engineerCapital).toContain("0.5%");
    expect(t.specialty).toContain("1.25");
    expect(t.specialty).toContain("1%");
  });
});
