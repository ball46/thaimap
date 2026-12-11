import type { Lens } from "../../shared/contracts";
import type { SectorKey } from "../../shared/sectors";

export const NODATA = "nodata";
export const SEA = "#1d3b5c";
export const FOREIGN = "#3a3f47";

/**
 * Land ramps are warm and luminance-ordered so they read apart from the navy sea and survive
 * colour-vision deficiency: sequential runs dark umber → pale gold; diverging runs teal (below the
 * national average) → cream (equal to it) → burnt orange (above it).
 */
export const SEQUENTIAL_RAMP = ["#3b3122", "#574629", "#775f30", "#987936", "#ba953f", "#d8b45c", "#efd690", "#fbf0c4"];
export const DIVERGING_MID = "#ece4cf";
const DIVERGING_LOW = ["#1f5f5a", "#3f8780", "#79b0a6", "#b8d6cb", DIVERGING_MID];
const DIVERGING_HIGH = [DIVERGING_MID, "#f0c899", "#e39a5a", "#cc6d2c", "#a24914"];

export const SECTOR_COLORS: Record<SectorKey, string> = {
  A: "#6fae5a", B: "#8c6d4f", C: "#d08a3c", D: "#e6c84f", E: "#5ea3b5", F: "#b5734a", G: "#4f8fd6",
  H: "#7c8ccf", I: "#e07a8a", J: "#a77fd9", K: "#3fb39a", L: "#8fbf9f", M: "#c59ae8", N: "#9aa3ad",
  O: "#b0a47a", P: "#d9a7c7", Q: "#e5a36b", R: "#f06c9b", S: "#7a8a99",
};

const hex2rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgb2hex = (c: number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

/** Piecewise-linear colour at t ∈ [0, 1] along the stops. */
export function ramp(stops: readonly string[], t: number): string {
  const x = Math.min(1, Math.max(0, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const f = x - i;
  if (f === 0) return stops[i]!;
  const a = hex2rgb(stops[i]!), b = hex2rgb(stops[i + 1]!);
  return rgb2hex(a.map((v, k) => v + (b[k]! - v) * f));
}

export function colorFor(lens: Lens, v: number | string | null | undefined): string {
  if (v == null) return NODATA;
  if (lens.scale === "categorical") return SECTOR_COLORS[v as SectorKey] ?? NODATA;
  if (typeof v !== "number" || !lens.domain) return NODATA;
  const [lo, hi] = lens.domain;
  if (lens.scale === "diverging") {
    if (v <= 0) return DIVERGING_LOW[0]!;
    const t = Math.log(v) / Math.log(hi); // −1 … 1, 0 at v = 1
    if (t === 0) return DIVERGING_MID;
    return t < 0 ? ramp(DIVERGING_LOW, 1 + Math.max(-1, t)) : ramp(DIVERGING_HIGH, Math.min(1, t));
  }
  return ramp(SEQUENTIAL_RAMP, hi === lo ? 0.5 : (v - lo) / (hi - lo));
}
