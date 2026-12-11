import { geoConicEqualArea } from "d3-geo";
import polylabel from "polylabel";
import { polygonsOf, type PolyGeometry } from "./geojson";

/** Planar multipolygon in km: polygons → rings → [x, y]. */
export type PlanarMP = number[][][][];

// Albers equal-area conic for Thailand. Units are km; y grows southward (screen orientation).
const albers = geoConicEqualArea().parallels([8, 18]).rotate([-100.5, 0]).scale(6371).translate([0, 0]);

export function project(lon: number, lat: number): [number, number] {
  const p = albers([lon, lat]);
  if (!p) throw new Error(`cannot project ${lon},${lat}`);
  return [p[0], p[1]];
}

export function projectGeometry(g: PolyGeometry): PlanarMP {
  return polygonsOf(g).map((poly) => poly.map((ring) => ring.map(([lon, lat]) => project(lon, lat))));
}

function ringArea(ring: number[][]): number {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += ring[j]![0]! * ring[i]![1]! - ring[i]![0]! * ring[j]![1]!;
  return a / 2;
}

/** Area of a planar multipolygon; the first ring of each polygon is the outer ring, the rest are holes. */
export function multiPolygonArea(mp: PlanarMP): number {
  let total = 0;
  for (const poly of mp) poly.forEach((ring, i) => (total += (i === 0 ? 1 : -1) * Math.abs(ringArea(ring))));
  return total;
}

/** Even–odd rule over all rings of each polygon, so holes are respected. */
export function pointInMultiPolygon(pt: [number, number], mp: PlanarMP): boolean {
  const [x, y] = pt;
  for (const poly of mp) {
    let inside = false;
    for (const ring of poly) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const xi = ring[i]![0]!, yi = ring[i]![1]!, xj = ring[j]![0]!, yj = ring[j]![1]!;
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
    }
    if (inside) return true;
  }
  return false;
}

/** Pole of inaccessibility of the largest polygon, to 1 km. */
export function poleOfInaccessibility(mp: PlanarMP): [number, number] {
  let best = mp[0]!, bestArea = -1;
  for (const poly of mp) {
    const a = multiPolygonArea([poly]);
    if (a > bestArea) { bestArea = a; best = poly; }
  }
  const p = polylabel(best, 1);
  return [p[0], p[1]];
}

export function bboxOfPlanar(mp: PlanarMP): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const poly of mp) for (const ring of poly) for (const [x, y] of ring) {
    if (x! < x0) x0 = x!; if (y! < y0) y0 = y!; if (x! > x1) x1 = x!; if (y! > y1) y1 = y!;
  }
  return [x0, y0, x1, y1];
}
