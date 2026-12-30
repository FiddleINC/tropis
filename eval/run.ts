// node eval/run.ts                 judge with your own Claude Code, 120 short runs
// TROPIS_AGENT=codex judges with your own Codex instead
// EVAL_COMPANIES=3 limits it to the first three companies, 12 runs each
// node eval/run.ts export <dir>    write every judging job to a file instead
// node eval/run.ts report <dir>    score the answers found beside those files
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runnerFor } from "../src/agents.ts";
import { check, pendingJobs, prompt, schema, type Job, type Runner } from "../src/judge.ts";
import { hash, Store } from "../src/store.ts";
import { view } from "../src/view.ts";
import { companies as all, type Company } from "./companies.ts";

const companies = all.slice(0, Number(process.env.EVAL_COMPANIES ?? all.length));
const LABEL = { F: "fits", N: "doesnt_fit", U: "upkeep", T: "cant_tell" } as const;
const [mode = "claude", dir = "eval/out"] = process.argv.slice(2);

function setUp(work: Company, strategy: Company) {
  const store = new Store(mkdtempSync(join(tmpdir(), "tropis-eval-")));
  const line = (text: string) => ({ text, source: { kind: "guessed" as const, note: "eval" } });
  store.saveDraft({ company: strategy.name, values: [], goal: null, mission: line(strategy.mission), challenge: line(strategy.challenge), number: line("Weekly use"), choices: strategy.choices.map(line), wontDo: strategy.wontDo.map(line) });
  store.confirm();
  const labelled = work.changes.map((text) => {
    const [title, note] = text.slice(2).split("|");
    return { title, note, label: LABEL[text[0] as keyof typeof LABEL] };
  });
  store.saveChanges(labelled.map((c) => ({ title: c.title, note: c.note, commits: [], date: "2026-12-01" })));
  return { store, labelled };
}

const sets = {
  known: companies.map((c) => setUp(c, c)),
  wrong: companies.map((c, i) => setUp(c, companies[(i + 1) % companies.length])),
};
const idOf = (set: string, job: Job) => `${set}-run${job.run}-${job.task}-${hash(job)}`;

const fromFiles = (set: string): Runner => async (job) => JSON.parse(readFileSync(join(dir, `${idOf(set, job)}.answers.json`), "utf8")).answers;

if (mode === "export") {
  mkdirSync(dir, { recursive: true });
  for (const [set, list] of Object.entries(sets)) {
    for (const { store } of list) {
      // The choice-against-mission check is not part of this measurement.
      for (const { job } of pendingJobs(store).filter((p) => p.job.task === "fit")) {
        writeFileSync(join(dir, `${idOf(set, job)}.job.txt`), `${prompt(job)}\n\nReply with JSON matching this schema:\n${JSON.stringify(schema(job))}\n`);
      }
    }
  }
  process.exit(0);
}

for (const [set, list] of Object.entries(sets)) {
  for (const { store } of list) {
    const judge = mode === "report" ? fromFiles(set) : runnerFor();
    // Only the fit of the changes is measured here.
    const runner: Runner = async (job) => (job.task === "fit" ? judge(job) : job.items.map((i) => ({ item: i.id, verdict: "cant_tell" as const })));
    await check(store, runner);
  }
}

const results = (set: keyof typeof sets) =>
  sets[set].flatMap(({ store, labelled }, i) => {
    const seen = view(store).changes;
    return labelled.map((c) => ({ ...c, company: companies[i].name, ...(({ verdict, confidence }) => ({ verdict, confidence }))(seen.find((s) => s.title === c.title)!) }));
  });
const percent = (part: unknown[], of: unknown[]) => (of.length ? `${part.length} of ${of.length} (${Math.round((100 * part.length) / of.length)}%)` : "none");

const known = results("known");
const high = known.filter((c) => c.confidence === "high");
console.log("Known answers");
console.log("  answered:", percent(known.filter((c) => c.verdict), known));
console.log("  high confidence that matches the label:", percent(high.filter((c) => c.verdict === c.label), high), "(needs 90%)");
console.log("  all answers that match the label:", percent(known.filter((c) => c.verdict === c.label), known));
for (const c of known.filter((c) => c.verdict !== c.label)) console.log(`    ${c.company}: ${c.title}: label ${c.label}, tool ${c.verdict} (${c.confidence})`);

const work = results("wrong").filter((c) => c.label === "fits" || c.label === "doesnt_fit");
console.log("Another company's strategy (product work only)");
for (const verdict of ["fits", "doesnt_fit", "upkeep", "cant_tell"]) console.log(`  ${verdict}:`, percent(work.filter((c) => c.verdict === verdict), work));
