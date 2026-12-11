import { describe, expect, test } from "bun:test";
import { join } from "node:path";

const script = join(import.meta.dir, "release.test.sh");
// The release swap relies on POSIX symlinks, which Windows shells cannot make: there it runs inside WSL.
const toWsl = (p: string) => p.replace(/^([A-Za-z]):/, (_, d: string) => `/mnt/${d.toLowerCase()}`).replaceAll("\\", "/");
const cmd = process.platform === "win32" ? ["wsl.exe", "-e", "sh", toWsl(script)] : ["sh", script];

describe("release.sh", () => {
  test("failed check keeps current symlink", () => {
    const r = Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" });
    const out = (r.stdout.toString() + r.stderr.toString()).replaceAll("\0", "");
    expect(out).toContain("release.test: ok");
    expect(r.exitCode).toBe(0);
  }, 120_000);
});
