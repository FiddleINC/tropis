import { test } from "node:test";
import assert from "node:assert/strict";
import { check, prompt, validate, type Job } from "../src/judge.ts";
import { servePage } from "../src/page/server.ts";
import { hash, Store } from "../src/store.ts";
import { fitKey, takeUp } from "../src/judge.ts";
import { view } from "../src/view.ts";
import { draft, fakeRunner, project } from "./helpers.ts";

const CHOICE = "Help people see what they earn";
const ask = (job: Job) => ({ verdict: "ask" as const, why: "You built an income dashboard. Is that a direction you mean to take?", against: "It takes time from invoices.", better: CHOICE, changes: job.work!.filter((w) => w.title !== "Dark mode").map((w) => w.id) });
const uncovered = () => fakeRunner((_run, title) => ({ verdict: title === "Prefill" ? "fits" : "uncovered" }), undefined, ask);

async function setup(titles = ["Income dashboard", "Dark mode", "Prefill"], runner = uncovered()) {
  const store = new Store(project());
  store.saveDraft(draft());
  store.saveChanges(titles.map((title) => ({ title, commits: [], date: "2099-01-01" })));
  await check(store, runner);
  const change = (title: string) => view(store).changes.find((c) => c.title === title)!;
  return { store, runner, change };
}

test("new work a draft doesn't mention is never called wrong", async () => {
  const { change } = await setup();
  const c = change("Income dashboard");
  assert.deepEqual([c.verdict, c.confidence, c.uncovered, c.agree], ["cant_tell", "none", true, 3]);
  assert.ok(c.why);
});

test("once the owner confirms the strategy, the same work is outside it, without judging again", async () => {
  const { store, runner, change } = await setup();
  const calls = runner.jobs.length;
  store.confirm();
  await check(store, runner);
  assert.equal(runner.jobs.length, calls);
  assert.deepEqual([change("Income dashboard").verdict, change("Income dashboard").confidence], ["doesnt_fit", "high"]);
});

test("work it doesn't mention leads to one question, about the changes the judge names", async () => {
  const { store, runner } = await setup();
  assert.equal(runner.jobs.filter((j) => j.task === "gap").length, 1);
  const q = view(store).question!;
  assert.deepEqual([q.choice, q.full, q.changes.map((c) => c.title)], [CHOICE, false, ["Income dashboard"]]);
});

test("no question when everything has a place, or when the judge finds nothing worth asking", async () => {
  const fits = await setup(["Prefill"]);
  assert.equal(fits.runner.jobs.some((j) => j.task === "gap"), false);
  const loose = await setup(["Dark mode"], fakeRunner(() => ({ verdict: "uncovered" })));
  assert.equal(view(loose.store).question, null);
});

test("a question without a choice to add, or about changes nobody asked about, is dropped", () => {
  const job: Job = { task: "gap", run: 1, company: "x", context: "", lines: [], items: [{ id: "gap", title: "", facts: "" }], work: [{ id: "a", title: "A", facts: "" }] };
  const raw = { item: "gap", verdict: "ask" as const, why: "Is it?", better: "Do it", changes: ["a"] };
  assert.equal(validate(job, raw).verdict, "ask");
  for (const bad of [{ better: "" }, { why: "" }, { changes: ["b"] }, { changes: [] }]) assert.equal(validate(job, { ...raw, ...bad }).verdict, "nothing");
});

test("upkeep and not mentioned need a reason, and doesn't fit needs a won't do line", () => {
  const job: Job = { task: "fit", run: 1, company: "x", context: "", lines: [{ id: "c1", kind: "choice", text: "Be fast" }, { id: "w1", kind: "wont", text: "Hardware" }], items: [{ id: "i", title: "T", facts: "" }] };
  const say = (raw: object) => validate(job, { item: "i", verdict: "cant_tell", ...raw }).verdict;
  assert.equal(say({ verdict: "upkeep", why: " " }), "cant_tell");
  assert.equal(say({ verdict: "uncovered" }), "cant_tell");
  assert.equal(say({ verdict: "upkeep", why: "Keeps sign-in working." }), "upkeep");
  assert.equal(say({ verdict: "doesnt_fit", line: "c1", quote: "Be fast", why: "It is slow." }), "cant_tell");
  assert.equal(say({ verdict: "doesnt_fit", line: "w1", quote: "Hardware", why: "It sells a device." }), "doesnt_fit");
});

test("yes adds the choice and judges the work by it, and can be undone", async (t) => {
  const { store } = await setup();
  const page = await servePage(store, fakeRunner((_run, title) => ({ verdict: title === "Dark mode" ? "uncovered" : "fits" })));
  t.after(() => page.close());
  const token = /name="token" content="([a-f0-9]+)"/.exec(await (await fetch(page.url)).text())![1];
  const post = (path: string, body: object) => fetch(page.url + path, { method: "POST", headers: { "x-tropis-token": token }, body: JSON.stringify(body) });
  assert.equal((await post("api/choose", { choice: "Something else" })).status, 409);
  assert.equal((await post("api/choose", { choice: CHOICE })).status, 200);
  await page.idle();
  assert.equal(store.current()!.choices.at(-1)!.text, CHOICE);
  assert.equal(view(store).changes.find((c) => c.title === "Income dashboard")!.verdict, "fits");
  await post("api/undo", {});
  assert.equal(store.current()!.choices.length, 3);
  assert.equal(view(store).question!.choice, CHOICE);
});

