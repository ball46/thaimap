import { MAX_ZOOM, MIN_ZOOM } from "./camera";

export interface AppState {
  lens: string;
  year: number;
  selected: string | null;
  /** camera centre in km and zoom */
  cam: { x: number; y: number; zoom: number };
}

export interface ValidValues {
  lenses: string[];
  years: number[];
  tis: string[];
  /** extent of the drawn map (km): a shared link whose centre lies outside opens the default view instead of empty sea */
  bounds: Box;
}

type Box = { minX: number; minY: number; maxX: number; maxY: number };

/** Everything the map draws: the hex grid plus the neighbouring land beyond it. */
export function mapExtent(w: { bounds: Box; land: readonly (readonly (readonly [number, number])[])[] }): Box {
  const e = { ...w.bounds };
  for (const ring of w.land) for (const [x, y] of ring) {
    e.minX = Math.min(e.minX, x); e.maxX = Math.max(e.maxX, x);
    e.minY = Math.min(e.minY, y); e.maxY = Math.max(e.maxY, y);
  }
  return e;
}

const r = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

export function encodeHash(s: AppState): string {
  const parts = [`lens=${encodeURIComponent(s.lens)}`, `year=${s.year}`];
  if (s.selected) parts.push(`p=${encodeURIComponent(s.selected)}`);
  parts.push(`at=${r(s.cam.x, 2)},${r(s.cam.y, 2)},${r(s.cam.zoom, 3)}`);
  return `#${parts.join("&")}`;
}

function params(h: string): Map<string, string> {
  const m = new Map<string, string>();
  for (const part of h.replace(/^#/, "").split("&")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    try {
      m.set(decodeURIComponent(part.slice(0, eq)), decodeURIComponent(part.slice(eq + 1)));
    } catch {
      // malformed escape: ignore this field
    }
  }
  return m;
}

/** Read the URL hash; every field that is missing or invalid falls back to its default on its own. */
export function decodeHash(h: string, defaults: AppState, valid: ValidValues): AppState {
  const p = params(h);
  const lens = p.get("lens");
  const year = Number(p.get("year"));
  const sel = p.get("p");
  const at = (p.get("at") ?? "").split(",").map(Number);
  const b = valid.bounds;
  const camOk = at.length === 3 && at.every(Number.isFinite) && at[2]! >= MIN_ZOOM && at[2]! <= MAX_ZOOM
    && at[0]! >= b.minX && at[0]! <= b.maxX && at[1]! >= b.minY && at[1]! <= b.maxY;
  return {
    lens: lens && valid.lenses.includes(lens) ? lens : defaults.lens,
    year: valid.years.includes(year) ? year : defaults.year,
    selected: sel && valid.tis.includes(sel) ? sel : defaults.selected,
    cam: camOk ? { x: at[0]!, y: at[1]!, zoom: at[2]! } : { ...defaults.cam },
  };
}
