import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { check } from "../src/judge.ts";
import { Store } from "../src/store.ts";
import { view } from "../src/view.ts";
import { draft, fakeRunner, project } from "./helpers.ts";

const LATER = "2099-01-01";
const you = { kind: "you" as const };
function confirmed(from = draft()) {
  const dir = project();
  const store = new Store(dir);
  store.saveDraft(from);
  store.confirm();
  return { dir, store, file: join(dir, ".tropis/strategy.json") };
}

test("what lasts is saved apart from the strategy", () => {
  const { file } = confirmed();
  const saved = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(Object.keys(saved.vision[0]).sort(), ["date", "goal", "mission", "reason", "values"]);
  for (const key of ["values", "mission", "goal"]) assert.equal(key in saved.strategy[0], false);
  for (const key of ["challenge", "choices", "wontDo", "number", "date"]) assert.ok(key in saved.strategy[0], key);
});

test("changing the mission is not a change of direction, and the other way round", () => {
  const { store } = confirmed();
  store.editLine("m", "So nobody who works alone fears money.", { fromToday: true, reason: "We learned who we serve", today: LATER });
  let s = view(store).strategy!;
  assert.deepEqual([s.history, s.visionHistory], [[], [{ date: LATER, reason: "We learned who we serve", was: [{ name: "Mission", text: draft().mission.text }] }]]);
  store.editLine("c1", "Sell to small firms", { fromToday: true, reason: "New market", today: LATER });
  s = view(store).strategy!;
  assert.equal(s.visionHistory.length, 1);
  assert.deepEqual(s.history, [{ date: LATER, reason: "New market", was: [{ name: "Choices", text: draft().choices[0].text }] }]);
});

test("work is judged by the mission and the strategy of its own time", () => {
  const { store } = confirmed();
  store.editLine("m", "New mission", { fromToday: true, reason: "Why", today: "2099-01-01" });
  store.editLine("c1", "New choice", { fromToday: true, today: "2099-02-01" });
  const at = (date: string) => [store.forDate(date)!.mission.text, store.forDate(date)!.choices[0].text];
  assert.deepEqual(at("2098-12-31"), [draft().mission.text, draft().choices[0].text]);
  assert.deepEqual(at("2099-01-15"), ["New mission", draft().choices[0].text]);
  assert.deepEqual(at("2099-02-01"), ["New mission", "New choice"]);
});

test("a lasting line only changes with a reason, and its wording can be fixed without one", () => {
  const { store } = confirmed();
  assert.throws(() => store.editLine("m", "Something else", { fromToday: true }), /why/);
  assert.throws(() => store.editLine("v1", "", { fromToday: false }), /why/);
  assert.equal(store.current()!.mission.text, draft().mission.text);
  store.editLine("m", "People who work alone get paid without fear.", { fromToday: false });
  assert.deepEqual(view(store).strategy!.visionHistory, []);
  store.editLine("v1", "", { fromToday: false, reason: "It was a rule, not a belief", today: LATER });
  assert.deepEqual(view(store).strategy!.visionHistory[0].was, [{ name: "Core values", text: draft().values[0].text }]);
});

test("a strategy changes from today without a reason, but not without a change", () => {
  const { store } = confirmed();
  store.editLine("c1", "Sell to small firms", { fromToday: true });
  assert.equal(view(store).strategy!.history.length, 1);
  assert.throws(() => store.editLine("c1", "Sell to small firms", { fromToday: true }), /Nothing changed/);
  assert.equal(view(store).strategy!.history.length, 1);
});

test("writing down a missing value or goal later needs no reason, is dated and can be undone", () => {
  const { store } = confirmed({ ...draft(), values: [], goal: null });
  store.editLine("g", "By 2045 nobody waits a month to be paid", { fromToday: false, today: LATER });
  store.editLine("v+", "We never sell a customer's data", { fromToday: false, today: LATER });
  assert.deepEqual(view(store).strategy!.visionHistory.map((v) => v.reason), ["Core values written down", "Big goal written down"]);
  store.undo();
  assert.deepEqual(store.current()!.values, []);
  assert.ok(store.current()!.goal);
});

