#!/usr/bin/env node
const [command = "mcp", folder] = process.argv.slice(2);

const HELP = `Tropis checks whether the work you ship still serves your product's own strategy.

  tropis demo            Opens an example with a made-up company. Needs no AI and no account
  tropis page [folder]   Opens the page of a project
  tropis mcp             Runs the MCP server. Your app starts this for you
  tropis --version

To use it on your project, add it to Claude Code and ask "Are we building the right things?":
  claude mcp add --scope user tropis -- npx -y tropis mcp`;

if (command === "mcp") {
  (await import("./mcp.ts")).serve(folder ?? process.env.CLAUDE_PROJECT_DIR);
} else if (command === "page" || command === "demo") {
  const { servePage } = await import("./page/server.ts");
  const { runnerFor } = await import("./agents.ts");
  const { Store } = await import("./store.ts");
  const { Usage } = await import("./usage.ts");
  const demo = command === "demo" ? await (await import("./demo.ts")).demo() : null;
  // The demo counts nothing and asks nothing.
  const page = await servePage(demo?.store ?? new Store(folder ?? process.env.CLAUDE_PROJECT_DIR ?? process.cwd()), demo?.runner ?? runnerFor(), Number(process.env.TROPIS_PORT ?? 0), demo ? undefined : new Usage());
  console.log(demo ? `An example with a made-up company: ${page.url}\nPress Ctrl+C to stop it.` : page.url);
} else if (["--version", "-v", "version"].includes(command)) {
  console.log((await import("./version.ts")).VERSION);
} else if (["--help", "-h", "help"].includes(command)) {
  console.log(HELP);
} else {
  console.error(`Tropis doesn't know "${command}".\n\n${HELP}`);
  process.exit(1);
}
