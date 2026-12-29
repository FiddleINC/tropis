import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { check, type RawAnswer, type Runner } from "./judge.ts";
import { Store } from "./store.ts";
import type { AreaId, FactSource, NewContext, NewFact, RunVerdict } from "./types.ts";
import { keep } from "./view.ts";

// A made-up invoicing company. Its answers are written by hand, not by an AI.
type Row = [title: string, runs: RunVerdict[], line: string | null, why: string, against: string, who: string];
const f = (v: RunVerdict): RunVerdict[] => [v, v, v];
const rows: Row[] = [
  ["The first invoice comes already filled in", f("fits"), "c1", "A new user sends a first invoice without typing it.", "A filled-in example could be mistaken for a real invoice.", "New users"],
  ["Added a logo maker", f("doesnt_fit"), "w1", "It lets people draw a logo, which is a design tool.", "A logo makes an invoice look professional, which may help it get paid.", "People who want a logo"],
  ["Sign-up takes two steps instead of five", f("fits"), "c1", "New users reach their first invoice sooner.", "Sign-up happens before the first invoice and is not part of it.", "New users"],
  ["A polite reminder goes out when an invoice is late", f("fits"), "c2", "People who are owed money no longer have to ask for it.", "Some people do not want software writing to their clients.", "People who are owed money"],
  ["Invite a colleague to your account", ["doesnt_fit", "doesnt_fit", "fits"], "w2", "It turns one person's account into one for a team.", "It could be an accountant helping one person, not a team.", "People who work with a colleague"],
  ["Reminders arrive on the right day outside Europe", f("upkeep"), null, "It keeps the reminders people already have on time.", "Getting paid faster also depends on this.", "People who invoice from outside Europe"],
  ["Clients can pay by card from the invoice", f("fits"), "c2", "A client can pay the moment the invoice arrives.", "Card fees may put off the people this is for.", "Clients who receive an invoice"],
  ["Updated the libraries with security warnings", f("upkeep"), null, "It keeps the product safe to use.", "Nothing a user would notice changed.", "Everyone who uses the product"],
  ["A dashboard of income by month", f("uncovered"), null, "People can see what they earned each month, which no choice asks for.", "Seeing income could help someone chase what is owed.", "People who work alone"],
  ["Client name is remembered from the last invoice", f("fits"), "c1", "Returning users type less on every invoice.", "It only helps from the second invoice on.", "People who invoice again"],
  ["Dark mode", f("uncovered"), null, "It changes how the app looks, and no choice asks for that.", "People who invoice late at night may find it easier.", ""],
  ["Fewer fields on the invoice form", f("fits"), "c3", "People fill in less to send the same invoice.", "A removed field may be one a tax office requires.", "People who send invoices"],
  ["Refactored the export code", ["upkeep", "upkeep", "cant_tell"], null, "It tidies the export people already use.", "The commit does not say whether exports behave the same.", ""],
  ["Wrote to 40 bookkeepers", ["cant_tell", "uncovered", "cant_tell"], null, "The plan does not say what they were offered.", "Bookkeepers already pay for 12 accounts, so it could be a new direction.", "Bookkeepers"],
];
// What the same company shipped before its review in November.
const earlier: Row[] = [
  ["Invoices can be sent from a phone", f("fits"), "c2", "People send the invoice when the work is done, not days later.", "Few invoices are written on a phone.", "People who work away from a desk"],
  ["A template with six colour themes", f("doesnt_fit"), "w1", "Choosing colours is design work, not invoicing.", "A tidy invoice may look more trustworthy.", "People who care how an invoice looks"],
  ["Tax numbers are filled in for you", f("fits"), "c1", "A new user no longer has to look the number up.", "It only helps in countries with a public register.", "New users"],
  ["Removed the project tracker", f("fits"), "c3", "One part fewer between opening the app and sending an invoice.", "Some people used it to plan their work.", "People who send invoices"],
  ["Fixed rounding on invoices with tax", f("upkeep"), null, "It makes a feature people already have correct.", "Nobody had reported it.", "People who charge tax"],
  ["Several people can edit one invoice", f("doesnt_fit"), "w2", "It is made for teams that share an account.", "A bookkeeper could check an invoice before it goes out.", "Teams"],
];
const WHO = "Decide who comes first: people who work alone or bookkeepers";
/** What the three advisers would say about each kind of candidate. */
const ADVICE: [kind: string, about: string, text: string, why: string, next: string, means: string, second: string, secondWhy: string, evidence: string[]][] = [
  ["choose", "", WHO, "Bookkeepers already pay for 12 of 41 accounts, although nothing was built for them. Everything else you build next depends on which of the two it is for.", "Read what the bookkeepers you wrote to answered, then choose.", "Work on the first invoice waits a few days.", "Test this before building more on it: Getting paid sooner", "What to test depends on whom you choose.", ["12 are paid by a bookkeeper for a client", "Bookkeepers sign up for several clients at once. Nothing was built for them", "29 of 41 paying accounts belong to the person who sends the invoices"]],
  ["test", "Getting paid sooner", "Find out whether reminders make people stay before building more of them", "Two finished features rest on people paying to be paid sooner. So far that comes from six calls, not from what anyone does.", "Compare how long accounts with and without reminders stay.", "New work on payments waits until you know.", "Carry on as planned", "The first invoice can go on, because it doesn’t depend on this.", ["Not having to ask a client for money twice", "A polite reminder goes out when an invoice is late", "Clients can pay by card from the invoice"]],
  ["proceed", "", "Carry on with the first invoice", "People who send one invoice come back, and nothing found speaks against the plan.", "Look at where new users stop before they send it.", "Nothing new is started meanwhile.", "", "", ["7 of 10 people who send a first invoice send a second one", "Make the first invoice effortless"]],
];
/** The best case against each assessment. */
const CRITICS: Record<string, { whys: string[]; change: string; weak: string[] }> = {
  "Getting paid sooner is worth money to people who work alone": { whys: ["Everyone wants to be paid sooner, but nobody in those six calls said it is why they pay for Ledgerly.", "Six calls say little about the other paying accounts.", "People may ask twice less often because clients changed, not because of reminders."], change: "People who switch reminders on stay longer than people who don’t.", weak: ["few"] },
  "Bookkeepers want one tool for all their clients": { whys: ["They already sign up for several clients at once, so the tool may be good enough for them as it is.", "Bookkeepers often work in the program their client chose.", "Nothing finished depends on it yet except one round of letters."], change: "Bookkeepers who replied ask for something Ledgerly can’t do yet.", weak: [] },
  "People who send one invoice keep using Ledgerly": { whys: ["A second invoice can follow within days, so it doesn’t show that anyone stays for months.", "The number leaves out everyone who never sent a first invoice.", "Three of ten still stop after one invoice."], change: "Most of those people send nothing in the month after their second invoice.", weak: [] },
  [WHO]: { whys: ["Most accounts are still people who work alone, so nothing breaks if this waits a month.", "Twelve accounts may be a few bookkeepers with many clients.", "Fixing the first invoice helps both groups."], change: "The bookkeepers who signed up leave again within two months.", weak: ["early"] },
  "": { whys: ["Both groups send the same invoices, so one product may serve them both for a while.", "A bookkeeper’s client may well be someone who works alone.", "One month of sign-ups can be chance."], change: "Bookkeepers stop signing up when nobody writes to them.", weak: ["early"] },
};
const OUTSIDE = "Wrote to 40 bookkeepers";
const EARNINGS = "Help people see what they earn";

