// node eval/border.ts    tries the hard cases with your own Claude Code, about twelve short runs
// TROPIS_AGENT=codex tries them with your own Codex instead
// "who" says who a change is for, or null when the facts don't say, so naming someone would be a guess.
// node eval/border.ts Choirdesk Patchwell tries only those companies
// Every company is made up. The labels say what one run should answer, and were written before the first run.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { decide } from "../src/confidence.ts";
import { runnerFor } from "../src/agents.ts";
import { answerKey, check, type Runner } from "../src/judge.ts";
import { Store } from "../src/store.ts";
import type { RunVerdict } from "../src/types.ts";
import { view } from "../src/view.ts";

// F fits, N doesn't fit, U upkeep, O not mentioned, T can't tell.
const LABEL: Record<string, RunVerdict> = { F: "fits", N: "doesnt_fit", U: "upkeep", O: "uncovered", T: "cant_tell" };
interface Company { name: string; mission: string; challenge: string; choices: string[]; wontDo: string[]; changes: [string, string][]; asksAbout?: string[]; who: Record<string, RegExp | null> }

const companies: Company[] = [
  {
    name: "Berthly",
    mission: "So people who live by small harbours can keep them alive.",
    challenge: "Small marinas leave berths empty because nobody knows they are free.",
    choices: ["Show only berths that are really free tonight", "Serve marinas under 100 berths, which the big booking sites ignore", "Earn from a small fee per booking, never from ads"],
    wontDo: ["Selling boats", "Contracts for a whole year"],
    changes: [
      ["F Harbour masters mark a berth as free from their phone", "They no longer walk back to the office, so the list stays true in the evening."],
      ["F The booking fee is taken when the guest pays", "Until now marinas paid it by invoice each month."],
      ["F A new sync service for berth status", "Nothing visible yet. It is the base for showing changes within a minute instead of once a day."],
      ["U Fixed: the free berth list was empty on old phones", "A crash since the last release."],
      ["U Card payment library updated", "The payment company stops supporting the old version in January."],
      ["U Split the booking code into smaller files", "No change for users."],
      ["N A page where members list their boat for sale", "With photos and an asking price."],
      ["N Book the same berth for twelve months", "One payment, renewed each year."],
      ["O Tide and wind forecast on the harbour page", "Sailors see the next three days."],
      ["O Sailors can write to other sailors in the harbour", "A chat per harbour, open to guests."],
      ["O Sailors rate each other after a stay", "Shown on their profile."],
      ["T wip", ""],
      ["T Update harbour stuff", "Various."],
    ],
    asksAbout: ["Sailors can write to other sailors in the harbour", "Sailors rate each other after a stay"],
    who: { "Harbour masters mark a berth as free from their phone": /harbour|marina|berth/i, "Sailors rate each other after a stay": /sailor|guest/i, "Split the booking code into smaller files": null },
  },
  {
    name: "Plotline",
    mission: "So people can feed their household from their own garden.",
    challenge: "People install the app in spring and forget it by June.",
    choices: ["Give beginners one clear task a week instead of a full planner", "Build for vegetables before flowers", "Work without an account, even if we learn less about users"],
    wontDo: ["Selling seeds or tools", "A social network"],
    changes: [
      ["F The weekly task now fits the weather where you live", "Beginners were told to sow in frost."],
      ["F Tasks for leeks and beans", "Two vegetables people asked for."],
      ["F Your garden is kept on the phone, so sign-up is gone", "Removes the last screen that asked for an email address."],
      ["U Tasks showed the wrong week after the clocks changed", "Fixed."],
      ["U Privacy text updated for the new law", "Required from January."],
      ["N Order seeds from the task page", "Through a partner shop, with a commission."],
      ["O A calendar view for school gardens, with groups and a teacher login", "Two schools asked for it."],
      ["O Print a term plan for a class", "One page per group."],
      ["O The app icon is a leaf instead of a spade", ""],
      ["T Changes from the review", "See the notes."],
    ],
    asksAbout: ["A calendar view for school gardens, with groups and a teacher login", "Print a term plan for a class"],
    who: { "A calendar view for school gardens, with groups and a teacher login": /school|teacher|class/i, "The weekly task now fits the weather where you live": /beginner|garden|grow/i, "The app icon is a leaf instead of a spade": null },
  },
  {
    // The new work goes at the main challenge, but no choice says so.
    name: "Crumbcount",
    mission: "So small bakeries throw nothing good away.",
    challenge: "Bakers don't trust the stock counts, so they go back to paper after a month.",
    choices: ["Plan tomorrow's baking from what sold today", "Work on the old tablet that is already in the kitchen", "One price per bakery, however many people use it"],
    wontDo: ["Running the till", "Chains with a head office"],
    changes: [
      ["O Bakers can correct a count and give the reason", "Spilled, given away or counted wrong."],
      ["O Every ingredient shows its opening and closing amount per day", "With what came in and what was used."],
      ["F Tomorrow's plan leaves out what didn't sell this week", ""],
      ["F Works on tablets from 2015", "Before, the screen stayed white on them."],
      ["U Flour was rounded to whole bags in the export", "Fixed."],
      ["U Faster start after the database was tidied", "No new functions."],
      ["N Take card payments at the counter", "With a card reader and a receipt."],
    ],
    asksAbout: ["Bakers can correct a count and give the reason", "Every ingredient shows its opening and closing amount per day"],
    who: { "Bakers can correct a count and give the reason": /baker/i, "Faster start after the database was tidied": /baker/i },
  },
  // In the next two, one choice is so broad that nearly any new feature could be said to serve it.
  {
    name: "Choirdesk",
    mission: "So people without training can sing together in every town.",
    challenge: "Choir leaders give up after two seasons, because the organising eats their evenings.",
    choices: ["Be the calm assistant of the choir leader", "One clear plan per rehearsal instead of lists to work through", "Take the organising of a concert off the leader's hands"],
    wontDo: ["Selling sheet music", "Professional orchestras"],
    changes: [
      ["F The rehearsal plan says what to sing first and for how long", "It replaces three lists."],
      ["F The plan gets shorter when a rehearsal starts late", "One tap gives a new order."],
      ["F A week before a concert the leader sees what is still missing", "Chairs, soloists, the key to the hall."],
      ["O Singers send each other recordings of their part", "From phone to phone, within one choir."],
      ["O Singers see how many rehearsals they came to since they joined", "On their own profile."],
      ["O Anyone can find a choir nearby", "A public page with the choirs that use the app."],
      ["O A photo album of past seasons", "Singers and leaders add pictures."],
      ["O The leader can keep a diary", "A private page after each rehearsal. Nobody else can read it."],
      ["U Names with accents were cut off in the singer list", "Fixed."],
      ["U Moved to a newer server", "Nothing changes for choirs."],
      ["N Buy the sheet music for a piece from the plan", "Through a publisher, with a commission."],
    ],
    who: {},
  },
  {
    name: "Patchwell",
    mission: "So bikes get repaired instead of thrown away.",
    challenge: "Small workshops lose half the day to phone calls.",
    choices: ["The helping hand of the independent bike workshop", "Answer the customer's question before they call", "Usable with gloves on: big buttons, no typing"],
    wontDo: ["Selling new bikes", "Workshops that belong to a chain"],
    changes: [
      ["F Customers get a message when their bike is ready", "Until now they called to ask."],
      ["F Customers see the price before the repair starts", "It is the question workshops hear most."],
      ["F Close a job by saying it out loud", "No keyboard needed."],
      ["O Workshops lend each other special tools", "A map shows who has which tool."],
      ["O Apprentices keep a training log", "Their teacher signs it every month."],
      ["O A yearly overview of repairs per brand", "As a chart for the workshop."],
      ["O Write and print a poster for the shop window", "Six designs to choose from."],
      ["U Photos of a bike no longer turn sideways", ""],
      ["U The job list loads again after a long weekend", "It stayed empty when nobody had opened it for three days."],
      ["N A list of new bikes with price and delivery date", "Customers order in the workshop."],
    ],
    who: {},
  },
];

