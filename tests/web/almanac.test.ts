import { describe, expect, test } from "bun:test";
import { almanacHtml, isBackdropClick } from "../../web/src/ui/almanac";
import { buildProvinces } from "../../pipeline/build/provinces";
import { buildLenses } from "../../pipeline/build/lenses";
import { parseGppSheets } from "../../pipeline/sources/nesdc-gpp";
import gppRows from "../fixtures/gpp-rows.json";

const { data: provinces } = buildProvinces(parseGppSheets(gppRows as unknown as Record<string, unknown[][]>), { censusYearBE: 2565, provinces: {} });
const sources = [{
  id: "nesdc-gpp", title: "ผลิตภัณฑ์มวลรวมจังหวัด", publisher: "สศช.", homepage: "https://www.nesdc.go.th/", license: "ข้อมูลเปิด",
  description: "d", usedFor: ["ผลผลิต"], caveats: ["ปี 2567 เป็นตัวเลขเบื้องต้น"],
  files: [{ url: "https://example.org/gpp.xlsx", file: "gpp.xlsx", sha256: "929ba8ab2624036ea4546616f0d932e8a2742cdd846c89cbe1ad868d69b901a1", bytes: 2220131, retrievedAt: "2026-12-11T12:55:37.293Z", status: 200 }],
}];
const html = almanacHtml({ provinces, lenses: buildLenses(provinces), sources, world: { license: { name: "ODbL-1.0", attribution: "© OpenStreetMap", url: "https://opendatacommons.org/licenses/odbl/1-0/" } } as any });

describe("almanacHtml", () => {
  test("lists each source with licence, file hash prefix, size and date", () => {
    expect(html).toContain("ผลิตภัณฑ์มวลรวมจังหวัด");
    expect(html).toContain("929ba8ab2624");
    expect(html).toContain(">929ba8ab2624</code>"); // visible prefix; the full hash sits in the hover title
    expect(html).toContain("2.1 MB");
    expect(html).toContain("ปี 2567 เป็นตัวเลขเบื้องต้น");
  });
  test("states the rules, the honest-reading caveats and the yield table", () => {
    expect(html).toContain(provinces.rules.texts.engineerCapital);
    expect(html).toContain("อ่านแผนที่อย่างตรงไปตรงมา");
    expect(html).toContain("ไม่ใช่จำนวนคน");
    expect(html).toContain("วิชาชีพ วิทยาศาสตร์ และเทคนิค");
  });
  test("offers world.json under ODbL and credits usaciv as inspiration only", () => {
    expect(html).toContain('href="data/world.json"');
    expect(html).toContain("ODbL");
    expect(html).toContain("karpathy.ai/usaciv");
  });
  test("escapes text from data", () => {
    const evil = almanacHtml({ provinces, lenses: buildLenses(provinces), sources: [{ ...sources[0]!, title: "<img src=x onerror=alert(1)>" }], world: { license: { name: "ODbL-1.0", attribution: "a", url: "https://x.org/" } } as any });
    expect(evil).not.toContain("<img src=x");
  });
});

describe("isBackdropClick", () => {
  test("only a click outside the dialog box closes it, not one in its padding", () => {
    const r = { left: 100, top: 50, right: 700, bottom: 650 };
    expect(isBackdropClick(r, 104, 300)).toBe(false);
    expect(isBackdropClick(r, 99, 300)).toBe(true);
    expect(isBackdropClick(r, 400, 651)).toBe(true);
  });
});
