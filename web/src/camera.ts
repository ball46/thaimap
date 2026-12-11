export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 12;

type Pt = [number, number] | readonly [number, number];

/** A view onto the planar map (km). (x, y) is the world point at the screen centre; scale is px per km. */
export class Camera {
  x: number;
  y: number;
  zoom: number;
  width: number;
  height: number;
  baseScale: number;

  constructor(o: { x: number; y: number; zoom: number; width: number; height: number; baseScale: number }) {
    this.x = o.x;
    this.y = o.y;
    this.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, o.zoom));
    this.width = o.width;
    this.height = o.height;
    this.baseScale = o.baseScale;
  }

  /** Zoom 1 fits the bounds inside the viewport with `margin` px to spare. */
  static fit(b: { minX: number; minY: number; maxX: number; maxY: number }, width: number, height: number, margin: number): Camera {
    const baseScale = Math.min((width - 2 * margin) / (b.maxX - b.minX), (height - 2 * margin) / (b.maxY - b.minY));
    return new Camera({ x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2, zoom: 1, width, height, baseScale });
  }

  get scale(): number {
    return this.baseScale * this.zoom;
  }

  worldToScreen([wx, wy]: Pt): [number, number] {
    return [(wx - this.x) * this.scale + this.width / 2, (wy - this.y) * this.scale + this.height / 2];
  }

  screenToWorld([sx, sy]: Pt): [number, number] {
    return [(sx - this.width / 2) / this.scale + this.x, (sy - this.height / 2) / this.scale + this.y];
  }

  zoomAt(screenPt: Pt, factor: number): void {
    const before = this.screenToWorld(screenPt);
    this.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, this.zoom * factor));
    const after = this.screenToWorld(screenPt);
    this.x += before[0] - after[0];
    this.y += before[1] - after[1];
  }

  pan(dx: number, dy: number): void {
    this.x -= dx / this.scale;
    this.y -= dy / this.scale;
  }
}
