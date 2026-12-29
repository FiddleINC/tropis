import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage } from "node:http";
import { createRequire } from "node:module";
import { unsettled } from "../advice.ts";
import { check, takeUp, type Runner } from "../judge.ts";
import { reply as answerAsk } from "../interview.ts";
import type { Mark, Store } from "../store.ts";
import type { AreaId } from "../types.ts";
import type { Usage } from "../usage.ts";
import { keep, pastView, view } from "../view.ts";

export interface Page {
  url: string;
  port: number;
  /** Judges whatever has no answer yet. Safe to call while a check is running. */
  check(): Promise<void>;
  idle(): Promise<void>;
  close(): void;
}

const MARKS = ["right", "fits", "doesnt_fit", "upkeep", "cant_tell"];

async function body(req: IncomingMessage): Promise<Record<string, unknown>> {
  let text = "";
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 10_000) throw new Error("Too long.");
  }
  return JSON.parse(text || "{}");
}

export async function servePage(store: Store, runner: Runner, port = 0, usage?: Usage): Promise<Page> {
  const token = randomBytes(24).toString("hex");
  const html = readFileSync(new URL("./index.html", import.meta.url), "utf8").replace("__TOKEN__", token);
  // The font ships with the tool, so opening the page tells no other server anything.
  const font = readFileSync(createRequire(import.meta.url).resolve("@fontsource-variable/geist/files/geist-latin-wght-normal.woff2"));

  let running: Promise<void> | null = null;
  let again = false;
  let problem = "";
  const run = (): Promise<void> => {
    if (running) {
      again = true;
      return running;
    }
    problem = "";
    running = (async () => {
      do {
        again = false;
        await check(store, runner);
      } while (again);
      keep(store);
      usage?.review(store, view(store));
    })()
      .catch((error: Error) => {
        problem = error.message;
        usage?.error(problem);
        throw error;
      })
      .finally(() => (running = null));
    return running;
  };
  // Work checked before reviews were kept becomes the first one.
  if (!store.run()) keep(store);
  const inBackground = () => void run().catch(() => {});

  const server = createServer(async (req, res) => {
    const reply = (status: number, type: string, content: string | Buffer) => {
      res.writeHead(status, {
        "content-type": type,
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
        "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src 'self'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      });
      res.end(content);
    };
    const json = (status: number, value: unknown) => reply(status, "application/json", JSON.stringify(value));
    try {
      // Only this computer, and only under its own name, so another site cannot reach in through DNS.
      const own = (server.address() as { port: number }).port;
      if (![`127.0.0.1:${own}`, `localhost:${own}`].includes(req.headers.host ?? "")) return json(403, { error: "Refused." });
      const { pathname: path, searchParams } = new URL(req.url ?? "/", "http://x");
      if (req.method === "GET") {
        if (path === "/") return reply(200, "text/html; charset=utf-8", html);
        if (path === "/geist.woff2") return reply(200, "font/woff2", font);
        if (path === "/api/state") return json(200, { ...view(store), checking: !!running, problem, usage: usage?.state() ?? null });
        if (path === "/api/review") {
          const review = store.reviews().all.find((r) => r.id === searchParams.get("id"));
          return review ? json(200, pastView(review)) : json(404, { error: "This review is gone." });
        }
        return json(404, { error: "Not found." });
      }
      if (req.method !== "POST" || req.headers["x-tropis-token"] !== token) return json(403, { error: "Reload the page." });
      const input = await body(req);
      if (path === "/api/confirm") {
        const already = store.current()?.confirmed;
        store.confirm();
        if (!already) usage?.send({ event: "strategy_confirmed" });
        inBackground();
      } else if (path === "/api/line") {
        store.editLine(String(input.id), String(input.text ?? ""), { fromToday: input.fromToday === true, reason: String(input.reason ?? "").slice(0, 300) });
        if (store.current()?.confirmed) inBackground();
      } else if (path === "/api/answer") {
        const mark = input.mark === null ? null : String(input.mark);
        if (mark !== null && !MARKS.includes(mark)) return json(400, { error: "Unknown answer." });
        const keys: unknown[] = Array.isArray(input.keys) ? input.keys : [input.key];
        const answers = view(store).changes.filter((c) => c.toolVerdict && keys.includes(c.key));
        if (!keys.length || answers.length !== keys.length) return json(409, { error: "This answer has changed. Reload the page." });
        for (const answer of answers) {
          store.judgeAnswer(answer.key, mark as Mark | null, answer.toolVerdict!);
          if (mark) usage?.send({ event: "answer_marked", said: answer.toolVerdict!, confidence: answer.confidence!, mark: mark as Mark });
        }
        if (unsettled(store)) inBackground();
      } else if (path === "/api/fact") {
        // A finding is numbered again when the agent saves, so its words must still be the ones on the page.
        const shown = store.context()?.areas.find((a) => a.about === input.about)?.facts.find((f) => f.id === input.id);
        if (input.undo !== true && input.id !== null && shown?.text !== input.was) return json(409, { error: "This has changed. Reload the page." });
        if (input.undo === true) store.undoFact();
        else store.editFact(String(input.about) as AreaId, input.id === null ? null : String(input.id), String(input.text ?? ""));
        if (unsettled(store)) inBackground();
      } else if (path === "/api/ask") {
        if (input.undo === true) store.undoAsk();
        else answerAsk(store, String(input.id), input.answer === null ? null : String(input.answer ?? ""), true);
        if (unsettled(store)) inBackground();
      } else if (path === "/api/adopt") {
        store.adopt(String(input.id), input.use === true);
        if (input.use === true) inBackground();
      } else if (path === "/api/move") {
        store.moveChoice(String(input.id));
        if (unsettled(store)) inBackground();
      } else if (path === "/api/better") {
        const s = view(store).strategy;
        const line = s && [...s.values, s.mission, s.goal, s.challenge, ...s.choices, ...s.wontDo, s.number].find((l) => l?.id === input.id);
        // Only the draft the owner is looking at can be used. A check may have written another one since.
        if (input.use === true) {
          if (!line?.weak?.better || line.weak.better !== input.better) return json(409, { error: "This suggestion has changed. Reload the page." });
          store.useBetter(line.id, line.weak.better);
          if (store.current()?.confirmed) inBackground();
        } else {
          store.keepLine(String(input.id), input.keep === true);
        }
      } else if (path === "/api/choose") {
        // Only the choice the owner is looking at can be added.
        const question = view(store).question;
        if (!question || question.choice !== input.choice) return json(409, { error: "This question has changed. Reload the page." });
        takeUp(store, question.choice);
        inBackground();
      } else if (path === "/api/undo") {
        store.undo();
        if (store.current()?.confirmed) inBackground();
      } else if (path === "/api/usage") {
        if (typeof input.on !== "boolean") return json(400, { error: "Say yes or no." });
        usage?.answer(input.on, store, view(store));
      } else if (path === "/api/check") {
        inBackground();
      } else {
        return json(404, { error: "Not found." });
      }
      // A running check keeps the review when it is done.
      if (!running) keep(store);
      return json(200, { ok: true });
    } catch (error) {
      return json(400, { error: (error as Error).message });
    }
  });
  await new Promise<void>((resolve, reject) => server.once("error", reject).listen(port, "127.0.0.1", resolve));
  const actual = (server.address() as { port: number }).port;
  return {
    url: `http://127.0.0.1:${actual}/`,
    port: actual,
    check: run,
    idle: async () => { await running?.catch(() => {}); },
    close: () => { server.close(); server.closeAllConnections(); },
  };
}
