import { describe, expect, test } from "bun:test";
import { multiPolygonArea, pointInMultiPolygon, poleOfInaccessibility, project, projectGeometry } from "../../shared/geo";

const square = (x0: number, y0: number, s: number) => [[x0, y0], [x0 + s, y0], [x0 + s, y0 + s], [x0, y0 + s], [x0, y0]];

describe("geo", () => {
  test("project maps the central meridian to x≈0", () => {
    expect(Math.abs(project(100.5, 13)[0])).toBeLessThan(1e-6);
    // north is up on screen: a point further north has a smaller y
    expect(project(100.5, 18)[1]).toBeLessThan(project(100.5, 8)[1]);
  });

  test("projection is equal-area in km (1° of latitude near 13°N ≈ 110.6 km tall)", () => {
    const [, a] = project(100.5, 13);
    const [, b] = project(100.5, 14);
    expect(Math.abs(a - b)).toBeGreaterThan(105);
    expect(Math.abs(a - b)).toBeLessThan(116);
  });

  test("pointInMultiPolygon respects holes", () => {
    const mp = [[square(0, 0, 10), square(3, 3, 4)]];
    expect(pointInMultiPolygon([5, 5], mp)).toBe(false);
    expect(pointInMultiPolygon([1, 1], mp)).toBe(true);
    expect(pointInMultiPolygon([11, 1], mp)).toBe(false);
  });

  test("multiPolygonArea subtracts holes", () => {
    expect(multiPolygonArea([[square(0, 0, 10), square(3, 3, 4)]])).toBeCloseTo(84, 9);
  });

  test("poleOfInaccessibility picks the largest polygon", () => {
    const [x, y] = poleOfInaccessibility([[square(0, 0, 2)], [square(100, 100, 40)]]);
    expect(x).toBeCloseTo(120, 0);
    expect(y).toBeCloseTo(120, 0);
  });

  test("projectGeometry keeps polygon and ring structure", () => {
    const out = projectGeometry({ type: "Polygon", coordinates: [square(100, 13, 1) as [number, number][]] });
    expect(out.length).toBe(1);
    expect(out[0]!.length).toBe(1);
    expect(out[0]![0]!.length).toBe(5);
  });
});
