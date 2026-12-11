import * as XLSX from "xlsx";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { download } from "../core/fetch";
import { registerSource, type Source } from "../core/registry";
import { resolveProvince } from "../../shared/provinces";
import { SECTORS, type SectorKey } from "../../shared/sectors";

/** Updated by hand once a year, when check WARNs that the newest GPP year is stale (see docs/runbook.md). */
export const GPP_URL = "https://www.nesdc.go.th/wp-content/uploads/2026/03/GPP-2024-On-Web-1995-2024.xlsx";
const FILE = "gpp.xlsx";
const REGION_SHEETS = ["NE", "NO", "SO", "EA", "WE", "CE", "BKK&VIC"];

/** Million THB (population: persons), index-aligned with InterimGpp.years. */
export type Series = (number | null)[];
export type YearStatus = "final" | "revised" | "preliminary";

export interface SeriesSet {
  sectors: Record<SectorKey, Series>;
  gpp: Series;
  population: Series;
}

export interface InterimGpp {
  years: number[];
  yearStatus: YearStatus[];
  national: SeriesSet;
  provinces: Record<string, SeriesSet>;
}

const PROVINCE_TITLE = "GROSS PROVINCIAL PRODUCT AT CURRENT MARKET PRICES";
const NATIONAL_TITLE = "GROSS DOMESTIC PRODUCT AT CURRENT MARKET";
const norm = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const isTitle = (r: unknown[]) => /^gross (domestic|provincial) product (at current market|chain volume)/.test(norm(r[0]));
const layout = (msg: string) => new Error(`GPP layout: ${msg}`);

interface Block {
  label: string;
  rows: unknown[][];
}

/** Every current-price block in a sheet, from its title row to the next title row. */
function currentPriceBlocks(rows: unknown[][], title: string): Block[] {
  const out: Block[] = [];
  for (let i = 0; i < rows.length; i++) {
    if (!norm(rows[i]![0]).startsWith(title.toLowerCase())) continue;
    let j = i + 1;
    while (j < rows.length && !isTitle(rows[j]!)) j++;
    out.push({ label: String(rows[i + 1]?.[0] ?? "").trim(), rows: rows.slice(i + 1, j) });
  }
  return out;
}

function readYears(block: Block): { cols: number[]; years: number[]; status: YearStatus[] } {
  for (const r of block.rows) {
    const cols: number[] = [];
    const years: number[] = [];
    const status: YearStatus[] = [];
    r.forEach((c, i) => {
      const m = /^(\d{4})([rp*]?)$/.exec(String(c ?? "").trim());
      if (!m) return;
      cols.push(i);
      years.push(Number(m[1]));
      status.push(m[2] === "r" ? "revised" : m[2] === "p" ? "preliminary" : "final");
    });
    if (years.length >= 2) return { cols, years, status };
  }
  throw layout(`no year header in block ${block.label}`);
}

function readSeriesSet(block: Block, cols: number[], totalLabel: string): SeriesSet {
  const byLabel = new Map<string, unknown[]>();
  const twice = new Set<string>();
  for (const r of block.rows) {
    if (typeof r[0] !== "string") continue;
    const k = norm(r[0]);
    if (byLabel.has(k)) twice.add(k);
    byLabel.set(k, r);
  }
  const series = (r: unknown[], scale = 1): Series =>
    cols.map((c) => (typeof r[c] === "number" ? (r[c] as number) * scale : null));
  const need = (label: string, scale = 1, prefix = false) => {
    const key = norm(label);
    const hits = prefix ? [...byLabel.keys()].filter((k) => k.startsWith(key)) : byLabel.has(key) ? [key] : [];
    if (!hits.length) throw layout(`row "${label}" missing in block ${block.label}`);
    if (hits.length > 1 || twice.has(hits[0]!)) throw layout(`row "${label}" appears twice in block ${block.label}`);
    const row = byLabel.get(hits[0]!)!;
    return series(row, scale);
  };
  const sectors = {} as Record<SectorKey, Series>;
  for (const s of SECTORS) sectors[s.key] = need(s.gppLabel);
  const set: SeriesSet = { sectors, gpp: need(totalLabel, 1, true), population: need("Population (1,000 persons)", 1000) };
  // A zero total means "not yet a province" (Bueng Kan before 2011): the whole year is missing, not 0.
  set.gpp.forEach((v, i) => {
    if (v === 0) {
      set.gpp[i] = null;
      set.population[i] = null;
      for (const k of Object.keys(sectors) as SectorKey[]) sectors[k][i] = null;
    }
  });
  return set;
}

