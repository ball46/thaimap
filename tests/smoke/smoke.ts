/**
 * Browser smoke test of the built site: run `bun run pipeline all`, then `bun tests/smoke/smoke.ts`.
 *
 * Playwright cannot drive a browser from Bun on Windows (both its pipe and its websocket transport hang),
 * so under Bun this file re-runs itself with Node, which runs TypeScript directly (Node ≥ 22.18).
 * The site itself is still served by `bun pipeline/cli.ts serve`.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SELF = fileURLToPath(import.meta.url);
const ROOT = resolve(dirname(SELF), "../..");
const OUT = join(ROOT, "site-smoke");

interface Viewport { name: string; width: number; height: number; mobile: boolean }
const VIEWPORTS: Viewport[] = [
  { name: "desktop", width: 1366, height: 768, mobile: false },
  { name: "phone", width: 390, height: 844, mobile: true },
];

async function startServer(bun: string): Promise<{ base: string; proc: ChildProcess }> {
  const port = 18000 + Math.floor(Math.random() * 2000);
  const proc = spawn(bun, ["pipeline/cli.ts", "serve"], { cwd: ROOT, env: { ...process.env, PORT: String(port) }, stdio: "ignore" });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${base}/`)).ok) return { base, proc };
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  proc.kill();
  throw new Error(`server did not start on ${base}`);
}

async function main(): Promise<number> {
  const { chromium } = await import("playwright");
  const world = JSON.parse(readFileSync(join(ROOT, "site/data/world.json"), "utf8"));
  const years: number[] = JSON.parse(readFileSync(join(ROOT, "site/data/provinces.json"), "utf8")).years;
  const label = (tis: string) => world.provinces[tis].label as [number, number];
  // provinces next to Bangkok or Sing Buri, then the smallest coastal one, tapped at country zoom
  const TAPS: [string, string][] = [["12", "นนทบุรี"], ["11", "สมุทรปราการ"], ["13", "ปทุมธานี"], ["15", "อ่างทอง"], ["75", "สมุทรสงคราม"]];
  // a point east of the hex grid at mid-latitude: Cambodia / Vietnam highlands, real land
  const beyond: [number, number] = [world.bounds.maxX + 150, (world.bounds.minY + world.bounds.maxY) / 2];
  mkdirSync(OUT, { recursive: true });

  const { base, proc } = await startServer(process.env.THAIMAP_BUN ?? "bun");
  const browser = await chromium.launch();
  let failed = 0;
  try {
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        isMobile: vp.mobile,
        hasTouch: vp.mobile,
        deviceScaleFactor: vp.mobile ? 3 : 1,
        locale: "th-TH",
      });
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      const errors: string[] = [];
      page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
      page.on("pageerror", (e) => errors.push(String(e)));
      const tag = `${vp.name} ${vp.width}x${vp.height}`;
      const ok = (what: string) => console.log(`ok ${tag}: ${what}`);
      const settle = () => page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished))).catch(() => {});
      const shot = async (name: string) => { await settle(); await page.screenshot({ path: join(OUT, `${vp.name}-${name}.png`) }); };
      const layoutProblems = () => page.evaluate((desktop) => {
        const box = (el: Element | null) => el!.getBoundingClientRect();
        const hit = (a: DOMRect, b: DOMRect) => a.width > 0 && b.width > 0 && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        const out: string[] = [];
        const bar = box(document.getElementById("topbar")), stage = box(document.querySelector(".stage"));
        if (bar.bottom > stage.top + 0.5) out.push(`top bar ends at ${Math.round(bar.bottom)}px but the map stage starts at ${Math.round(stage.top)}px`);
        for (const id of ["year", "lens-select", "search", "open-almanac"]) {
          const b = box(document.getElementById(id));
          if (b.left < -0.5 || b.right > innerWidth + 0.5 || b.top < -0.5 || b.bottom > bar.bottom + 0.5) out.push(`#${id} lies outside the top bar or the viewport`);
        }
        if (desktop) {
          const strip = box(document.querySelector(".yields"));
          const cut = [...document.querySelectorAll(".yield")].filter((y) => { const b = box(y); return b.left < strip.left - 0.5 || b.right > strip.right + 0.5; });
          if (cut.length) out.push(`${cut.length} of 5 yields are clipped`);
        }
        const card = box(document.getElementById("capital"));
        const sub = document.querySelector("#capital .sub");
        if (!sub || box(sub).height === 0) out.push("capital card hides the science subtitle");
        if (!desktop && card.height > 0.25 * stage.height) out.push(`capital card covers ${Math.round((card.height / stage.height) * 100)}% of the map height`);
        const legendEl = document.getElementById("legend")!;
        if (!desktop && !legendEl.classList.contains("show-caveat")) {
          const lg = box(legendEl).height;
          const pct = (h: number) => Math.round((h / stage.height) * 100);
          if (lg > 0.18 * stage.height) out.push(`folded legend covers ${pct(lg)}% of the map height`);
          if (lg + card.height > 0.33 * stage.height) out.push(`legend and capital card together cover ${pct(lg + card.height)}% of the map height`);
        }
        const badge = document.querySelector(".year-badge:not([hidden])");
        if (badge && box(badge).height > 30) out.push("year badge wraps onto two lines");
        const panel = document.getElementById("panel")!;
        if (!panel.hidden && hit(box(document.querySelector(".zoom")), box(panel))) out.push("zoom buttons overlap the open panel");
        if (!panel.hidden && /rgba\(/.test(getComputedStyle(panel).backgroundImage + getComputedStyle(panel).backgroundColor)) out.push("open panel is see-through");
        return out;
      }, !vp.mobile);
      const assertLayout = async (when: string) => {
        await settle();
        const p = await layoutProblems();
        if (p.length) throw new Error(`layout ${when}: ${p.join("; ")}`);
      };
      const hasText = (sel: string, text: string) => page.locator(sel).filter({ hasText: text }).first().waitFor();

      try {
        await page.goto(`${base}/`);
        await hasText("#capital li", "กรุงเทพมหานคร");
        await assertLayout("on load");
        if (vp.mobile) {
          if (await page.isVisible("#legend .caveat")) throw new Error("phone legend should fold its caveat behind a button");
          await page.click("#legend .caveat-toggle");
          await hasText("#legend .caveat", "สำนักงานใหญ่");
          await page.click("#legend .caveat-toggle");
          await page.locator("#legend .caveat").waitFor({ state: "hidden" });
          ok("phone legend caveat opens and closes");
        } else {
          await hasText("#legend .caveat", "สำนักงานใหญ่");
        }
        ok("page loads; capital card shows กรุงเทพมหานคร; top bar fits");
        await shot("1-load");

        if (!vp.mobile) {
          await page.click("#open-almanac");
          const dlg = page.locator("#almanac");
          await dlg.waitFor({ state: "visible" });
          await settle();
          const r = (await dlg.boundingBox())!;
          await page.mouse.click(r.x + 3, r.y + r.height / 2);
          await page.waitForTimeout(150);
          if (!(await dlg.isVisible())) throw new Error("a click in the Almanac's own margin closed it");
          await page.mouse.click(Math.max(2, r.x - 20), r.y + r.height / 2);
          await dlg.waitFor({ state: "hidden" });
          ok("Almanac stays open on a click in its margin and closes on the backdrop");
        }

        await page.selectOption("#lens-select", "gpp_per_capita");
        await hasText("#legend h2", "GPP ต่อหัว");
        ok("lens switches to gpp_per_capita");

        await page.focus("#year");
        await page.keyboard.press("Home");
        for (let i = 0; i < years.indexOf(2005); i++) await page.keyboard.press("ArrowRight");
        await hasText(".year-label", "2548");
        ok("slider moves to 2005 (พ.ศ. 2548)");
        await shot("2-gpp-per-capita-2548");

        await page.fill("#search", "บึงกาฬ");
        await page.locator('#search-list li[data-tis="38"]').waitFor();
        await page.keyboard.press("Enter");
        await hasText("#panel h2", "บึงกาฬ");
        await hasText("#panel", "ไม่มีข้อมูล");
        await assertLayout("with the panel open");
        ok("search finds บึงกาฬ and the panel shows ไม่มีข้อมูล");
        await shot("3-bueng-kan-2548");

        // Centre each province's label hex at country zoom, then tap the middle of the map.
        for (const [tis, th] of TAPS) {
          const [lx, ly] = label(tis);
          await page.evaluate((h) => { location.hash = h; }, `lens=gpp_per_capita&year=2005&at=${lx},${ly},1`);
          await page.locator("#panel").waitFor({ state: "hidden" });
          const box = (await page.locator("#map").boundingBox())!;
          const [cx, cy] = [box.x + box.width / 2, box.y + box.height / 2];
          const onMap = await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.id, [cx, cy]);
          if (onMap !== "map") throw new Error(`map centre is covered by #${onMap}`);
          if (vp.mobile) await page.touchscreen.tap(cx, cy);
          else await page.mouse.click(cx, cy);
          const got = (await page.locator("#panel h2").textContent({ timeout: 3000 }).catch(() => null))?.trim();
          if (got !== th) throw new Error(`${vp.mobile ? "tap" : "click"} on ${th} selected ${got ?? "nothing"}`);
        }
        ok(`${vp.mobile ? "taps" : "clicks"} at country zoom select นนทบุรี, สมุทรปราการ, ปทุมธานี, อ่างทอง and สมุทรสงคราม`);
        await shot("4-samut-songkhram");

        await page.waitForFunction(() => location.hash.includes("p=75"));
        const before = new URL(page.url()).hash;
        await page.reload();
        await hasText("#panel h2", "สมุทรสงคราม");
        await hasText(".year-label", "2548");
        const lens = await page.inputValue("#lens-select");
        if (lens !== "gpp_per_capita") throw new Error(`lens after reload is ${lens}`);
        await page.waitForTimeout(400);
        const after = new URL(page.url()).hash;
        if (after !== before) throw new Error(`hash changed on reload: ${before} → ${after}`);
        ok("reload restores lens, year, selection and camera from the hash");
        await shot("5-reload");

        await page.evaluate(() => { location.hash = "lens=science_lq&year=2024"; });
        await hasText("#legend h2", "ค่าความกระจุกตัว");
        await page.waitForTimeout(300);
        await shot("6-science-lq-2567");

        await page.evaluate((h) => { location.hash = h; }, `lens=science_lq&year=2024&at=${beyond[0]},${beyond[1]},1`);
        await settle();
        await page.waitForTimeout(200);
        const [r, , b] = await page.evaluate(() => {
          const c = document.getElementById("map") as HTMLCanvasElement;
          return [...c.getContext("2d")!.getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data];
        });
        if (b! - r! > 35) throw new Error(`land beyond the hex grid is drawn as sea (rgb ${r}, …, ${b})`);
        ok("neighbouring land beyond the hex grid is drawn as land");
        await shot("7-beyond-grid");

        if (errors.length) throw new Error(`console errors: ${errors.join(" | ")}`);
        ok("no console errors");
        console.log(`ok ${tag}`);
      } catch (e) {
        failed++;
        console.log(`FAIL ${tag}: ${String((e as Error).message ?? e).split("\n")[0]}`);
        await shot("fail").catch(() => {});
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
    proc.kill();
  }
  console.log(failed ? `smoke: ${failed} viewport(s) failed` : "smoke: ok");
  return failed ? 1 : 0;
}

if (process.versions.bun) {
  const r = spawnSync("node", ["--disable-warning=ExperimentalWarning", SELF, ...process.argv.slice(2)], {
    stdio: "inherit",
    env: { ...process.env, THAIMAP_BUN: process.execPath },
  });
  process.exit(r.status ?? 1);
} else {
  process.exitCode = await main();
}
