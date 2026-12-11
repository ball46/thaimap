import { describe, expect, test } from "bun:test";
import { searchProvinces } from "../../web/src/search";

const first = (q: string) => searchProvinces(q)[0]?.tis;

describe("searchProvinces", () => {
  test("finds common short names", () => {
    expect(first("กทม")).toBe("10");
    expect(first("กรุงเทพ")).toBe("10");
    expect(first("อยุธยา")).toBe("14");
    expect(first("โคราช")).toBe("30");
    expect(first(" จังหวัด เชียงใหม่ ")).toBe("50");
    expect(first("bueng kan")).toBe("38");
  });

  test("prefix matches rank before substring matches", () => {
    const r = searchProvinces("นคร").map((p) => p.th);
    expect(r.length).toBeGreaterThan(3);
    expect(r.every((n, i) => i === 0 || !n.startsWith("นคร") || r[i - 1]!.startsWith("นคร"))).toBe(true);
    expect(searchProvinces("chiang").map((p) => p.tis).sort()).toEqual(["50", "57"]);
  });

  test("empty or unknown queries give nothing; limit is respected", () => {
    expect(searchProvinces("")).toEqual([]);
    expect(searchProvinces("   ")).toEqual([]);
    expect(searchProvinces("zzzz")).toEqual([]);
    expect(searchProvinces("บุรี", 3).length).toBe(3);
  });
});
