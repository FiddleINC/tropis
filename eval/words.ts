// node eval/words.ts          checks the wording check itself with your own Claude Code
// node eval/words.ts mixed    only the sets that mix good and weak lines, in six runs
// Every line is made up. Each says what it should get: M meets its definition, B breaks it.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { demo } from "../src/demo.ts";
import { claudeRunner } from "../src/agents.ts";
import { check, type Runner } from "../src/judge.ts";
import { Store } from "../src/store.ts";
import type { Draft } from "../src/types.ts";
import { view } from "../src/view.ts";

const line = (text: string) => ({ text, source: { kind: "guessed" as const, note: "eval" } });
// Tropis refuses a guessed core value or big goal.
const said = (text: string) => ({ text, source: { kind: "you" as const } });
const company = (name: string, values: string[], mission: string, goal: string, challenge: string, choices: string[], wontDo: string[], number: string): Draft => ({
  company: name, values: values.map(said), mission: line(mission), goal: said(goal), challenge: line(challenge), choices: choices.map(line), wontDo: wontDo.map(line), number: line(number),
});

// Real strategies are mostly fine with a few weak lines, and the good lines hold what a better draft needs.
// Here every line starts with its own label.
const mixed: Draft[] = [
  company("Ledgerly", ["M We never sell a customer's data"], "B Help people who work alone send a correct invoice in two minutes.", "M By 2045, everyone in Europe who works alone is paid within a week.", "M People who work alone wait weeks for their money and are afraid to ask for it.", ["M Make the first invoice effortless", "B Be the best invoicing tool", "M Remind clients who pay late, so the sender doesn't have to"], ["M Design tools", "B Invoices with mistakes in them"], "M Invoices paid within a week"),
  company("Berthly", ["M A harbour master can take all their data and leave", "B Fast page loads"], "B Give small marinas an online booking system.", "B Reach 500 marinas by the end of next year.", "B We need a mobile app.", ["M Show only berths that are really free tonight", "B Improve the user experience", "M Serve marinas under 100 berths, which the big booking sites ignore"], ["M Selling boats", "M Contracts for a whole year"], "M Nights booked in berths that would have stood empty"),
];

const sets: { label: "M" | "B"; draft: Draft }[] = [
  { label: "M", draft: company("Plotline", ["We never recommend something because someone paid us", "Say so when we don't know"], "So people can feed their household from their own garden.", "By 2050, one home in five in our country grows some of its own food.", "People install the app in spring and forget it by June.", ["Give beginners one clear task a week instead of a full planner", "Build for vegetables before flowers", "Work without an account, even if we learn less about users"], ["Selling seeds or tools", "A social network"], "Growers who finish a task in a given week") },
  { label: "B", draft: company("Plotline", ["Dark mode", "Reach one million users"], "Send a push notification every Monday morning.", "Release version 2 by next spring.", "Add a weather widget.", ["Be the best garden app", "Fix the login button", "High quality"], ["Losing our users' data", "Being rude to customers"], "Grow as fast as possible") },
];

const claude = claudeRunner();
const wordsOnly: Runner = async (job) => (job.task === "words" ? claude(job) : job.items.map((i) => ({ item: i.id, verdict: "cant_tell" })));

let right = 0;
let total = 0;
let weak = 0;
let drafted = 0;
const report = (store: Store, labelOf: (text: string) => string) => {
  const s = view(store).strategy!;
  const shown = [...s.values, s.mission, s.goal, s.challenge, ...s.choices, ...s.wontDo, s.number].filter((l) => l !== null);
  for (const l of shown) {
    const label = labelOf(l.text);
    total++;
    if (l.weak) weak++;
    if (l.weak?.better) drafted++;
    const ok = !!l.weak === (label === "B");
    if (ok) right++;
    console.log(`${ok ? "  ok " : "  NO "} ${label} ${l.id} ${l.text}${l.weak ? `\n         ${l.weak.why}${l.weak.better ? ` Better: ${l.weak.better}` : ""}` : ""}`);
  }
};

const measure = async (name: string, draft: Draft, labelOf: (text: string) => string) => {
  const store = new Store(mkdtempSync(join(tmpdir(), "tropis-words-")));
  store.saveDraft(draft);
  await check(store, wordsOnly);
  console.log(name);
  report(store, labelOf);
};

const strip = (l: { text: string }) => line(l.text.slice(2));
for (const d of mixed) {
  const labels = new Map([...d.values, d.mission, d.goal!, d.challenge!, ...d.choices, ...d.wontDo, d.number!].map((l) => [l.text.slice(2), l.text[0]]));
  const draft = { ...d, values: d.values.map(strip), mission: strip(d.mission), goal: strip(d.goal!), challenge: strip(d.challenge!), choices: d.choices.map(strip), wontDo: d.wontDo.map(strip), number: strip(d.number!) };
  await measure(`${d.company}, good and weak lines`, draft, (text) => labels.get(text)!);
}
if (process.argv[2] !== "mixed") {
  for (const { label, draft } of sets) await measure(`${draft.company}, ${label === "M" ? "good" : "weak"} lines only`, draft, () => label);
  // The demo's answers are written by hand, so its lines are asked again for real.
  const s = (await demo()).store.current()!;
  const to = (l: { text: string }) => line(l.text);
  await measure("The demo company", { company: s.company, values: s.values.map(to), mission: to(s.mission), goal: s.goal && to(s.goal), challenge: to(s.challenge!), choices: s.choices.map(to), wontDo: s.wontDo.map(to), number: to(s.number!) }, () => "M");
}
console.log(`${right} of ${total} lines were judged as labelled`);
console.log(`${drafted} of ${weak} weak lines came with a better draft`);