test("a value or big goal guessed from past work is refused", () => {
  const guessed = { kind: "guessed" as const, note: "Many commits are about this." };
  const store = new Store(project());
  assert.throws(() => store.saveDraft({ ...draft(), values: [{ text: "Speed", source: guessed }] }), /Core value 1.*guess/);
  assert.throws(() => store.saveDraft({ ...draft(), goal: { text: "Be the biggest", source: guessed } }), /Big goal.*guess/);
  assert.equal(store.current(), null);
});

test("without values or a big goal the work is still judged", async () => {
  const { store } = confirmed({ ...draft(), values: [], goal: null });
  store.saveChanges([{ title: "One", commits: [] }]);
  await check(store, fakeRunner(() => ({ verdict: "fits" })));
  assert.deepEqual([view(store).changes[0].verdict, view(store).changes[0].confidence], ["fits", "high"]);
});

/** Files as Tropis wrote them until step 03: one list, with everything in every version. */
function older() {
  const dir = project();
  const store = new Store(dir);
  store.saveDraft(draft());
  const line = (id: string, text: string) => ({ id, text, source: you });
  const { mission, values, goal, challenge, choices, wontDo, number } = store.current()!;
  const first = { version: 1, date: "2026-01-01", reason: "First draft", confirmed: true, company: "Ledgerly", values, mission, goal, challenge, choices, wontDo, number };
  const second = { ...first, version: 2, date: "2026-02-01", reason: "New market", choices: [line("c1", "Sell to small firms"), ...choices.slice(1)] };
  const third = { ...second, version: 3, date: "2026-03-01", reason: "Who we serve", mission: line("m", "New mission") };
  const file = join(dir, ".tropis/strategy.json");
  writeFileSync(file, JSON.stringify([first, second, third]));
  return { dir, store, file, all: [first, second, third] };
}

test("files from before are read the same way for every date, with each change in its own history", () => {
  const { store, all } = older();
  for (const [date, was] of [["2025-01-01", all[0]], ["2026-01-15", all[0]], ["2026-02-15", all[1]], ["2026-03-15", all[2]]] as const) {
    const now = store.forDate(date)!;
    for (const key of ["mission", "values", "goal", "challenge", "choices", "wontDo", "number", "confirmed", "company"] as const) assert.deepEqual(now[key], was[key], `${date} ${key}`);
  }
  const s = view(store).strategy!;
  assert.deepEqual([s.history.map((v) => v.reason), s.visionHistory.map((v) => v.reason)], [["New market"], ["Who we serve"]]);
});

test("the first change to a file from before keeps a copy of it, and undo works", () => {
  const { dir, store, file, all } = older();
  const before = store.current();
  store.editLine("c2", "Get paid in a week", { fromToday: false });
  assert.deepEqual(JSON.parse(readFileSync(join(dir, ".tropis/strategy.before-split.json"), "utf8")), all);
  store.undo();
  assert.deepEqual(store.current(), before);
  assert.ok(existsSync(file));
});

test("something turned down can be added or dropped from today, and older work keeps its strategy", () => {
  const { store } = confirmed();
  const before = store.current()!.wontDo.map((l) => l.text);
  store.editLine("w+", "Payroll", { fromToday: true, reason: "Too far from invoices", today: LATER });
  store.editLine("w1", "", { fromToday: true, today: LATER });
  assert.deepEqual(store.forDate("2098-12-31")!.wontDo.map((l) => l.text), before);
  assert.deepEqual(store.current()!.wontDo.map((l) => l.text), [...before.slice(1), "Payroll"]);
  for (const id of ["v+", "w+", "g+"]) assert.throws(() => store.editLine(id, " ", { fromToday: true, reason: "Why" }), /Write something/);
  assert.equal(view(store).strategy!.history.length, 2);
});
