import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const make = (...words: string[]) => {
  const out = join(mkdtempSync(join(tmpdir(), "tropis-public-")), "out");
  return { out, ...spawnSync(process.execPath, [join(root, "scripts/public.ts"), out, ...words], { encoding: "utf8" }) };
};

test("the public version holds no plans, no workspace link and no history", () => {
  const { out, status, stderr } = make();
  assert.equal(status, 0, stderr);
  for (const gone of ["docs", ".git", "design/prototype.html"]) assert.equal(existsSync(join(out, gone)), false, gone);
  for (const there of ["README.md", "LICENSE", "CLA.md", "PRIVACY.md", "SECURITY.md", "src/usage.ts", "eval/RESULTS.md"]) assert.equal(existsSync(join(out, there)), true, there);
  assert.doesNotMatch(readFileSync(join(out, "CLAUDE.md"), "utf8"), /workspace|docs\//);
  assert.equal(JSON.parse(readFileSync(join(out, "package.json"), "utf8")).private, undefined);
});

test("it writes nothing when a word that must stay private is in it", () => {
  const { out, status, stderr } = make("Ledgerly");
  assert.equal(status, 1);
  assert.match(stderr, /must stay private/);
  assert.equal(existsSync(out), false);
});

test("the version is the same everywhere", () => {
  const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
  assert.equal(execFileSync(process.execPath, [join(root, "src/cli.ts"), "--version"], { encoding: "utf8" }).trim(), version);
});
