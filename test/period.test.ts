import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { check, type Runner } from "../src/judge.ts";
import { LeftOut } from "../src/period.ts";
import { Store } from "../src/store.ts";
import { keep, pastView, view } from "../src/view.ts";
import { draft, fakeRunner, project } from "./helpers.ts";

const TODAY = "2026-12-29";
let n = 0;
/** A project with a history whose dates we choose. */
function repo() {
  const dir = project();
  const git = (date: string, ...args: string[]) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { encoding: "utf8", env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date, TZ: "UTC" } }).trim();
  git("", "init", "-q", "-b", "main");
  const ship = (day: string, message = "Work") => {
    writeFileSync(join(dir, "file.txt"), String(++n));
    git("", "add", "file.txt");
    git(`${day}T09:00:00Z`, "commit", "-q", "-m", message);
    return git("", "rev-parse", "HEAD");
  };
  const tag = (name: string, day: string) => git(`${day}T10:00:00Z`, "tag", "-a", name, "-m", name);
  const store = new Store(dir);
  store.saveDraft(draft());
  store.confirm();
  return { dir, git, ship, tag, store };
}
const fits = fakeRunner(() => ({ verdict: "fits" }));
const review = async (store: Store, on: string, runner: Runner = fits) => { await check(store, runner); keep(store, on); };

test("a big release three months of upkeep ago is part of the first review, and can't be missed", () => {
  const { store, ship, tag } = repo();
  ship("2026-01-05", "Too old");
  const big = ship("2026-10-10", "Pay by card");
  tag("v2.0.0", "2026-10-10");
  const fixes = Array.from({ length: 25 }, (_, i) => ship(`2026-12-${String(i + 1).padStart(2, "0")}`, "Fix"));
  const period = store.period(TODAY);
  assert.deepEqual([period.from, period.to, period.first], ["2026-09-29", TODAY, true]);
  assert.deepEqual(period.releases.map((r) => r.name), ["v2.0.0"]);
  // The last commits alone leave it out, so nothing is judged.
  assert.throws(() => store.startReview([{ title: "Fixes", commits: fixes }], [], TODAY), /v2\.0\.0/);
  assert.deepEqual(store.changes(), []);
  store.startReview([{ title: "Clients can pay by card", commits: [big] }, { title: "Fixes", commits: fixes }], [], TODAY);
  assert.equal(store.changes().length, 2);
});

test("a release with nothing to judge can be left out with a reason, which is shown", async () => {
  const { store, ship, tag } = repo();
  const a = ship("2026-11-01");
  tag("v1.1.0", "2026-11-01");
  ship("2026-11-20", "Bump version");
  tag("v1.2.0", "2026-11-20");
  assert.throws(() => store.startReview([{ title: "A", commits: [a] }], [{ release: "v1.2.0", why: " " }], TODAY), /v1\.2\.0/);
  store.startReview([{ title: "A", commits: [a] }], [{ release: "v1.2.0", why: "Only the version number changed." }], TODAY);
  await review(store, TODAY);
  assert.deepEqual(view(store).scope!.leftOut, [{ release: "v1.2.0", why: "Only the version number changed." }]);
});

test("a young project is reviewed from its first commit", () => {
  const { store, ship } = repo();
  ship("2026-12-10");
  assert.equal(store.period(TODAY).from, "2026-12-10");
});

test("three months back stays inside the month, and that day itself counts", () => {
  const { store, ship } = repo();
  ship("2026-01-01");
  ship("2026-02-27");
  ship("2026-02-28");
  // 31 May has no counterpart in February.
  const period = store.period("2026-05-31");
  assert.equal(period.from, "2026-02-28");
  assert.equal(period.commits.length, 1);
});

test("the next review starts where the last one stopped, also within the same day", async () => {
  const { store, ship } = repo();
  const first = ship("2026-11-24", "Before the review");
  store.startReview([{ title: "First", commits: [first] }], [], "2026-11-24");
  await review(store, "2026-11-24");
  const evening = ship("2026-11-24", "After the review");
  const period = store.period(TODAY);
  assert.deepEqual([period.from, period.first], ["2026-11-24", false]);
  assert.deepEqual(period.commits, [evening]);
  assert.throws(() => store.startReview([{ title: "First again", commits: [first] }], [], TODAY), /First again.*already|before/);
  store.startReview([{ title: "Second", commits: [evening] }], [], TODAY);
  await review(store, TODAY);
  // Checking again on the same day is the same review, not an empty new one.
  assert.deepEqual(store.period(TODAY).commits, [evening]);
});

