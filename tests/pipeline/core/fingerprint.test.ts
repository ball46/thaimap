import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { codeFiles, fingerprintFiles } from "../../../pipeline/core/store";

describe("fingerprintFiles", () => {
  test("changes when any file's content changes, not when the order does", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tm-fp-"));
    const [a, b] = [join(dir, "a.ts"), join(dir, "b.ts")];
    writeFileSync(a, "export const minLq = 1.25;");
    writeFileSync(b, "export const x = 1;");
    const before = await fingerprintFiles([a, b]);
    expect(await fingerprintFiles([b, a])).toBe(before);
    writeFileSync(a, "export const minLq = 1.3;");
    expect(await fingerprintFiles([a, b])).not.toBe(before);
  });

  test("the builders' code covers the pipeline and shared sources", () => {
    const files = codeFiles().map((f) => f.replaceAll("\\", "/"));
    expect(files.some((f) => f.endsWith("pipeline/build/metrics.ts"))).toBe(true);
    expect(files.some((f) => f.endsWith("shared/provinces.ts"))).toBe(true);
    expect(files.some((f) => f.includes("/web/"))).toBe(false);
  });
});
