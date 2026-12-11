export type RegionId = "NE" | "NO" | "SO" | "EA" | "WE" | "CE" | "BKK";

export interface Province {
  /** TIS-1099 code, 2 digits ("10" = Bangkok). */
  tis: string;
  /** NESDC GPP code ("0701" = Bangkok). */
  nesdc: string;
  th: string;
  en: string;
  aliases: string[];
  /** NESDC GPP region grouping. */
  region: RegionId;
}

const REGION_BY_PREFIX: Record<string, RegionId> = {
  "01": "NE", "02": "NO", "03": "SO", "04": "EA", "05": "WE", "06": "CE", "07": "BKK",
};

// nesdc, tis, Thai, English, aliases (spellings used by NESDC, NSO, geoBoundaries and everyday Thai)
const ROWS: [string, string, string, string, string[]][] = [
  ["0101", "40", "ขอนแก่น", "Khon Kaen", []],
  ["0102", "41", "อุดรธานี", "Udon Thani", []],
  ["0103", "42", "เลย", "Loei", []],
  ["0104", "43", "หนองคาย", "Nong Khai", []],
  ["0105", "49", "มุกดาหาร", "Mukdahan", []],
  ["0106", "48", "นครพนม", "Nakhon Phanom", []],
  ["0107", "47", "สกลนคร", "Sakon Nakhon", []],
  ["0108", "46", "กาฬสินธุ์", "Kalasin", []],
  ["0109", "30", "นครราชสีมา", "Nakhon Ratchasima", ["โคราช", "Korat"]],
  ["0110", "36", "ชัยภูมิ", "Chaiyaphum", []],
  ["0111", "35", "ยโสธร", "Yasothon", []],
  ["0112", "34", "อุบลราชธานี", "Ubon Ratchathani", ["อุบล"]],
  ["0113", "45", "ร้อยเอ็ด", "Roi Et", []],
  ["0114", "31", "บุรีรัมย์", "Buri Ram", []],
  ["0115", "32", "สุรินทร์", "Surin", []],
  ["0116", "44", "มหาสารคาม", "Maha Sarakham", []],
  ["0117", "33", "ศรีสะเกษ", "Si Sa Ket", []],
  ["0118", "39", "หนองบัวลำภู", "Nong Bua Lam Phu", []],
  ["0119", "37", "อำนาจเจริญ", "Amnat Charoen", ["Amnat Chareon"]],
  ["0120", "38", "บึงกาฬ", "Bueng Kan", ["Bueangkan"]],
  ["0201", "50", "เชียงใหม่", "Chiang Mai", []],
  ["0202", "52", "ลำปาง", "Lampang", []],
  ["0203", "53", "อุตรดิตถ์", "Uttaradit", []],
  ["0204", "58", "แม่ฮ่องสอน", "Mae Hong Son", []],
  ["0205", "57", "เชียงราย", "Chiang Rai", []],
  ["0206", "54", "แพร่", "Phrae", []],
  ["0207", "51", "ลำพูน", "Lamphun", []],
  ["0208", "55", "น่าน", "Nan", []],
  ["0209", "56", "พะเยา", "Phayao", []],
  ["0210", "60", "นครสวรรค์", "Nakhon Sawan", []],
  ["0211", "65", "พิษณุโลก", "Phitsanulok", []],
  ["0212", "62", "กำแพงเพชร", "Kamphaeng Phet", []],
  ["0213", "61", "อุทัยธานี", "Uthai Thani", []],
  ["0214", "64", "สุโขทัย", "Sukhothai", []],
  ["0215", "63", "ตาก", "Tak", []],
  ["0216", "66", "พิจิตร", "Phichit", []],
  ["0217", "67", "เพชรบูรณ์", "Phetchabun", []],
  ["0301", "83", "ภูเก็ต", "Phuket", []],
  ["0302", "84", "สุราษฎร์ธานี", "Surat Thani", ["สุราษฎ์ธานี"]],
  ["0303", "85", "ระนอง", "Ranong", []],
  ["0304", "82", "พังงา", "Phang Nga", []],
  ["0305", "81", "กระบี่", "Krabi", []],
  ["0306", "86", "ชุมพร", "Chumphon", []],
  ["0307", "80", "นครศรีธรรมราช", "Nakhon Si Thammarat", []],
  ["0308", "90", "สงขลา", "Songkhla", []],
  ["0309", "91", "สตูล", "Satun", []],
  ["0310", "95", "ยะลา", "Yala", []],
  ["0311", "92", "ตรัง", "Trang", []],
  ["0312", "96", "นราธิวาส", "Narathiwat", []],
  ["0313", "93", "พัทลุง", "Phatthalung", []],
  ["0314", "94", "ปัตตานี", "Pattani", []],
  ["0401", "20", "ชลบุรี", "Chon Buri", []],
  ["0402", "24", "ฉะเชิงเทรา", "Chachoengsao", []],
  ["0403", "21", "ระยอง", "Rayong", []],
  ["0404", "23", "ตราด", "Trat", []],
  ["0405", "22", "จันทบุรี", "Chanthaburi", []],
  ["0406", "26", "นครนายก", "Nakhon Nayok", []],
  ["0407", "25", "ปราจีนบุรี", "Prachin Buri", []],
  ["0408", "27", "สระแก้ว", "Sa Kaeo", ["Sa Kaew"]],
  ["0501", "70", "ราชบุรี", "Ratchaburi", []],
  ["0502", "71", "กาญจนบุรี", "Kanchanaburi", []],
  ["0503", "77", "ประจวบคีรีขันธ์", "Prachuap Khiri Khan", ["Phachuap Khiri Khan"]],
  ["0504", "76", "เพชรบุรี", "Phetchaburi", []],
  ["0505", "72", "สุพรรณบุรี", "Suphan Buri", []],
  ["0506", "75", "สมุทรสงคราม", "Samut Songkhram", []],
  ["0601", "19", "สระบุรี", "Saraburi", []],
  ["0602", "17", "สิงห์บุรี", "Sing Buri", []],
  ["0603", "18", "ชัยนาท", "Chai Nat", []],
  ["0604", "15", "อ่างทอง", "Ang Thong", []],
  ["0605", "16", "ลพบุรี", "Lop Buri", []],
  ["0606", "14", "พระนครศรีอยุธยา", "Phra Nakhon Si Ayutthaya", ["อยุธยา", "Ayutthaya", "Phra Nakhon Sri Ayuthaya"]],
  ["0701", "10", "กรุงเทพมหานคร", "Bangkok", ["กทม", "กรุงเทพ", "กรุงเทพฯ", "Bangkok Metropolis", "Krung Thep"]],
  ["0702", "11", "สมุทรปราการ", "Samut Prakan", []],
  ["0703", "13", "ปทุมธานี", "Pathum Thani", ["Phathum Thani"]],
  ["0704", "74", "สมุทรสาคร", "Samut Sakhon", []],
  ["0705", "73", "นครปฐม", "Nakhon Pathom", []],
  ["0706", "12", "นนทบุรี", "Nonthaburi", []],
];

