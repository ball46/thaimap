import { describe, expect, test } from "bun:test";
import { runChecks } from "../../pipeline/check";
import { writeWebData } from "../helpers/webdata";

const ctx = { now: new Date("2026-06-01T00:00:00Z"), notes: [] as string[], warnings: [] as string[] };
const fails = (lines: { grade: string; text: string }[]) => lines.filter((l) => l.grade === "FAIL");
const has = (lines: { grade: string; text: string }[], grade: string, re: RegExp) => lines.some((l) => l.grade === grade && re.test(l.text));

describe("runChecks", () => {
  test("passes on valid data", async () => {
    const lines = await runChecks(await writeWebData(), ctx);
    expect(fails(lines)).toEqual([]);
    expect(lines.some((l) => l.grade === "PASS")).toBe(true);
  });

  test("FAIL on contract violation", async () => {
    const lines = await runChecks(await writeWebData((d) => delete d.provinces.years), ctx);
    expect(has(lines, "FAIL", /provinces\.json/)).toBe(true);
  });

  test("FAIL on a missing file", async () => {
    const dir = await writeWebData();
    await Bun.file(`${dir}/lenses.json`).delete();
    expect(has(await runChecks(dir, ctx), "FAIL", /lenses\.json/)).toBe(true);
  });

  test("FAIL on province with zero hexes", async () => {
    const lines = await runChecks(await writeWebData((d) => (d.world.provinces["12"].hexes = [])), ctx);
    expect(has(lines, "FAIL", /hex/)).toBe(true);
  });

  test("FAIL on a missing province", async () => {
    const lines = await runChecks(await writeWebData((d) => delete d.provinces.provinces["83"]), ctx);
    expect(has(lines, "FAIL", /83|77/)).toBe(true);
  });

  test("FAIL on null GPP outside Bueng Kan", async () => {
    const lines = await runChecks(await writeWebData((d) => (d.provinces.provinces["40"].yields.gold[2] = null)), ctx);
    expect(has(lines, "FAIL", /GPP/)).toBe(true);
  });

  test("NOTE not FAIL on Bueng Kan 1995–2010 null", async () => {
    const lines = await runChecks(await writeWebData(), ctx);
    expect(has(lines, "NOTE", /บึงกาฬ|Bueng Kan/)).toBe(true);
    expect(fails(lines)).toEqual([]);
  });

  test("FAIL on sector sum off by more than 0.5%", async () => {
    const lines = await runChecks(await writeWebData((d) => (d.provinces.provinces["40"].sectors.C[1] = 1.2)), ctx);
    expect(has(lines, "FAIL", /sum/)).toBe(true);
  });

  test("NOTE when a component is null", async () => {
    const lines = await runChecks(await writeWebData((d) => (d.provinces.provinces["40"].sectors.C[1] = null)), ctx);
    expect(has(lines, "NOTE", /sum/)).toBe(true);
    expect(fails(lines)).toEqual([]);
  });

  test("WARN when newest year < now.year − 2", async () => {
    const dir = await writeWebData();
    expect(has(await runChecks(dir, { ...ctx, now: new Date("2027-06-01T00:00:00Z") }), "WARN", /newest GPP year is 2024/)).toBe(true);
    expect(has(await runChecks(dir, ctx), "WARN", /newest GPP year is 2024/)).toBe(false);
  });

  test("builder notes become NOTE lines and fetch warnings become WARN lines", async () => {
    const lines = await runChecks(await writeWebData(), { ...ctx, notes: ["one-hex province: X"], warnings: ["census source failed"] });
    expect(has(lines, "NOTE", /one-hex province: X/)).toBe(true);
    expect(has(lines, "WARN", /census source failed/)).toBe(true);
  });

  test("FAIL when the years are not in ascending order", async () => {
    const lines = await runChecks(await writeWebData((d) => (d.provinces.years = [2011, 2010, 2024])), ctx);
    expect(has(lines, "FAIL", /year axis/)).toBe(true);
  });

  test("WARN when the year axis has gaps or does not start in 1995", async () => {
    expect(has(await runChecks(await writeWebData(), ctx), "WARN", /year axis/)).toBe(true);
  });
});