const README = `Ledgerly exists so people who work alone get paid for their work without fear or chasing.
By 2045, everyone in Europe who works alone is paid within a week.
We never sell a customer's data. Someone who pays late still deserves respect. You see the cost before you agree to it.
We don't build design tools.
This year two things come first: the first invoice should take no effort, and invoices should be paid faster.
`;

export async function demo(): Promise<{ store: Store; runner: Runner }> {
  const root = mkdtempSync(join(tmpdir(), "tropis-demo-"));
  writeFileSync(join(root, "README.md"), README);
  // No Git here, so the changelog says what was released.
  const log = (...releases: string[]) => writeFileSync(join(root, "CHANGELOG.md"), releases.map((r) => `## ${r}\n`).join("\n"));
  log("2.6.0 - 2026-11-20", "2.5.0 - 2026-11-08");
  const store = new Store(root);
  const written = (quote: string) => ({ kind: "written" as const, file: "README.md", quote, since: "2026-08-15" });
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
      { text: "Make the first invoice effortless", source: written("the first invoice should take no effort") },
      { text: "Get invoices paid faster", source: written("invoices should be paid faster") },
      { text: "Remove steps before adding features", source: guessed("Several commits remove fields and settings.") },
    ],
    wontDo: [
      { text: "Design tools", source: written("We don't build design tools.") },
      { text: "Accounts for teams", source: guessed("A team feature was removed in October.") },
    ],
    number: { text: "New users who send an invoice in their first week", source: guessed("The only number the code records.") },
  });
  const seen = (text: string, from: FactSource, where: string, date: string, quote?: string): NewFact => ({ text, how: { kind: "observed", from, where, date, quote } });
  const guess = (text: string, because: string, from: string): NewFact => ({ text, how: { kind: "inferred", because, from } });
  const told = (text: string, date: string, quote: string): NewFact => ({ text, how: { kind: "stated", date, quote } });
  const about = (id: AreaId, ...facts: NewFact[]) => ({ about: id, facts });
  const november: NewContext = {
    payer: "same",
    areas: [
      about("customer", seen("People who work alone and send their own invoices", "file", "README.md", "2026-04-02", "people who work alone")),
      about("buyer", seen("The person who sends the invoices pays for the account", "payments", "Subscriptions", "2026-11-20")),
      about("value", seen("Not having to ask a client for money twice", "meetings", "Six customer calls", "2026-11-12")),
      about("stage", seen("18 paying accounts, 3 more than a month before", "payments", "Subscriptions", "2026-11-20")),
      about("goals", told("The money lasts until September 2027", "2026-11-24", "We can pay ourselves until September 2027.")),
      about("alternatives", seen("Most people used a spreadsheet and their own e-mail before", "meetings", "Six customer calls", "2026-11-12")),
    ],
    sources: [{ type: "file", where: "README.md", read: true }, { type: "payments", where: "Subscriptions", read: true }, { type: "meetings", where: "Six customer calls", read: true }],
  };
  // A month later only what changed is sent.
  const december: NewContext = {
    payer: "mixed",
    areas: [
      about("buyer", seen("29 of 41 paying accounts belong to the person who sends the invoices", "payments", "Subscriptions", "2026-12-21"), seen("12 are paid by a bookkeeper for a client", "payments", "Subscriptions", "2026-12-21")),
      about("stage", seen("41 paying accounts, 23 more than in November", "payments", "Subscriptions", "2026-12-21")),
      { ...about("traction", seen("7 of 10 people who send a first invoice send a second one", "analytics", "Returning users", "2026-12-20"), seen("Half of the new users never come back", "documents", "Monthly report", "2026-05-31")), conflict: "The report counts everyone who signs up. The analytics count only those who sent an invoice." },
      about("outside", guess("E-invoices are becoming a duty for more small businesses", "Two customers asked for the new format.", "customer calls in December")),
      about("tension", guess("The work reaches people after their first invoice, but the main challenge is before it", "New users leave before the first invoice, and the reminders and the dashboard only help later.", "the last 14 changes")),
      about("surprise", seen("Bookkeepers sign up for several clients at once. Nothing was built for them", "payments", "Subscriptions", "2026-12-21")),
    ],
    sources: [...november.sources, { type: "analytics", where: "Returning users", read: true }, { type: "documents", where: "Monthly report", read: true }, { type: "documents", where: "December plan", read: true }, { type: "crm", where: "", read: false, note: "Your coding agent has no access to it" }],
  };
  store.saveContext(november, "2026-11-24");
  let first = true;
  const runner: Runner = async (job) => {
    if (!first) await new Promise((done) => setTimeout(done, 600));
    return job.items.map((item) => {
      if (job.task === "words") return { item: item.id, verdict: "meets" };
      if (job.task === "mission") return { item: item.id, verdict: "serves", line: "m", quote: job.lines[0].text, against: "" };
      if (job.task === "goal") {
        const from = (...texts: string[]) => job.evidence!.filter((e) => texts.includes(e.text)).map((e) => e.id);
        return { item: item.id, verdict: "goals", goals: [
          { text: "Everyone in Europe who works alone is paid within a week.", evidence: [job.evidence![0].id, ...from("Get invoices paid faster")] },
          { text: "No one who works alone ever has to ask a client for their money twice.", evidence: [job.evidence![0].id, ...from("Not having to ask a client for money twice")] },
        ] };
      }
      if (job.task === "gap") {
        const about = job.work!.filter((w) => w.title === "A dashboard of income by month").map((w) => w.id);
        return { item: item.id, verdict: about.length ? "ask" : "nothing", why: "You built a dashboard of income by month. Should Ledgerly also help people understand their income, not only get paid?", against: "A yes takes time from getting invoices paid faster.", better: EARNINGS, changes: about };
      }
      if (job.task === "proof") return { item: item.id, ...(item.facts.startsWith("7 of 10 people") ? { verdict: "shows" } : { verdict: "hints", why: "It comes from what people said, not from what they pay for." }) };
      if (job.task === "challenge") {
        const { whys, ...rest } = CRITICS[item.title] ?? CRITICS[""];
        return { item: item.id, verdict: job.run === 3 && item.title.startsWith("Bookkeepers want") ? "falls" : "stands", why: whys[job.run - 1], ...rest };
      }
      if (job.task === "advice") {
        const [kind, about] = ADVICE.find(([k, title]) => job.candidates!.some((c) => c.kind === k && c.title.includes(title))) ?? [];
        const [, , text, why, next, means, second, secondWhy, texts] = ADVICE.find(([k]) => k === kind)!;
        const id = (title: string) => job.candidates!.find((c) => title && c.title.includes(title))?.id ?? null;
        return { item: item.id, verdict: "one", depends: kind === "choose" ? "If most bookkeepers you wrote to say no, stay with people who work alone." : "", about: job.candidates!.find((c) => c.kind === kind && c.title.includes(about!))!.id, text, why, next, means, second: id(second), secondWhy, evidence: job.evidence!.filter((e) => texts.includes(e.text)).map((e) => e.id) };
      }
      if (job.task === "bets") {
        const ids = (...texts: string[]) => job.evidence!.filter((e) => texts.includes(e.text)).map((e) => e.id);
        const does = (...texts: string[]) => ids(...texts).map((id) => ({ id, shows: "does" as const }));
        const says = (...texts: string[]) => ids(...texts).map((id) => ({ id, shows: "says" as const }));
        return { item: item.id, verdict: "bets", bets: [
          { text: "Getting paid sooner is worth money to people who work alone", rests: ids("Get invoices paid faster", "A polite reminder goes out when an invoice is late", "Clients can pay by card from the invoice"), matters: "Two of the features shipped this month depend on it.", for: says("Not having to ask a client for money twice"), against: [], limits: "It comes from six calls in November.", settle: "See how many paying accounts have reminders switched on, and whether they stay longer.", ask: "Has anyone said they would leave if reminders went away?", about: "traction", where: ["analytics", "payments"], accepted: [] },
          { text: "Bookkeepers want one tool for all their clients", rests: ids(OUTSIDE), matters: "You wrote to 40 of them before knowing what they need.", for: [], against: [], limits: "", settle: "Read the answers of the bookkeepers who replied.", ask: "What did the bookkeepers who signed up tell you?", about: "value", where: ["crm"], accepted: [] },
          { text: "People who send one invoice keep using Ledgerly", rests: ids("Make the first invoice effortless", "Client name is remembered from the last invoice"), matters: "An easier first invoice only pays off if people come back.", for: does("7 of 10 people who send a first invoice send a second one"), against: [], limits: "It says nothing about a third invoice.", settle: "", ask: "", about: "traction", where: ["analytics"], accepted: [] },
        ].filter((b) => b.rests.length) as RawAnswer["bets"] };
      }
      if (job.task === "choice") {
        const ids = (...texts: string[]) => job.evidence!.filter((e) => texts.includes(e.text)).map((e) => e.id);
        const bookkeepers = ids("12 are paid by a bookkeeper for a client", "Bookkeepers sign up for several clients at once. Nothing was built for them", OUTSIDE);
        if (!bookkeepers.length || job.evidence!.some((e) => e.known === "said by the founder" && e.text.includes("Who comes first?"))) return { item: item.id, verdict: "none" };
        return {
          item: item.id, verdict: "open", why: "Ledgerly is for people who work alone, but bookkeepers now pay for 12 of 41 accounts and you wrote to 40 more. Who comes first?",
          against: "12 accounts in one month is a small sample, and nobody asked these bookkeepers what they need.",
          options: [
            { text: "People who work alone first", means: "You stop writing to bookkeepers and build nothing for them.", line: "Serve people who work alone first", wont: "Tools for bookkeepers", evidence: ids("Make the first invoice effortless", "29 of 41 paying accounts belong to the person who sends the invoices") },
            { text: "Bookkeepers first", means: "An easy first invoice no longer comes first, because a bookkeeper sets it up.", line: "Serve bookkeepers with several clients first", wont: "", evidence: bookkeepers },
          ],
        };
      }
      let [, verdicts, id, why, against, who] = [...rows, ...earlier].find(([title]) => title === item.title)!;
      // The owner may say yes to the question, and then the dashboard has a choice to serve.
      const added = job.lines.find((l) => l.text === EARNINGS);
      if (added && item.title === "A dashboard of income by month") [verdicts, id, why] = [f("fits"), added.id, "People can see what they earned each month."];
      const verdict = verdicts[job.run - 1];
      const kind = verdict === "fits" ? "choice" : "wont";
      const line = job.lines.find((l) => l.id === id && l.kind === kind) ?? job.lines.find((l) => l.kind === kind);
      // A check that disagrees gives the other side as its reason.
      const said = verdicts.filter((v) => v === verdict).length > 1 ? why : against;
      const needs = verdict === "fits" || verdict === "doesnt_fit";
      return { item: item.id, verdict, line: needs ? line!.id : null, quote: needs ? line!.text : "", why: said, against, who };
    });
  };
  const released = (date: string) => (date <= "2026-11-08" ? "2.5.0" : date <= "2026-11-20" ? "2.6.0" : date <= "2026-12-14" ? "2.7.0" : date <= "2026-12-20" ? "2.8.0" : "2.9.0");
  const dated = (list: Row[], day: (i: number) => string) => list.map(([title], i) => ({ title, commits: [], date: day(i), ...(title === OUTSIDE ? { evidence: { type: "documents" as const, where: "December plan" } } : { release: released(day(i)) }) }));
  store.startReview(dated(earlier, (i) => `2026-11-${String(20 - i * 3).padStart(2, "0")}`), [], "2026-11-24");
  await check(store, runner);
  keep(store, "2026-11-24");
  first = false;
  store.saveContext(december, "2026-12-23");
  log("2.9.0 - 2026-12-22", "2.8.0 - 2026-12-20", "2.7.0 - 2026-12-14", "2.6.0 - 2026-11-20", "2.5.0 - 2026-11-08");
  store.startReview(dated(rows, (i) => `2026-12-${String(22 - i).padStart(2, "0")}`), [], "2026-12-23");
  await check(store, runner);
  keep(store);
  return { store, runner };
}
