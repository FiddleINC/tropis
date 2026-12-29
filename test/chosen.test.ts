import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { check } from "../src/judge.ts";
import { Store } from "../src/store.ts";
import type { Draft, Line } from "../src/types.ts";
import { answerOf, keep, pastView, summary, view } from "../src/view.ts";
import { draft, fakeRunner, project } from "./helpers.ts";

const guess = (text: string): Omit<Line, "id"> => ({ text, source: { kind: "guessed", note: "Most commits are about this." } });
const said = (text: string): Omit<Line, "id"> => ({ text, source: { kind: "answered", quote: text } });
const guessed = (): Draft => ({ ...draft(), choices: [guess("Make the first invoice effortless"), guess("Get invoices paid faster"), guess("Remove steps")] });
const work = (n: number) => Array.from({ length: n }, (_, i) => ({ title: `Change ${i + 1}`, commits: [], date: "2099-03-01", evidence: { type: "documents" as const, where: "Plan" } }));
const store = (d: Draft, dir = project()) => { const s = new Store(dir); s.saveDraft(d); return s; };
const fits = () => fakeRunner(() => ({ verdict: "fits" }));

test("work that only fits a guess doesn't make a strategy, until the founder confirms it", async () => {
  const s = store(guessed());
  s.startReview(work(3), [], "2099-03-02");
  await check(s, fits());
  const before = view(s);
  assert.deepEqual(before.changes.map((c) => [c.verdict, c.open, c.confidence]), Array(3).fill(["cant_tell", "unchosen", "none"]));
  assert.equal(before.changes[0].line, "Make the first invoice effortless");
  assert.equal(before.thin, true);
  assert.equal(before.strategy!.choices[0].state.kind, "unchosen");
  s.confirm();
  const runner = fits();
  await check(s, runner);
  const after = view(s);
  assert.deepEqual(after.changes.map((c) => c.verdict), ["fits", "fits", "fits"]);
  assert.equal(after.strategy!.choices[0].state.kind, "chosen");
  // The work isn't judged again. Only the open choice is, because a guess has become something chosen.
  assert.deepEqual(runner.jobs.map((j) => j.task), ["choice"]);
});

test("a founder who agreed that nobody could tell isn't taken to agree with the answer that follows", async () => {
  const s = store(guessed());
  s.startReview(work(1), [], "2099-03-02");
  await check(s, fits());
  s.judgeAnswer(view(s).changes[0].key, "right", "cant_tell");
  s.confirm();
  assert.equal(view(s).changes[0].mark, null);
});

test("a strategy can have no choices, no challenge and no number", async () => {
  const s = store({ ...draft(), choices: [], challenge: null, number: null });
  s.startReview(work(2), [], "2099-03-02");
  await check(s, fakeRunner(() => ({ verdict: "uncovered" })));
  const now = view(s);
  assert.equal(now.thin, true);
  assert.equal(now.strategy!.challenge, null);
  assert.deepEqual(now.strategy!.choices, []);
  assert.deepEqual(now.changes.map((c) => c.uncovered), [true, true]);
  keep(s, "2099-03-02");
  assert.equal(pastView(s.reviews().all[0]).strategy.number, null);
  // The founder can fill them in.
  s.editLine("h", "Nobody knows us", { fromToday: false });
  s.editLine("n", "Paid invoices a week", { fromToday: false });
  assert.deepEqual([s.current()!.challenge!.text, s.current()!.number!.text], ["Nobody knows us", "Paid invoices a week"]);
  assert.throws(() => store({ ...draft(), choices: Array(6).fill(said("One more")) }), /five/);
});

test("work the founder says is something else doesn't serve the choice", async () => {
  const s = store({ ...draft(), wontDo: [] });
  s.startReview(work(2), [], "2099-03-02");
  await check(s, fits());
  const why = () => view(s).strategy!.choices[0].state.why;
  assert.match(why(), /2 .*serve it/);
  s.judgeAnswer(view(s).changes[0].key, "upkeep", "cant_tell");
  assert.match(why(), /1 .*serves it/);
  // The agent reads the founder's answer as well.
  assert.deepEqual(view(s).changes.map(answerOf).sort(), ["nothing to check against", "upkeep"]);
});

