import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { check } from "../src/judge.ts";
import { servePage } from "../src/page/server.ts";
import { Store, today } from "../src/store.ts";
import { keep, pastView, view } from "../src/view.ts";
import { draft, fakeRunner, project } from "./helpers.ts";

const fits = () => fakeRunner((_run, title) => ({ verdict: title === "Logo maker" ? "doesnt_fit" : "fits" }));
const files = (dir: string) => readdirSync(join(dir, ".tropis/reviews")).sort();
const raw = (dir: string, name: string) => readFileSync(join(dir, ".tropis/reviews", name), "utf8");

async function review(store: Store, titles: string[], on: string) {
  store.saveChanges(titles.map((title, i) => ({ title, commits: [], date: `2026-01-0${i + 1}` })));
  await check(store, fits());
  keep(store, on);
}
async function setup() {
  const dir = project();
  const store = new Store(dir);
  store.saveDraft(draft());
  store.confirm();
  await review(store, ["Prefill", "Logo maker"], "2026-01-10");
  return { dir, store };
}

test("a review keeps its date, period, strategy with sources, findings and confidence", async () => {
  const { dir, store } = await setup();
  assert.deepEqual(files(dir), ["2026-01-10.json"]);
  const saved = JSON.parse(raw(dir, "2026-01-10.json"));
  assert.deepEqual([saved.format, saved.date, saved.period], [1, "2026-01-10", { from: "2026-01-01", to: "2026-01-02" }]);
  assert.deepEqual(saved.strategy, store.current());
  assert.deepEqual(saved.findings.map((f: { title: string; verdict: string; confidence: string }) => [f.title, f.verdict, f.confidence]), [["Logo maker", "doesnt_fit", "high"], ["Prefill", "fits", "high"]]);
});

test("the next review leaves the earlier one as it was, even when the strategy changes", async () => {
  const { dir, store } = await setup();
  const before = raw(dir, "2026-01-10.json");
  store.editLine("c1", "Sell to small firms", { fromToday: false });
  store.editLine("m", "New mission", { fromToday: true, reason: "Why" });
  await review(store, ["Reminders"], "2026-03-10");
  assert.equal(raw(dir, "2026-01-10.json"), before);
  assert.deepEqual(store.reviews().all.map((r) => [r.id, r.strategy.mission.text]), [["2026-01-10", draft().mission.text], ["2026-03-10", "New mission"]]);
  assert.deepEqual(view(store).reviews, [{ id: "2026-01-10", date: "2026-01-10", of: 2, fits: 1, again: false }]);
});

test("two reviews on one day are both kept, in order", async () => {
  const { dir, store } = await setup();
  for (let i = 0; i < 10; i++) {
    await new Promise((done) => setTimeout(done, 2));
    await review(store, ["Prefill", "Logo maker"], "2026-01-10");
  }
  assert.equal(files(dir).length, 11);
  assert.deepEqual(store.reviews().all.map((r) => r.id).slice(-3), ["2026-01-10-9", "2026-01-10-10", "2026-01-10-11"]);
});

test("a correction joins the review on its day, and later becomes a new dated one", async () => {
  const { dir, store } = await setup();
  const logo = () => view(store).changes.find((c) => c.title === "Logo maker")!;
  keep(store, "2026-01-11");
  assert.equal(files(dir).length, 1, "nothing changed, so nothing new is saved");
  store.judgeAnswer(logo().key, "fits", "doesnt_fit");
  keep(store, "2026-01-10");
  assert.deepEqual(store.reviews().all.map((r) => r.findings[0].mark), ["fits"]);
  const before = raw(dir, "2026-01-10.json");
  store.judgeAnswer(logo().key, "upkeep", "doesnt_fit");
  keep(store, "2026-01-12");
  assert.equal(raw(dir, "2026-01-10.json"), before);
  assert.deepEqual(files(dir), ["2026-01-10.json", "2026-01-12.json"]);
});

test("an unfinished check keeps nothing and costs nothing", async () => {
  const { dir, store } = await setup();
  store.saveChanges([{ title: "Not judged yet", commits: [] }]);
  keep(store);
  assert.deepEqual(files(dir), ["2026-01-10.json"]);
  assert.equal(view(store).reviews.length, 1);
});

test("work checked before reviews were kept becomes the first one, with the day of its answers", async (t) => {
  const { dir, store } = await setup();
  rmSync(join(dir, ".tropis/reviews"), { recursive: true });
  rmSync(join(dir, ".tropis/check.json"));
  utimesSync(join(dir, ".tropis/answers.json"), new Date("2025-11-05T12:00:00"), new Date("2025-11-05T12:00:00"));
  const page = await servePage(store, fits());
  t.after(() => page.close());
  assert.deepEqual(store.reviews().all.map((r) => [r.id, r.run, r.findings.length]), [["2025-11-05", "", 2]]);
  await review(store, ["Reminders"], "2026-03-10");
  assert.deepEqual(files(dir), ["2025-11-05.json", "2026-03-10.json"]);
});

test("a damaged or newer file is counted, never replaced, and the rest still opens", async () => {
  const { dir, store } = await setup();
  const folder = join(dir, ".tropis/reviews");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "2026-02-01.json"), "{ half");
  writeFileSync(join(folder, "2026-02-02.json"), JSON.stringify({ format: 2 }));
  writeFileSync(join(folder, "notes.json"), "mine");
  await review(store, ["Reminders"], "2026-02-01");
  assert.equal(raw(dir, "2026-02-01.json"), "{ half");
  assert.deepEqual(store.reviews().all.map((r) => r.id), ["2026-01-10", "2026-02-01-2"]);
  assert.equal(view(store).unreadable, 2);
});

