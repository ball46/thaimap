// Bundle web/ into site/: hashed JS and CSS for long caching, plus fonts and the generated data.
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { basename, join, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const WEB = join(ROOT, "web");
const SITE = join(ROOT, "site");

if (!existsSync(join(WEB, "data", "provinces.json"))) {
  console.error("build-site: web/data is empty; run `bun run pipeline build` first");
  process.exit(1);
}

await rm(SITE, { recursive: true, force: true });
await mkdir(join(SITE, "assets"), { recursive: true });

const res = await Bun.build({
  entrypoints: [join(WEB, "src", "main.ts")],
  outdir: join(SITE, "assets"),
  naming: "[name]-[hash].[ext]",
  minify: true,
  target: "browser",
});
if (!res.success) {
  for (const l of res.logs) console.error(l);
  process.exit(1);
}
const js = basename(res.outputs.find((o) => o.kind === "entry-point")!.path);

const css = await readFile(join(WEB, "style.css"));
const cssName = `style-${new Bun.CryptoHasher("sha256").update(css).digest("hex").slice(0, 10)}.css`;
await writeFile(join(SITE, "assets", cssName), css);

let html = await readFile(join(WEB, "index.html"), "utf8");
const before = html;
html = html.replace('src="src/main.ts"', `src="assets/${js}"`).replace('href="style.css"', `href="assets/${cssName}"`);
if (html === before || html.includes("src/main.ts") || html.includes('href="style.css"')) {
  console.error("build-site: could not rewrite script or stylesheet references in index.html");
  process.exit(1);
}
await writeFile(join(SITE, "index.html"), html);
await cp(join(WEB, "fonts"), join(SITE, "fonts"), { recursive: true });
await cp(join(WEB, "data"), join(SITE, "data"), { recursive: true });
console.log(`site: assets/${js}, assets/${cssName}, fonts, data`);
