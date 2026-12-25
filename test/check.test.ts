import { test } from "node:test";
import assert from "node:assert/strict";
import { check } from "../src/judge.ts";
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

test("without a won't do list nothing is judged and the page asks for one", async () => {
  const dir = project();
  const store = new Store(dir);
  store.saveDraft({ ...draft(), wontDo: [] });
  store.saveChanges([{ title: "Anything", commits: [] }]);
  const runner = fakeRunner(() => ({ verdict: "fits" }));
  await check(store, runner);
  assert.equal(runner.jobs.length, 0);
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
  ids.slice(0, 29).forEach((id) => store.judgeAnswer(id, "right"));
  assert.equal(view(store).score, null);
  store.judgeAnswer(ids[29], "doesnt_fit");
  const after = view(store);
  assert.deepEqual(after.score, { agreed: 29, of: 30 });
  const changed = after.changes.find((c) => c.id === ids[29])!;
  assert.deepEqual([changed.verdict, changed.toolVerdict], ["doesnt_fit", "fits"]);
  store.judgeAnswer(ids[29], null);
  assert.equal(view(store).changes.find((c) => c.id === ids[29])!.verdict, "fits");
});

test("fitting the mission alone is not enough, a choice must be quoted", async () => {
  const { store } = setup(["One"]);
  await check(store, fakeRunner(() => ({ verdict: "fits", line: "m", quote: draft().mission.text })));
  assert.equal(view(store).changes[0].verdict, "cant_tell");
});