test("a review with fields from a later step still opens, and keeps them", async () => {
  const { dir, store } = await setup();
  const path = join(dir, ".tropis/reviews/2026-01-10.json");
  const later = JSON.stringify({ ...JSON.parse(readFileSync(path, "utf8")), context: { stage: "First customers" } });
  writeFileSync(path, later);
  await review(store, ["Reminders"], "2026-03-10");
  assert.equal(readFileSync(path, "utf8"), later);
  assert.equal(pastView(store.reviews().all[0]).changes.length, 2);
});

test("a review holds no commit text, only what was found", async () => {
  const { dir, store } = await setup();
  store.saveChanges([{ title: "Reminders", commits: [], note: "PRIVATE-NOTE", date: "2026-02-01" }]);
  await check(store, fits());
  keep(store, "2026-02-02");
  assert.ok(!raw(dir, "2026-02-02.json").includes("PRIVATE-NOTE"));
});

test("the page opens an earlier review as it was, and a finished check is kept by itself", async (t) => {
  const { store } = await setup();
  store.saveChanges([{ title: "Reminders", commits: [], date: "2026-02-01" }]);
  const page = await servePage(store, fits());
  t.after(() => page.close());
  await page.check();
  assert.deepEqual(store.reviews().all.map((r) => r.id), ["2026-01-10", today()]);
  const get = (id: string) => fetch(`${page.url}api/review?id=${encodeURIComponent(id)}`);
  const past = await (await get("2026-01-10")).json();
  assert.deepEqual([past.past.date, past.changes.length, past.strategy.choices[0].count], ["2026-01-10", 2, 1]);
  for (const id of ["2020-01-01", "../strategy", ""]) assert.equal((await get(id)).status, 404);
});

test("a line changed on the page after the check joins the review, without another check", async (t) => {
  const store = new Store(project());
  store.saveDraft(draft());
  store.saveChanges([{ title: "Reminders", commits: [], date: "2026-02-01" }]);
  const page = await servePage(store, fits());
  t.after(() => page.close());
  await page.check();
  const token = /name="token" content="([a-f0-9]+)"/.exec(await (await fetch(page.url)).text())![1];
  await fetch(`${page.url}api/line`, { method: "POST", headers: { "x-tropis-token": token }, body: JSON.stringify({ id: "g", text: "By 2045 nobody waits a month to be paid" }) });
  await page.idle();
  assert.deepEqual(store.reviews().all.map((r) => r.strategy.goal?.text), ["By 2045 nobody waits a month to be paid"]);
});

test("a clock that was set back neither reorders reviews nor piles up copies", async () => {
  const { dir, store } = await setup();
  const mark = (value: "fits" | "upkeep") => store.judgeAnswer(view(store).changes[0].key, value, "doesnt_fit");
  mark("fits");
  keep(store, "2026-01-05");
  mark("upkeep");
  keep(store, "2026-01-05");
  assert.deepEqual(files(dir), ["2026-01-10.json"]);
  assert.equal(store.reviews().all[0].findings[0].mark, "upkeep");
  assert.deepEqual(view(store).reviews, []);
});

test("one damaged review of any kind never stops the page from opening", async (t) => {
  const { dir, store } = await setup();
  const good = JSON.parse(raw(dir, "2026-01-10.json"));
  const { mission: _, ...noMission } = good.strategy;
  const broken = [
    null, [], { ...good, findings: [null] }, { ...good, findings: [{ ...good.findings[0], runs: null }] }, { ...good, strategy: noMission },
    { ...good, strategy: { ...good.strategy, choices: null } }, { ...good, strategy: { ...good.strategy, wontDo: [{ id: "w1", text: "No source" }] } }, { ...good, date: 5 },
    { ...good, strategy: { ...good.strategy, number: { id: "n", text: "Site", source: { kind: "web", quote: "no address" } } } }, { ...good, questions: undefined },
  ];
  broken.forEach((value, i) => writeFileSync(join(dir, `.tropis/reviews/2025-01-${10 + i}.json`), JSON.stringify(value)));
  const page = await servePage(store, fits());
  t.after(() => page.close());
  const state = await fetch(`${page.url}api/state`);
  assert.equal(state.status, 200);
  assert.equal((await state.json()).unreadable, broken.length);
  assert.deepEqual(store.reviews().all.map((r) => r.id), ["2026-01-10"]);
});

test("a question stays in the review after the owner answers it, next to the one that follows", async () => {
  const dir = project();
  const store = new Store(dir);
  store.saveDraft(draft());
  store.saveChanges(["Income dashboard", "Dark mode"].map((title) => ({ title, commits: [], date: "2026-02-01" })));
  const runner = fakeRunner(() => ({ verdict: "uncovered" }), undefined, (job) => {
    const item = job.work!.find((w) => w.title === "Income dashboard") ?? job.work![0];
    return { verdict: "ask", why: `Is “${item.title}” a direction?`, against: "It takes time.", better: `Go on with ${item.title}`, changes: [item.id] };
  });
  const detour = () => { for (const c of view(store).question!.changes) store.judgeAnswer(c.key, "doesnt_fit", "cant_tell"); };
  const asked = () => store.reviews().all.at(-1)!.questions;
  await check(store, runner);
  keep(store, "2026-02-02");
  assert.deepEqual(asked(), ["Is “Income dashboard” a direction?"]);
  detour();
  keep(store, "2026-02-02");
  assert.deepEqual(asked(), ["Is “Income dashboard” a direction?"]);
  await check(store, runner);
  keep(store, "2026-02-02");
  detour();
  keep(store, "2026-02-03");
  assert.equal(view(store).question, null);
  assert.deepEqual(asked(), ["Is “Income dashboard” a direction?", "Is “Dark mode” a direction?"]);
  assert.deepEqual(files(dir), ["2026-02-02.json", "2026-02-03.json"]);
});
