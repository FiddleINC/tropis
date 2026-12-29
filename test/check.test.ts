import { test } from "node:test";
import assert from "node:assert/strict";
import { check, schema } from "../src/judge.ts";
import { Store } from "../src/store.ts";
import { view } from "../src/view.ts";
import { commit, draft, fakeRunner, project } from "./helpers.ts";

function setup(titles = ["Prefill the first invoice", "Add a logo maker"]) {
  const dir = project();
  const store = new Store(dir);
  store.saveDraft(draft());
  store.saveChanges(titles.map((title) => ({ title, commits: [] })));
  return { dir, store };
}

test("each change is judged in three runs with the lines in different orders", async () => {
  const { store } = setup();
  const runner = fakeRunner(() => ({ verdict: "fits" }));
  await check(store, runner);
  const jobs = runner.jobs.filter((j) => j.task === "fit");
  assert.equal(jobs.length, 3);
  assert.equal(new Set(jobs.map((j) => j.lines.map((l) => l.id).join())).size, 3);
});

test("code sets confidence, and confirming raises it without judging again", async () => {
  const { store } = setup();
  const runner = fakeRunner(() => ({ verdict: "fits" }));
  await check(store, runner);
  assert.equal(view(store).changes[0].confidence, "medium");
  const calls = runner.jobs.length;
  store.confirm();
  await check(store, runner);
  assert.equal(runner.jobs.length, calls);
  assert.equal(view(store).changes[0].confidence, "high");
});

test("an answer that misquotes its line does not count", async () => {
  const { store } = setup(["One"]);
  await check(store, fakeRunner((run) => (run === 1 ? { verdict: "fits" } : { verdict: "fits", quote: "Words the strategy never said" })));
  assert.equal(view(store).changes[0].verdict, "cant_tell");
});

test("without a won't do list nothing is called fitting and the page asks for one", async () => {
  const dir = project();
  const store = new Store(dir);
  store.saveDraft({ ...draft(), wontDo: [] });
  store.saveChanges([{ title: "Anything", commits: [] }]);
  const runner = fakeRunner(() => ({ verdict: "fits" }));
  await check(store, runner);
  assert.equal(view(store).changes[0].verdict, "cant_tell");
  assert.equal(view(store).needsWontDo, true);
});

test("facts from Git go to the judge, and a commit that does not exist is refused", async () => {
  const { dir, store } = setup([]);
  const sha = commit(dir, "Prefill client name from last invoice", "prefill.ts");
  assert.throws(() => store.saveChanges([{ title: "x", commits: ["deadbeef"] }]), /no commit deadbeef/);
  store.saveChanges([{ title: "Faster invoices", commits: [sha] }]);
  const runner = fakeRunner(() => ({ verdict: "fits" }));
  await check(store, runner);
  assert.match(runner.jobs[0].items[0].facts, /Prefill client name from last invoice[\s\S]*prefill\.ts/);
});

test("a failed run leaves the change unchecked, and the next check finishes it", async () => {
  const { store } = setup(["One"]);
  const good = fakeRunner(() => ({ verdict: "fits" }));
  let failed = false;
  await assert.rejects(check(store, async (job) => {
    if (job.run === 2 && !failed) { failed = true; throw new Error("not signed in"); }
    return good(job);
  }), /not signed in/);
  assert.equal(view(store).changes[0].verdict, null);
  await check(store, good);
  assert.equal(view(store).changes[0].verdict, "fits");
});

test("the founder's answer wins, both are kept, and the score shows after 30", async () => {
  const { store } = setup(Array.from({ length: 30 }, (_, i) => `Change ${i}`));
  await check(store, fakeRunner(() => ({ verdict: "fits" })));
  const ids = view(store).changes.map((c) => c.id);
  const keys = view(store).changes.map((c) => c.key);
  keys.slice(0, 29).forEach((key) => store.judgeAnswer(key, "right", "fits"));
  assert.equal(view(store).score, null);
  store.judgeAnswer(keys[29], "doesnt_fit", "fits");
  const after = view(store);
  assert.deepEqual(after.score, { agreed: 29, of: 30 });
  const changed = after.changes.find((c) => c.id === ids[29])!;
  assert.deepEqual([changed.verdict, changed.toolVerdict], ["doesnt_fit", "fits"]);
  store.judgeAnswer(keys[29], null);
  assert.equal(view(store).changes.find((c) => c.id === ids[29])!.verdict, "fits");
});

test("fitting the mission alone is not enough, a choice must be quoted", async () => {
  const { store } = setup(["One"]);
  await check(store, fakeRunner(() => ({ verdict: "fits", line: "m", quote: draft().mission.text })));
  assert.equal(view(store).changes[0].verdict, "cant_tell");
});

test("a new answer does not inherit what the founder said about the old one", async () => {
  const { store } = setup(["One"]);
  await check(store, fakeRunner(() => ({ verdict: "fits" })));
  store.judgeAnswer(view(store).changes[0].key, "right", "fits");
  store.editLine("c1", "Sell only to large firms", { fromToday: false });
  await check(store, fakeRunner(() => ({ verdict: "doesnt_fit" })));
  const change = view(store).changes[0];
  assert.deepEqual([change.verdict, change.mark], ["doesnt_fit", null]);
});

