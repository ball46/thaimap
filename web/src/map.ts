import type { Lens, WorldJson } from "../../shared/contracts";
import { hexCorners, pixelToHex } from "../../shared/hexgrid";
import type { SectorKey } from "../../shared/sectors";
import type { Camera } from "./camera";
import { colorFor, FOREIGN, NODATA, SECTOR_COLORS } from "./color";

/** A fingertip: a tap on sea or foreign land this close to a small province selects it, while hexes are smaller than this on screen. */
export const TAP_RADIUS_PX = 22;
/** Provinces with this many hexes or fewer are hard to hit at country zoom. */
export const SMALL_PROVINCE_HEXES = 3;

interface Index { byQR: Map<string, number>; small: [string, number[]][] }
const indexes = new WeakMap<WorldJson, Index>();

function indexOf(world: WorldJson): Index {
  let ix = indexes.get(world);
  if (!ix) {
    const byQR = new Map<string, number>();
    world.cells.q.forEach((q, i) => byQR.set(`${q},${world.cells.r[i]}`, i));
    const small = Object.entries(world.provinces)
      .filter(([, p]) => p.hexes.length <= SMALL_PROVINCE_HEXES)
      .map(([t, p]) => [t, p.hexes] as [string, number[]]);
    ix = { byQR, small };
    indexes.set(world, ix);
  }
  return ix;
}

/**
 * Province under a screen point. A tap on a Thai province always selects that province; a tap on sea or
 * foreign land is pulled to the nearest hex of a small province within a fingertip, so islands and tiny
 * coastal provinces stay tappable at country zoom without stealing taps from their neighbours.
 */
export function hitTestWorld(world: WorldJson, cam: Camera, sx: number, sy: number): string | null {
  const ix = indexOf(world);
  const [wx, wy] = cam.screenToWorld([sx, sy]);
  const [q, r] = pixelToHex(wx, wy, world.hexRadiusKm);
  const i = ix.byQR.get(`${q},${r}`);
  const direct = i != null && world.cells.kind[i] === 1 ? world.cells.province[i]! : null;
  if (direct || world.hexRadiusKm * cam.scale >= TAP_RADIUS_PX) return direct;
  let best: string | null = null;
  let bestD = TAP_RADIUS_PX;
  for (const [tis, hexes] of ix.small) {
    for (const h of hexes) {
      const [hx, hy] = cam.worldToScreen([world.cells.x[h]!, world.cells.y[h]!]);
      const d = Math.hypot(hx - sx, hy - sy);
      if (d < bestD) { bestD = d; best = tis; }
    }
  }
  return best;
}

// Pointy-top corner k sits at angle 60k − 30° (y down). Neighbour direction → the edge's two corners.
const EDGE_DIRS: [number, number, number, number][] = [
  [1, 0, 0, 1], [0, 1, 1, 2], [-1, 1, 2, 3], [-1, 0, 3, 4], [0, -1, 4, 5], [1, -1, 5, 0],
];

interface Edges { inner: Float64Array; coast: Float64Array; byProvince: Map<string, Float64Array> }

/** Border segments in world km: between two provinces, and between Thai land and anything else. */
function buildEdges(world: WorldJson): Edges {
  const { byQR } = indexOf(world);
  const corners = hexCorners(0, 0, world.hexRadiusKm);
  const inner: number[] = [], coast: number[] = [];
  const per = new Map<string, number[]>();
  const { q, r, x, y, kind, province } = world.cells;
  for (let i = 0; i < q.length; i++) {
    if (kind[i] !== 1) continue;
    const me = province[i]!;
    for (const [dq, dr, a, b] of EDGE_DIRS) {
      const j = byQR.get(`${q[i]! + dq},${r[i]! + dr}`);
      const other = j != null && kind[j] === 1 ? province[j] : null;
      if (other === me) continue;
      const seg = [x[i]! + corners[a]![0], y[i]! + corners[a]![1], x[i]! + corners[b]![0], y[i]! + corners[b]![1]];
      if (!per.has(me)) per.set(me, []);
      per.get(me)!.push(...seg);
      // each inner edge is seen from both sides; keep it once
      if (other === null) coast.push(...seg);
      else if (me < other) inner.push(...seg);
    }
  }
  return {
    inner: Float64Array.from(inner),
    coast: Float64Array.from(coast),
    byProvince: new Map([...per].map(([k, v]) => [k, Float64Array.from(v)])),
  };
}

