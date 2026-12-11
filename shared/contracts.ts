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

const SECTOR_LIST = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S"] as const;
const YIELD_LIST = ["gold", "food", "production", "science", "culture"] as const;
const series = z.array(num.nullable());
const sectorRecord = z.object(Object.fromEntries(SECTOR_LIST.map((k) => [k, series])) as Record<(typeof SECTOR_LIST)[number], typeof series>);
const yieldRecord = z.object(Object.fromEntries(YIELD_LIST.map((k) => [k, series])) as Record<(typeof YIELD_LIST)[number], typeof series>);

export const provinceDataSchema = z.object({
  yields: yieldRecord,
  sectors: sectorRecord,
  population: series,
  /** baht per person */
  gppPerCapita: series,
  scienceLq: series,
  scienceRank: z.array(z.number().int().positive().nullable()),
  specialty: z.array(z.enum(SECTOR_LIST).nullable()),
  specialtyLq: series,
  census: z.object({ trade: num.nullable(), manufacturing: num.nullable(), perThousand: num.nullable() }),
});

export const provincesSchema = z
  .object({
    years: z.array(z.number().int()).min(1),
    yearStatus: z.array(z.enum(["final", "revised", "preliminary"])),
    censusYearBE: z.number().int(),
    rules: z.object({
      engineerCapital: z.object({ minShareOfNationalScience: num }),
      specialty: z.object({ minLq: num, minShareOfGpp: num }),
      texts: z.object({ engineerCapital: z.string().min(1), specialty: z.string().min(1) }),
    }),
    national: z.object({ yields: yieldRecord, sectors: sectorRecord, population: series }),
    provinces: z.record(z.string(), provinceDataSchema),
    engineerCapital: z.array(
      z.object({ top: z.array(z.object({ tis: z.string(), lq: num, share: num })).max(3), gap: num.nullable() }),
    ),
  })
  .superRefine((d, ctx) => {
    const n = d.years.length;
    const check = (path: string, arr: unknown[]) => {
      if (arr.length !== n) ctx.addIssue({ code: "custom", message: `${path} has ${arr.length} values, expected ${n}` });
    };
    check("yearStatus", d.yearStatus);
    check("engineerCapital", d.engineerCapital);
    for (const k of YIELD_LIST) check(`national.yields.${k}`, d.national.yields[k]);
    for (const k of SECTOR_LIST) check(`national.sectors.${k}`, d.national.sectors[k]);
    for (const [tis, p] of Object.entries(d.provinces)) {
      for (const k of YIELD_LIST) check(`${tis}.yields.${k}`, p.yields[k]);
      for (const k of SECTOR_LIST) check(`${tis}.sectors.${k}`, p.sectors[k]);
      for (const k of ["population", "gppPerCapita", "scienceLq", "scienceRank", "specialty", "specialtyLq"] as const) check(`${tis}.${k}`, p[k]);
    }
  });
export type ProvincesJson = z.infer<typeof provincesSchema>;
export type ProvinceData = z.infer<typeof provinceDataSchema>;
