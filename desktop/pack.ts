/** Makes dist/tropis.mcpb, the file that adds Tropis to the Claude desktop app. */
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = join(root, "dist", "tropis.mcpb");
const stage = mkdtempSync(join(tmpdir(), "tropis-desktop-"));
const run = (file: string, ...args: string[]) => execFileSync(file, args, { cwd: stage, stdio: "inherit", shell: process.platform === "win32" });
try {
  rmSync(out, { force: true });
  for (const name of ["dist", "package.json", "package-lock.json", "LICENSE"]) cpSync(join(root, name), join(stage, name), { recursive: true });
  const manifest = JSON.parse(readFileSync(join(root, "desktop", "manifest.json"), "utf8"));
  manifest.version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
  writeFileSync(join(stage, "manifest.json"), JSON.stringify(manifest, null, 2));
  run("npm", "ci", "--omit=dev", "--ignore-scripts", "--no-audit", "--no-fund");
  run("npx", "--yes", "@anthropic-ai/mcpb@2", "pack", ".", out);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
