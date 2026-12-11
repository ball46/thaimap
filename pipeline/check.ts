import { existsSync } from "node:fs";
import { join } from "node:path";
import type { ZodType } from "zod";
import {
  lensesSchema, provincesSchema, sourcesSchema, worldSchema, type ProvincesJson, type WorldJson,
} from "../shared/contracts";
import { PROVINCE_BY_TIS, PROVINCES } from "../shared/provinces";
import { SECTOR_KEYS } from "../shared/sectors";

export type Grade = "PASS" | "NOTE" | "WARN" | "FAIL";
export interface CheckLine { grade: Grade; text: string }
export interface CheckCtx { now: Date; notes: string[]; warnings: string[] }

const SUM_TOLERANCE = 0.005;
const BUENG_KAN = "38";
const BUENG_KAN_FIRST_YEAR = 2011;
/** The spec covers the NESDC series from 1995 onward, one value per year. */
const FIRST_YEAR = 1995;
const th = (tis: string) => PROVINCE_BY_TIS.get(tis)?.th ?? tis;

async function load<T>(dir: string, file: string, schema: ZodType<T>, out: CheckLine[]): Promise<T | null> {
  const p = join(dir, file);
  if (!existsSync(p)) {
    out.push({ grade: "FAIL", text: `contract: ${file} is missing` });
    return null;
  }
  let raw: unknown;
  try {
    raw = await Bun.file(p).json();
  } catch (e) {
    out.push({ grade: "FAIL", text: `contract: ${file} is not valid JSON (${(e as Error).message})` });
    return null;
  }
  const r = schema.safeParse(raw);
  if (!r.success) {
    const issues = r.error.issues.slice(0, 5).map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ");
    out.push({ grade: "FAIL", text: `contract: ${file} violates its schema: ${issues}` });
    return null;
  }
  out.push({ grade: "PASS", text: `contract: ${file}` });
  return r.data;
}

function provinceSet(keys: string[], file: string, out: CheckLine[]): void {
  const unknown = keys.filter((k) => !PROVINCE_BY_TIS.has(k));
  const missing = PROVINCES.filter((p) => !keys.includes(p.tis)).map((p) => `${p.tis} ${p.th}`);
  if (unknown.length) out.push({ grade: "FAIL", text: `${file}: unknown province code(s) ${unknown.join(", ")}` });
  if (missing.length) out.push({ grade: "FAIL", text: `${file}: ${missing.length} of 77 provinces missing: ${missing.join(", ")}` });
  if (!unknown.length && !missing.length) out.push({ grade: "PASS", text: `${file}: all 77 provinces present` });
}

function checkWorld(w: WorldJson, out: CheckLine[]): void {
  provinceSet(Object.keys(w.provinces), "world.json", out);
  const empty = Object.entries(w.provinces).filter(([, p]) => p.hexes.length === 0).map(([t]) => th(t));
  if (empty.length) out.push({ grade: "FAIL", text: `world.json: province(s) with no hex: ${empty.join(", ")}` });
  else out.push({ grade: "PASS", text: "world.json: every province has at least one hex" });
}

function checkYearAxis(years: number[], out: CheckLine[]): void {
  if (years.some((y, i) => i > 0 && y <= years[i - 1]!)) {
    out.push({ grade: "FAIL", text: `provinces.json: year axis is not in ascending order: ${years.join(", ")}` });
  } else if (years[0] !== FIRST_YEAR || years.some((y, i) => i > 0 && y !== years[i - 1]! + 1)) {
    out.push({ grade: "WARN", text: `provinces.json: year axis ${years[0]}–${years.at(-1)} (${years.length} years) is not one value per year from ${FIRST_YEAR}` });
  } else {
    out.push({ grade: "PASS", text: `provinces.json: year axis ${FIRST_YEAR}–${years.at(-1)}, one value per year` });
  }
}

function checkProvinces(d: ProvincesJson, ctx: CheckCtx, out: CheckLine[]): void {
  provinceSet(Object.keys(d.provinces), "provinces.json", out);
  checkYearAxis(d.years, out);

  const badNulls: string[] = [];
  let buengKanNulls = 0;
  for (const [tis, p] of Object.entries(d.provinces)) {
    p.yields.gold.forEach((v, i) => {
      if (v != null) return;
      if (tis === BUENG_KAN && d.years[i]! < BUENG_KAN_FIRST_YEAR) buengKanNulls++;
      else badNulls.push(`${th(tis)} ${d.years[i]}`);
    });
  }
  if (badNulls.length) out.push({ grade: "FAIL", text: `null GPP outside Bueng Kan 1995–2010: ${badNulls.slice(0, 10).join(", ")}${badNulls.length > 10 ? " …" : ""}` });
  else out.push({ grade: "PASS", text: "GPP present for every province-year except Bueng Kan before 2011" });
  if (buengKanNulls) out.push({ grade: "NOTE", text: `บึงกาฬ (Bueng Kan) has no data for ${buengKanNulls} year(s) before 2011; the province was created in 2011` });

  const sumFails: string[] = [];
  const skipped: string[] = [];
  const sets = [["ทั้งประเทศ", { sectors: d.national.sectors, gold: d.national.yields.gold }] as const,
    ...Object.entries(d.provinces).map(([t, p]) => [th(t), { sectors: p.sectors, gold: p.yields.gold }] as const)];
  for (const [name, s] of sets) {
    d.years.forEach((y, i) => {
      const parts = SECTOR_KEYS.map((k) => s.sectors[k][i]);
      const gold = s.gold[i];
      if (gold == null && parts.every((v) => v == null)) return;
      if (gold == null || parts.some((v) => v == null)) { skipped.push(`${name} ${y}`); return; }
      const sum = parts.reduce<number>((a, v) => a + v!, 0);
      if (Math.abs(sum / gold - 1) > SUM_TOLERANCE) sumFails.push(`${name} ${y} (${((sum / gold - 1) * 100).toFixed(2)}%)`);
    });
  }
  if (sumFails.length) out.push({ grade: "FAIL", text: `sector sum differs from GPP by more than 0.5%: ${sumFails.slice(0, 10).join(", ")}` });
  else out.push({ grade: "PASS", text: "the 19 sections sum to GPP within 0.5% in every complete year" });
  if (skipped.length) out.push({ grade: "NOTE", text: `sector sum skipped where a component is null: ${skipped.slice(0, 10).join(", ")}` });

  const newest = d.years.at(-1)!;
  if (newest < ctx.now.getUTCFullYear() - 2) {
    out.push({ grade: "WARN", text: `newest GPP year is ${newest}; NESDC has probably published a newer workbook (update GPP_URL, see docs/runbook.md)` });
  } else {
    out.push({ grade: "PASS", text: `newest GPP year ${newest} is current` });
  }
}

/** Validate every web/data file against its contract, then grade the data-quality rules. */
export async function runChecks(webDir: string, ctx: CheckCtx): Promise<CheckLine[]> {
  const out: CheckLine[] = [];
  const world = await load(webDir, "world.json", worldSchema, out);
  const provinces = await load(webDir, "provinces.json", provincesSchema, out);
  await load(webDir, "lenses.json", lensesSchema, out);
  await load(webDir, "sources.json", sourcesSchema, out);
  if (world) checkWorld(world, out);
  if (provinces) checkProvinces(provinces, ctx, out);
  for (const w of ctx.warnings) out.push({ grade: "WARN", text: w });
  for (const n of ctx.notes) out.push({ grade: "NOTE", text: n });
  return out;
}
