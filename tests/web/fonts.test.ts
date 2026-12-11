import { describe, expect, test } from "bun:test";
import { redrawWhenFontsLoad } from "../../web/src/fonts";

describe("redrawWhenFontsLoad", () => {
  test("redraws once the web fonts are ready and whenever more fonts finish loading", async () => {
    let calls = 0;
    let listener: (() => void) | null = null;
    let resolve!: () => void;
    const fonts = {
      ready: new Promise<void>((r) => (resolve = r)),
      addEventListener: (type: string, cb: () => void) => { if (type === "loadingdone") listener = cb; },
    };
    redrawWhenFontsLoad(fonts, () => calls++);
    expect(calls).toBe(0);
    resolve();
    await fonts.ready;
    await Promise.resolve();
    expect(calls).toBe(1);
    listener!();
    expect(calls).toBe(2);
  });
});
