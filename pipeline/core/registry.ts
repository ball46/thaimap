import { join } from "node:path";
import { existsSync } from "node:fs";
import type { ManifestEntry } from "./fetch";
import { readJson, STATE_DIR, writeJsonAtomic } from "./store";

export interface SourceInfo {
  id: string;
  title: string;
  publisher: string;
  homepage: string;
  license: string;
  description: string;
  usedFor: string[];
  caveats: string[];
}

export interface SourceCtx {
  rawDir: string;
}

export interface Source {
  info: SourceInfo;
  /** An optional source that fails to fetch is a WARN and falls back to its newest cached release. */
  optional?: boolean;
  fetch(ctx: SourceCtx): Promise<ManifestEntry[]>;
  process(ctx: SourceCtx): Promise<unknown>;
  /** Interim value used when an optional source has no cached release at all. */
  empty?(): unknown;
}

export interface BuildCtx {
  interim<T>(sourceId: string): Promise<T>;
  readWeb<T>(file: string): Promise<T>;
  writeWeb(file: string, data: unknown): Promise<void>;
  note(line: string): void;
}

export interface Builder {
  id: string;
  /** "src:<source id>" for interim data, or "<file>.json" produced by another builder. */
  requires: string[];
  produces: string[];
  build(ctx: BuildCtx): Promise<void>;
}

const SOURCES: Source[] = [];
const BUILDERS: Builder[] = [];

export function registerSource(s: Source): void {
  if (SOURCES.some((x) => x.info.id === s.info.id)) throw new Error(`duplicate source ${s.info.id}`);
  SOURCES.push(s);
}
export function registerBuilder(b: Builder): void {
  if (BUILDERS.some((x) => x.id === b.id)) throw new Error(`duplicate builder ${b.id}`);
  BUILDERS.push(b);
}
export const sources = (): readonly Source[] => SOURCES;
export const builders = (): readonly Builder[] => BUILDERS;

/** Topological order by requires/produces. Throws on a cycle or on a file no builder produces. */
export function orderBuilders(bs: Builder[]): Builder[] {
  const producer = new Map<string, Builder>();
  for (const b of bs) for (const p of b.produces) producer.set(p, b);
  const out: Builder[] = [];
  const state = new Map<Builder, "visiting" | "done">();
  const visit = (b: Builder, path: string[]) => {
    const s = state.get(b);
    if (s === "done") return;
    if (s === "visiting") throw new Error(`builder cycle: ${[...path, b.id].join(" -> ")}`);
    state.set(b, "visiting");
    for (const req of b.requires) {
      if (req.startsWith("src:")) continue;
      const dep = producer.get(req);
      if (!dep) throw new Error(`builder ${b.id} requires ${req}, which no builder produces`);
      visit(dep, [...path, b.id]);
    }
    state.set(b, "done");
    out.push(b);
  };
  for (const b of bs) visit(b, []);
  return out;
}

interface BuilderState {
  inputHash: string;
  notes: string[];
}

export async function readBuilderState(id: string): Promise<BuilderState | null> {
  const p = join(STATE_DIR, `${id}.json`);
  return existsSync(p) ? readJson<BuilderState>(p) : null;
}

export async function isFresh(b: Builder, inputHash: string): Promise<boolean> {
  return (await readBuilderState(b.id))?.inputHash === inputHash;
}

export async function markBuilt(b: Builder, inputHash: string, notes: string[]): Promise<void> {
  await writeJsonAtomic(join(STATE_DIR, `${b.id}.json`), { inputHash, notes });
}
