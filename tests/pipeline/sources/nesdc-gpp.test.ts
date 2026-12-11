import { describe, expect, test } from "bun:test";
import { parseGppSheets } from "../../../pipeline/sources/nesdc-gpp";
import fixture from "../../fixtures/gpp-rows.json";

const sheets = fixture as unknown as Record<string, unknown[][]>;
const g = parseGppSheets(sheets);

describe("parseGppSheets", () => {
  test("years and status", () => {
    expect(g.years[0]).toBe(1995);
    expect(g.years.at(-1)).toBe(2024);
    expect(g.years.length).toBe(30);
    expect(g.yearStatus[g.years.indexOf(2019)]).toBe("final");
    expect(g.yearStatus[g.years.indexOf(2021)]).toBe("revised");
    expect(g.yearStatus.at(-1)).toBe("preliminary");
  });

  test("Khon Kaen 1995 values", () => {
    const kk = g.provinces["40"]!;
    expect(kk.sectors.J[0]).toBeCloseTo(566.084785, 6);
    expect(kk.gpp[0]).toBeCloseTo(51724.696679, 6);
    expect(kk.population[0]).toBeCloseTo(1702617.531, 3);
  });

  test("ignores chain-volume blocks", () => {
    expect(g.provinces["40"]!.sectors.A[0]).toBeCloseTo(4743.874671, 6);
    expect(g.provinces["40"]!.sectors.A[0]).not.toBeCloseTo(5181.503508, 2);
  });

  test("Bueng Kan zeros before 2011 become null", () => {
    const bk = g.provinces["38"]!;
    const i2010 = g.years.indexOf(2010);
    expect(bk.gpp[i2010]).toBeNull();
    expect(bk.sectors.A[i2010]).toBeNull();
    expect(bk.population[i2010]).toBeNull();
    expect(bk.gpp[i2010 + 1]).toBeGreaterThan(0);
  });

  test("national WK", () => {
    expect(g.national.sectors.M[0]).toBeCloseTo(52794, 3);
    expect(g.national.gpp[0]).toBeCloseTo(4217611.99908, 3);
    expect(g.national.population[0]).toBeCloseTo(58951750.66, 1);
  });

  test("only the three fixture provinces, keyed by TIS code", () => {
    expect(Object.keys(g.provinces).sort()).toEqual(["10", "38", "40"]);
  });

  test("throws GPP layout when a sector row is missing", () => {
    const broken = structuredClone(sheets);
    broken.NE = broken.NE!.filter((r) => r[0] !== "Information and communication");
    expect(() => parseGppSheets(broken)).toThrow(/GPP layout/);
  });

  test("throws GPP layout on an unknown province label", () => {
    const broken = structuredClone(sheets);
    const i = broken.NE!.findIndex((r) => String(r[0]).startsWith("0101"));
    broken.NE![i]![0] = "0199 - ATLANTIS";
    expect(() => parseGppSheets(broken)).toThrow(/GPP layout.*ATLANTIS/);
  });

  test("throws GPP layout when a needed row appears twice in a block", () => {
    const broken = structuredClone(sheets);
    const i = broken.NE!.findIndex((r) => r[0] === "Information and communication");
    broken.NE!.splice(i + 1, 0, [...broken.NE![i]!]);
    expect(() => parseGppSheets(broken)).toThrow(/GPP layout.*twice/);
  });

  test("throws GPP layout when the year header skips a year", () => {
    const broken = structuredClone(sheets);
    const row = broken.WK!.find((r) => r.some((c) => String(c).trim() === "2000"))!;
    const k = row.findIndex((c) => String(c).trim() === "2000");
    row[k] = typeof row[k] === "number" ? 2002 : "2002";
    expect(() => parseGppSheets(broken)).toThrow(/GPP layout.*consecutive/);
  });
});