test("a rewritten history falls back to the date of the last review", async () => {
  const { store, ship, git } = repo();
  ship("2026-10-01");
  const gone = ship("2026-11-24");
  store.startReview([{ title: "First", commits: [gone] }], [], "2026-11-24");
  await review(store, "2026-11-24");
  git("", "reset", "-q", "--hard", "HEAD~1");
  git("", "reflog", "expire", "--expire=now", "--all");
  git("", "gc", "-q", "--prune=now");
  const next = ship("2026-12-05");
  assert.deepEqual(store.period(TODAY).commits, [next]);
});

test("a changelog names releases that have no tag, and a tag and its entry count once", () => {
  const { store, ship, tag, dir } = repo();
  const a = ship("2026-11-02");
  tag("v1.4.0", "2026-11-02");
  writeFileSync(join(dir, "CHANGELOG.md"), "# Changelog\n## Unreleased\n## [1.5.0] - 2026-12-03\n- Card payments\n## [1.4.0] - 2026-11-02\n## 1.0.0 (2025-01-01)\n");
  assert.deepEqual(store.period(TODAY).releases.map((r) => r.name), ["v1.4.0", "1.5.0"]);
  assert.throws(() => store.startReview([{ title: "A", commits: [a] }], [], TODAY), /1\.5\.0/);
  store.startReview([{ title: "A", commits: [a] }, { title: "Card payments", commits: [], date: "2026-12-03", release: "1.5.0" }], [], TODAY);
});

test("patch and trial releases are not asked for", () => {
  const { store, ship, tag } = repo();
  const a = ship("2026-11-01");
  tag("v2.0.0-rc.1", "2026-11-01");
  tag("v2.0.0", "2026-11-02");
  ship("2026-11-05", "Fix");
  tag("v2.0.1", "2026-11-05");
  assert.deepEqual(store.period(TODAY).releases.map((r) => [r.name, r.small]), [["v2.0.0", false], ["v2.0.1", true]]);
  store.startReview([{ title: "A", commits: [a] }], [], TODAY);
});

test("a project with only trial releases isn't asked for them", () => {
  const { store, ship, tag } = repo();
  ship("2026-11-01");
  tag("v1.0.0-beta.1", "2026-11-01");
  const later = ship("2026-11-20");
  assert.deepEqual(store.period(TODAY).releases, []);
  store.startReview([{ title: "Later work", commits: [later] }], [], TODAY);
  assert.equal(store.changes().length, 1);
});

test("a release of older work can't be missed in the first review, and its work can be judged", () => {
  const { store, ship, tag } = repo();
  const before = ship("2026-05-01", "Earlier release");
  tag("v1.0.0", "2026-05-01");
  const old = ship("2026-08-10", "Pay by card");
  tag("v2.0.0", "2026-11-10");
  const recent = ship("2026-12-10", "Fix");
  const period = store.period(TODAY);
  assert.deepEqual(period.releases.map((r) => [r.name, r.small, r.commits]), [["v2.0.0", false, [old]]]);
  assert.throws(() => store.startReview([{ title: "Fix", commits: [recent] }], [], TODAY), /v2\.0\.0/);
  // The release before it is not part of this review.
  assert.throws(() => store.startReview([{ title: "Earlier", commits: [before] }], [], TODAY), /before/);
  store.startReview([{ title: "Clients can pay by card", commits: [old] }, { title: "Fix", commits: [recent] }], [], TODAY);
  assert.deepEqual(store.changes().map((c) => c.release), [null, "v2.0.0"]);
  // Both grouped commits are counted, also the one from before the period.
  assert.deepEqual([store.scope()!.commits, store.scope()!.ungrouped], [2, 0]);
});

test("a release from a branch that was never merged is seen", () => {
  const { store, ship, tag, git } = repo();
  const main = ship("2026-11-01");
  tag("v2.0.0", "2026-11-01");
  git("", "switch", "-q", "-c", "old-version");
  const side = ship("2026-11-10", "Security fix for the old version");
  tag("v1.9.0", "2026-11-10");
  git("", "switch", "-q", "main");
  assert.throws(() => store.startReview([{ title: "Main", commits: [main] }], [], TODAY), /v1\.9\.0/);
  store.startReview([{ title: "Main", commits: [main] }, { title: "Side", commits: [side] }], [], TODAY);
});

