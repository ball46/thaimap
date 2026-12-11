import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { download } from "../../../pipeline/core/fetch";
import { writeJsonAtomic, readJson } from "../../../pipeline/core/store";

let server: ReturnType<typeof Bun.serve>;
let base = "";
beforeAll(() => {
  server = Bun.serve({
    port: 0,
    fetch(req) {
      const url = new URL(req.url);
      if (url.pathname === "/cookie") {
        if ((req.headers.get("cookie") ?? "").includes("s=1")) return new Response("ok");
        return new Response(null, { status: 302, headers: { location: "/cookie", "set-cookie": "s=1; Path=/" } });
      }
      if (url.pathname === "/loop") return new Response(null, { status: 302, headers: { location: "/loop" } });
      if (url.pathname === "/missing") return new Response("nope", { status: 404 });
      return new Response("?", { status: 500 });
    },
  });
  base = `http://localhost:${server.port}`;
});
afterAll(() => server.stop(true));

describe("download", () => {
  test("download follows cookie redirect", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tm-dl-"));
    const m = await download({ url: `${base}/cookie`, dest: join(dir, "a.txt"), cookieJar: true });
    expect(m.status).toBe(200);
    expect(m.bytes).toBe(2);
    expect(m.sha256).toBe(new Bun.CryptoHasher("sha256").update("ok").digest("hex"));
    expect(m.file).toBe("a.txt");
    expect(await Bun.file(join(dir, "a.txt")).text()).toBe("ok");
    expect(Number.isNaN(Date.parse(m.retrievedAt))).toBe(false);
  });

  test("download throws on redirect loop", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tm-dl-"));
    await expect(download({ url: `${base}/loop`, dest: join(dir, "b"), cookieJar: true, maxRedirects: 5 })).rejects.toThrow(/redirect/);
  });

  test("download throws on non-2xx and writes nothing", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tm-dl-"));
    await expect(download({ url: `${base}/missing`, dest: join(dir, "c") })).rejects.toThrow(/404/);
    expect(readdirSync(dir)).toEqual([]);
  });
});

describe("store", () => {
  test("writeJsonAtomic leaves no temp file", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tm-st-"));
    await writeJsonAtomic(join(dir, "x.json"), { a: 1, b: [null, 2] });
    expect(readdirSync(dir)).toEqual(["x.json"]);
    expect(await readJson(join(dir, "x.json"))).toEqual({ a: 1, b: [null, 2] });
  });
});
