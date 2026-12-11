import type { Lens } from "../../shared/contracts";

/** A province's value under `lens` in `year` (CE). Per-year lenses follow their own years, else the GPP years. */
export function lensValue(lens: Lens, tis: string, year: number, gppYears: readonly number[]): number | string | null {
  const v = lens.values[tis];
  if (!v) return null;
  if (!lens.perYear) return v[0] ?? null;
  const k = (lens.years ?? gppYears).indexOf(year);
  return k < 0 ? null : v[k] ?? null;
}

/** The years the slider offers: the GPP years plus every per-year lens's own years. */
export function timeline(gppYears: readonly number[], lenses: readonly Lens[]): number[] {
  const all = new Set([...gppYears, ...lenses.flatMap((l) => (l.perYear ? l.years ?? [] : []))]);
  return [...all].sort((a, b) => a - b);
}
