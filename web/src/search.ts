import { normalizeName, PROVINCES, type Province } from "../../shared/provinces";

const NAMES: [Province, string[]][] = PROVINCES.map((p) => [p, [p.th, p.en, ...p.aliases].map(normalizeName)]);

/** Thai or English province search: exact, then prefix, then substring matches. */
export function searchProvinces(q: string, limit = 8): Province[] {
  const k = normalizeName(q);
  if (!k) return [];
  const scored: [Province, number][] = [];
  for (const [p, names] of NAMES) {
    let best = Infinity;
    for (const n of names) {
      if (n === k) best = 0;
      else if (n.startsWith(k)) best = Math.min(best, 1);
      else if (n.includes(k)) best = Math.min(best, 2);
    }
    if (best < Infinity) scored.push([p, best]);
  }
  scored.sort((a, b) => a[1] - b[1] || a[0].th.localeCompare(b[0].th, "th"));
  return scored.slice(0, limit).map(([p]) => p);
}
