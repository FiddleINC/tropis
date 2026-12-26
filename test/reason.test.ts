import { test } from "node:test";
import assert from "node:assert/strict";
import { answerKey, check, fitKey, INSTRUCTIONS, markKey, prompt, schema, validate, type Job, type RawAnswer } from "../src/judge.ts";
import { hash, Store } from "../src/store.ts";
import { view } from "../src/view.ts";
import { draft, fakeRunner, project } from "./helpers.ts";

type Say = Partial<RawAnswer> & { verdict: RawAnswer["verdict"] };
async function judged(say: (run: number) => Say) {
  const store = new Store(project());
  store.saveDraft(draft());
  store.saveChanges([{ title: "One", commits: [], date: "2099-01-01" }]);
  const runner = fakeRunner(say);
  await check(store, runner);
  return { store, runner, change: view(store).changes[0] };
}

test("every answer says who the change is for", async () => {
  const { change } = await judged(() => ({ verdict: "fits", who: "People who send their first invoice" }));
  assert.equal(change.who, "People who send their first invoice");
});

test("nobody is named when most of the agreeing checks couldn't tell who it is for", async () => {
  const one = await judged((run) => ({ verdict: "fits", who: run === 1 ? "Accountants" : "" }));
  assert.equal(one.change.who, "");
  const two = await judged((run) => ({ verdict: "fits", who: run === 1 ? "" : "Accountants" }));
  assert.equal(two.change.who, "Accountants");
});

test("a check that disagrees has no say in who the change is for", async () => {
  const { change } = await judged((run) => (run === 3 ? { verdict: "upkeep", who: "Banks" } : { verdict: "fits", who: "" }));
  assert.deepEqual([change.verdict, change.who], ["fits", ""]);
});

test("no verdict counts without a reason", () => {
  const job: Job = { task: "fit", run: 1, company: "x", context: "", lines: [{ id: "c1", kind: "choice", text: "Be fast" }, { id: "w1", kind: "wont", text: "Hardware" }], items: [{ id: "i", title: "T", facts: "" }] };
  const say = (raw: Say) => validate(job, { item: "i", why: " ", ...raw }).verdict;
  assert.equal(say({ verdict: "fits", line: "c1", quote: "Be fast" }), "cant_tell");
  assert.equal(say({ verdict: "doesnt_fit", line: "w1", quote: "Hardware" }), "cant_tell");
  assert.equal(say({ verdict: "fits", line: "c1", quote: "Be fast", why: "Pages open sooner." }), "fits");
});

test("can't tell says why: thin facts, disagreement, or an answer without a line", async () => {
  const thin = await judged(() => ({ verdict: "cant_tell", why: "The commit only says wip." }));
  assert.equal(thin.change.why, "The commit only says wip.");
  const split = await judged((run) => ({ verdict: (["fits", "upkeep", "doesnt_fit"] as const)[run - 1] }));
  assert.match(split.change.why, /different answers/);
  const loose = await judged(() => ({ verdict: "fits", quote: "Words the strategy never said" }));
  assert.match(loose.change.why, /line of your strategy/);
});

test("the strategy line comes with its source, and each check can be read on its own", async () => {
  const { change } = await judged((run) => (run === 3 ? { verdict: "upkeep", why: "It only repairs." } : { verdict: "doesnt_fit", who: "Designers" }));
  assert.deepEqual([change.line, change.lineFrom], ["Design tools", "From README.md"]);
  assert.deepEqual(change.runs.map((r) => [r.verdict, r.who]), [["doesnt_fit", "Designers"], ["doesnt_fit", "Designers"], ["upkeep", ""]]);
  assert.equal(change.runs[2].why, "It only repairs.");
});

test("the judge is told to leave the person open rather than guess", async () => {
  const { runner } = await judged(() => ({ verdict: "fits" }));
  const job = runner.jobs.find((j) => j.task === "fit")!;
  assert.match(prompt(job), /"who"[^\n]*Never guess/);
  assert.ok(schema(job).properties.answers.items.required.includes("who"));
});

test("answers saved by older rules are asked again, and what the owner said about them is kept", async () => {
  const { store } = await judged(() => ({ verdict: "fits" }));
  const change = store.changes()[0];
  const older = hash([INSTRUCTIONS.fit, fitKey(change, store.current()!)]);
  assert.notEqual(answerKey(change, store.current()!), older);
  store.judgeAnswer(view(store).changes[0].key, "right", "fits");
  assert.equal(markKey(change, store.current()!), view(store).changes[0].key);
  assert.equal(view(store).changes[0].mark, "right");
});