test("a plain tag on older work takes the day of its release from the changelog", () => {
  const { store, ship, git, dir } = repo();
  const old = ship("2026-08-10", "Pay by card");
  git("", "tag", "v1.0.0");
  const recent = ship("2026-12-10", "Fix");
  assert.deepEqual(store.period(TODAY).releases, []);
  writeFileSync(join(dir, "CHANGELOG.md"), "## [1.0.0] - 2026-11-10\n");
  assert.deepEqual(store.period(TODAY).releases.map((r) => [r.name, r.date, r.commits]), [["v1.0.0", "2026-11-10", [old]]]);
  assert.throws(() => store.startReview([{ title: "Fix", commits: [recent] }], [], TODAY), /v1\.0\.0/);
});

test("work of a release that is in no change is counted, also when it is older than the period", () => {
  const { store, ship, tag } = repo();
  ship("2026-05-01");
  tag("v1.0.0", "2026-05-01");
  const old = ship("2026-08-10", "Pay by card");
  ship("2026-08-11", "Send reminders");
  tag("v2.0.0", "2026-11-10");
  const recent = ship("2026-12-10", "Fix");
  store.startReview([{ title: "Clients can pay by card", commits: [old] }, { title: "Fix", commits: [recent] }], [], TODAY);
  assert.deepEqual([store.scope()!.commits, store.scope()!.ungrouped], [3, 1]);
});

test("the first release a project marks doesn't bring in its whole past", () => {
  const { store, ship, tag } = repo();
  ship("2025-01-05", "Years of work");
  const recent = ship("2026-11-01");
  tag("v1.0.0", "2026-11-01");
  assert.deepEqual(store.period(TODAY).releases.map((r) => r.commits), [[recent]]);
});

test("work reviewed on a branch isn't asked for again when it gets another release", async () => {
  const { store, ship, tag, git } = repo();
  const main = ship("2026-11-01");
  git("", "switch", "-q", "-c", "old-version");
  const side = ship("2026-11-10", "For the old version");
  tag("v1.8.0", "2026-11-10");
  git("", "switch", "-q", "main");
  store.startReview([{ title: "Main", commits: [main] }, { title: "Side", commits: [side] }], [], "2026-11-20");
  await review(store, "2026-11-20");
  const next = ship("2026-12-01");
  store.startReview([{ title: "Next", commits: [next] }], [], "2026-12-02");
  await review(store, "2026-12-02");
  // Two reviews later it is still known.
  git("2026-12-10T10:00:00Z", "tag", "-a", "v1.9.0", "-m", "v1.9.0", side);
  const last = ship("2026-12-11");
  const period = store.period(TODAY);
  assert.deepEqual(period.releases.map((r) => [r.name, r.small]), [["v1.9.0", true]]);
  assert.deepEqual(period.commits, [last]);
});

test("the review says what it covers, which release each change is in, and what is in none", async () => {
  const { store, ship, tag } = repo();
  const a = ship("2026-11-01");
  tag("v1.1.0", "2026-11-02");
  const b = ship("2026-12-01");
  ship("2026-12-02", "Typo");
  store.startReview([{ title: "A", commits: [a.slice(0, 8)] }, { title: "B", commits: [b] }], [], TODAY);
  await review(store, TODAY);
  const now = view(store);
  assert.deepEqual([now.scope!.commits, now.scope!.ungrouped, now.scope!.releases.map((r) => r.name)], [3, 1, ["v1.1.0"]]);
  assert.deepEqual(now.changes.map((c) => [c.title, c.release]), [["B", null], ["A", "v1.1.0"]]);
  const [kept] = store.reviews().all;
  assert.deepEqual(pastView(kept).scope, now.scope);
  assert.equal(pastView(kept).changes[1].release, "v1.1.0");
});

test("without Git or releases it says so instead of guessing", async () => {
  const store = new Store(project());
  store.saveDraft(draft());
  store.confirm();
  store.startReview([{ title: "A", commits: [], date: "2026-12-01", evidence: { type: "documents", where: "Plan" } }], [], TODAY);
  await review(store, TODAY);
  const { scope, changes } = view(store);
  assert.equal(scope!.history, "none");
  assert.deepEqual(scope!.releases, []);
  assert.equal(changes[0].release, undefined);
  assert.throws(() => store.startReview([{ title: "Long ago", commits: [], date: "2025-12-01", evidence: { type: "documents", where: "Plan" } }], [], TODAY), /Long ago/);
});

