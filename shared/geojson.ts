export type Position = [number, number];
export interface Polygon { type: "Polygon"; coordinates: Position[][] }
export interface MultiPolygon { type: "MultiPolygon"; coordinates: Position[][][] }
export type PolyGeometry = Polygon | MultiPolygon;
export interface Feature<P> { type: "Feature"; properties: P; geometry: PolyGeometry }
export interface FeatureCollection<P> { type: "FeatureCollection"; features: Feature<P>[] }

/** Polygons of a geometry as a list of ring lists, so Polygon and MultiPolygon read the same. */
export const polygonsOf = (g: PolyGeometry): Position[][][] => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);

export function bboxOf(g: PolyGeometry): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const poly of polygonsOf(g)) for (const ring of poly) for (const [x, y] of ring) {
    if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
  }
  return [x0, y0, x1, y1];
}
