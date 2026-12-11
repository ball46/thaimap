import { existsSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { join, normalize } from "node:path";
import "./sources/index";
import "./build/index";
import {
  builders, isFresh, markBuilt, orderBuilders, readBuilderState, sources, type BuildCtx,
} from "./core/registry";
import {
  INTERIM_DIR, RAW_DIR, ROOT, SITE_DIR, STATE_DIR, WEB_DATA_DIR, codeFiles, fingerprintFiles, newestRelease, readJson, writeJsonAtomic,
} from "./core/store";

const args = process.argv.slice(2);
const cmd = args.find((a) => !a.startsWith("--")) ?? "help";
const offline = args.includes("--offline");
const force = args.includes("--force");

const today = () => new Date().toISOString().slice(0, 10);
const log = (s: string) => console.log(s);

async function fetchAll(): Promise<void> {
  const warnings: string[] = [];
  for (const s of sources()) {
    const rawDir = join(RAW_DIR, s.info.id, today());
    try {
      await rm(rawDir, { recursive: true, force: true });
      await mkdir(rawDir, { recursive: true });
      const files = await s.fetch({ rawDir });
      await writeJsonAtomic(join(rawDir, "manifest.json"), { source: s.info.id, files });
      log(`fetch  ${s.info.id}: ${files.length} file(s)`);
    } catch (e) {
      await rm(rawDir, { recursive: true, force: true });
      if (!s.optional) throw new Error(`fetch ${s.info.id} failed: ${(e as Error).message}`);
      const msg = `${s.info.id} source failed (${(e as Error).message}); using cached snapshot if any`;
      warnings.push(msg);
      log(`WARN   ${msg}`);
    }
  }
  await writeJsonAtomic(join(STATE_DIR, "fetch-warnings.json"), warnings);
}

async function processAll(): Promise<void> {
  for (const s of sources()) {
    const rel = newestRelease(s.info.id);
    let interim: unknown;
    if (rel) interim = await s.process({ rawDir: rel });
    else if (s.optional && s.empty) interim = s.empty();
    else throw new Error(`process ${s.info.id}: no raw release; run fetch first`);
    await writeJsonAtomic(join(INTERIM_DIR, `${s.info.id}.json`), interim);
    log(`process ${s.info.id}: ${rel ? rel.slice(ROOT.length + 1) : "(empty: no cached release)"}`);
  }
}

async function hashInputs(requires: string[], code: string): Promise<string> {
  const h = new Bun.CryptoHasher("sha256");
  h.update(code);
  for (const r of requires) {
    const p = r.startsWith("src:") ? join(INTERIM_DIR, `${r.slice(4)}.json`) : join(WEB_DATA_DIR, r);
    h.update(r);
    h.update(existsSync(p) ? new Uint8Array(await Bun.file(p).arrayBuffer()) : "missing");
    // a fresh download of identical bytes still changes the manifest (retrieval date), which the Almanac shows
    const rel = r.startsWith("src:") ? newestRelease(r.slice(4)) : null;
    if (rel) h.update(new Uint8Array(await Bun.file(join(rel, "manifest.json")).arrayBuffer()));
  }
  return h.digest("hex");
}

async function buildAll(): Promise<void> {
  const allNotes: string[] = [];
  const code = await fingerprintFiles(codeFiles());
  for (const b of orderBuilders([...builders()])) {
    const hash = await hashInputs(b.requires, code);
    const outputsExist = b.produces.every((f) => existsSync(join(WEB_DATA_DIR, f)));
    if (!force && outputsExist && (await isFresh(b, hash))) {
      allNotes.push(...((await readBuilderState(b.id))?.notes ?? []));
      log(`build  ${b.id}: fresh, skipped`);
      continue;
    }
    const notes: string[] = [];
    const ctx: BuildCtx = {
      interim: (id) => readJson(join(INTERIM_DIR, `${id}.json`)),
      readWeb: (f) => readJson(join(WEB_DATA_DIR, f)),
      writeWeb: (f, d) => writeJsonAtomic(join(WEB_DATA_DIR, f), d),
      note: (l) => notes.push(l),
    };
    await b.build(ctx);
    await markBuilt(b, hash, notes);
    allNotes.push(...notes);
    log(`build  ${b.id}: wrote ${b.produces.join(", ")}`);
  }
  await writeJsonAtomic(join(STATE_DIR, "notes.json"), allNotes);
}

async function checkAll(): Promise<boolean> {
  const { runChecks } = await import("./check");
  const read = async (f: string) => (existsSync(join(STATE_DIR, f)) ? readJson<string[]>(join(STATE_DIR, f)) : []);
  const lines = await runChecks(WEB_DATA_DIR, { now: new Date(), notes: await read("notes.json"), warnings: await read("fetch-warnings.json") });
  for (const l of lines) log(`${l.grade.padEnd(4)}  ${l.text}`);
  const fails = lines.filter((l) => l.grade === "FAIL").length;
  log(fails ? `check: ${fails} FAIL line(s); nothing may be published` : "check: no FAIL lines");
  return fails === 0;
}

async function buildSite(): Promise<void> {
  const p = Bun.spawnSync(["bun", join(ROOT, "scripts", "build-site.ts")], { stdout: "inherit", stderr: "inherit" });
  if (p.exitCode !== 0) throw new Error("build-site failed");
}

function serve(): void {
  const server = Bun.serve({
    port: Number(process.env.PORT ?? 8765),
    async fetch(req) {
      let path = decodeURIComponent(new URL(req.url).pathname);
      if (path.endsWith("/")) path += "index.html";
      const file = normalize(join(SITE_DIR, path));
      if (!file.startsWith(SITE_DIR)) return new Response("forbidden", { status: 403 });
      const f = Bun.file(file);
      return (await f.exists()) ? new Response(f) : new Response("not found", { status: 404 });
    },
  });
  log(`serving site/ at http://localhost:${server.port}/`);
}

async function main(): Promise<number> {
  switch (cmd) {
    case "fetch": await fetchAll(); return 0;
    case "process": await processAll(); return 0;
    case "build": await buildAll(); return 0;
    case "check": return (await checkAll()) ? 0 : 1;
    case "all":
      if (!offline) await fetchAll();
      await processAll();
      await buildAll();
      if (!(await checkAll())) return 1;
      await buildSite();
      return 0;
    case "serve": serve(); return -1;
    default:
      log("usage: bun run pipeline <fetch|process|build|check|all|serve> [--offline] [--force]");
      return cmd === "help" ? 0 : 2;
  }
}

if (import.meta.main) {
  main().then(
    (code) => { if (code >= 0) process.exit(code); },
    (e) => { console.error(`FAIL  ${(e as Error).message}`); process.exit(1); },
  );
}

