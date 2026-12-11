import { describe, expect, test } from "bun:test";
import { lensSchema, type Lens } from "../../shared/contracts";

const base: Lens = { id: "x", th: "x", unit: "u", scale: "sequential", domain: [0, 1], perYear: true, values: { "10": [1, 2] }, caveat: "", sources: [] };
const cats = [
  { key: "A", short: "A", th: "เกษตร", color: "#6fae5a" },
  { key: "none", short: "–", th: "ไม่มีสาขาผ่านเกณฑ์", color: "#8a8070" },
];
const ok = (l: unknown) => lensSchema.safeParse(l).success;

describe("lens contract", () => {
  test("a categorical lens lists its categories, and every value is one of them", () => {
    const cat = { ...base, scale: "categorical", domain: null, values: { "10": ["A", "none", null] } };
    expect(ok({ ...cat, categories: cats })).toBe(true);
    expect(ok(cat)).toBe(false);
    expect(ok({ ...cat, categories: cats, values: { "10": ["Z"] } })).toBe(false);
  });

  test("a lens with its own years has one value per own year, in ascending order", () => {
    expect(ok({ ...base, years: [2023, 2025] })).toBe(true);
    expect(ok({ ...base, years: [2023, 2024, 2025] })).toBe(false);
    expect(ok({ ...base, years: [2025, 2023] })).toBe(false);
    expect(ok({ ...base, perYear: false, values: { "10": [1] }, years: [2023] })).toBe(false);
  });
});
