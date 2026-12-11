import { describe, expect, test } from "bun:test";
import { histogramBins, legendHtml, legendModel } from "../../web/src/ui/legend";
import { formatMillionBaht, formatNumber } from "../../web/src/format";
import type { Lens } from "../../shared/contracts";

const base: Lens = { id: "x", th: "เลนส์", unit: "หน่วย", scale: "sequential", domain: [0, 10], perYear: true, values: {}, caveat: "ข้อควรระวัง", sources: [] };

describe("histogramBins", () => {
  test("histogramBins ignores null", () => {
    const b = histogramBins([1, null, 2, 3], [0, 3], 3);
    expect(b.length).toBe(3);
    expect(b.reduce((a, v) => a + v, 0)).toBe(3);
  });
  test("values outside the domain land in the end bins", () => {
    expect(histogramBins([-5, 50], [0, 10], 5)).toEqual([1, 0, 0, 0, 1]);
  });
});

describe("legendModel", () => {
  test("science lenses always show the value-added subtitle", () => {
    const m = legendModel({ ...base, subtitle: "วัดจากมูลค่าเพิ่มสาขาไอทีและวิชาชีพ", values: { "10": [1] } }, 2024, [2024]);
    expect(m.subtitle).toBe("วัดจากมูลค่าเพิ่มสาขาไอทีและวิชาชีพ");
  });
  test("single-year lens says so", () => {
    const m = legendModel({ ...base, perYear: false, singleYearBE: 2565, values: { "10": [5] } }, 2010, [2010]);
    expect(m.singleYearNote).toContain("ข้อมูลปีเดียว (สำมะโน 2565)");
  });
  test("per-year lens reads the selected year's values", () => {
    const m = legendModel({ ...base, values: { a: [1, 9], b: [2, null] } }, 2024, [2023, 2024]);
    expect(m.bins.reduce((a, v) => a + v, 0)).toBe(1);
    expect(m.noData).toBe(1);
  });
  const categories = [
    { key: "A", short: "A", th: "เกษตร", color: "#6fae5a" },
    { key: "J", short: "J", th: "ไอที", color: "#a77fd9" },
    { key: "none", short: "–", th: "ไม่มีสาขาผ่านเกณฑ์", color: "#8a8070" },
  ];
  const catLens: Lens = { ...base, scale: "categorical", domain: null, categories, values: { a: ["A"], b: ["A"], c: ["none"], d: [null] } };

  test("categorical lists the categories present with their labels and counts", () => {
    const m = legendModel(catLens, 2024, [2024]);
    expect(m.categories).toEqual([{ ...categories[0]!, count: 2 }, { ...categories[2]!, count: 1 }]);
    expect(m.noData).toBe(1);
  });

  test("category chips carry a text colour that reads at 4.5:1", () => {
    const html = legendHtml(legendModel(catLens, 2024, [2024]), false);
    expect(html).toContain("background:#6fae5a;color:#000000");
    expect(html).toContain("ไม่มีสาขาผ่านเกณฑ์");
  });

  test("the phone details toggle is an icon button that names what it opens", () => {
    const html = legendHtml(legendModel(catLens, 2024, [2024]), false);
    expect(html).toContain('class="icon-btn caveat-toggle"');
    expect(html).toContain('aria-label="แสดงรายละเอียดและข้อควรระวัง"');
    expect(legendHtml(legendModel(catLens, 2024, [2024]), true)).toContain('aria-label="ซ่อนรายละเอียดและข้อควรระวัง"');
  });

  test("a lens with its own years says which years it covers when the slider is elsewhere", () => {
    const own: Lens = { ...base, years: [2015, 2025], values: { a: [1, 2] } };
    expect(legendModel(own, 2010, [2010]).yearsNote).toBe("เลนส์นี้มีข้อมูลปี พ.ศ. 2558–2568");
    expect(legendModel(own, 2025, [2010]).yearsNote).toBeNull();
  });
});

describe("format", () => {
  test("Thai money units", () => {
    expect(formatMillionBaht(19_100_000)).toBe("19.10 ล้านล้านบาท");
    expect(formatMillionBaht(51_724.7)).toBe("51.7 พันล้านบาท");
    expect(formatMillionBaht(566.08)).toBe("566.1 ล้านบาท");
    expect(formatMillionBaht(null)).toBe("ไม่มีข้อมูล");
  });
  test("numbers use thousands separators", () => {
    expect(formatNumber(1234567)).toBe("1,234,567");
    expect(formatNumber(2.3456, 2)).toBe("2.35");
    expect(formatNumber(null)).toBe("ไม่มีข้อมูล");
  });
});
