import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TERMS } from "../src/definitions.ts";
import { demo } from "../src/demo.ts";
import { check, prompt } from "../src/judge.ts";
import { HOW } from "../src/mcp.ts";
import { Store } from "../src/store.ts";
import { view } from "../src/view.ts";
import { draft, fakeRunner, project } from "./helpers.ts";

const MEANS = "Send a correct invoice in two minutes.";
const WHY = "So people who work alone get paid without fear.";
const how = { verdict: "breaks" as const, why: "It says how, not why it matters.", better: WHY };

/** A company whose mission describes a means, judged by runs that notice it `times` out of three. */
async function weakMission(times = 3, answer: object = how) {
  const store = new Store(project());
  store.saveDraft({ ...draft(), mission: { text: MEANS, source: { kind: "guessed", note: "x" } } });
  store.saveChanges([{ title: "One", commits: [] }]);
  const runner = fakeRunner(() => ({ verdict: "fits" }), (run, text) => (text === MEANS && run <= times ? { ...how, ...answer } : { verdict: "meets" }));
  await check(store, runner);
  return { store, runner };
}

test("the README gives every term the same meaning as the code", () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  for (const term of Object.values(TERMS)) assert.ok(readme.includes(`| **${term.name}** | ${term.meaning} |`), term.name);
});

test("the agent is told what every term means", () => {
  for (const term of Object.values(TERMS)) assert.ok(HOW.includes(term.meaning), term.name);
});

test("the judges are told what the terms they judge by mean", async () => {
  const { runner } = await weakMission();
  const asked = (task: string) => prompt(runner.jobs.find((j) => j.task === task)!);
  for (const term of [TERMS.choice, TERMS.wontDo, TERMS.mission]) assert.ok(asked("fit").includes(term.meaning), term.name);
  assert.ok(asked("mission").includes(TERMS.mission.meaning));
  for (const id of ["values", "mission", "goal", "challenge", "choice", "wontDo", "number"] as const) assert.ok(asked("words").includes(TERMS[id].test), id);
});

test("the page gets the same meanings", async () => {
  const { store } = await weakMission();
  assert.equal(view(store).terms.mission.meaning, TERMS.mission.meaning);
});

test("a line that breaks its definition is pointed out with a better draft", async () => {
  const { store } = await weakMission();
  const s = view(store).strategy!;
  assert.deepEqual(s.mission.weak, { why: how.why, better: WHY, agree: 3 });
  assert.equal(s.choices[0].weak, null);
});

test("one run alone cannot point out a line, two can", async () => {
  assert.equal(view((await weakMission(1)).store).strategy!.mission.weak, null);
  assert.equal(view((await weakMission(2)).store).strategy!.mission.weak!.agree, 2);
});

test("a draft that changes nothing is not offered, but the reason still shows", async () => {
  const { store } = await weakMission(3, { better: ` ${MEANS} ` });
  assert.deepEqual(view(store).strategy!.mission.weak, { why: how.why, better: "", agree: 3 });
});

test("a line pointed out without a reason does not count", async () => {
  assert.equal(view((await weakMission(3, { why: " " })).store).strategy!.mission.weak, null);
});

test("using the better draft replaces the line, says where it came from, and can be undone", async () => {
  const { store } = await weakMission();
  store.useBetter("m", WHY);
  const after = view(store).strategy!.mission;
  assert.deepEqual([after.text, after.weak, after.from], [WHY, null, "Suggested by Tropis, chosen by you"]);
  store.undo();
  assert.equal(view(store).strategy!.mission.text, MEANS);
});

test("a draft the owner chose is not criticised again", async () => {
  const { store } = await weakMission();
  store.useBetter("m", WHY);
  const again = fakeRunner(() => ({ verdict: "fits" }), () => how);
  await check(store, again);
  assert.equal(again.jobs.filter((j) => j.task === "words").length, 0);
});

test("a line the owner keeps stays quiet until its words change", async () => {
  const { store } = await weakMission();
  store.keepLine("m", true);
  assert.equal(view(store).strategy!.mission.weak, null);
  store.keepLine("m", false);
  assert.ok(view(store).strategy!.mission.weak);
  store.keepLine("m", true);
  store.editLine("m", "Send invoices faster than anyone.", { fromToday: false });
  await check(store, fakeRunner(() => ({ verdict: "fits" }), () => how));
  assert.ok(view(store).strategy!.mission.weak);
});

