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
    /** neighbouring land drawn under the hexes (km rings, even-odd), from Natural Earth (public domain) */
    land: z.array(z.array(z.tuple([num, num])).min(3)),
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

/** Slice-1 lens ids. Lens ids are open strings so a later topic can add lenses without touching the web code. */
export const SLICE1_LENS_IDS = ["science_lq", "science_value", "gpp_per_capita", "specialty", "census_workers"] as const;
export type LensId = string;

const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i);
export const lensCategorySchema = z.object({
  key: z.string().min(1),
  /** one or two characters drawn in the legend chip */
  short: z.string().min(1).max(2),
  th: z.string().min(1),
  color: hexColor,
});

export const lensSchema = z.object({
  id: z.string().regex(/^[a-z0-9_]+$/),
  th: z.string().min(1),
  subtitle: z.string().optional(),
  unit: z.string(),
  scale: z.enum(["diverging", "sequential", "categorical"]),
  /** sequential: [p2, p98]; diverging: [1/k, k] around 1; categorical: null */
  domain: z.tuple([num, num]).nullable(),
  perYear: z.boolean(),
  /** For a single-year lens, the Buddhist-era year its data is from. */
  singleYearBE: z.number().int().optional(),
  /** Per province: one value per year (perYear) or a single value. */
  values: z.record(z.string(), z.array(z.union([num, z.string()]).nullable())),
  caveat: z.string(),
  sources: z.array(z.string()),
  /** categorical lenses: every value a province may take, in display order */
  categories: z.array(lensCategorySchema).min(1).optional(),
  /** CE years a per-year lens's values follow; omitted means the GPP years of provinces.json */
  years: z.array(z.number().int()).min(1).optional(),
}).superRefine((l, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: "custom", message: `lens ${l.id}: ${message}` });
  if (l.scale === "categorical") {
    if (!l.categories) issue("a categorical lens must list its categories");
    else {
      const keys = new Set(l.categories.map((c) => c.key));
      const bad = new Set(Object.values(l.values).flat().filter((v): v is string => typeof v === "string" && !keys.has(v)));
      if (bad.size) issue(`value(s) ${[...bad].join(", ")} are not categories`);
    }
  }
  if (l.years) {
    const ys = l.years;
    if (!l.perYear) issue("only a per-year lens can have its own years");
    if (ys.some((y, i) => i > 0 && y <= ys[i - 1]!)) issue("years must be ascending");
    const wrong = Object.entries(l.values).find(([, v]) => v.length !== ys.length);
    if (wrong) issue(`${wrong[0]} has ${wrong[1].length} values for ${ys.length} years`);
  }
});
export type Lens = z.infer<typeof lensSchema>;
export type LensCategory = z.infer<typeof lensCategorySchema>;
export const lensesSchema = z.object({ default: z.string(), lenses: z.array(lensSchema).min(1) }).superRefine((l, ctx) => {
  if (!l.lenses.some((x) => x.id === l.default)) ctx.addIssue({ code: "custom", message: `default lens ${l.default} not in lenses` });
});
export type LensesJson = z.infer<typeof lensesSchema>;

export const manifestEntrySchema = z.object({
  url: z.string().url(), file: z.string(), sha256: z.string().regex(/^[0-9a-f]{64}$/), bytes: z.number().int().nonnegative(),
  retrievedAt: z.string().datetime(), status: z.number().int(),
});
export const sourcesSchema = z.array(
  z.object({
    id: z.string(), title: z.string(), publisher: z.string(), homepage: z.string().url(), license: z.string(),
    description: z.string(), usedFor: z.array(z.string()), caveats: z.array(z.string()), files: z.array(manifestEntrySchema),
  }),
).min(1);
export type SourcesJson = z.infer<typeof sourcesSchema>;
