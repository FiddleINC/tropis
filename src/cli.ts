#!/usr/bin/env node
const [command = "mcp", folder] = process.argv.slice(2);

if (command === "mcp") {
  (await import("./mcp.ts")).serve(folder ?? process.env.CLAUDE_PROJECT_DIR);
} else if (command === "page" || command === "demo") {
  const { servePage } = await import("./page/server.ts");
  const { runnerFor } = await import("./agents.ts");
  const { Store } = await import("./store.ts");
  const demo = command === "demo" ? await (await import("./demo.ts")).demo() : null;
  const page = await servePage(demo?.store ?? new Store(folder ?? process.env.CLAUDE_PROJECT_DIR ?? process.cwd()), demo?.runner ?? runnerFor(), Number(process.env.TROPIS_PORT ?? 0));
  console.log(demo ? `An example with a made-up company: ${page.url}` : page.url);
} else {
  console.error("Use: tropis mcp | page [folder] | demo");
  process.exit(1);
}