/** Parse the current-price blocks of the NESDC GPP workbook. Rows are found by label, never by offset. */
export function parseGppSheets(sheets: Record<string, unknown[][]>): InterimGpp {
  const wk = sheets.WK;
  if (!wk) throw layout("sheet WK missing");
  const [nat] = currentPriceBlocks(wk, NATIONAL_TITLE);
  if (!nat) throw layout("national current-price block missing in WK");
  const { cols, years, status } = readYears(nat);
  if (years.some((y, i) => i > 0 && y !== years[i - 1]! + 1)) throw layout(`years in WK are not consecutive: ${years.join(", ")}`);
  const national = readSeriesSet(nat, cols, "Gross domestic product");

  const provinces: Record<string, SeriesSet> = {};
  for (const name of REGION_SHEETS) {
    const rows = sheets[name];
    if (!rows) continue;
    for (const block of currentPriceBlocks(rows, PROVINCE_TITLE)) {
      const p = resolveProvince(block.label);
      if (!p) throw layout(`unmatched province label "${block.label}" in sheet ${name}`);
      if (provinces[p.tis]) throw layout(`province ${block.label} appears twice`);
      const y = readYears(block);
      if (y.years.join() !== years.join()) throw layout(`years in ${block.label} differ from WK`);
      provinces[p.tis] = readSeriesSet(block, y.cols, "Gross provincial product");
    }
  }
  return { years, yearStatus: status, national, provinces };
}

export const nesdcGpp: Source = {
  info: {
    id: "nesdc-gpp",
    title: "ผลิตภัณฑ์มวลรวมจังหวัด (GPP) พ.ศ. 2538–2567",
    publisher: "สำนักงานสภาพัฒนาการเศรษฐกิจและสังคมแห่งชาติ (สศช.)",
    homepage: "https://www.nesdc.go.th/",
    license: "ข้อมูลเปิดภาครัฐ อ้างอิงแหล่งที่มา",
    description: "มูลค่าเพิ่มรายสาขา 19 สาขา ณ ราคาประจำปี ของทุกจังหวัดและทั้งประเทศ หน่วยล้านบาท พร้อมจำนวนประชากร",
    usedFor: ["ผลผลิตทั้งห้า", "ค่าความกระจุกตัว (LQ)", "เมืองหลวงวิศวกร", "ความถนัด", "GPP ต่อหัว"],
    caveats: [
      "ปี 2563–2566 เป็นตัวเลขปรับปรุง และปี 2567 เป็นตัวเลขเบื้องต้น",
      "บึงกาฬตั้งเป็นจังหวัดในปี 2554 ก่อนหน้านั้นไม่มีข้อมูล และตัวเลขของหนองคายก่อนปี 2554 รวมพื้นที่บึงกาฬไว้ด้วย",
      "GPP นับผลผลิตตามที่ตั้งของสถานประกอบการ สำนักงานใหญ่ในกรุงเทพฯ จึงดึงตัวเลขบางสาขาเข้ากรุงเทพฯ",
    ],
  },
  async fetch({ rawDir }) {
    return [await download({ url: GPP_URL, dest: join(rawDir, FILE), cookieJar: true })];
  },
  async process({ rawDir }) {
    const wb = XLSX.read(await readFile(join(rawDir, FILE)));
    const sheets: Record<string, unknown[][]> = {};
    for (const n of ["WK", ...REGION_SHEETS]) {
      const ws = wb.Sheets[n];
      if (!ws) throw layout(`sheet ${n} missing`);
      sheets[n] = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: null, raw: true });
    }
    const out = parseGppSheets(sheets);
    const n = Object.keys(out.provinces).length;
    if (n !== 77) throw layout(`expected 77 provinces, found ${n}`);
    return out;
  },
};

registerSource(nesdcGpp);
