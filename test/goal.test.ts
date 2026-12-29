import { test } from "node:test";
import assert from "node:assert/strict";
import { check, validate, type Job, type RawAnswer } from "../src/judge.ts";
import { servePage } from "../src/page/server.ts";
import { Store } from "../src/store.ts";
import type { Draft, NewContext } from "../src/types.ts";
import { view } from "../src/view.ts";
import { draft, fakeRunner, project } from "./helpers.ts";

const GOAL = "Nobody in Europe who works alone waits more than a week to be paid.";
const context: NewContext = { payer: "unknown", areas: [{ about: "customer", facts: [{ text: "7 of 10 customers work alone", how: { kind: "observed", from: "payments", where: "Report", date: "2098-12-20" } }] }], sources: [{ type: "payments", where: "Report", read: true }] };
type Goals = NonNullable<RawAnswer["goals"]>;
const say = (goals: Goals) => (_job: Job) => ({ verdict: "goals" as const, goals });
const judge = (goal: (job: Job) => Partial<RawAnswer> & { verdict: RawAnswer["verdict"] } = say([{ text: GOAL, evidence: ["m"] }])) => fakeRunner(() => ({ verdict: "fits" }), undefined, undefined, undefined, undefined, undefined, undefined, undefined, goal);

async function setup(from: Draft = draft(), runner = judge()) {
  const store = new Store(project());
  store.saveDraft(from);
  store.saveContext(context, "2098-12-21");
  store.saveChanges([{ title: "Reminders by text message", commits: [], date: "2099-01-01" }]);
  await check(store, runner);
  return { store, runner, asked: () => runner.jobs.filter((j) => j.task === "goal") };
}

test("without a big goal Tropis drafts one and says what it is drawn from", async () => {
  const { store } = await setup();
  assert.deepEqual(view(store).strategy!.goalDrafts, [{ text: GOAL, evidence: [{ text: draft().mission.text, from: "Your strategy, from README.md" }] }]);
});

test("a drafted goal is not the founder's until they take it", async () => {
  const { store } = await setup();
  assert.equal(store.current()!.goal, null);
  assert.equal(view(store).strategy!.goal, null);
  store.confirm();
  assert.equal(store.current()!.goal, null);
});

test("a big goal that is written down gets no drafts, and nobody is asked for one", async () => {
  const { store, asked } = await setup({ ...draft(), goal: { text: "By 2045 nobody waits a month to be paid", source: { kind: "answered", quote: "By 2045 nobody waits a month to be paid" } } });
  assert.equal(asked().length, 0);
  assert.deepEqual(view(store).strategy!.goalDrafts, []);
});

test("past work is no ground for a goal, and with nothing but guesses none is drafted", async () => {
  const { asked } = await setup();
  assert.deepEqual([...new Set(asked()[0].evidence!.map((e) => e.what))], ["strategy", "business"]);
  const guess = { kind: "guessed" as const, note: "Most commits are about this." };
  const store = new Store(project());
  store.saveDraft({ ...draft(), mission: { text: "Help people", source: guess }, choices: [], wontDo: [] });
  store.saveChanges([{ title: "One", commits: [] }]);
  const runner = judge();
  await check(store, runner);
  assert.equal(runner.jobs.some((j) => j.task === "goal"), false);
});

test("the same facts are asked about once", async () => {
  const { store, runner, asked } = await setup();
  await check(store, runner);
  assert.equal(asked().length, 1);
});

test("a goal with an invented number, without a ground of its own, or that repeats a line is dropped", () => {
  const job: Job = { task: "goal", run: 1, company: "Ledgerly", context: "", lines: [], items: [{ id: "goal", title: "", facts: "" }], evidence: [
    { id: "m", what: "strategy", text: "So people get paid without fear.", known: "chosen" },
    { id: "c1", what: "strategy", text: "Reminders", known: "guess" },
    { id: "customer.f1", what: "business", text: "7 of 10 customers work alone", known: "seen" },
  ] };
  const kept = (goals: Goals) => validate(job, { item: "goal", verdict: "goals", goals }).goals?.map((g) => g.text) ?? [];
  assert.deepEqual(kept([{ text: "A million people are paid on time", evidence: ["m"] }, { text: "3000 cities pay on time", evidence: ["m"] }]), ["A million people are paid on time"]);
  assert.deepEqual(kept([{ text: "By 1 January 2045 nobody waits to be paid", evidence: ["m"] }]), []);
  assert.deepEqual(kept([{ text: "Everyone gets reminders", evidence: ["c1"] }, { text: "Everyone is happy", evidence: ["made-up"] }]), []);
  assert.deepEqual(kept([{ text: "So people get paid without fear", evidence: ["m"] }]), []);
  assert.deepEqual(kept(["One", "Two", "Three", "Four", "Two"].map((text) => ({ text, evidence: ["m"] }))), ["One", "Two", "Three"]);
});

test("a draft goes away when what it was drawn from turns out to be a guess", async () => {
  const { store } = await setup(draft(), judge(say([{ text: GOAL, evidence: ["customer.f1"] }, { text: "Nobody who works alone chases a client", evidence: ["m"] }])));
  assert.equal(view(store).strategy!.goalDrafts.length, 2);
  store.saveContext({ ...context, areas: [{ about: "customer", facts: [{ text: "7 of 10 customers work alone", how: { kind: "inferred", because: "It looks so.", from: "the texts in the code" } }] }] }, "2098-12-22");
  assert.deepEqual(view(store).strategy!.goalDrafts.map((g) => g.text), ["Nobody who works alone chases a client"]);
});

test("the founder takes a draft on the page, and can undo it", async (t) => {
  const { store, runner } = await setup();
  store.confirm();
  const page = await servePage(store, runner);
  t.after(() => page.close());
  const token = /name="token" content="([a-f0-9]+)"/.exec(await (await fetch(page.url)).text())![1];
  const post = (path: string, body: object) => fetch(`${page.url}api/${path}`, { method: "POST", headers: { "x-tropis-token": token }, body: JSON.stringify(body) });
  await page.check();
  assert.equal((await post("goal", { text: "One that nobody drafted" })).status, 409);
  assert.equal(store.current()!.goal, null);
  assert.equal((await post("goal", { text: GOAL })).status, 200);
  await page.idle();
  const { goal, goalDrafts, visionHistory } = view(store).strategy!;
  assert.deepEqual([goal!.text, goal!.from, goalDrafts], [GOAL, "Suggested by Tropis, chosen by you", []]);
  assert.equal(visionHistory[0].reason, "Big goal written down");
  await post("undo", {});
  await page.idle();
  assert.equal(store.current()!.goal, null);
  assert.equal(view(store).strategy!.goalDrafts.length, 1);
});

test("taking a draft goal leaves the other suggestions on the page", async () => {
  const words = (_run: number, text: string) => (text === draft().mission.text ? { verdict: "breaks" as const, why: "It says how.", better: "So people are paid." } : { verdict: "meets" as const });
  const { store } = await setup(draft(), fakeRunner(() => ({ verdict: "fits" }), words, undefined, undefined, undefined, undefined, undefined, undefined, say([{ text: GOAL, evidence: ["m"] }])));
  assert.equal(view(store).strategy!.mission.weak!.better, "So people are paid.");
  store.useBetter("g", GOAL);
  assert.equal(view(store).strategy!.mission.weak!.better, "So people are paid.");
});