test("a cut-off Git history is named", () => {
  const { dir, ship } = repo();
  ship("2026-11-01");
  ship("2026-11-02");
  const copy = project();
  execFileSync("git", ["clone", "-q", "--depth", "1", `file://${dir}`, join(copy, "clone")]);
  assert.equal(new Store(join(copy, "clone")).period(TODAY).history, "cut");
});

test("what a check took is counted, and answers that are reused cost nothing", async () => {
  const { store, ship } = repo();
  const a = ship("2026-11-01");
  store.startReview([{ title: "A", commits: [a] }], [], TODAY);
  const counted: Runner = async (job) => Object.assign(await fits(job), { tokens: 100 });
  await review(store, TODAY, counted);
  const { runs, tokens } = view(store).spent!;
  assert.ok(runs >= 9);
  assert.equal(tokens, runs * 100);
  await check(store, counted);
  assert.equal(view(store).spent!.runs, runs);
});

test("much work left out is listed and asked for before anything is judged", async () => {
  const { store, ship } = repo();
  const first = ship("2026-12-01", "Pay by card");
  for (let i = 1; i <= 6; i++) ship("2026-12-02", `New report ${i}`);
  for (let i = 1; i <= 4; i++) ship("2026-12-03", `fix: typo ${i}`);
  ship("2026-12-04", "fix: a security hole in sign-in");
  const work = [{ title: "Clients can pay by card", commits: [first] }];
  assert.throws(() => store.startReview(work, [], TODAY), (e: Error) => e instanceof LeftOut && /New report 6/.test(e.message) && /security hole/.test(e.message) && !/typo/.test(e.message));
  assert.deepEqual(store.changes(), []);
  store.startReview(work, [], TODAY, "Reports for one customer");
  await review(store, TODAY);
  assert.equal(store.scope()!.ungrouped, 11);
  assert.match(view(store).partial!, /1 of 12 commits.*11.*4 .*fixes or upkeep.*7/);
  assert.equal(pastView(store.reviews().all[0]).partial, view(store).partial);
});

test("much grouped upkeep can't hide that half of the real work was left out", async () => {
  const { store, ship } = repo();
  const upkeep = Array.from({ length: 40 }, (_, i) => ship("2026-12-01", `fix: typo ${i}`));
  const news = Array.from({ length: 12 }, (_, i) => ship("2026-12-02", `New report ${i}`));
  const work = [{ title: "Small repairs", commits: upkeep }, { title: "Reports", commits: news.slice(0, 6) }];
  assert.throws(() => store.startReview(work, [], TODAY), (e: Error) => e instanceof LeftOut && /New report 11/.test(e.message));
  store.startReview(work, [], TODAY, "More reports");
  await review(store, TODAY);
  assert.match(view(store).partial!, /46 of 52 commits/);
});

test("a few small things left out don't hold up a review, and it doesn't call itself partial", async () => {
  const { store, ship } = repo();
  const all = Array.from({ length: 20 }, (_, i) => ship("2026-12-01", `Step ${i}`));
  ship("2026-12-02", "One more");
  store.startReview([{ title: "Clients can pay by card", commits: all }], [], TODAY);
  assert.equal(view(store).partial, null);
});

test("every commit id that doesn't exist is named at once", () => {
  const { store, ship } = repo();
  const real = ship("2026-12-01", "Pay by card");
  assert.throws(() => store.startReview([{ title: "A", commits: [real, "deadbeef"] }, { title: "B", commits: ["cafebabe"] }], [], TODAY), /deadbeef.*cafebabe.*git log/s);
});

test("after a pause the first review covers the last three months of work, and says so", async () => {
  const { store, ship } = repo();
  ship("2026-03-01", "Too old");
  const last = ["2026-07-10", "2026-08-28"].map((day) => ship(day, `Report of ${day}`));
  const period = store.period(TODAY);
  assert.deepEqual([period.from, period.to, period.commits.length], ["2026-05-28", TODAY, 2]);
  store.startReview([{ title: "Reports", commits: last }], [], TODAY);
  await review(store, TODAY);
  assert.equal(view(store).scope!.idle, "2026-08-28");
  // The next one starts where this one stopped, as always.
  assert.equal(store.period("2027-01-20").from, TODAY);
});