test("no marks the work as a detour and the question goes away", async () => {
  const { store, change } = await setup();
  for (const c of view(store).question!.changes) store.judgeAnswer(c.key, "doesnt_fit", "cant_tell");
  assert.equal(view(store).question, null);
  assert.equal(change("Income dashboard").verdict, "doesnt_fit");
});

test("a sixth choice is refused, and the question says so", async () => {
  const { store } = await setup();
  store.editLine("c+", "Four", { fromToday: false });
  store.editLine("c+", "Five", { fromToday: false });
  await check(store, uncovered());
  assert.equal(view(store).question!.full, true);
  assert.throws(() => store.editLine("c+", "Six", { fromToday: false }), /at most five/);
});

test("what the owner said survives a tool that changed its mind", async () => {
  const { store, change } = await setup();
  const key = change("Income dashboard").key;
  assert.equal(key, hash([change("Income dashboard").id, fitKey(store.changes().find((c) => c.title === "Income dashboard")!, store.current()!)]));
  store.judgeAnswer(key, "right", "doesnt_fit");
  assert.equal(change("Income dashboard").verdict, "doesnt_fit");
  // Agreeing that nobody can tell is not a verdict to hold on to.
  store.judgeAnswer(key, "right", "cant_tell");
  store.confirm();
  assert.deepEqual([change("Income dashboard").verdict, change("Income dashboard").mark], ["doesnt_fit", null]);
});

test("the judge sees the work a question can be about, as data", async () => {
  const { runner } = await setup();
  const text = prompt(runner.jobs.find((j) => j.task === "gap")!);
  assert.ok(text.indexOf("Income dashboard") > text.indexOf("\nDATA\n"));
});

/** Every direction gets its own question, in the order the changes come. */
const oneByOne = (job: Job) => {
  const left = job.work![0];
  return { verdict: "ask" as const, why: `You built ${left.title}. Is that meant?`, against: "It takes time from invoices.", better: `Do ${left.title}`, changes: [left.id] };
};

test("after a no, the next direction gets its question, and undo brings the first one back", async (t) => {
  const { store } = await setup(["Income dashboard", "Team chat"], fakeRunner(() => ({ verdict: "uncovered" }), undefined, oneByOne));
  const runner = fakeRunner(() => ({ verdict: "uncovered" }), undefined, oneByOne);
  const page = await servePage(store, runner);
  t.after(() => page.close());
  const token = /name="token" content="([a-f0-9]+)"/.exec(await (await fetch(page.url)).text())![1];
  const answer = async (keys: string[], mark: string | null) => {
    assert.equal((await fetch(page.url + "api/answer", { method: "POST", headers: { "x-tropis-token": token }, body: JSON.stringify({ keys, mark }) })).status, 200);
    await page.idle();
  };
  const first = view(store).question!;
  await answer(first.changes.map((c) => c.key), "doesnt_fit");
  const second = view(store).question!;
  assert.notEqual(second.changes[0].title, first.changes[0].title);
  // The first detour also changes what an open choice can rest on.
  assert.deepEqual(runner.jobs.map((j) => j.task), ["gap", "choice"]);
  await answer(first.changes.map((c) => c.key), null);
  assert.equal(view(store).question!.text, first.text);
  await answer(first.changes.map((c) => c.key), "doesnt_fit");
  await answer(second.changes.map((c) => c.key), "doesnt_fit");
  assert.equal(view(store).question, null);
  // Both questions were kept, and nothing is left to ask about.
  assert.equal(runner.jobs.length, 2);
});

test("a remark about other work leaves the open question alone", async () => {
  const { store, change } = await setup();
  store.judgeAnswer(change("Dark mode").key, "upkeep", "cant_tell");
  assert.equal(view(store).question!.choice, CHOICE);
});

test("work from before a new version of the strategy keeps its question, and yes settles it", async () => {
  const store = new Store(project());
  store.saveDraft(draft());
  store.saveChanges([{ title: "Income dashboard", commits: [], date: "2026-01-01" }]);
  store.confirm();
  await check(store, uncovered());
  assert.equal(view(store).question!.choice, CHOICE);
  store.editLine("c2", "Get invoices paid in a week", { fromToday: true, today: "2099-01-01" });
  const again = uncovered();
  await check(store, again);
  assert.equal(view(store).question!.choice, CHOICE);
  assert.match(prompt(again.jobs.find((j) => j.task === "gap")!), /"older": true/);
  takeUp(store, CHOICE);
  // The work is judged by the strategy of its time, so the choice has to stand there too.
  assert.deepEqual(store.versions().map((s) => s.choices.at(-1)!.text), [CHOICE, CHOICE, CHOICE]);
  assert.equal(view(store).strategy!.history[0].reason, `“${CHOICE}” added to your choices`);
  await check(store, fakeRunner(() => ({ verdict: "fits" })));
  assert.equal(view(store).question, null);
  store.undo();
  assert.deepEqual(store.versions().map((s) => s.choices.length), [3, 3]);
});
