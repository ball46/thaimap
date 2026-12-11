import { mkdir, rename, writeFile } from "node:fs/promises";
import { basename, dirname } from "node:path";

export interface ManifestEntry {
  url: string;
  file: string;
  sha256: string;
  bytes: number;
  /** ISO timestamp */
  retrievedAt: string;
  status: number;
}

export interface DownloadOptions {
  url: string;
  dest: string;
  /** Follow redirects by hand, keeping cookies between hops (NESDC loops without this). */
  cookieJar?: boolean;
  maxRedirects?: number;
}

const HEADERS = { "user-agent": "thaimap-pipeline/0.1 (open-data map)", accept: "*/*" };

async function fetchWithJar(url: string, maxRedirects: number): Promise<Response> {
  const jar = new Map<string, string>();
  let current = url;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
    const res = await fetch(current, { redirect: "manual", headers: cookie ? { ...HEADERS, cookie } : HEADERS });
    for (const sc of res.headers.getSetCookie()) {
      const [pair] = sc.split(";");
      const eq = pair!.indexOf("=");
      if (eq > 0) jar.set(pair!.slice(0, eq).trim(), pair!.slice(eq + 1).trim());
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      current = new URL(res.headers.get("location")!, current).toString();
      continue;
    }
    return res;
  }
  throw new Error(`too many redirects (>${maxRedirects}) for ${url}`);
}

export async function download(opts: DownloadOptions): Promise<ManifestEntry> {
  const max = opts.maxRedirects ?? 10;
  const res = opts.cookieJar
    ? await fetchWithJar(opts.url, max)
    : await fetch(opts.url, { redirect: "follow", headers: HEADERS });
  if (!res.ok) throw new Error(`download failed: HTTP ${res.status} for ${opts.url}`);
  const body = new Uint8Array(await res.arrayBuffer());
  await mkdir(dirname(opts.dest), { recursive: true });
  const tmp = `${opts.dest}.part`;
  await writeFile(tmp, body);
  await rename(tmp, opts.dest);
  return {
    url: opts.url,
    file: basename(opts.dest),
    sha256: new Bun.CryptoHasher("sha256").update(body).digest("hex"),
    bytes: body.byteLength,
    retrievedAt: new Date().toISOString(),
    status: res.status,
  };
}
