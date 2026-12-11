import { registerBuilder } from "../core/registry";
import { engineerCapital, locationQuotient, RULES, ruleTexts, specialty, yieldValue, type Rules } from "./metrics";
import { provincesSchema, type ProvinceData, type ProvincesJson } from "../../shared/contracts";
import { PROVINCE_BY_TIS } from "../../shared/provinces";
import { SECTOR_KEYS, YIELD_KEYS, type SectorKey, type YieldKey } from "../../shared/sectors";
import type { InterimGpp, Series } from "../sources/nesdc-gpp";
import type { InterimCensus } from "../sources/nso-census-workers";

const r3 = (v: number | null) => (v == null ? null : Math.round(v * 1000) / 1000);
const r5 = (v: number | null) => (v == null ? null : Math.round(v * 1e5) / 1e5);
const CENSUS_YEAR_CE = (be: number) => be - 543;

export function buildProvinces(gpp: InterimGpp, census: InterimCensus, rules: Rules = RULES): { data: ProvincesJson; notes: string[] } {
  const { years, national: nat } = gpp;
  const idx = years.map((_, i) => i);
  const natYields = Object.fromEntries(YIELD_KEYS.map((y) => [y, idx.map((i) => r3(yieldValue(nat, y, i)))])) as Record<YieldKey, Series>;

  const provinces: Record<string, ProvinceData> = {};
  for (const [tis, set] of Object.entries(gpp.provinces)) {
    const yields = Object.fromEntries(YIELD_KEYS.map((y) => [y, idx.map((i) => yieldValue(set, y, i))])) as Record<YieldKey, Series>;
    const spec = idx.map((i) => specialty(set, nat, i, rules.specialty.minLq, rules.specialty.minShareOfGpp));
    const censusRow = census.provinces[tis];
    const popAtCensus = set.population[years.indexOf(CENSUS_YEAR_CE(census.censusYearBE))] ?? null;
    const workers = censusRow && censusRow.trade != null && censusRow.manufacturing != null ? censusRow.trade + censusRow.manufacturing : null;
    provinces[tis] = {
      yields: Object.fromEntries(YIELD_KEYS.map((y) => [y, yields[y].map(r3)])) as ProvinceData["yields"],
      sectors: Object.fromEntries(SECTOR_KEYS.map((k) => [k, set.sectors[k].map(r3)])) as ProvinceData["sectors"],
      population: set.population.map((v) => (v == null ? null : Math.round(v))),
      gppPerCapita: idx.map((i) => {
        const g = set.gpp[i], p = set.population[i];
        return g == null || p == null || p === 0 ? null : Math.round((g * 1e6) / p);
      }),
      scienceLq: idx.map((i) => r5(locationQuotient(yields.science[i] ?? null, set.gpp[i] ?? null, natYields.science[i] ?? null, nat.gpp[i] ?? null))),
      scienceRank: [],
      specialty: spec,
      specialtyLq: idx.map((i) => {
        const k = spec[i];
        return k ? r5(locationQuotient(set.sectors[k][i] ?? null, set.gpp[i] ?? null, nat.sectors[k][i] ?? null, nat.gpp[i] ?? null)) : null;
      }),
      census: {
        trade: censusRow?.trade ?? null,
        manufacturing: censusRow?.manufacturing ?? null,
        perThousand: workers != null && popAtCensus ? r5((workers / popAtCensus) * 1000) : null,
      },
    };
  }

  // 1-based rank of Science LQ among provinces with a value that year
  for (const i of idx) {
    const ranked = Object.entries(provinces).filter(([, p]) => p.scienceLq[i] != null).sort((a, b) => b[1].scienceLq[i]! - a[1].scienceLq[i]!);
    for (const p of Object.values(provinces)) p.scienceRank[i] = null;
    ranked.forEach(([, p], n) => (p.scienceRank[i] = n + 1));
  }

  const capitals = idx.map((i) => {
    const res = engineerCapital(
      Object.entries(gpp.provinces).map(([tis, s]) => ({ tis, science: yieldValue(s, "science", i), gpp: s.gpp[i] ?? null })),
      { science: natYields.science[i]!, gdp: nat.gpp[i]! },
      rules.engineerCapital.minShareOfNationalScience,
    );
    return { top: res.top.map((t) => ({ tis: t.tis, lq: r5(t.lq)!, share: r5(t.share)! })), gap: r5(res.gap) };
  });

  const data: ProvincesJson = {
    years,
    yearStatus: gpp.yearStatus,
    censusYearBE: census.censusYearBE,
    rules: { ...rules, texts: ruleTexts(rules) },
    national: {
      yields: natYields,
      sectors: Object.fromEntries(SECTOR_KEYS.map((k) => [k, nat.sectors[k].map(r3)])) as ProvinceData["sectors"],
      population: nat.population.map((v) => (v == null ? null : Math.round(v))),
    },
    provinces,
    engineerCapital: capitals,
  };
  return { data, notes: calibrationNotes(data) };
}

const th = (tis: string) => PROVINCE_BY_TIS.get(tis)?.th ?? tis;

function calibrationNotes(d: ProvincesJson): string[] {
  const notes: string[] = [];
  const total = Object.keys(d.provinces).length;
  for (const year of [2024, 2010]) {
    const i = d.years.indexOf(year);
    if (i < 0) continue;
    const counts = new Map<SectorKey, number>();
    let withBadge = 0;
    for (const p of Object.values(d.provinces)) {
      const k = p.specialty[i];
      if (k) { withBadge++; counts.set(k, (counts.get(k) ?? 0) + 1); }
    }
    const per = [...counts].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", ");
    const maxShare = withBadge ? Math.max(...counts.values()) / withBadge : 0;
    notes.push(`calibration ${year}: ${withBadge}/${total} provinces have a specialty; largest sector share ${(maxShare * 100).toFixed(0)}%; per sector: ${per}`);
  }
  d.years.forEach((y, i) => {
    const c = d.engineerCapital[i]!;
    const top = c.top.map((t) => `${th(t.tis)} ${t.lq.toFixed(2)}`).join(" · ");
    notes.push(`engineer capital ${y}: ${top || "none eligible"}`);
  });
  return notes;
}

registerBuilder({
  id: "provinces",
  requires: ["src:nesdc-gpp", "src:nso-census-workers"],
  produces: ["provinces.json"],
  async build(ctx) {
    const { data, notes } = buildProvinces(await ctx.interim<InterimGpp>("nesdc-gpp"), await ctx.interim<InterimCensus>("nso-census-workers"));
    for (const n of notes) ctx.note(n);
    await ctx.writeWeb("provinces.json", provincesSchema.parse(data));
  },
});
