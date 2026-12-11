import { describe, expect, test } from "bun:test";
import { yieldsHtml } from "../../web/src/ui/topbar";
import { SCIENCE_SUBTITLE } from "../../web/src/ui/capitalCard";

const nat = { gold: [100], food: [1], production: [2], science: [3], culture: [4] };

describe("yieldsHtml", () => {
  test("the row says its figures are value added", () => {
    expect(yieldsHtml(nat, 0)).toContain(`<span class="yields-caption" aria-hidden="true">มูลค่าเพิ่มทั้งประเทศ</span>`);
  });

  test("the science chip carries the value-added subtitle", () => {
    const chip = yieldsHtml(nat, 0).split('class="yield"').find((c) => c.includes("วิทยาศาสตร์"))!;
    expect(chip).toContain(SCIENCE_SUBTITLE);
  });
});
