import { join } from "node:path";
import { registerBuilder, sources } from "../core/registry";
import { newestRelease, readJson } from "../core/store";
import { sourcesSchema, type SourcesJson } from "../../shared/contracts";
import type { ManifestEntry } from "../core/fetch";

registerBuilder({
  id: "catalog",
  requires: ["src:nesdc-gpp", "src:geoboundaries-adm1", "src:natural-earth", "src:nso-census-workers"],
  produces: ["sources.json"],
  async build(ctx) {
    const out: SourcesJson = [];
    for (const s of sources()) {
      const rel = newestRelease(s.info.id);
      const files = rel ? (await readJson<{ files: ManifestEntry[] }>(join(rel, "manifest.json"))).files : [];
      if (!files.length) ctx.note(`${s.info.id}: no downloaded release; Almanac lists no files for it`);
      out.push({ ...s.info, files });
    }
    await ctx.writeWeb("sources.json", sourcesSchema.parse(out));
  },
});
