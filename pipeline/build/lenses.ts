import { registerBuilder } from "../core/registry";
import { lensesSchema, type Lens, type LensCategory, type LensesJson, type ProvincesJson } from "../../shared/contracts";
import { SECTOR_COLORS, SECTORS } from "../../shared/sectors";

/** A province-year with data where no sector passes the specialty rule: a result, not missing data. */
export const NO_SPECIALTY: LensCategory = { key: "none", short: "–", th: "ไม่มีสาขาผ่านเกณฑ์", color: "#8a8070" };
const SPECIALTY_CATEGORIES: LensCategory[] = [
  ...SECTORS.map((s) => ({ key: s.key, short: s.key, th: s.th, color: SECTOR_COLORS[s.key] })),
  NO_SPECIALTY,
];

const SCIENCE_SUBTITLE = "วัดจากมูลค่าเพิ่มสาขาไอทีและวิชาชีพ";
const HEAD_OFFICE = "GPP นับผลผลิตตามที่ตั้งของสถานประกอบการ สำนักงานใหญ่ในกรุงเทพฯ จึงดันตัวเลขของกรุงเทพฯ ให้สูงกว่าความจริงในพื้นที่";
const NOT_PEOPLE = "เป็นมูลค่าเพิ่มเป็นเงินบาท ไม่ใช่จำนวนวิศวกรหรือจำนวนคน";

export function percentile(sorted: number[], q: number): number {
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}

const numbers = (values: Lens["values"]) =>
  Object.values(values).flat().filter((v): v is number => typeof v === "number").sort((a, b) => a - b);

function sequentialDomain(values: Lens["values"]): [number, number] | null {
  const v = numbers(values);
  return v.length ? [percentile(v, 0.02), percentile(v, 0.98)] : null;
}

/** Symmetric in log space around 1: k is the 98th percentile of |ln v|. */
function divergingDomain(values: Lens["values"]): [number, number] | null {
  const logs = numbers(values).filter((v) => v > 0).map((v) => Math.abs(Math.log(v))).sort((a, b) => a - b);
  if (!logs.length) return null;
  const k = Math.max(percentile(logs, 0.98), Math.log(1.25));
  return [Math.exp(-k), Math.exp(k)];
}

export function buildLenses(p: ProvincesJson): LensesJson {
  const per = <T>(fn: (d: ProvincesJson["provinces"][string]) => T[]) =>
    Object.fromEntries(Object.entries(p.provinces).map(([tis, d]) => [tis, fn(d)])) as Record<string, T[]>;

  const scienceLq = per((d) => d.scienceLq);
  const scienceValue = per((d) => d.yields.science);
  const perCapita = per((d) => d.gppPerCapita);
  const census = per((d) => [d.census.perThousand]);

  const lenses: Lens[] = [
    {
      id: "science_lq", th: "ค่าความกระจุกตัวสาขาไอทีและวิชาชีพ (LQ)", subtitle: SCIENCE_SUBTITLE,
      unit: "เท่าของสัดส่วนทั้งประเทศ", scale: "diverging", domain: divergingDomain(scienceLq), perYear: true, values: scienceLq,
      caveat: `ค่า 1 คือสัดส่วนเท่ากับทั้งประเทศ มากกว่า 1 คือกระจุกตัวมากกว่าค่าเฉลี่ย ${HEAD_OFFICE} ${NOT_PEOPLE}`,
      sources: ["nesdc-gpp"],
    },
    {
      id: "science_value", th: "มูลค่าเพิ่มสาขาไอทีและวิชาชีพ", subtitle: SCIENCE_SUBTITLE,
      unit: "ล้านบาท", scale: "sequential", domain: sequentialDomain(scienceValue), perYear: true, values: scienceValue,
      caveat: `${HEAD_OFFICE} ${NOT_PEOPLE} ตัวเลขเป็นราคาประจำปี ยังไม่หักเงินเฟ้อ`,
      sources: ["nesdc-gpp"],
    },
    {
      id: "gpp_per_capita", th: "GPP ต่อหัว", unit: "บาทต่อคน", scale: "sequential",
      domain: sequentialDomain(perCapita), perYear: true, values: perCapita,
      caveat: "GPP ต่อหัวสูงไม่ได้แปลว่าคนในจังหวัดมีรายได้สูง เพราะผลผลิตนับตามที่ตั้งโรงงานและสถานประกอบการ ตัวเลขเป็นราคาประจำปี ยังไม่หักเงินเฟ้อ",
      sources: ["nesdc-gpp"],
    },
    {
      id: "specialty", th: "ความถนัดของจังหวัด", unit: "สาขา", scale: "categorical", domain: null, perYear: true,
      categories: SPECIALTY_CATEGORIES,
      values: per((d) => d.specialty.map((k, i) => (d.yields.gold[i] == null ? null : k ?? NO_SPECIALTY.key))),
      caveat: p.rules.texts.specialty, sources: ["nesdc-gpp"],
    },
    {
      id: "census_workers", th: "คนทำงานในสถานประกอบการต่อประชากร 1,000 คน", unit: "คนต่อประชากร 1,000 คน",
      scale: "sequential", domain: sequentialDomain(census), perYear: false, singleYearBE: p.censusYearBE, values: census,
      caveat: `ข้อมูลปีเดียว (สำมะโน ${p.censusYearBE}) นับเฉพาะสถานประกอบการด้านการค้า บริการ และการผลิต ไม่รวมภาคเกษตรและภาครัฐ`,
      sources: ["nso-census-workers", "nesdc-gpp"],
    },
  ];
  return { default: "science_lq", lenses };
}

registerBuilder({
  id: "lenses",
  requires: ["provinces.json"],
  produces: ["lenses.json"],
  async build(ctx) {
    await ctx.writeWeb("lenses.json", lensesSchema.parse(buildLenses(await ctx.readWeb<ProvincesJson>("provinces.json"))));
  },
});
