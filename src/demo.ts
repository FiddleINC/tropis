import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { check, type Runner } from "./judge.ts";
import { Store } from "./store.ts";
import type { FitVerdict } from "./types.ts";

// A made-up invoicing company. Its answers are written by hand, not by an AI.
type Row = [string, FitVerdict[], string | null, string];
const f = (v: FitVerdict): FitVerdict[] => [v, v, v];
const rows: Row[] = [
  ["The first invoice comes already filled in", f("fits"), "c1", "A filled-in example could be mistaken for a real invoice."],
  ["Added a logo maker", f("doesnt_fit"), "w1", "A logo makes an invoice look professional, which may help it get paid."],
  ["Sign-up takes two steps instead of five", f("fits"), "c1", "Sign-up happens before the first invoice and is not part of it."],
  ["A polite reminder goes out when an invoice is late", f("fits"), "c2", "Some people do not want software writing to their clients."],
  ["Invite a colleague to your account", ["doesnt_fit", "doesnt_fit", "fits"], "w2", "It could be an accountant helping one person, not a team."],
  ["Reminders arrive on the right day outside Europe", f("upkeep"), null, "Getting paid faster also depends on this."],
  ["Clients can pay by card from the invoice", f("fits"), "c2", "Card fees may put off the people this is for."],
  ["Updated the libraries with security warnings", f("upkeep"), null, "Nothing a user would notice changed."],
  ["A dashboard of income by month", ["doesnt_fit", "doesnt_fit", "doesnt_fit"], "c3", "Seeing income could help someone chase what is owed."],
  ["Client name is remembered from the last invoice", f("fits"), "c1", "It only helps from the second invoice on."],
  ["Dark mode", f("doesnt_fit"), "c3", "People who invoice late at night may find it easier."],
  ["Fewer fields on the invoice form", ["fits", "fits", "fits"], "c3", "A removed field may be one a tax office requires."],
  ["Refactored the export code", ["upkeep", "upkeep", "cant_tell"], null, "The commit does not say whether exports behave the same."],
  ["New landing page", ["cant_tell", "fits", "doesnt_fit"], null, "The facts do not say what the page now promises."],
];

const README = `Ledgerly exists so people who work alone get paid for their work without fear or chasing.
By 2045, everyone in Europe who works alone is paid within a week.
We never sell a customer's data. Someone who pays late still deserves respect. You see the cost before you agree to it.
We don't build design tools.
`;

export async function demo(): Promise<{ store: Store; runner: Runner }> {
  const root = mkdtempSync(join(tmpdir(), "tropis-demo-"));
  writeFileSync(join(root, "README.md"), README);
  const store = new Store(root);
  const written = (quote: string) => ({ kind: "written" as const, file: "README.md", quote });
  const guessed = (note: string) => ({ kind: "guessed" as const, note });
  store.saveDraft({
    company: "Ledgerly",
    values: [
      { text: "A customer’s data is never sold", source: written("We never sell a customer's data.") },
      { text: "The person who pays late is still treated with respect", source: written("Someone who pays late still deserves respect.") },
      { text: "Say the cost before anyone agrees to it", source: written("You see the cost before you agree to it.") },
    ],
    mission: { text: "People who work alone get paid for their work without fear or chasing.", source: written("get paid for their work without fear or chasing") },
    goal: { text: "By 2045, everyone in Europe who works alone is paid within a week.", source: written("By 2045, everyone in Europe who works alone is paid within a week.") },
    challenge: { text: "Many new users leave before they send a first invoice.", source: guessed("Six recent changes work on the first session.") },
    choices: [
      { text: "Make the first invoice effortless", source: guessed("Most changes in the last two months.") },
      { text: "Get invoices paid faster", source: guessed("Reminders and card payments.") },
      { text: "Remove steps before adding features", source: guessed("Several commits remove fields and settings.") },
    ],
    wontDo: [
      { text: "Design tools", source: written("We don't build design tools.") },
      { text: "Accounts for teams", source: guessed("A team feature was removed in October.") },
    ],
    number: { text: "New users who send an invoice in their first week", source: guessed("The only number the code records.") },
  });
  store.saveChanges(rows.map(([title], i) => ({ title, commits: [], date: `2026-12-${String(22 - i).padStart(2, "0")}` })));
  const runner: Runner = async (job) => {
    await new Promise((done) => setTimeout(done, 600));
    return job.items.map((item) => {
      if (job.task === "words") return { item: item.id, verdict: "meets" };
      if (job.task === "mission") return { item: item.id, verdict: "serves", line: "m", quote: job.lines[0].text, against: "" };
      const [, verdicts, id, against] = rows.find(([title]) => title === item.title)!;
      const verdict = verdicts[job.run - 1];
      const kind = verdict === "fits" ? "choice" : "doesnt";
      const line = job.lines.find((l) => l.id === id && (kind !== "choice" || l.kind === "choice")) ?? job.lines.find((l) => l.kind === "choice");
      const needs = verdict === "fits" || verdict === "doesnt_fit";
      return { item: item.id, verdict, line: needs ? line!.id : null, quote: needs ? line!.text : "", against };
    });
  };
  await check(store, runner);
  return { store, runner };
}
