import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { download } from "../core/fetch";
import { readJson } from "../core/store";
import { registerSource, type Source } from "../core/registry";
import { resolveProvince } from "../../shared/provinces";
import type { FeatureCollection } from "../../shared/geojson";

const API = "https://www.geoboundaries.org/api/current/gbOpen/THA/ADM1/";

export type ProvinceShapes = FeatureCollection<{ tis: string }>;

export function processGeoBoundaries(fc: FeatureCollection<{ shapeName: string }>): ProvinceShapes {
  return {
    type: "FeatureCollection",
    features: fc.features.map((f) => {
      const p = resolveProvince(f.properties.shapeName);
      if (!p) throw new Error(`geoBoundaries: unmatched province "${f.properties.shapeName}"`);
      return { type: "Feature", properties: { tis: p.tis }, geometry: f.geometry };
    }),
  };
}

export const geoboundariesAdm1: Source = {
  info: {
    id: "geoboundaries-adm1",
    title: "เขตจังหวัดของประเทศไทย (geoBoundaries gbOpen THA ADM1)",
    publisher: "geoBoundaries, William & Mary geoLab (ข้อมูลจาก OpenStreetMap)",
    homepage: "https://www.geoboundaries.org/",
    license: "ODbL 1.0",
    description: "รูปร่างเขตจังหวัด 77 จังหวัด ใช้กำหนดว่าช่องหกเหลี่ยมแต่ละช่องเป็นของจังหวัดไหน",
    usedFor: ["แผนที่หกเหลี่ยม"],
    caveats: [
      "เขตจังหวัดเป็นข้อมูลปี 2560 (2017) จาก OpenStreetMap ไม่ใช่เขตปกครองทางการ",
      "การแบ่งช่องหกเหลี่ยมให้จังหวัดเป็นข้อมูลอนุพันธ์ จึงอยู่ภายใต้สัญญาอนุญาต ODbL 1.0 ด้วย",
    ],
  },
  async fetch({ rawDir }) {
    const meta = await download({ url: API, dest: join(rawDir, "meta.json") });
    const { simplifiedGeometryGeoJSON } = await readJson<{ simplifiedGeometryGeoJSON: string }>(join(rawDir, "meta.json"));
    if (!simplifiedGeometryGeoJSON) throw new Error("geoBoundaries API: no simplifiedGeometryGeoJSON");
    return [meta, await download({ url: simplifiedGeometryGeoJSON, dest: join(rawDir, "adm1.geojson") })];
  },
  async process({ rawDir }) {
    const out = processGeoBoundaries(JSON.parse(await readFile(join(rawDir, "adm1.geojson"), "utf8")));
    const n = new Set(out.features.map((f) => f.properties.tis)).size;
    if (n !== 77) throw new Error(`geoBoundaries: expected 77 provinces, found ${n}`);
    return out;
  },
};

registerSource(geoboundariesAdm1);
