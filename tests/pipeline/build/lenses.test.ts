import { describe, expect, test } from "bun:test";
import { buildLenses } from "../../../pipeline/build/lenses";
import { buildProvinces } from "../../../pipeline/build/provinces";
import { parseGppSheets } from "../../../pipeline/sources/nesdc-gpp";
import { lensesSchema } from "../../../shared/contracts";
import fixture from "../../fixtures/gpp-rows.json";

const { data } = buildProvinces(parseGppSheets(fixture as unknown as Record<string, unknown[][]>), {
  censusYearBE: 2565, provinces: { "10": { trade: 10, manufacturing: 5 } },
});
const L = buildLenses(data);
const lens = (id: string) => L.lenses.find((l) => l.id === id)!;

describe("buildLenses", () => {
  test("five lenses, science_lq is the default and matches the contract", () => {
    expect(L.default).toBe("science_lq");
    expect(L.lenses.map((l) => l.id)).toEqual(["science_lq", "science_value", "gpp_per_capita", "specialty", "census_workers"]);
    expect(() => lensesSchema.parse(L)).not.toThrow();
  });

  test("science_lq domain is centred on 1", () => {
    const [lo, hi] = lens("science_lq").domain!;
    expect(Math.log(lo)).toBeCloseTo(-Math.log(hi), 9);
    expect(lens("science_lq").scale).toBe("diverging");
  });

  test("science lenses carry the value-added subtitle", () => {
    for (const id of ["science_lq", "science_value"]) expect(lens(id).subtitle).toBe("วัดจากมูลค่าเพิ่มสาขาไอทีและวิชาชีพ");
  });

  test("census lens is single-year and keeps null for provinces without data", () => {
    const c = lens("census_workers");
    expect(c.perYear).toBe(false);
    expect(c.singleYearBE).toBe(2565);
    expect(c.values["40"]).toEqual([null]);
    expect(c.values["10"]![0]).toBeGreaterThan(0);
  });

  test("specialty lens is categorical over sector keys", () => {
    const s = lens("specialty");
    expect(s.scale).toBe("categorical");
    for (const v of Object.values(s.values).flat()) expect(v === null || /^[A-S]$/.test(String(v))).toBe(true);
  });

  test("values follow the province series with nulls kept", () => {
    expect(lens("science_lq").values["38"]![data.years.indexOf(2010)]).toBeNull();
  });
});
