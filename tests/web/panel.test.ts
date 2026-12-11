import { describe, expect, test } from "bun:test";
import { panelModel, trendSegments } from "../../web/src/ui/panel";
import { capitalCardModel } from "../../web/src/ui/capitalCard";
import { buildProvinces } from "../../pipeline/build/provinces";
import { buildLenses } from "../../pipeline/build/lenses";
import { parseGppSheets } from "../../pipeline/sources/nesdc-gpp";
import gppRows from "../fixtures/gpp-rows.json";
import capitalReal from "../fixtures/capital-real.json";

const { data } = buildProvinces(parseGppSheets(gppRows as unknown as Record<string, unknown[][]>), { censusYearBE: 2565, provinces: {} });
const lenses = buildLenses(data);
const yi = (y: number) => data.years.indexOf(y);

describe("panelModel", () => {
  test("null years render as gap and ไม่มีข้อมูล", () => {
    const m = panelModel("38", yi(2005), data, lenses);
    expect(m.name).toBe("บึงกาฬ");
    expect(m.yields.length).toBe(5);
    for (const y of m.yields) expect(y.valueText).toBe("ไม่มีข้อมูล");
    expect(m.rank).toBe("ไม่มีข้อมูล");
    expect(m.trend.filter((t) => t.year < 2011).every((t) => t.lq === null)).toBe(true);
    expect(m.trend.find((t) => t.year === 2011)!.lq).not.toBeNull();
    for (const s of m.sectors) expect(s.share).toBeNull();
    expect(m.badges.map((b) => b.label)).toEqual(["ไม่มีข้อมูลในปีนี้"]);
  });

  test("sectors sorted by share", () => {
    const m = panelModel("40", yi(2024), data, lenses);
    expect(m.sectors.length).toBe(19);
    const shares = m.sectors.map((s) => s.share!);
    expect([...shares].sort((a, b) => b - a)).toEqual(shares);
    expect(m.sectors[0]!.nationalShare).toBeGreaterThan(0);
  });

  test("badges show the rule behind each one", () => {
    const bkk = panelModel("10", yi(2024), data, lenses);
    const cap = bkk.badges.find((b) => b.label === "เมืองหลวงวิศวกร");
    expect(cap?.earned).toBe(true);
    expect(cap!.ruleText).toContain("0.5%");
    expect(cap!.ruleText).toContain("วัดจากมูลค่าเพิ่มสาขาไอทีและวิชาชีพ");
    const kk = panelModel("40", yi(2024), data, lenses);
    expect(kk.badges.some((b) => b.label === "เมืองหลวงวิศวกร")).toBe(false);
    expect(kk.badges.some((b) => b.ruleText.includes("1.25"))).toBe(true);
  });

  test("rank reads x / N", () => {
    expect(panelModel("10", yi(2024), data, lenses).rank).toBe(`1 / ${Object.keys(data.provinces).length}`);
  });

  test("panel lists every lens generically", () => {
    const extra = structuredClone(lenses);
    extra.lenses.push({ id: "x_test", th: "ทดสอบ", unit: "หน่วย", scale: "sequential", domain: [0, 10], perYear: true, values: { "10": data.years.map(() => 5) }, caveat: "", sources: [] });
    const m = panelModel("10", yi(2024), data, extra);
    expect(m.lensRows.map((r) => r.th)).toContain("ทดสอบ");
    expect(m.lensRows.find((r) => r.th === "ทดสอบ")!.valueText).toContain("5");
    expect(m.lensRows.length).toBe(lenses.lenses.length + 1);
  });
});

describe("trendSegments", () => {
  test("breaks the line at nulls", () => {
    const segs = trendSegments([{ year: 1, lq: 1 }, { year: 2, lq: 2 }, { year: 3, lq: null }, { year: 4, lq: 1 }, { year: 5, lq: 1.5 }], 100, 50, 2);
    expect(segs.length).toBe(2);
    expect(segs[0]!.length).toBe(2);
    expect(segs[1]!.length).toBe(2);
  });
});

describe("capitalCardModel", () => {
  test("capital card 2024 shows Bangkok then Nonthaburi", () => {
    const m = capitalCardModel(1, capitalReal as any);
    expect(m.title).toBe("เมืองหลวงวิศวกร");
    expect(m.subtitle).toBe("วัดจากมูลค่าเพิ่มสาขาไอทีและวิชาชีพ");
    expect(m.top[0]!.th).toBe("กรุงเทพมหานคร");
    expect(m.top[1]!.th).toBe("นนทบุรี");
    expect(m.top.length).toBe(3);
    expect(m.gapText).toContain("0.02");
  });
  test("1995: Nonthaburi far behind", () => {
    const m = capitalCardModel(0, capitalReal as any);
    expect(m.top[1]!.th).toBe("นนทบุรี");
    expect(m.gapText).toContain("0.99");
  });
});
