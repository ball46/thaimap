import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { download } from "../core/fetch";
import { registerSource, type Source } from "../core/registry";
import { PROVINCE_BY_TIS } from "../../shared/provinces";

const LAYERS = { trade: "gs0402_1P2565", manufacturing: "gs0402_2P2565" } as const;
const query = (layer: string) =>
  `https://esurvey.nso.go.th/arcgis/rest/services/Hosted/${layer}/MapServer/0/query?where=1%3D1&outFields=*&returnGeometry=false&f=json`;

interface LayerPayload { features: { attributes: { pro_code: string | number; value_: number | null; year_?: number } }[] }

export interface InterimCensus {
  censusYearBE: number;
  provinces: Record<string, { trade: number | null; manufacturing: number | null }>;
}

export const CENSUS_YEAR_BE = 2565;

function byProvince(p: LayerPayload): Map<string, number | null> {
  const m = new Map<string, number | null>();
  for (const { attributes: a } of p.features ?? []) {
    const tis = String(a.pro_code).padStart(2, "0");
    if (!PROVINCE_BY_TIS.has(tis)) throw new Error(`census: unknown province code ${a.pro_code}`);
    m.set(tis, typeof a.value_ === "number" ? a.value_ : null);
  }
  return m;
}

export function processCensus(trade: LayerPayload, manufacturing: LayerPayload): InterimCensus {
  const t = byProvince(trade);
  const m = byProvince(manufacturing);
  const provinces: InterimCensus["provinces"] = {};
  for (const tis of new Set([...t.keys(), ...m.keys()])) {
    provinces[tis] = { trade: t.get(tis) ?? null, manufacturing: m.get(tis) ?? null };
  }
  const year = trade.features?.[0]?.attributes.year_ ?? manufacturing.features?.[0]?.attributes.year_ ?? CENSUS_YEAR_BE;
  return { censusYearBE: year, provinces };
}

export const nsoCensusWorkers: Source = {
  optional: true,
  info: {
    id: "nso-census-workers",
    title: "จำนวนคนทำงานในสถานประกอบการ สำมะโนธุรกิจและอุตสาหกรรม พ.ศ. 2565",
    publisher: "สำนักงานสถิติแห่งชาติ (สสช.)",
    homepage: "https://www.nso.go.th/",
    license: "ข้อมูลเปิดภาครัฐ อ้างอิงแหล่งที่มา",
    description: "จำนวนคนทำงานในสถานประกอบการรายจังหวัด แยกการค้าและบริการ กับการผลิต (ข้อมูลปีเดียว)",
    usedFor: ["เลนส์คนทำงานในสถานประกอบการต่อประชากร 1,000 คน"],
    caveats: [
      "ข้อมูลปีเดียว คือสำมะโน 2565",
      "นับเฉพาะสถานประกอบการ ไม่รวมภาคเกษตรและภาครัฐ",
      "ไม่มีการแยกตามสาขาอาชีพ จึงใช้นับจำนวนวิศวกรไม่ได้",
    ],
  },
  async fetch({ rawDir }) {
    const out = [];
    for (const [name, layer] of Object.entries(LAYERS)) {
      const m = await download({ url: query(layer), dest: join(rawDir, `${name}.json`) });
      const j = JSON.parse(await readFile(join(rawDir, `${name}.json`), "utf8"));
      if (j.error || !Array.isArray(j.features)) throw new Error(`census layer ${layer}: ${JSON.stringify(j.error ?? "no features")}`);
      out.push(m);
    }
    return out;
  },
  async process({ rawDir }) {
    const read = async (n: string) => JSON.parse(await readFile(join(rawDir, `${n}.json`), "utf8")) as LayerPayload;
    return processCensus(await read("trade"), await read("manufacturing"));
  },
  empty: (): InterimCensus => ({ censusYearBE: CENSUS_YEAR_BE, provinces: {} }),
};

registerSource(nsoCensusWorkers);
