import { describe, expect, test } from "bun:test";
import { buildProvinces } from "../../../pipeline/build/provinces";
import { parseGppSheets } from "../../../pipeline/sources/nesdc-gpp";
import { provincesSchema } from "../../../shared/contracts";
import fixture from "../../fixtures/gpp-rows.json";

const gpp = parseGppSheets(fixture as unknown as Record<string, unknown[][]>);
const census = { censusYearBE: 2565, provinces: { "10": { trade: 1338351, manufacturing: 464565 }, "40": { trade: 50000, manufacturing: null } } };
const { data, notes } = buildProvinces(gpp, census);
const i = (y: number) => data.years.indexOf(y);

describe("buildProvinces", () => {
  test("matches the provinces contract", () => {
    expect(() => provincesSchema.parse(data)).not.toThrow();
  });

  test("Bueng Kan nulls propagate", () => {
    const bk = data.provinces["38"]!;
    for (const y of ["gold", "food", "production", "science", "culture"] as const) expect(bk.yields[y][i(2010)]).toBeNull();
    expect(bk.scienceLq[i(2010)]).toBeNull();
    expect(bk.specialty[i(2010)]).toBeNull();
    expect(bk.scienceRank[i(2010)]).toBeNull();
    expect(bk.gppPerCapita[i(2010)]).toBeNull();
    expect(bk.scienceLq[i(2011)]).not.toBeNull();
  });

  test("Bangkok science LQ 1995 ≈ 2.11 and it is the engineer capital", () => {
    expect(data.provinces["10"]!.scienceLq[0]).toBeCloseTo(2.11, 2);
    expect(data.engineerCapital[0]!.top[0]!.tis).toBe("10");
    expect(data.provinces["10"]!.scienceRank[0]).toBe(1);
  });

  test("gpp per capita is in baht", () => {
    expect(data.provinces["40"]!.gppPerCapita[0]).toBe(30380); // workbook row "GPP Per capita (Baht)": 30379.516
  });

  test("census per thousand uses 2022 population; a null part gives null", () => {
    const bkkPop2022 = data.provinces["10"]!.population[i(2022)]!;
    expect(data.provinces["10"]!.census.perThousand).toBeCloseTo(((1338351 + 464565) / bkkPop2022) * 1000, 3);
    expect(data.provinces["40"]!.census.perThousand).toBeNull();
    expect(data.provinces["38"]!.census).toEqual({ trade: null, manufacturing: null, perThousand: null });
  });

  test("writes a calibration note for 2024 and 2010", () => {
    expect(notes.some((n) => n.startsWith("calibration 2024:"))).toBe(true);
    expect(notes.some((n) => n.startsWith("calibration 2010:"))).toBe(true);
  });
});