export interface RenderInput {
  lens: Lens;
  yearIndex: number;
  selected: string | null;
  names: (tis: string) => string;
  specialty: (tis: string) => SectorKey | null;
  ariaLabel: string;
}

export class MapView {
  readonly world: WorldJson;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private edges: Edges;
  private hatch: CanvasPattern | null = null;
  private dpr = 1;

  constructor(canvas: HTMLCanvasElement, world: WorldJson) {
    this.canvas = canvas;
    this.world = world;
    this.ctx = canvas.getContext("2d")!;
    this.edges = buildEdges(world);
  }

  /** Match the backing store to the CSS size; returns the CSS size. */
  resize(): { width: number; height: number } {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.round(rect.width * this.dpr);
    this.canvas.height = Math.round(rect.height * this.dpr);
    this.hatch = null;
    return { width: rect.width, height: rect.height };
  }

  hitTest(cam: Camera, sx: number, sy: number): string | null {
    return hitTestWorld(this.world, cam, sx, sy);
  }

  private hatchPattern(): CanvasPattern {
    if (!this.hatch) {
      const c = document.createElement("canvas");
      c.width = c.height = 8;
      const g = c.getContext("2d")!;
      g.fillStyle = "#26303c";
      g.fillRect(0, 0, 8, 8);
      g.strokeStyle = "#5b6672";
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(0, 8); g.lineTo(8, 0);
      g.moveTo(-2, 2); g.lineTo(2, -2);
      g.moveTo(6, 10); g.lineTo(10, 6);
      g.stroke();
      this.hatch = this.ctx.createPattern(c, "repeat")!;
    }
    return this.hatch;
  }

