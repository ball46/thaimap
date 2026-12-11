import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assignHexes } from "../../pipeline/build/world";
import { buildProvinces } from "../../pipeline/build/provinces";
import { buildLenses } from "../../pipeline/build/lenses";
import type { InterimGpp, SeriesSet } from "../../pipeline/sources/nesdc-gpp";
import { PROVINCES } from "../../shared/provinces";
import { SECTOR_KEYS } from "../../shared/sectors";

export const FIXTURE_YEARS = [2010, 2011, 2024];

/** A valid set: 77 provinces, sectors 1 each (GPP 19), Bueng Kan null in 2010, Bangkok strong in J and M. */
export function syntheticGpp(): InterimGpp {
  const set = (fn: (k: string, i: number) => number | null): SeriesSet => {
    const sectors = Object.fromEntries(SECTOR_KEYS.map((k) => [k, FIXTURE_YEARS.map((_, i) => fn(k, i))])) as SeriesSet["sectors"];
    const gpp = FIXTURE_YEARS.map((_, i) => (sectors.A[i] == null ? null : SECTOR_KEYS.reduce((a, k) => a + sectors[k][i]!, 0)));
    return { sectors, gpp, population: gpp.map((g) => (g == null ? null : 1000)) };
  };
  const provinces: Record<string, SeriesSet> = {};
  for (const p of PROVINCES) {
    provinces[p.tis] = set((k, i) => (p.tis === "38" && i === 0 ? null : p.tis === "10" && (k === "J" || k === "M") ? 5 : 1));
  }
  const national = set((k, i) => (i === 0 ? 76 : 77) + (k === "J" || k === "M" ? 4 : 0));
  return { years: FIXTURE_YEARS, yearStatus: ["final", "final", "preliminary"], national, provinces };
}

const rect = (x0: number, y0: number, s: number) => [[[x0, y0], [x0 + s, y0], [x0 + s, y0 + s], [x0, y0 + s], [x0, y0]]];

export function syntheticWorld() {
  return assignHexes(PROVINCES.map((p, n) => ({ tis: p.tis, mp: [rect((n % 11) * 40, Math.floor(n / 11) * 40, 40)], areaKm2: 1600 })), [], 10);
}

export const syntheticSources = [
  {
    id: "nesdc-gpp", title: "t", publisher: "p", homepage: "https://example.org/", license: "l", description: "d",
    usedFor: ["u"], caveats: [], files: [{ url: "https://example.org/a.xlsx", file: "a.xlsx", sha256: "a".repeat(64), bytes: 1, retrievedAt: "2026-12-11T00:00:00.000Z", status: 200 }],
  },
];

/** Write the four web/data files to a fresh temp dir; `mutate` may change them first. */
export async function writeWebData(mutate?: (d: { world: any; provinces: any; lenses: any; sources: any }) => void): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), "tm-web-"));
  const { data: provinces } = buildProvinces(syntheticGpp(), { censusYearBE: 2565, provinces: {} });
  const d = { world: syntheticWorld(), provinces, lenses: buildLenses(provinces), sources: structuredClone(syntheticSources) };
  mutate?.(d);
  for (const [k, v] of Object.entries(d)) await Bun.write(join(dir, `${k}.json`), JSON.stringify(v));
  return dir;
}
