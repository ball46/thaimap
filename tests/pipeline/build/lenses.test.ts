import { describe, expect, test } from "bun:test";
import { buildLenses } from "../../../pipeline/build/lenses";
import { buildProvinces } from "../../../pipeline/build/provinces";
import { parseGppSheets } from "../../../pipeline/sources/nesdc-gpp";
import { lensesSchema } from "../../../shared/contracts";
import { SECTOR_KEYS } from "../../../shared/sectors";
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

  test("specialty lens: a sector, or none when no sector passes, and null only without data", () => {
    const s = lens("specialty");
    expect(s.scale).toBe("categorical");
    expect(s.categories!.map((c) => c.key)).toEqual([...SECTOR_KEYS, "none"]);
    expect(s.categories!.at(-1)!.th).toBe("ไม่มีสาขาผ่านเกณฑ์");
    for (const [tis, vals] of Object.entries(s.values)) {
      const d = data.provinces[tis]!;
      vals.forEach((v, i) => expect(v).toBe(d.yields.gold[i] == null ? null : d.specialty[i] ?? "none"));
    }
    expect(s.values["38"]![data.years.indexOf(2010)]).toBeNull();
  });

  test("a province-year with data but no passing sector reads none, not no data", () => {
    const d = structuredClone(data);
    const i = d.years.indexOf(2024);
    d.provinces["40"]!.specialty[i] = null;
    expect(buildLenses(d).lenses.find((l) => l.id === "specialty")!.values["40"]![i]).toBe("none");
  });

  test("values follow the province series with nulls kept", () => {
    expect(lens("science_lq").values["38"]![data.years.indexOf(2010)]).toBeNull();
  });
});