  render(cam: Camera, input: RenderInput): void {
    const { ctx, world } = this;
    const { width: W, height: H } = cam;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const sea = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.1, W / 2, H / 2, Math.max(W, H) * 0.75);
    sea.addColorStop(0, "#22466b");
    sea.addColorStop(1, "#0f2034");
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, W, H);

    const s = cam.scale;
    const rPx = world.hexRadiusKm * s;
    const corners = hexCorners(0, 0, rPx * 1.01); // slight overlap hides hairline seams
    const tx = (wx: number) => (wx - cam.x) * s + W / 2;
    const ty = (wy: number) => (wy - cam.y) * s + H / 2;

    // neighbouring land beyond the hex grid; inside the grid the sea hexes below paint over it
    ctx.beginPath();
    for (const ring of world.land) {
      ctx.moveTo(tx(ring[0]![0]), ty(ring[0]![1]));
      for (let k = 1; k < ring.length; k++) ctx.lineTo(tx(ring[k]![0]), ty(ring[k]![1]));
      ctx.closePath();
    }
    ctx.fillStyle = FOREIGN;
    ctx.fill("evenodd");
    const { x, y, kind, province } = world.cells;

    // group visible cells by fill so each colour is one path
    const groups = new Map<string, number[]>();
    const seaGhost: number[] = [];
    const yi = input.yearIndex;
    const valueOf = (tis: string) => {
      const v = input.lens.values[tis];
      return v ? (input.lens.perYear ? v[yi] : v[0]) : null;
    };
    const fillOf = new Map<string, string>();
    for (const tis of Object.keys(world.provinces)) fillOf.set(tis, colorFor(input.lens, valueOf(tis)));

    for (let i = 0; i < x.length; i++) {
      const cx = tx(x[i]!), cy = ty(y[i]!);
      if (cx < -rPx || cy < -rPx || cx > W + rPx || cy > H + rPx) continue;
      if (kind[i] === 0) { seaGhost.push(cx, cy); continue; }
      const key = kind[i] === 2 ? FOREIGN : fillOf.get(province[i]!)!;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(cx, cy);
    }
    const hexPath = (pts: number[]) => {
      ctx.beginPath();
      for (let k = 0; k < pts.length; k += 2) {
        const cx = pts[k]!, cy = pts[k + 1]!;
        ctx.moveTo(cx + corners[0]![0], cy + corners[0]![1]);
        for (let c = 1; c < 6; c++) ctx.lineTo(cx + corners[c]![0], cy + corners[c]![1]);
        ctx.closePath();
      }
    };

    if (seaGhost.length) {
      hexPath(seaGhost);
      ctx.fillStyle = sea; // same gradient as the background, so the grid edge is seamless
      ctx.fill();
      if (rPx >= 4) {
        ctx.strokeStyle = "rgba(201,164,92,0.07)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    for (const [fill, pts] of groups) {
      hexPath(pts);
      ctx.fillStyle = fill === NODATA ? this.hatchPattern() : fill;
      ctx.fill();
    }

    const strokeSegs = (segs: Float64Array) => {
      ctx.beginPath();
      for (let k = 0; k < segs.length; k += 4) {
        ctx.moveTo(tx(segs[k]!), ty(segs[k + 1]!));
        ctx.lineTo(tx(segs[k + 2]!), ty(segs[k + 3]!));
      }
      ctx.stroke();
    };
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(14,22,32,0.55)";
    ctx.lineWidth = Math.max(0.6, Math.min(1.6, rPx / 8));
    strokeSegs(this.edges.inner);
    ctx.strokeStyle = "#c9a45c";
    ctx.lineWidth = Math.max(1, Math.min(2.4, rPx / 6));
    strokeSegs(this.edges.coast);

    if (input.selected && this.edges.byProvince.has(input.selected)) {
      const segs = this.edges.byProvince.get(input.selected)!;
      ctx.strokeStyle = "rgba(255,240,200,0.35)";
      ctx.lineWidth = 7;
      strokeSegs(segs);
      ctx.strokeStyle = "#fff4d6";
      ctx.lineWidth = 2.5;
      strokeSegs(segs);
    }

    this.drawMarks(cam, input, rPx, tx, ty);
    this.canvas.setAttribute("aria-label", input.ariaLabel);
  }

  /** Specialty discs and province names, only once hexes are big enough to carry them. */
  private drawMarks(cam: Camera, input: RenderInput, rPx: number, tx: (v: number) => number, ty: (v: number) => number): void {
    const { ctx } = this;
    const showDiscs = rPx >= 7;
    const showNames = rPx >= 11;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const [tis, p] of Object.entries(this.world.provinces)) {
      const lx = tx(p.label[0]), ly = ty(p.label[1]);
      if (lx < -60 || ly < -30 || lx > cam.width + 60 || ly > cam.height + 30) continue;
      const sel = tis === input.selected;
      const spec = input.specialty(tis);
      const discR = Math.min(11, Math.max(6, rPx * 0.45));
      if ((showDiscs || sel) && spec) {
        ctx.beginPath();
        ctx.arc(lx, ly, discR, 0, Math.PI * 2);
        ctx.fillStyle = "#121c27";
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = SECTOR_COLORS[spec];
        ctx.stroke();
        ctx.fillStyle = "#f3e9cf";
        ctx.font = `700 ${Math.round(discR * 1.1)}px "Plex Thai", system-ui, sans-serif`;
        ctx.fillText(spec, lx, ly + 0.5);
      }
      if (showNames || sel) {
        const size = sel ? 15 : Math.round(Math.min(14, Math.max(11, rPx * 0.75)));
        ctx.font = `${sel ? 700 : 500} ${size}px "Plex Thai", system-ui, sans-serif`;
        const ny = ly + (spec && (showDiscs || sel) ? discR + size * 0.75 : 0);
        ctx.lineJoin = "round";
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = "rgba(10,16,24,0.85)";
        ctx.strokeText(input.names(tis), lx, ny);
        ctx.fillStyle = sel ? "#fff4d6" : "#efe6d2";
        ctx.fillText(input.names(tis), lx, ny);
      }
    }
  }
}

