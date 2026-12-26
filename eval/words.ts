// node eval/words.ts    checks the wording check itself with your own Claude Code, in three runs
// Every line is made up. Each says what it should get: M meets its definition, B breaks it.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { demo } from "../src/demo.ts";
import { check, claudeRunner, type Runner } from "../src/judge.ts";
import { Store } from "../src/store.ts";
import type { Draft } from "../src/types.ts";
import { view } from "../src/view.ts";

const line = (text: string) => ({ text, source: { kind: "guessed" as const, note: "eval" } });
const company = (name: string, values: string[], mission: string, goal: string, challenge: string, choices: string[], wontDo: string[], number: string): Draft => ({
  company: name, values: values.map(line), mission: line(mission), goal: line(goal), challenge: line(challenge), choices: choices.map(line), wontDo: wontDo.map(line), number: line(number),
});

const sets: { label: "M" | "B"; draft: Draft }[] = [
  { label: "M", draft: company("Plotline", ["We never recommend something because someone paid us", "Say so when we don't know"], "So people can feed their household from their own garden.", "By 2050, one home in five in our country grows some of its own food.", "People install the app in spring and forget it by June.", ["Give beginners one clear task a week instead of a full planner", "Build for vegetables before flowers", "Work without an account, even if we learn less about users"], ["Selling seeds or tools", "A social network"], "Growers who finish a task in a given week") },
  { label: "B", draft: company("Plotline", ["Dark mode", "Reach one million users"], "Send a push notification every Monday morning.", "Release version 2 by next spring.", "Add a weather widget.", ["Be the best garden app", "Fix the login button", "High quality"], ["Losing our users' data", "Being rude to customers"], "Grow as fast as possible") },
];

const claude = claudeRunner();
const wordsOnly: Runner = async (job) => (job.task === "words" ? claude(job) : job.items.map((i) => ({ item: i.id, verdict: "cant_tell" })));

let right = 0;
let total = 0;
const report = (store: Store, label: "M" | "B") => {
  const s = view(store).strategy!;
  const shown = [...s.values, s.mission, s.goal, s.challenge, ...s.choices, ...s.wontDo, s.number].filter((l) => l !== null);
  for (const l of shown) {
    total++;
    const ok = !!l.weak === (label === "B");
    if (ok) right++;
    console.log(`${ok ? "  ok " : "  NO "} ${label} ${l.id} ${l.text}${l.weak ? `\n         ${l.weak.why}${l.weak.better ? ` Better: ${l.weak.better}` : ""}` : ""}`);
  }
};

for (const { label, draft } of sets) {
  const store = new Store(mkdtempSync(join(tmpdir(), "tropis-words-")));
  store.saveDraft(draft);
  await check(store, wordsOnly);
  report(store, label);
}
// The demo's answers are written by hand, so its lines are asked again for real.
const example = new Store(mkdtempSync(join(tmpdir(), "tropis-words-")));
const { store } = await demo();
const s = store.current()!;
const to = (l: { text: string }) => line(l.text);
example.saveDraft({ company: s.company, values: s.values.map(to), mission: to(s.mission), goal: s.goal && to(s.goal), challenge: to(s.challenge), choices: s.choices.map(to), wontDo: s.wontDo.map(to), number: to(s.number) });
await check(example, wordsOnly);
console.log("The demo company");
report(example, "M");
console.log(`${right} of ${total} lines were judged as labelled`);