test("work judged by an earlier direction is not counted for the new one", async () => {
  const { store } = setup([]);
  store.saveChanges([{ title: "Old work", commits: [], date: "2000-01-01" }]);
  store.confirm();
  await check(store, fakeRunner(() => ({ verdict: "fits" })));
  assert.equal(view(store).strategy!.choices[0].count, 1);
  store.editLine("c1", "Only enterprise sales now", { fromToday: true, today: "2099-01-01" });
  assert.equal(view(store).strategy!.choices[0].count, 0);
  assert.equal(view(store).earlier, 1);
});

test("work the owner says fits still appears in the breakdown", async () => {
  const { store } = setup(["One"]);
  await check(store, fakeRunner(() => ({ verdict: "doesnt_fit" })));
  store.judgeAnswer(view(store).changes[0].key, "fits", "doesnt_fit");
  assert.deepEqual([view(store).yours, view(store).earlier], [1, 0]);
});

test("changes that differ only in their notes or titles are judged separately", async () => {
  const { dir, store } = setup([]);
  const sha = commit(dir, "Two things at once", "a.ts");
  const twin = { title: "Price change", commits: [], date: "2026-01-01" };
  store.saveChanges([{ ...twin, note: "Raised" }, { ...twin, note: "Lowered" }, { title: "First half", commits: [sha] }, { title: "Second half", commits: [sha] }, { title: "Second half", commits: [sha] }]);
  await check(store, fakeRunner(() => ({ verdict: "fits" })));
  const changes = view(store).changes;
  assert.equal(changes.length, 4);
  assert.deepEqual(changes.map((c) => c.verdict), ["fits", "fits", "fits", "fits"]);
});

test("when two changes share a commit, the judge is told which part each one is", async () => {
  const { dir, store } = setup([]);
  const sha = commit(dir, "Add reminders and a logo maker", "b.ts");
  store.saveChanges([{ title: "Reminders", commits: [sha] }, { title: "Logo maker", commits: [sha] }]);
  const runner = fakeRunner(() => ({ verdict: "fits" }));
  await check(store, runner);
  const items = runner.jobs.find((j) => j.task === "fit")!.items;
  for (const item of items) assert.match(item.facts, new RegExp(`holds other work too. Judge only: ${item.title}`));
});

test("an answer labelled with the change's title still counts", async () => {
  const { store } = setup(["One", "Two"]);
  const good = fakeRunner(() => ({ verdict: "fits" }));
  await check(store, async (job) => (await good(job)).map((a) => ({ ...a, item: job.items.find((i) => i.id === a.item)!.title })));
  assert.deepEqual(view(store).changes.map((c) => c.verdict), ["fits", "fits"]);
});

test("a skipped answer is asked for again", async () => {
  const { store } = setup(["One", "Two"]);
  const good = fakeRunner(() => ({ verdict: "fits" }));
  const skipped = new Set<string>();
  await check(store, async (job) => {
    const answers = await good(job);
    const first = `${job.task}${job.run}`;
    if (skipped.has(first)) return answers;
    skipped.add(first);
    return answers.slice(1);
  });
  assert.deepEqual(view(store).changes.map((c) => c.verdict), ["fits", "fits"]);
});

test("answers that never arrive are an error, not a finished check", async () => {
  const { store } = setup(["One"]);
  await assert.rejects(check(store, async () => []), /left .* unanswered/);
});

test("the schema only accepts the ids that were asked about", () => {
  const job = { task: "fit" as const, run: 1, company: "x", context: "", lines: [], items: [{ id: "i1", title: "t", facts: "" }] };
  assert.deepEqual(schema(job).properties.answers.items.properties.item, { enum: ["i1"] });
});

test("correcting one of two look-alike changes leaves the other alone", async () => {
  const { store } = setup([]);
  store.saveChanges([{ title: "Weekly calls", commits: [], date: "2026-01-01" }, { title: "Weekly calls", commits: [], date: "2026-01-08" }]);
  await check(store, fakeRunner(() => ({ verdict: "fits" })));
  store.judgeAnswer(view(store).changes[0].key, "doesnt_fit", "fits");
  assert.deepEqual(view(store).changes.map((c) => c.verdict).sort(), ["doesnt_fit", "fits"]);
});

test("editing the main challenge asks again how each choice serves the mission", async () => {
  const { store } = setup([]);
  await check(store, fakeRunner(() => ({ verdict: "serves" })));
  store.editLine("h", "Invoices go unpaid for months.", { fromToday: false });
  const again = fakeRunner(() => ({ verdict: "does_not" }));
  await check(store, again);
  assert.equal(again.jobs.filter((j) => j.task === "mission").length, 3);
  assert.equal(view(store).strategy!.choices[0].offMission, true);
});
