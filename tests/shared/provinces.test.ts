import { describe, expect, test } from "bun:test";
import { PROVINCES, resolveProvince } from "../../shared/provinces";
import { SECTORS, YIELDS } from "../../shared/sectors";
import nesdc from "../fixtures/names-nesdc.json";
import nso from "../fixtures/names-nso.json";
import gb from "../fixtures/names-geoboundaries.json";

describe("provinces", () => {
  test("has 77 unique provinces", () => {
    expect(PROVINCES.length).toBe(77);
    for (const k of ["tis", "nesdc", "th"] as const) {
      expect(new Set(PROVINCES.map((p) => p[k])).size).toBe(77);
    }
  });

  test("resolves every NESDC label", () => {
    const hits = (nesdc as string[]).map((n) => resolveProvince(n));
    expect(hits.filter((h) => h === null)).toEqual([]);
    expect(new Set(hits.map((h) => h!.tis)).size).toBe(77);
    // the NESDC code in the label must agree with the table
    for (const n of nesdc as string[]) expect(resolveProvince(n)!.nesdc).toBe(n.slice(0, 4));
  });

  test("resolves every NSO row by code and both names", () => {
    for (const r of nso as { pro_code: string; pro_n_t: string; pro_n_e: string }[]) {
      expect(resolveProvince(r.pro_n_t)?.tis).toBe(r.pro_code);
      expect(resolveProvince(r.pro_n_e)?.tis).toBe(r.pro_code);
    }
  });

  test("resolves every geoBoundaries name", () => {
    const hits = (gb as string[]).map((n) => resolveProvince(n));
    expect(hits.filter((h) => h === null)).toEqual([]);
    expect(new Set(hits.map((h) => h!.tis)).size).toBe(77);
  });

  test("returns null for unknown", () => {
    expect(resolveProvince("Atlantis")).toBeNull();
    expect(resolveProvince("")).toBeNull();
  });

  test("strips Thai prefixes and whitespace", () => {
    expect(resolveProvince(" จังหวัด เชียงใหม่ ")?.tis).toBe("50");
    expect(resolveProvince("จ.ภูเก็ต")?.tis).toBe("83");
    expect(resolveProvince("Changwat Phuket")?.tis).toBe("83");
    expect(resolveProvince("กทม")?.tis).toBe("10");
    expect(resolveProvince("โคราช")?.tis).toBe("30");
  });
});

describe("sectors and yields", () => {
  test("19 sectors A–S and the yield mapping", () => {
    expect(SECTORS.length).toBe(19);
    expect(SECTORS.map((s) => s.key).join("")).toBe("ABCDEFGHIJKLMNOPQRS");
    expect(YIELDS.map((y) => y.key)).toEqual(["gold", "food", "production", "science", "culture"]);
    expect(YIELDS.find((y) => y.key === "science")!.sectors).toEqual(["J", "M"]);
    expect(YIELDS.find((y) => y.key === "production")!.sectors).toEqual(["B", "C", "F"]);
    expect(YIELDS.find((y) => y.key === "gold")!.sectors).toBe("total");
  });
});
