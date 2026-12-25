import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { fileURLToPath } from "node:url";
import { project } from "./helpers.ts";

test("the server offers at most six tools and none that confirms the strategy", async () => {
  const client = new Client({ name: "test", version: "0" });
  const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [cli, "mcp"], cwd: project() }));
  const names = (await client.listTools()).tools.map((t) => t.name).sort();
  assert.deepEqual(names, ["check_changes", "open_page", "read_strategy", "save_strategy"]);
  await client.close();
});
