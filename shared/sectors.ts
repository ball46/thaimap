export type SectorKey =
  | "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H" | "I" | "J"
  | "K" | "L" | "M" | "N" | "O" | "P" | "Q" | "R" | "S";

export interface Sector {
  key: SectorKey;
  th: string;
  en: string;
  /** Row label in the NESDC workbook, matched exactly after whitespace is collapsed. */
  gppLabel: string;
}

export const SECTORS: readonly Sector[] = [
  { key: "A", th: "เกษตรกรรม ป่าไม้ และประมง", en: "Agriculture, forestry and fishing", gppLabel: "Agriculture, forestry and fishing" },
  { key: "B", th: "เหมืองแร่และเหมืองหิน", en: "Mining and quarrying", gppLabel: "Mining and quarrying" },
  { key: "C", th: "อุตสาหกรรมการผลิต", en: "Manufacturing", gppLabel: "Manufacturing" },
  { key: "D", th: "ไฟฟ้า ก๊าซ และไอน้ำ", en: "Electricity, gas and steam", gppLabel: "Electricity, gas, steam and air conditioning supply" },
  { key: "E", th: "ประปาและการจัดการของเสีย", en: "Water supply and waste", gppLabel: "Water supply; sewerage, waste management and remediation activities" },
  { key: "F", th: "ก่อสร้าง", en: "Construction", gppLabel: "Construction" },
  { key: "G", th: "ค้าส่งและค้าปลีก", en: "Wholesale and retail trade", gppLabel: "Wholesale and retail trade and repair of motor vehicles and motorcycle" },
  { key: "H", th: "ขนส่งและสถานที่เก็บสินค้า", en: "Transportation and storage", gppLabel: "Transportation and storage" },
  { key: "I", th: "ที่พักแรมและบริการด้านอาหาร", en: "Accommodation and food service", gppLabel: "Accommodation and food service activities" },
  { key: "J", th: "ข้อมูลข่าวสารและการสื่อสาร", en: "Information and communication", gppLabel: "Information and communication" },
  { key: "K", th: "การเงินและการประกันภัย", en: "Financial and insurance", gppLabel: "Financial and insurance activities" },
  { key: "L", th: "อสังหาริมทรัพย์", en: "Real estate", gppLabel: "Real estate activities" },
  { key: "M", th: "วิชาชีพ วิทยาศาสตร์ และเทคนิค", en: "Professional, scientific and technical", gppLabel: "Professional, scientific and technical activities" },
  { key: "N", th: "การบริหารและบริการสนับสนุน", en: "Administrative and support service", gppLabel: "Administrative and support service activities" },
  { key: "O", th: "การบริหารราชการและการป้องกันประเทศ", en: "Public administration and defence", gppLabel: "Public administration and defence; compulsory social security" },
  { key: "P", th: "การศึกษา", en: "Education", gppLabel: "Education" },
  { key: "Q", th: "สุขภาพและงานสังคมสงเคราะห์", en: "Human health and social work", gppLabel: "Human health and social work activities" },
  { key: "R", th: "ศิลปะ ความบันเทิง และนันทนาการ", en: "Arts, entertainment and recreation", gppLabel: "Arts, entertainment and recreation" },
  { key: "S", th: "บริการด้านอื่น ๆ", en: "Other service activities", gppLabel: "Other service activities" },
];

export const SECTOR_KEYS: readonly SectorKey[] = SECTORS.map((s) => s.key);

export type YieldKey = "gold" | "food" | "production" | "science" | "culture";

export interface YieldDef {
  key: YieldKey;
  th: string;
  sectors: SectorKey[] | "total";
}

export const YIELDS: readonly YieldDef[] = [
  { key: "gold", th: "ทอง", sectors: "total" },
  { key: "food", th: "อาหาร", sectors: ["A"] },
  { key: "production", th: "การผลิต", sectors: ["B", "C", "F"] },
  { key: "science", th: "วิทยาศาสตร์", sectors: ["J", "M"] },
  { key: "culture", th: "วัฒนธรรม", sectors: ["R"] },
];

export const YIELD_KEYS: readonly YieldKey[] = YIELDS.map((y) => y.key);

/** One colour per sector for the specialty lens and the map's specialty discs. */
export const SECTOR_COLORS: Record<SectorKey, string> = {
  A: "#6fae5a", B: "#8c6d4f", C: "#d08a3c", D: "#e6c84f", E: "#5ea3b5", F: "#b5734a", G: "#4f8fd6",
  H: "#7c8ccf", I: "#e07a8a", J: "#a77fd9", K: "#3fb39a", L: "#8fbf9f", M: "#c59ae8", N: "#9aa3ad",
  O: "#b0a47a", P: "#d9a7c7", Q: "#e5a36b", R: "#f06c9b", S: "#7a8a99",
};
