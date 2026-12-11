import { z } from "zod";

const num = z.number().refine(Number.isFinite, "must be finite");

export const worldSchema = z
  .object({
    version: z.literal(1),
    hexRadiusKm: z.number().positive(),
    bounds: z.object({ minX: num, minY: num, maxX: num, maxY: num }),
    cells: z.object({
      q: z.array(z.number().int()),
      r: z.array(z.number().int()),
      x: z.array(num),
      y: z.array(num),
      /** 0 sea, 1 Thai land, 2 foreign land */
      kind: z.array(z.union([z.literal(0), z.literal(1), z.literal(2)])),
      province: z.array(z.string().nullable()),
    }),
    provinces: z.record(
      z.string(),
      z.object({
        hexes: z.array(z.number().int().nonnegative()).min(1, "province has no hex"),
        label: z.tuple([num, num]),
        areaKm2: z.number().positive(),
        usedFallback: z.boolean(),
      }),
    ),
    license: z.object({ name: z.literal("ODbL-1.0"), attribution: z.string(), url: z.string().url() }),
  })
  .superRefine((w, ctx) => {
    const n = w.cells.q.length;
    for (const k of ["r", "x", "y", "kind", "province"] as const) {
      if (w.cells[k].length !== n) ctx.addIssue({ code: "custom", message: `cells.${k} length ${w.cells[k].length} ≠ ${n}` });
    }
    for (const [tis, p] of Object.entries(w.provinces)) {
      for (const h of p.hexes) {
        if (w.cells.province[h] !== tis) ctx.addIssue({ code: "custom", message: `hex ${h} listed for ${tis} but owned by ${w.cells.province[h]}` });
      }
    }
  });
export type WorldJson = z.infer<typeof worldSchema>;
