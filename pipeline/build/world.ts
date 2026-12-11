import { registerBuilder } from "../core/registry";
import { bboxOfPlanar, multiPolygonArea, pointInMultiPolygon, poleOfInaccessibility, projectGeometry, type PlanarMP } from "../../shared/geo";
import { gridForBounds } from "../../shared/hexgrid";
import { worldSchema, type WorldJson } from "../../shared/contracts";
import { PROVINCE_BY_TIS } from "../../shared/provinces";
import type { ProvinceShapes } from "../sources/geoboundaries-adm1";
import type { CountryShapes } from "../sources/natural-earth";

export const DEFAULT_RADIUS_KM = 10;
export const SMALL_RADIUS_KM = 8;
export const MAX_FALLBACKS = 5;

export interface ProvinceShape { tis: string; mp: PlanarMP; areaKm2: number }

const round2 = (v: number) => Math.round(v * 100) / 100;

interface Shape { mp: PlanarMP; bbox: [number, number, number, number] }
const shape = (mp: PlanarMP): Shape => ({ mp, bbox: bboxOfPlanar(mp) });
const inShape = (s: Shape, x: number, y: number) =>
  x >= s.bbox[0] && x <= s.bbox[2] && y >= s.bbox[1] && y <= s.bbox[3] && pointInMultiPolygon([x, y], s.mp);

/**
 * Give every hex a province by its centre, then let provinces with no hex claim one:
 * smallest first, each takes the hex nearest its pole of inaccessibility that is not another province's only hex.
 */
export function assignHexes(provinces: ProvinceShape[], foreign: PlanarMP[], radiusKm: number): WorldJson {
  const shapes = provinces.map((p) => shape(p.mp));
  const foreignShapes = foreign.map(shape);
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const s of shapes) {
    minX = Math.min(minX, s.bbox[0]); minY = Math.min(minY, s.bbox[1]);
    maxX = Math.max(maxX, s.bbox[2]); maxY = Math.max(maxY, s.bbox[3]);
  }
  const pad = 4 * radiusKm;
  const grid = gridForBounds({ minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad }, radiusKm);

  const owner: (string | null)[] = grid.map((c) => {
    const i = shapes.findIndex((s) => inShape(s, c.x, c.y));
    return i >= 0 ? provinces[i]!.tis : null;
  });
  const kind: (0 | 1 | 2)[] = grid.map((c, i) => (owner[i] ? 1 : foreignShapes.some((s) => inShape(s, c.x, c.y)) ? 2 : 0));

  const count = new Map<string, number>();
  for (const o of owner) if (o) count.set(o, (count.get(o) ?? 0) + 1);
  const poles = new Map(provinces.map((p) => [p.tis, poleOfInaccessibility(p.mp)]));
  const fallback = new Set<string>();
  const nearest = (pt: [number, number]) =>
    grid.map((c, i) => ({ i, d: Math.hypot(c.x - pt[0], c.y - pt[1]) })).sort((a, b) => a.d - b.d);

  for (const p of [...provinces].sort((a, b) => a.areaKm2 - b.areaKm2)) {
    if (count.get(p.tis)) continue;
    const pick = nearest(poles.get(p.tis)!).find(({ i }) => owner[i] === null || (count.get(owner[i]!) ?? 0) > 1);
    if (!pick) throw new Error(`no hex available for province ${p.tis}`);
    const prev = owner[pick.i];
    if (prev) count.set(prev, count.get(prev)! - 1);
    owner[pick.i] = p.tis;
    kind[pick.i] = 1;
    count.set(p.tis, 1);
    fallback.add(p.tis);
  }

  const out: WorldJson["provinces"] = {};
  for (const p of provinces) {
    const hexes = owner.flatMap((o, i) => (o === p.tis ? [i] : []));
    const pole = poles.get(p.tis)!;
    const labelHex = hexes.reduce((b, i) =>
      Math.hypot(grid[i]!.x - pole[0], grid[i]!.y - pole[1]) < Math.hypot(grid[b]!.x - pole[0], grid[b]!.y - pole[1]) ? i : b, hexes[0]!);
    out[p.tis] = {
      hexes,
      label: [round2(grid[labelHex]!.x), round2(grid[labelHex]!.y)],
      areaKm2: Math.round(p.areaKm2),
      usedFallback: fallback.has(p.tis),
    };
  }

  const xs = grid.map((c) => c.x), ys = grid.map((c) => c.y);
  return {
    version: 1,
    hexRadiusKm: radiusKm,
    bounds: { minX: round2(Math.min(...xs)), minY: round2(Math.min(...ys)), maxX: round2(Math.max(...xs)), maxY: round2(Math.max(...ys)) },
    cells: {
      q: grid.map((c) => c.q),
      r: grid.map((c) => c.r),
      x: xs.map(round2),
      y: ys.map(round2),
      kind,
      province: owner,
    },
    provinces: out,
    license: {
      name: "ODbL-1.0",
      attribution: "© ผู้ร่วมให้ข้อมูล OpenStreetMap และ geoBoundaries (gbOpen THA ADM1); การแบ่งช่องหกเหลี่ยมเป็นข้อมูลอนุพันธ์โดย thaimap",
      url: "https://opendatacommons.org/licenses/odbl/1-0/",
    },
  };
}

registerBuilder({
  id: "world",
  requires: ["src:geoboundaries-adm1", "src:natural-earth"],
  produces: ["world.json"],
  async build(ctx) {
    const gb = await ctx.interim<ProvinceShapes>("geoboundaries-adm1");
    const ne = await ctx.interim<CountryShapes>("natural-earth");
    const merged = new Map<string, PlanarMP>();
    for (const f of gb.features) merged.set(f.properties.tis, [...(merged.get(f.properties.tis) ?? []), ...projectGeometry(f.geometry)]);
    const provs = [...merged].map(([tis, mp]) => ({ tis, mp, areaKm2: multiPolygonArea(mp) }));
    const foreign = ne.features.map((f) => projectGeometry(f.geometry));
    const fallbacks = (w: WorldJson) => Object.entries(w.provinces).filter(([, p]) => p.usedFallback).map(([t]) => t);
    let w = assignHexes(provs, foreign, DEFAULT_RADIUS_KM);
    if (fallbacks(w).length > MAX_FALLBACKS) {
      ctx.note(`hex radius dropped to ${SMALL_RADIUS_KM} km: ${fallbacks(w).length} provinces needed the fallback at ${DEFAULT_RADIUS_KM} km`);
      w = assignHexes(provs, foreign, SMALL_RADIUS_KM);
    }
    const name = (t: string) => PROVINCE_BY_TIS.get(t)?.th ?? t;
    for (const t of fallbacks(w)) ctx.note(`fallback hex for ${name(t)} (no hex centre inside the province)`);
    for (const [t, p] of Object.entries(w.provinces)) if (p.hexes.length === 1) ctx.note(`one-hex province: ${name(t)}`);
    ctx.note(`hex grid: radius ${w.hexRadiusKm} km, ${w.cells.kind.filter((k) => k === 1).length} land hexes`);
    await ctx.writeWeb("world.json", worldSchema.parse(w));
  },
});
