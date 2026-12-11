import { mkdir, rename, writeFile, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { existsSync, readdirSync } from "node:fs";

export const ROOT = resolve(import.meta.dir, "../..");
export const DATA_DIR = join(ROOT, "data");
export const RAW_DIR = join(DATA_DIR, "raw");
export const INTERIM_DIR = join(DATA_DIR, "interim");
export const STATE_DIR = join(DATA_DIR, "state");
export const WEB_DATA_DIR = join(ROOT, "web", "data");
export const SITE_DIR = join(ROOT, "site");

let seq = 0;

/** Write JSON through a temp file and a rename, so readers never see half a file. */
export async function writeJsonAtomic(path: string, data: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.${seq++}.tmp`;
  await writeFile(tmp, JSON.stringify(data));
  await rename(tmp, path);
}

export async function readJson<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(path, "utf8")) as T;
}

/** Newest raw release of a source that finished (has a manifest), or null. */
export function newestRelease(id: string): string | null {
  const dir = join(RAW_DIR, id);
  if (!existsSync(dir)) return null;
  const done = readdirSync(dir).filter((d) => existsSync(join(dir, d, "manifest.json"))).sort();
  return done.length ? join(dir, done.at(-1)!) : null;
}

/** Source files whose behaviour shapes the built data: a change to any of them makes every builder stale. */
export function codeFiles(): string[] {
  const out: string[] = [];
  for (const dir of ["pipeline", "shared"]) {
    for (const f of new Bun.Glob("**/*.ts").scanSync({ cwd: join(ROOT, dir) })) out.push(join(ROOT, dir, f));
  }
  return out.sort();
}

/** sha256 over the paths and contents of `files`, independent of their order. */
export async function fingerprintFiles(files: string[]): Promise<string> {
  const h = new Bun.CryptoHasher("sha256");
  for (const f of [...files].sort()) {
    h.update(f);
    h.update(new Uint8Array(await Bun.file(f).arrayBuffer()));
  }
  return h.digest("hex");
}
