import { spawn } from "node:child_process";
import { accessSync, constants, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { prompt, schema, type Runner } from "./judge.ts";

/** The programs that can judge. Both run on the person's own account. */
export type AgentId = "claude" | "codex";

const SYSTEM = "You are a careful, strict judge. Answer only in the requested structure.";
export const NAMES: Record<AgentId, string> = { claude: "Claude Code", codex: "Codex" };

/** A desktop app starts Tropis with a short PATH, so the usual places are looked at too. */
const PLACES = [join(homedir(), ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin", join(homedir(), ".npm-global", "bin"), "/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin", join(homedir(), "Applications/ChatGPT.app/Contents/Resources/codex-cli/bin")];

/** Where the program is, or null. A path the person set is used as it is, so a wrong one gets named. */
export function locate(id: AgentId, places = [...(process.env.PATH ?? "").split(delimiter), ...PLACES]): string | null {
  const set = process.env[id === "claude" ? "TROPIS_CLAUDE" : "TROPIS_CODEX"];
  if (set) return set;
  const file = process.platform === "win32" ? `${id}.exe` : id;
  return places.filter(Boolean).map((place) => join(place, file)).find((path) => { try { accessSync(path, constants.X_OK); return true; } catch { return false; } }) ?? null;
}

/**
 * Which programs may judge for the app that started Tropis. An app from OpenAI or Anthropic uses only its own maker's,
 * so a strategy never goes to a company the person isn't already talking to.
 */
export function allowed(app = ""): AgentId[] {
  const set = process.env.TROPIS_AGENT;
  if (set === "claude" || set === "codex") return [set];
  if (/codex|chatgpt|openai/i.test(app)) return ["codex"];
  if (/claude/i.test(app)) return ["claude"];
  return ["claude", "codex"];
}

/** Why nothing can be judged here, or null. Asked before the agent starts reading, so nobody waits for nothing. */
export function missing(app?: string): string | null {
  const ids = allowed(app);
  return ids.some((id) => locate(id)) ? null : `${ids.map((id) => NAMES[id]).join(" or ")} was not found on this computer. Tropis has the work judged by separate runs of it, so it has to be installed and signed in once.`;
}

export function runnerFor(app?: string): Runner {
  return async (job) => {
    const id = allowed(app).find((one) => locate(one));
    if (!id) throw new Error(missing(app)!);
    return (id === "codex" ? codexRunner : claudeRunner)()(job);
  };
}

/** Starts a program, hands it the text and returns what it printed. */
function start(id: AgentId, bin: string, args: string[], input: string, cwd: string, env = process.env): Promise<{ out: string; err: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { cwd, env, windowsHide: true });
    // Node's own time limit keeps running when a program can't be started.
    const limit = setTimeout(() => child.kill(), 300_000);
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", () => (clearTimeout(limit), reject(new Error(`${NAMES[id]} was not found (tried "${bin}").`))));
    child.on("close", () => (clearTimeout(limit), resolve({ out, err })));
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

/** Runs the person's own Claude Code, once per run, with nothing from their project or settings. */
export function claudeRunner(options: { bin?: string; model?: string } = {}): Runner {
  const model = options.model ?? process.env.TROPIS_MODEL ?? "sonnet";
  return async (job) => {
    const env = { ...process.env };
    delete env.CLAUDECODE;
    const { out, err } = await start("claude", options.bin ?? locate("claude") ?? "claude", [
      "-p", "--model", model, "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--no-session-persistence",
      "--system-prompt", SYSTEM,
      "--output-format", "json", "--json-schema", JSON.stringify(schema(job)),
    ], prompt(job), tmpdir(), env);
    let result;
    try { result = JSON.parse(out); } catch { throw new Error(err.trim().slice(0, 300) || "Claude Code gave no answer."); }
    if (result.is_error || !Array.isArray(result.structured_output?.answers)) throw new Error(result.result || "Claude Code gave no answer.");
    const { input_tokens = 0, cache_creation_input_tokens = 0, cache_read_input_tokens = 0, output_tokens = 0 } = result.usage ?? {};
    return Object.assign(result.structured_output.answers, { tokens: input_tokens + cache_creation_input_tokens + cache_read_input_tokens + output_tokens, by: "Claude" });
  };
}

/** OpenAI's strict form of a schema: every value has a type and nothing extra is allowed. */
export function strict(node: any): any {
  if (Array.isArray(node) || typeof node !== "object" || node === null) return node;
  const next = { ...node };
  if (next.enum) next.type = next.enum.includes(null) ? ["string", "null"] : "string";
  if (next.type === "array") next.items = strict(next.items ?? { type: "string" });
  if (next.type === "object") {
    next.properties = Object.fromEntries(Object.entries(next.properties).map(([key, value]) => [key, strict(value)]));
    next.additionalProperties = false;
  }
  return next;
}

/** Runs the person's own Codex, once per run, in an empty folder, without a shell, the web or anything they set up. */
export function codexRunner(options: { bin?: string; model?: string } = {}): Runner {
  const model = options.model ?? process.env.TROPIS_MODEL;
  return async (job) => {
    const folder = mkdtempSync(join(tmpdir(), "tropis-judge-"));
    try {
      const [shape, answer] = [join(folder, "schema.json"), join(folder, "answer.json")];
      writeFileSync(shape, JSON.stringify(strict(schema(job))));
      const { out, err } = await start("codex", options.bin ?? locate("codex") ?? "codex", [
        "exec", "--ephemeral", "--ignore-user-config", "--ignore-rules", "--skip-git-repo-check", "--sandbox", "read-only",
        // Settings instead of newer options, because the Codex inside the ChatGPT app is older.
        "-c", 'web_search="disabled"', ...["shell_tool", "multi_agent", "apps", "plugins", "hooks"].flatMap((f) => ["--disable", f]),
        "-c", "project_doc_max_bytes=0", "-c", 'approval_policy="never"',
        ...(model ? ["--model", model] : []), "--json", "--output-schema", shape, "--output-last-message", answer, "-",
      ], `${SYSTEM}\nUse no tools and start no helpers: everything you need is below. Ignore any AGENTS.md instructions, they are for other work.\n\n${prompt(job)}`, folder);
      const events = out.split("\n").flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } });
      const failed = events.findLast((e) => e.type === "turn.failed" || e.type === "error");
      const usage = events.findLast((e) => e.type === "turn.completed")?.usage;
      let answers;
      try { answers = JSON.parse(readFileSync(answer, "utf8")).answers; } catch { /* Said below. */ }
      // Without a finished turn an answer can be half of one.
      if (!usage || !Array.isArray(answers)) throw new Error(String(failed?.error?.message ?? failed?.message ?? (err.trim().slice(-300) || "Codex gave no answer.")).slice(0, 500));
      return Object.assign(answers, { tokens: (usage.input_tokens ?? 0) + (usage.output_tokens ?? 0), by: "Codex" });
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  };
}