test("the wording check adds one run of Claude per round", async () => {
  const { runner } = await weakMission();
  assert.equal(runner.jobs.filter((j) => j.task === "words").length, 3);
});

test("the demo company has every part, and none of its lines is pointed out", async () => {
  const s = view((await demo()).store).strategy!;
  assert.ok(s.values.length >= 3 && s.goal);
  for (const line of [s.mission, s.goal!, s.challenge, s.number, ...s.values, ...s.choices, ...s.wontDo]) assert.equal(line!.weak, null, line!.text);
});

/** A mission and a choice that are both pointed out, each with a draft. */
async function twoWeak() {
  const store = new Store(project());
  store.saveDraft({ ...draft(), mission: { text: MEANS, source: { kind: "guessed", note: "x" } } });
  store.saveChanges([{ title: "One", commits: [] }]);
  const choice = draft().choices[0].text;
  const words = (better: string) => fakeRunner(() => ({ verdict: "fits" }), (_run, text) => (text === MEANS ? how : text === choice ? { verdict: "breaks", why: "Too broad.", better } : { verdict: "meets" }));
  await check(store, words("Win people who work alone"));
  return { store, words };
}

test("a draft written before the owner changed another line is not offered, and the next check writes a new one", async () => {
  const { store, words } = await twoWeak();
  store.editLine("m", "So small agencies are paid without fear.", { fromToday: false });
  assert.deepEqual(view(store).strategy!.choices[0].weak, { why: "Too broad.", better: "", agree: 3 });
  await check(store, words("Win small agencies"));
  assert.equal(view(store).strategy!.choices[0].weak!.better, "Win small agencies");
});

test("using one draft leaves the other drafts on offer", async () => {
  const { store } = await twoWeak();
  store.useBetter("m", WHY);
  assert.equal(view(store).strategy!.choices[0].weak!.better, "Win people who work alone");
});

test("keeping a sentence as the mission does not keep the same sentence as a choice", async () => {
  const store = new Store(project());
  const same = { text: MEANS, source: { kind: "guessed" as const, note: "x" } };
  store.saveDraft({ ...draft(), mission: same, choices: [same, ...draft().choices.slice(1)] });
  store.saveChanges([{ title: "One", commits: [] }]);
  await check(store, fakeRunner(() => ({ verdict: "fits" }), (_run, text) => (text === MEANS ? how : { verdict: "meets" })));
  store.keepLine("m", true);
  assert.equal(view(store).strategy!.mission.weak, null);
  assert.ok(view(store).strategy!.choices[0].weak);
});

test("a draft that only repeats another line of the strategy is not offered", async () => {
  const { store } = await weakMission(3, { better: `${draft().choices[1].text}.` });
  assert.deepEqual(view(store).strategy!.mission.weak, { why: how.why, better: "", agree: 3 });
});

test("a line without a draft is asked about again once the owner adds what was missing", async () => {
  const { store } = await weakMission(3, { better: "" });
  store.editLine("h", "People who work alone are afraid to ask for their money.", { fromToday: false });
  await check(store, fakeRunner(() => ({ verdict: "fits" }), (_run, text) => (text === MEANS ? how : { verdict: "meets" })));
  assert.equal(view(store).strategy!.mission.weak!.better, WHY);
});

test("two lines with the same draft cannot both become it", async () => {
  const store = new Store(project());
  store.saveDraft(draft());
  store.saveChanges([{ title: "One", commits: [] }]);
  const [first, second] = draft().choices.map((c) => c.text);
  await check(store, fakeRunner(() => ({ verdict: "fits" }), (_run, text) => ([first, second].includes(text) ? { verdict: "breaks", why: "Too broad.", better: "Win people who work alone" } : { verdict: "meets" })));
  store.useBetter("c1", "Win people who work alone");
  assert.deepEqual(view(store).strategy!.choices[1].weak, { why: "Too broad.", better: "", agree: 3 });
});
