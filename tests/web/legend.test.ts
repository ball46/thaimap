import { describe, expect, test } from "bun:test";
import { histogramBins, legendModel } from "../../web/src/ui/legend";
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
    const m = legendModel({ ...base, subtitle: "วัดจากมูลค่าเพิ่มสาขาไอทีและวิชาชีพ", values: { "10": [1] } }, 0, [2024]);
    expect(m.subtitle).toBe("วัดจากมูลค่าเพิ่มสาขาไอทีและวิชาชีพ");
  });
  test("single-year lens says so", () => {
    const m = legendModel({ ...base, perYear: false, singleYearBE: 2565, values: { "10": [5] } }, 0, [2010]);
    expect(m.singleYearNote).toContain("ข้อมูลปีเดียว (สำมะโน 2565)");
  });
  test("per-year lens reads the selected year's values", () => {
    const m = legendModel({ ...base, values: { a: [1, 9], b: [2, null] } }, 1, [2023, 2024]);
    expect(m.bins.reduce((a, v) => a + v, 0)).toBe(1);
    expect(m.noData).toBe(1);
  });
  test("categorical lists the sectors present with counts", () => {
    const m = legendModel({ ...base, scale: "categorical", domain: null, values: { a: ["A"], b: ["A"], c: ["J"], d: [null] } }, 0, [2024]);
    expect(m.categories).toEqual([{ key: "A", count: 2 }, { key: "J", count: 1 }]);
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
