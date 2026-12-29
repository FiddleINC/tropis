import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

test("the version is the same everywhere", () => {
  const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
  assert.equal(execFileSync(process.execPath, [join(root, "src/cli.ts"), "--version"], { encoding: "utf8" }).trim(), version);
});
