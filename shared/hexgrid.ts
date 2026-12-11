// Pointy-top hexes in axial coordinates (q, r). One implementation, used by the pipeline and the browser.
const SQRT3 = Math.sqrt(3);

export function hexToPixel(q: number, r: number, size: number): [number, number] {
  return [size * SQRT3 * (q + r / 2), size * 1.5 * r];
}

export function pixelToHex(x: number, y: number, size: number): [number, number] {
  const fq = ((SQRT3 / 3) * x - y / 3) / size;
  const fr = ((2 / 3) * y) / size;
  // cube rounding: round all three, then fix the one with the largest error
  const fs = -fq - fr;
  let q = Math.round(fq), r = Math.round(fr);
  const s = Math.round(fs);
  const dq = Math.abs(q - fq), dr = Math.abs(r - fr), ds = Math.abs(s - fs);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return [q + 0, r + 0];
}

export function hexCorners(cx: number, cy: number, size: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 30);
    out.push([cx + size * Math.cos(a), cy + size * Math.sin(a)]);
  }
  return out;
}

const DIRS: [number, number][] = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

export function neighbors(q: number, r: number): [number, number][] {
  return DIRS.map(([dq, dr]) => [q + dq, r + dr]);
}

export interface HexCell { q: number; r: number; x: number; y: number }

/** Every hex whose cell overlaps the bounds (one ring of padding), row by row. */
export function gridForBounds(b: { minX: number; minY: number; maxX: number; maxY: number }, size: number): HexCell[] {
  const out: HexCell[] = [];
  const r0 = Math.floor(b.minY / (1.5 * size)) - 1;
  const r1 = Math.ceil(b.maxY / (1.5 * size)) + 1;
  const w = SQRT3 * size;
  for (let r = r0; r <= r1; r++) {
    const q0 = Math.floor(b.minX / w - r / 2) - 1;
    const q1 = Math.ceil(b.maxX / w - r / 2) + 1;
    for (let q = q0; q <= q1; q++) {
      const [x, y] = hexToPixel(q, r, size);
      out.push({ q, r, x, y });
    }
  }
  return out;
}