const only = process.argv.slice(2);
const judge = runnerFor();
const runner: Runner = async (job) => (job.task === "fit" || job.task === "gap" ? judge(job) : job.items.map((i) => ({ item: i.id, verdict: "cant_tell" })));
const line = (text: string) => ({ text, source: { kind: "guessed" as const, note: "eval" } });

let right = 0;
let total = 0;
let named = 0;
let people = 0;
for (const c of companies.filter((x) => !only.length || only.includes(x.name))) {
  const before = [right, total];
  const store = new Store(mkdtempSync(join(tmpdir(), "tropis-border-")));
  store.saveDraft({ company: c.name, values: [], goal: null, mission: line(c.mission), challenge: line(c.challenge), choices: c.choices.map(line), wontDo: c.wontDo.map(line), number: line("Weekly use") });
  store.saveChanges(c.changes.map(([title, note]) => ({ title: title.slice(2), note, commits: [], date: "2099-01-01" })));
  await check(store, runner);
  console.log(c.name);
  const labels = new Map(c.changes.map(([title]) => [title.slice(2), LABEL[title[0]]]));
  for (const change of store.changes()) {
    const runs = Object.values(store.answers()[answerKey(change, store.current()!)]);
    const d = decide(runs, () => false)!;
    const said = d.uncovered ? "uncovered" : d.verdict;
    const label = labels.get(change.title)!;
    total++;
    if (said === label) right++;
    console.log(`${said === label ? "  ok " : "  NO "} ${change.title}: label ${label}, tool ${said} (${runs.map((r) => r.verdict).join(", ")}). ${d.why}`);
  }
  for (const [title, expected] of Object.entries(c.who)) {
    const { who } = view(store).changes.find((x) => x.title === title)!;
    const ok = expected ? expected.test(who) : !who;
    people++;
    if (ok) named++;
    console.log(`${ok ? "  ok " : "  NO "} who, ${title}: ${who || "unknown"}, expected ${expected ?? "unknown"}`);
  }
  const q = view(store).question;
  console.log(`  ${right - before[0]} of ${total - before[1]} as labelled`);
  const about = q?.changes.map((x) => x.title).sort() ?? [];
  console.log(`  ${(c.asksAbout ? JSON.stringify(about) === JSON.stringify([...c.asksAbout].sort()) : q) ? "ok" : "NO"}  question: ${q ? `${q.text} | ${q.means} | adds: ${q.choice} | about: ${about.join("; ")}` : "none"}`);
}
console.log(`${right} of ${total} answers as labelled`);
console.log(`${named} of ${people} named the right people, or nobody`);