test("work the checks can't place isn't called new", async () => {
  const s = store({ ...draft(), wontDo: [] });
  s.startReview(work(3), [], "2099-03-02");
  await check(s, fakeRunner((run, title) => (title === "Change 1" ? { verdict: "uncovered" } : title === "Change 2" ? { verdict: "upkeep" } : { verdict: (["upkeep", "uncovered", "cant_tell"] as const)[run % 3] })));
  const kinds = (changes: { title: string; kind: string }[]) => Object.fromEntries(changes.map((c) => [c.title, c.kind]));
  const expected = { "Change 1": "new", "Change 2": "upkeep", "Change 3": "unclear" };
  assert.deepEqual(kinds(view(s).changes), expected);
  keep(s, "2099-03-02");
  assert.deepEqual(kinds(pastView(s.reviews().all[0]).changes), expected);
});

test("without anything turned down there is no verdict, but still what the work was and who it is for", async () => {
  const s = store({ ...draft(), wontDo: [] });
  s.confirm();
  s.startReview([...work(2), { ...work(1)[0], title: "A fix" }], [], "2099-03-02");
  await check(s, fakeRunner((_, title) => (title === "A fix" ? { verdict: "upkeep" } : { verdict: title === "Change 1" ? "fits" : "uncovered", who: "Freelancers" })));
  const now = view(s);
  const by = (title: string) => now.changes.find((c) => c.title === title)!;
  assert.deepEqual([by("Change 1").verdict, by("Change 1").open, by("Change 2").verdict, by("A fix").verdict], ["cant_tell", "thin", "cant_tell", "upkeep"]);
  assert.equal(by("Change 1").who, "Freelancers");
  assert.equal(now.thin, true);
  assert.equal(now.question, null);
});

test("a written choice nobody worked on looks forgotten, and a new one doesn't", async () => {
  const git = (dir: string, date: string, ...args: string[]) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } });
  const dir = project({ "STRATEGY.md": "We make the first invoice effortless.\nWe get invoices paid faster.\n" });
  git(dir, "", "init", "-q");
  git(dir, "", "add", ".");
  git(dir, "2098-01-05T10:00:00Z", "commit", "-q", "-m", "Strategy");
  writeFileSync(join(dir, "STRATEGY.md"), "# Strategy\nWe make the first invoice effortless.\nWe get invoices paid faster.\nWe sell through bookkeepers.\n");
  git(dir, "", "add", ".");
  git(dir, "2099-02-25T10:00:00Z", "commit", "-q", "-m", "Bookkeepers");
  const quote = (text: string): Omit<Line, "id"> => ({ text, source: { kind: "written", file: "STRATEGY.md", quote: text } });
  const s = store({ ...draft(), choices: [quote("We make the first invoice effortless"), quote("We get invoices paid faster"), quote("We sell through bookkeepers")] }, dir);
  s.startReview(work(5), [], "2099-03-02");
  await check(s, fits());
  const states = view(s).strategy!.choices.map((c) => c.state);
  assert.deepEqual(states.map((x) => x.kind), ["chosen", "forgotten", "unknown"]);
  // The dates come from Git, not from the day of the draft.
  assert.match(states[1].why, /5 January 2098.*None of the 5/);
  assert.match(states[2].why, /25 February 2099/);
});

test("too little work says nothing about a choice", async () => {
  const s = store({ ...draft(), choices: [said("A"), said("B"), said("C")] });
  s.startReview(work(1), [], "2099-03-02");
  await check(s, fits());
  assert.deepEqual(view(s).strategy!.choices.map((c) => c.state.kind), ["chosen", "unknown", "unknown"]);
});

