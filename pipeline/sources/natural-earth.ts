import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { download } from "../core/fetch";
import { registerSource, type Source } from "../core/registry";
import { bboxOf, type FeatureCollection } from "../../shared/geojson";

const URL = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson";
/** lon/lat window that covers the map zoomed all the way out; countries outside it are dropped. */
const WINDOW = { lon: [60, 140], lat: [-15, 45] } as const;

export type CountryShapes = FeatureCollection<{ iso3: string }>;

export function processNaturalEarth(fc: FeatureCollection<{ ADM0_A3: string }>): CountryShapes {
  const features = fc.features
    .filter((f) => f.geometry && f.properties.ADM0_A3 !== "THA")
    .filter((f) => {
      const [x0, y0, x1, y1] = bboxOf(f.geometry);
      return x1 >= WINDOW.lon[0] && x0 <= WINDOW.lon[1] && y1 >= WINDOW.lat[0] && y0 <= WINDOW.lat[1];
    })
    .map((f) => ({ type: "Feature" as const, properties: { iso3: f.properties.ADM0_A3 }, geometry: f.geometry }));
  return { type: "FeatureCollection", features };
}

export const naturalEarth: Source = {
  info: {
    id: "natural-earth",
    title: "เขตประเทศ 1:50 ล้าน (Natural Earth admin-0)",
    publisher: "Natural Earth",
    homepage: "https://www.naturalearthdata.com/",
    license: "สาธารณสมบัติ (public domain)",
    description: "รูปร่างประเทศเพื่อนบ้าน ใช้วาดแผ่นดินรอบประเทศไทยเป็นสีเทา",
    usedFor: ["แผนที่หกเหลี่ยม"],
    caveats: ["ใช้เพื่อวาดพื้นหลังเท่านั้น ไม่ได้แสดงเส้นเขตแดนทางการ"],
  },
  async fetch({ rawDir }) {
    return [await download({ url: URL, dest: join(rawDir, "countries.geojson") })];
  },
  async process({ rawDir }) {
    const out = processNaturalEarth(JSON.parse(await readFile(join(rawDir, "countries.geojson"), "utf8")));
    if (!out.features.some((f) => f.properties.iso3 === "MMR")) throw new Error("natural-earth: Myanmar missing");
    return out;
  },
};

registerSource(naturalEarth);
