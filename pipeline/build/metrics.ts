import { SECTOR_KEYS, YIELDS, type SectorKey, type YieldKey } from "../../shared/sectors";
import type { SeriesSet } from "../sources/nesdc-gpp";

export function locationQuotient(part: number | null, total: number | null, natPart: number | null, natTotal: number | null): number | null {
  if (part == null || total == null || natPart == null || natTotal == null) return null;
  if (total === 0 || natPart === 0 || natTotal === 0) return null;
  return part / total / (natPart / natTotal);
}

export function yieldValue(set: SeriesSet, y: YieldKey, i: number): number | null {
  const def = YIELDS.find((d) => d.key === y)!;
  if (def.sectors === "total") return set.gpp[i] ?? null;
  let sum = 0;
  for (const k of def.sectors) {
    const v = set.sectors[k][i];
    if (v == null) return null;
    sum += v;
  }
  return sum;
}

export interface CapitalEntry { tis: string; lq: number; share: number }
export interface CapitalResult { top: CapitalEntry[]; gap: number | null }

/** Top three provinces by Science LQ among those holding at least `minShare` of national Science. */
export function engineerCapital(
  rows: { tis: string; science: number | null; gpp: number | null }[],
  nat: { science: number; gdp: number },
  minShare: number,
): CapitalResult {
  const eligible: CapitalEntry[] = [];
  for (const r of rows) {
    if (r.science == null) continue;
    const share = r.science / nat.science;
    const lq = locationQuotient(r.science, r.gpp, nat.science, nat.gdp);
    if (lq != null && share >= minShare) eligible.push({ tis: r.tis, lq, share });
  }
  eligible.sort((a, b) => b.lq - a.lq);
  const top = eligible.slice(0, 3);
  return { top, gap: top.length >= 2 ? top[0]!.lq - top[1]!.lq : null };
}

/** The sector with the highest LQ among those with LQ ≥ minLq and at least minShare of the province's GPP. */
export function specialty(set: SeriesSet, nat: SeriesSet, i: number, minLq: number, minShare: number): SectorKey | null {
  const gpp = set.gpp[i];
  if (gpp == null || gpp === 0) return null;
  let best: SectorKey | null = null;
  let bestLq = -Infinity;
  for (const k of SECTOR_KEYS) {
    const v = set.sectors[k][i];
    const lq = locationQuotient(v ?? null, gpp, nat.sectors[k][i] ?? null, nat.gpp[i] ?? null);
    if (lq == null || v == null) continue;
    if (lq >= minLq && v / gpp >= minShare && lq > bestLq) {
      best = k;
      bestLq = lq;
    }
  }
  return best;
}

export const RULES = {
  engineerCapital: { minShareOfNationalScience: 0.005 },
  specialty: { minLq: 1.25, minShareOfGpp: 0.01 },
};
export type Rules = typeof RULES;

const pct = (v: number) => `${+(v * 100).toFixed(2)}%`;

/** Thai rule sentences, rendered from the numbers so recalibration cannot leave stale text. */
export function ruleTexts(r: Rules): { engineerCapital: string; specialty: string } {
  return {
    engineerCapital: `จังหวัดที่ค่าความกระจุกตัว (LQ) ของสาขาไอทีและวิชาชีพสูงที่สุดในปีนั้น โดยต้องมีมูลค่าเพิ่มสาขานี้อย่างน้อย ${pct(r.engineerCapital.minShareOfNationalScience)} ของทั้งประเทศ`,
    specialty: `สาขาที่ค่าความกระจุกตัว (LQ) สูงที่สุดของจังหวัด โดยต้องมี LQ อย่างน้อย ${r.specialty.minLq} และมีมูลค่าอย่างน้อย ${pct(r.specialty.minShareOfGpp)} ของ GPP จังหวัด`,
  };
}