test("doing what was turned down shows on that line", async () => {
  const s = store(draft());
  s.startReview(work(2), [], "2099-03-02");
  await check(s, fakeRunner((_, title) => ({ verdict: title === "Change 1" ? "doesnt_fit" : "fits" })));
  const [line] = view(s).strategy!.wontDo;
  assert.equal(line.state.kind, "forgotten");
  assert.match(line.state.why, /1 change did it anyway/);
});

test("work from before a line was written hasn't forgotten it", async () => {
  const s = store({ ...draft(), wontDo: [said("Accounts for large teams")] });
  s.startReview(work(2).map((c) => ({ ...c, date: "2020-03-01" })), [], "2020-03-02");
  await check(s, fakeRunner(() => ({ verdict: "doesnt_fit" })));
  const [line] = view(s).strategy!.wontDo;
  assert.equal(line.state.kind, "unknown");
  assert.match(line.state.why, /2 changes did it, but before that/);
});

test("a written choice without a date isn't called forgotten", async () => {
  // Without Git nothing says how old the document is.
  const dir = project({ "STRATEGY.md": "We make the first invoice effortless.\nWe get invoices paid faster.\n" });
  const quote = (text: string): Omit<Line, "id"> => ({ text, source: { kind: "written", file: "STRATEGY.md", quote: text } });
  const s = store({ ...draft(), choices: [quote("We make the first invoice effortless"), quote("We get invoices paid faster")] }, dir);
  s.startReview(work(5).map((c) => ({ ...c, date: "2020-03-01" })), [], "2020-03-02");
  await check(s, fits());
  const state = view(s).strategy!.choices[1].state;
  assert.equal(state.kind, "unknown");
  assert.match(state.why, /unknown date.*isn’t clear/);
});

test("house rules for contributors are not a strategy", () => {
  const dir = project({ "CONTRIBUTING.md": "## Out of scope\nWe do not accept pull requests without tests.\n" });
  const rule: Draft["wontDo"][number] = { text: "Work without tests", source: { kind: "written", file: "CONTRIBUTING.md", quote: "We do not accept pull requests without tests." } };
  assert.throws(() => store({ ...draft(), wontDo: [rule] }, dir), /contributors/);
  assert.ok(!store(draft(), dir).unread().some((section) => section.includes("CONTRIBUTING")));
});

test("a choice of a few days old can't be forgotten yet, also when the project is as young", async () => {
  const dir = project({ "STRATEGY.md": "We make the first invoice effortless.\nWe get invoices paid faster.\n" });
  const git = (...args: string[]) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { env: { ...process.env, GIT_AUTHOR_DATE: "2099-03-01T10:00:00Z", GIT_COMMITTER_DATE: "2099-03-01T10:00:00Z" } });
  git("init", "-q");
  git("add", ".");
  git("commit", "-q", "-m", "Strategy");
  const quote = (text: string): Omit<Line, "id"> => ({ text, source: { kind: "written", file: "STRATEGY.md", quote: text } });
  const states = async (on: string) => {
    const s = store({ ...draft(), choices: [quote("We make the first invoice effortless"), quote("We get invoices paid faster")] }, dir);
    s.startReview(work(5), [], on);
    await check(s, fits());
    return view(s).strategy!.choices[1].state;
  };
  const young = await states("2099-03-05");
  assert.equal(young.kind, "unknown");
  assert.match(young.why, /too recent/);
  assert.equal((await states("2099-04-20")).kind, "forgotten");
});

test("the numbers are given in one sentence that adds up", async () => {
  const s = store(draft());
  s.startReview(work(4), [], "2099-03-02");
  await check(s, fakeRunner((_, title) => ({ verdict: title === "Change 1" ? "fits" : title === "Change 2" ? "upkeep" : "uncovered" })));
  assert.equal(summary(view(s).changes), "Of 4 changes: 1 serve a choice, 1 keep things working, 2 aren't mentioned in the strategy.");
});
