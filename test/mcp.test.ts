import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { chmodSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { check } from "../src/judge.ts";
import { result } from "../src/mcp.ts";
import { threeMonthsBefore } from "../src/period.ts";
import { Store, today } from "../src/store.ts";
import { view } from "../src/view.ts";
import { commit, draft, fakeRunner, project } from "./helpers.ts";

test("the server offers at most six tools and none that confirms the strategy", async (t) => {
  const client = new Client({ name: "test", version: "0" });
  const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [cli, "mcp"], cwd: project() }));
  t.after(() => client.close());
  const names = (await client.listTools()).tools.map((t) => t.name).sort();
  assert.deepEqual(names, ["answer_question", "check_changes", "open_page", "read_strategy", "save_context", "save_strategy"]);
});

test("what the agent saves about the business comes back with the strategy", async (t) => {
  const client = new Client({ name: "test", version: "0" });
  const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [cli, "mcp"], cwd: project() }));
  t.after(() => client.close());
  const read = async () => JSON.parse(((await client.callTool({ name: "read_strategy", arguments: {} })).content as { text: string }[])[0].text);
  const { how: _how, folder: _folder, cantCheck: _cantCheck, ...saved0 } = await read();
  assert.deepEqual(saved0, { strategy: null, business: null, period: { from: threeMonthsBefore(today()), to: today(), first: true, history: "none", releases: [], commits: 0 } });
  const how = { kind: "inferred", because: "The README only speaks to them.", from: "README.md" };
  const saved = await client.callTool({ name: "save_context", arguments: { payer: "unknown", areas: [{ about: "customer", facts: [{ text: "People who work alone", how }] }], sources: [{ type: "crm", where: "", read: false, note: "Not connected" }] } });
  assert.match((saved.content as { text: string }[])[0].text, /Not known: Who pays/);
  const { business } = await read();
  assert.equal(business.areas[0].facts[0].text, "People who work alone");
});

test("the agent can't explain away left out work before it has seen the list", async (t) => {
  const dir = project();
  const ids = Array.from({ length: 8 }, (_, i) => commit(dir, `New report ${i}`, `r${i}.txt`));
  new Store(dir).saveDraft(draft());
  const client = new Client({ name: "test", version: "0" });
  const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [cli, "mcp"], cwd: dir }));
  t.after(() => client.close());
  const result = await client.callTool({ name: "check_changes", arguments: { changes: [{ title: "A report", commits: [ids[0]] }], rest: "Nothing special" } });
  assert.equal(result.isError, true);
  assert.match((result.content as { text: string }[])[0].text, /7 of 8 commits[^]*New report 7/);
});

/** Stands in for Claude Code. */
const CLAUDE = `#!/usr/bin/env node
let said = "";
process.stdin.on("data", (d) => (said += d)).on("end", () => {
  const data = JSON.parse(said.slice(said.lastIndexOf("\\nDATA\\n") + 6, said.lastIndexOf("\\nEND DATA")));
  const answers = data.items.map((i) => (data.candidates
    ? { item: i.id, verdict: "one", about: data.candidates.at(-1).id, text: "Carry on", why: "It decides the rest.", depends: "", next: "Look at it.", means: "Other work waits.", second: null, secondWhy: "", evidence: [] }
    : { item: i.id, verdict: "stands", why: "It may be early.", change: "More customers.", weak: [] }));
  console.log(JSON.stringify({ structured_output: { answers } }));
});
`;

test("what the person answers on the page reaches the chat with the new advice when the agent reads again", async (t) => {
  const dir = project();
  const store = new Store(dir);
  store.saveDraft(draft());
  store.saveContext({ payer: "unknown", areas: [{ about: "traction", facts: [{ text: "Some of them pay", how: { kind: "inferred", because: "The README says so.", from: "README.md" } }] }, { about: "stage", facts: [], question: "How far are you?" }], sources: [] });
  store.saveChanges([{ title: "Reminders by text message", commits: [], date: today() }]);
  await check(store, fakeRunner(() => ({ verdict: "fits", who: "Freelancers" })));
  const { ask } = view(store);
  const bin = join(project(), "claude.cjs");
  writeFileSync(bin, CLAUDE);
  chmodSync(bin, 0o755);
  const client = new Client({ name: "test", version: "0" });
  const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [cli, "mcp"], cwd: dir, env: { PATH: process.env.PATH!, TROPIS_CLAUDE: bin, TROPIS_NO_OPEN: "1" } }));
  t.after(() => client.close());
  const call = async (name: string) => ((await client.callTool({ name, arguments: {} })).content as { text: string }[])[0].text;
  // A check brings the review up to date first.
  await call("check_changes");
  const before = JSON.parse(await call("read_strategy")).lastReview;
  assert.equal(before.ask.id, ask!.id);
  const url = await call("open_page");
  const token = /name="token" content="(\w+)"/.exec(await (await fetch(url)).text())![1];
  assert.equal((await fetch(`${url}api/ask`, { method: "POST", headers: { "x-tropis-token": token }, body: JSON.stringify({ id: ask!.id, answer: "People who work alone" }) })).status, 200);
  assert.match(JSON.parse(await call("read_strategy")).lastReview.changed, /call check_changes with only the folder/);
  assert.equal(JSON.parse(await call("check_changes")).advice.text, "Carry on");
  const now = JSON.parse(await call("read_strategy"));
  assert.equal(now.lastReview.advice.text, "Carry on");
  assert.notEqual(now.lastReview.ask?.id, ask!.id);
  assert.match(JSON.stringify(now.business), /People who work alone/);
});

