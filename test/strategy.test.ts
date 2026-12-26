import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Store } from "../src/store.ts";
import { draft, project } from "./helpers.ts";

test("a draft is saved unconfirmed, and the folder keeps itself out of Git", () => {
  const dir = project();
  const store = new Store(dir);
  store.saveDraft(draft());
  assert.equal(store.current()!.confirmed, false);
  assert.equal(readFileSync(join(dir, ".tropis/.gitignore"), "utf8"), "*\n");
});

test("a quote that is not in the named file is refused", () => {
  const bad = draft();
  bad.mission.source = { kind: "written", file: "README.md", quote: "We help enterprises." };
  assert.throws(() => new Store(project()).saveDraft(bad), /Mission.*not in README.md/);
});

test("a source outside the project folder is refused", () => {
  const bad = draft();
  bad.mission.source = { kind: "written", file: "../../etc/hostname", quote: "a" };
  assert.throws(() => new Store(project()).saveDraft(bad), /outside the project/);
});

test("a strategy needs three to five choices", () => {
  const bad = draft();
  bad.choices = bad.choices.slice(0, 2);
  assert.throws(() => new Store(project()).saveDraft(bad), /three to five/);
});

test("the agent cannot replace a confirmed strategy", () => {
  const store = new Store(project());
  store.saveDraft(draft());
  store.confirm();
  assert.throws(() => store.saveDraft(draft()), /already confirmed/);
});

test("fixing a line rewrites the version, changing direction adds a dated one", () => {
  const store = new Store(project());
  store.saveDraft(draft());
  store.confirm();
  const id = store.current()!.choices[0].id;
  store.editLine(id, "Make the first invoice instant", { fromToday: false });
  assert.equal(store.versions().length, 1);
  store.editLine(id, "Sell to small firms", { fromToday: true, reason: "New market", today: "2099-01-01" });
  assert.equal(store.versions().length, 2);
  assert.equal(store.current()!.reason, "New market");
  assert.equal(store.forDate("2098-12-31")!.choices[0].text, "Make the first invoice instant");
  assert.equal(store.forDate("2099-01-02")!.choices[0].text, "Sell to small firms");
});

test("undo puts the last strategy change back, confirming included", () => {
  const store = new Store(project());
  store.saveDraft(draft());
  store.confirm();
  store.undo();
  assert.equal(store.current()!.confirmed, false);
  store.editLine("c1", "Something else", { fromToday: false });
  store.undo();
  assert.equal(store.current()!.choices[0].text, "Make the first invoice effortless");
});

test("a won't do section the draft never quoted is reported, from anywhere in the document", () => {
  const plan = "# Plan\n" + "Details.\n".repeat(200) + "## Explicitly outside the first version\n\n- Payroll\n- A mobile app\n\n## Next\n";
  const store = new Store(project({ "plan.md": plan }));
  store.saveDraft(draft());
  assert.deepEqual(store.unread(), ["plan.md, line 202: Explicitly outside the first version"]);
  const fuller = draft();
  fuller.wontDo.push({ text: "Payroll", source: { kind: "written", file: "plan.md", quote: "- Payroll" } });
  store.saveDraft(fuller);
  assert.deepEqual(store.unread(), []);
});

test("once the owner has edited a draft, the agent cannot replace it", () => {
  const store = new Store(project());
  store.saveDraft(draft());
  store.saveDraft(draft());
  store.editLine("w1", "", { fromToday: false });
  assert.throws(() => store.saveDraft(draft()), /owner has edited/);
  assert.deepEqual(store.current()!.wontDo, []);
});

test("won't do sections are found in deeper folders and under other headings", () => {
  const dir = project();
  mkdirSync(join(dir, "docs/specs/deep"), { recursive: true });
  mkdirSync(join(dir, "node_modules/pkg"), { recursive: true });
  writeFileSync(join(dir, "docs/specs/deep/a.md"), "## What's Not In Scope (yet)\n- x\n\n## What's Deferred\n- y\n");
  writeFileSync(join(dir, "node_modules/pkg/README.md"), "## Out of scope\n");
  const store = new Store(dir);
  store.saveDraft(draft());
  assert.deepEqual(store.unread(), ["docs/specs/deep/a.md, line 1: What's Not In Scope (yet)", "docs/specs/deep/a.md, line 4: What's Deferred"]);
});

test("values and a big goal nobody wrote down stay empty, and the owner can add and remove them", () => {
  const store = new Store(project());
  store.saveDraft({ ...draft(), values: [], goal: null });
  store.editLine("v+", "We never sell a customer's data", { fromToday: false });
  store.editLine("g", "By 2045 nobody waits a month to be paid", { fromToday: false });
  assert.deepEqual([store.current()!.values.map((v) => v.id), store.current()!.goal!.source.kind], [["v1"], "you"]);
  store.editLine("v1", "", { fromToday: false });
  store.editLine("g", "", { fromToday: false });
  assert.deepEqual([store.current()!.values, store.current()!.goal], [[], null]);
});

test("there are at most five core values", () => {
  const store = new Store(project());
  store.saveDraft({ ...draft(), values: [] });
  for (const n of [1, 2, 3, 4, 5]) store.editLine("v+", `Value ${n}`, { fromToday: false });
  assert.throws(() => store.editLine("v+", "Value 6", { fromToday: false }), /at most five/);
});

test("a strategy saved before the definitions keeps its old vision sentence as the big goal", () => {
  const dir = project();
  const store = new Store(dir);
  store.saveDraft(draft());
  store.confirm();
  const file = join(dir, ".tropis/strategy.json");
  const [{ values, goal, ...old }] = JSON.parse(readFileSync(file, "utf8"));
  const vision = { id: "v", text: "Every freelancer gets paid on time.", source: { kind: "you" } };
  writeFileSync(file, JSON.stringify([{ ...old, vision }]));
  const now = store.current()!;
  assert.deepEqual([now.values, now.goal, now.confirmed], [[], { ...vision, id: "g" }, true]);
  assert.equal("vision" in now, false);
});