export const PROVINCES: readonly Province[] = ROWS.map(([nesdc, tis, th, en, aliases]) => ({
  tis,
  nesdc,
  th,
  en,
  aliases,
  region: REGION_BY_PREFIX[nesdc.slice(0, 2)]!,
}));

export const PROVINCE_BY_TIS: ReadonlyMap<string, Province> = new Map(PROVINCES.map((p) => [p.tis, p]));

/** Normalise a province name for matching: case, spacing, prefixes and punctuation. */
export function normalizeName(name: string): string {
  // NFKC also turns sara am (U+0E33) into nikhahit + sara aa, so either way of typing it matches
  let s = name.normalize("NFKC").trim().replace(/^\d{4}\s*-\s*/, "").toLowerCase();
  s = s.replace(/^\s*จังหวัด/, "").replace(/^\s*จ\./, "").replace(/^\s*changwat\b/, "");
  s = s.replace(/\bprovince\b/g, "");
  return s.replace(/[\s.\-'’ฯ]/g, "");
}

const INDEX: Map<string, Province> = (() => {
  const m = new Map<string, Province>();
  for (const p of PROVINCES) {
    for (const n of [p.th, p.en, p.tis, p.nesdc, ...p.aliases]) {
      const k = normalizeName(n);
      const prev = m.get(k);
      if (prev && prev !== p) throw new Error(`province name collision: ${n}`);
      m.set(k, p);
    }
  }
  return m;
})();

export function resolveProvince(name: string): Province | null {
  if (!name) return null;
  const k = normalizeName(name);
  return k ? INDEX.get(k) ?? null : null;
}