test("an answer that changes the advice brings the new advice back with it", async (t) => {
  const dir = project();
  const store = new Store(dir);
  store.saveDraft(draft());
  store.saveContext({ payer: "unknown", areas: [{ about: "traction", facts: [{ text: "Some of them pay", how: { kind: "inferred", because: "The README says so.", from: "README.md" } }] }, { about: "stage", facts: [], question: "How far are you?" }], sources: [] });
  store.saveChanges([{ title: "Reminders by text message", commits: [], date: today() }]);
  await check(store, fakeRunner(() => ({ verdict: "fits", who: "Freelancers" })));
  const { ask } = view(store);
  const bin = join(project(), "claude.cjs");
  writeFileSync(bin, CLAUDE);
  chmodSync(bin, 0o755);
  const client = new Client({ name: "test", version: "0" });
  const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [cli, "mcp"], cwd: dir, env: { PATH: process.env.PATH!, TROPIS_CLAUDE: bin, TROPIS_NO_OPEN: "1" } }));
  t.after(() => client.close());
  const result = await client.callTool({ name: "answer_question", arguments: { id: ask!.id, answer: "People who work alone" } });
  const said = (result.content as { text: string }[])[0].text;
  assert.equal(JSON.parse(said).advice?.text, "Carry on", said);
  assert.equal(JSON.parse(said).stillOpen, 0, "a number, or the agent asks them all");
  // Saved as a finding, the answer would leave the advice as it was.
  const { ask: next } = JSON.parse(said);
  assert.equal(next.question, "How far are you?");
  const facts = { payer: "unknown", areas: [{ about: "stage", facts: [{ text: "300 people pay", how: { kind: "stated", date: today(), quote: "300 people pay" } }] }], sources: [{ type: "file", where: "README.md", read: true }] };
  const save = async () => ((await client.callTool({ name: "save_context", arguments: facts })).content as { text: string }[])[0].text;
  const stopped = await save();
  assert.ok(stopped.includes(next.id) && /answer_question/.test(stopped), stopped);
  assert.match(await save(), /^Saved/, "it may be something else they said");
});

test("the agent gets one question and what to say about the work that was left out", async () => {
  const dir = project();
  const ids = Array.from({ length: 8 }, (_, i) => commit(dir, `New report ${i}`, `r${i}.txt`));
  const store = new Store(dir);
  store.saveDraft(draft());
  store.saveContext({ payer: "unknown", areas: [{ about: "customer", facts: [{ text: "Some of them pay", how: { kind: "observed", from: "crm", where: "List", date: today() } }] }], sources: [] });
  store.startReview([{ title: "A report", commits: [ids[0]] }], [], undefined, "Mostly routine fixes");
  await check(store, fakeRunner(() => ({ verdict: "fits", who: "Freelancers" }), undefined, undefined, undefined, () => ({ verdict: "bets", bets: ["Has one paid?", "Has one stayed?"].map((ask, i) => ({ text: `They pay ${i}`, rests: [["c1"], ["c2"]][i], matters: "Now.", limits: "", settle: "", ask, where: [], about: "traction" as const, for: [], against: [], accepted: [] })) })));
  assert.equal(view(store).bets.length, 2);
  const said = result(store, "http://127.0.0.1:1/");
  const text = JSON.stringify(said);
  assert.equal(["Has one paid?", "Has one stayed?"].filter((q) => text.includes(q)).length, 1, "only the question that is asked now");
  assert.doesNotMatch(text, /Mostly routine fixes/, "the agent's own words don't come back as a finding");
  assert.match(said.partial!, /7 are in none of the changes/);
  assert.match(said.say, /"partial" word for word/);
});
