import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { candidates } from "../src/advice.ts";
import { demo } from "../src/demo.ts";
import { reply } from "../src/interview.ts";
import { check, validate, type Job, type RawAnswer } from "../src/judge.ts";
import { servePage } from "../src/page/server.ts";
import { Store } from "../src/store.ts";
import type { AreaId, NewContext, NewFact } from "../src/types.ts";
import { keep, pastView, view } from "../src/view.ts";
import { draft, fakeRunner, project } from "./helpers.ts";

const seen = (text: string, date = "2098-12-20"): NewFact => ({ text, how: { kind: "observed", from: "payments", where: "Report", date } });
const facts = (areas: Partial<Record<AreaId, NewFact[]>>, read = true): NewContext => ({ payer: "unknown", areas: Object.entries(areas).map(([about, facts]) => ({ about: about as AreaId, facts })), sources: [{ type: "payments", where: "Report", read }] });
const PAY = facts({ customer: [seen("Freelancers send the invoices")], traction: [seen("30 of 40 freelancers paid for reminders"), seen("25 of them paid again")] });

type Say = Partial<RawAnswer> & { verdict: RawAnswer["verdict"] };
/** An adviser that picks a kind of candidate and rests on the first two findings. */
const pick = (kind: string, more: Partial<RawAnswer> = {}) => (job: Job): Say => {
  const about = job.candidates!.find((c) => c.kind === kind)?.id;
  return { verdict: "one", about, text: `Do the ${kind} thing`, why: "It decides the rest.", next: "Look at it today.", means: "Other work waits.", second: null, secondWhy: "", evidence: job.evidence!.filter((e) => e.what === "business").slice(0, 3).map((e) => e.id), ...more };
};
const byRun = (...kinds: string[]) => (job: Job) => pick(kinds[job.run - 1])(job);
const bet = (job: Job): Say => ({ verdict: "bets", bets: [{ text: "Freelancers will pay for reminders", rests: ["c2"], matters: "Two changes depend on it.", limits: "", settle: "Ask five users to pay.", ask: "", where: ["payments"], for: [], against: [], accepted: [] }] });

async function setup(adviser: (job: Job) => Say, { context = PAY, critic, bets = bet, before, date = "2099-01-01", adviserFacts }: { adviserFacts?: string[]; context?: NewContext | null; critic?: (job: Job, title: string) => Say; bets?: (job: Job) => Say; before?: (store: Store) => void; date?: string } = {}) {
  const store = new Store(project());
  store.saveDraft(draft());
  if (context) store.saveContext(context, "2098-12-21");
  before?.(store);
  store.saveChanges([{ title: "Reminders by text message", commits: [], date }]);
  const runner = fakeRunner(() => ({ verdict: "fits", who: "Freelancers" }), undefined, undefined, undefined, bets, undefined, critic, adviserFacts ? (job) => ({ ...adviser(job), evidence: job.evidence!.filter((e) => adviserFacts.some((t) => e.text.startsWith(t))).map((e) => e.id) }) : adviser);
  await check(store, runner);
  return { store, runner, advice: view(store).advice, asked: runner.jobs.filter((j) => j.task === "advice") };
}

test("three advisers choose between what was found, each in another order", async () => {
  const { advice, asked, store } = await setup(pick("proceed"));
  assert.equal(asked.length, 3);
  assert.equal(new Set(asked.map((j) => j.candidates!.map((c) => c.id).join())).size, 3);
  assert.deepEqual(asked[0].candidates!.map((c) => c.id).sort(), candidates(store).map((c) => c.id).sort());
  assert.deepEqual([advice!.kind, advice!.text, advice!.why, advice!.next, advice!.means], ["proceed", "Do the proceed thing", "It decides the rest.", "Look at it today.", "Other work waits."]);
  assert.match(advice!.evidence[0].from, /payments/i);
  assert.ok(advice!.runs.every((r) => r.same));
});

test("nothing is recommended while nothing is known about the business", async () => {
  const { advice, asked } = await setup(pick("proceed"), { context: null });
  assert.equal(advice, null);
  assert.equal(asked.length, 0);
});

test("only findings can be recommended", async () => {
  const kinds = (store: Store) => candidates(store).map((c) => c.kind);
  assert.deepEqual(kinds((await setup(pick("proceed"))).store), ["test", "wait", "proceed"]);
  assert.deepEqual(kinds((await setup(pick("proceed"), { bets: () => ({ verdict: "none" }), date: "2098-10-01", before: (s) => s.confirm() })).store).filter((k) => k !== "wait"), ["proceed"]);
  const surprise = facts({ customer: [seen("Freelancers send the invoices")], surprise: [seen("Bookkeepers sign up for several clients")] });
  assert.ok(kinds((await setup(pick("opportunity"), { context: surprise })).store).includes("opportunity"));
  const wrong = await setup((job) => ({ ...pick("proceed")(job), about: "r99" }));
  assert.equal(wrong.advice!.kind, "unsure", "an adviser can't add a direction of its own");
});

test("evidence against a bet asks to act on it, not to test it again", async () => {
  const context = facts({ customer: [seen("Freelancers send the invoices")], traction: [seen("28 of 30 cancelled reminders")] });
  const against = (job: Job): Say => { const [raw] = bet(job).bets!; return { verdict: "bets", bets: [{ ...raw, against: [{ id: job.evidence!.find((e) => e.text.startsWith("28"))!.id, shows: "does" }] }] }; };
  const { store } = await setup(pick("rethink"), { context, bets: against });
  assert.deepEqual(candidates(store).map((c) => c.kind).filter((k) => k === "rethink" || k === "test"), ["rethink"]);
});

test("a bet the critics reject is no ground for advice", async () => {
  const { store } = await setup(pick("proceed"), { critic: (_, title) => ({ verdict: title.startsWith("Freelancers") ? "falls" : "stands", why: "The plan doesn't need it." }) });
  assert.ok(!candidates(store).some((c) => c.kind === "test"));
});

test("most advisers win, and when all differ the most consequential comes first and it says so", async () => {
  const two = await setup(byRun("proceed", "test", "proceed"));
  assert.equal(two.advice!.kind, "proceed");
  assert.deepEqual(two.advice!.runs.map((r) => r.same), [true, false, true]);
  const none = await setup(byRun("proceed", "wait", "test"));
  assert.equal(none.advice!.kind, "test");
  assert.ok(none.advice!.strength!.limits.includes("not all three advisers put it first"));
});

test("a recommendation the critics reject makes room for the next, and if none stands it says so", async () => {
  const rejects = (...words: string[]) => (_: Job, title: string): Say => ({ verdict: words.some((w) => title.includes(w)) ? "falls" : "stands", why: "Something else matters more." });
  const next = await setup(byRun("proceed", "proceed", "test"), { critic: rejects("proceed") });
  assert.equal(next.advice!.kind, "test");
  assert.equal(next.asked.length, 3, "the advisers aren't asked again");
  const none = await setup(byRun("proceed", "proceed", "test"), { critic: rejects("proceed", "test") });
  assert.equal(none.advice!.kind, "unsure");
  assert.match(none.advice!.why, /didn’t hold up/);
  assert.deepEqual([none.advice!.next, none.advice!.evidence.length], ["", 0]);
  assert.equal(none.advice!.runs.length, 3, "what they said can still be read");
  assert.equal(none.advice!.rejected!.against, "Something else matters more.", "and why it fell");
  assert.deepEqual(next.advice!.rejected, { text: "Do the proceed thing", against: "Something else matters more." }, "the page can say what most advisers wanted");
  assert.equal((await setup(pick("proceed"))).advice!.rejected, null);
});

test("a number nobody found drops the advice, but a day and a real number may stay", async () => {
  const { asked } = await setup(pick("proceed"));
  const job = asked[0];
  const said = (why: string) => validate(job, { item: "advice", ...pick("proceed", { why })(job) } as RawAnswer).verdict;
  assert.equal(said("30 of 40 freelancers paid."), "one");
  assert.equal(said("30 of 40 paid by 20 December 2098."), "one");
  assert.equal(said("75% of freelancers paid."), "none");
  const id = job.candidates!.at(-1)!.id.slice(1);
  assert.equal(said(`${id} people left.`), "none", "the number of a list item is no finding");
});

test("it is strong only when customers do it and every adviser agrees", async () => {
  const strong = await setup(pick("proceed"), { before: (s) => s.confirm() });
  assert.equal(strong.advice!.strength!.level, "strong");
  const test = await setup(pick("test"), { before: (s) => s.confirm() });
  assert.equal(test.advice!.strength!.level, "fair", "what has to be tested is not known yet, however sure the rest is");
  assert.deepEqual(test.advice!.strength!.limits, ["what you would test isn’t known yet"]);
  const plan = await setup(pick("proceed", { evidence: [] }));
  assert.equal(plan.advice!.strength!.level, "thin");
  assert.ok(plan.advice!.strength!.limits.includes("it rests on plans, work or words, not on what customers do"));
});

test("a draft strategy and an open question are named as what can still change it", async () => {
  const { advice, store, asked } = await setup(pick("proceed"), { context: facts({ traction: [seen("30 of 40 freelancers paid")] }) });
  assert.equal(advice!.open.draft, true);
  const who = "Who is this for first, and who is it not for?";
  assert.equal(advice!.open.questions[0], who);
  assert.equal(asked[0].questions![0], who, "the advisers know what could turn it round");
  store.confirm();
  assert.equal(view(store).advice?.open.draft ?? false, false);
});

test("what comes second is named only with a reason", async () => {
  const second = (secondWhy: string) => setup((job) => pick("proceed", { second: job.candidates!.find((c) => c.kind === "test")!.id, secondWhy })(job));
  assert.deepEqual((await second("It can wait a week.")).advice!.second, { text: "Test this before building more on it: Freelancers will pay for reminders", why: "It can wait a week." });
  assert.equal((await second("")).advice!.second, null);
});

test("new facts have the advice worked out again, and the same ones don't", async () => {
  const { store, runner } = await setup(pick("proceed"));
  const count = () => runner.jobs.filter((j) => j.task === "advice").length;
  await check(store, runner);
  assert.equal(count(), 3);
  store.saveContext(facts({ customer: [seen("Freelancers send the invoices")], traction: [seen("Only 3 paid again")] }), "2098-12-22");
  assert.equal(view(store).advice, null, "old advice isn't shown with new facts");
  await check(store, runner);
  assert.equal(count(), 6);
});

test("a kept review keeps its advice, and one from before there was any still opens", async () => {
  const { store } = await setup(pick("proceed"));
  keep(store, "2099-01-02");
  const { all } = store.reviews();
  assert.equal(pastView(all[0]).advice!.text, "Do the proceed thing");
  const dir = join(store.dir, "reviews");
  const file = join(dir, readdirSync(dir)[0]);
  const { advice: _, ...old } = JSON.parse(readFileSync(file, "utf8"));
  writeFileSync(file, JSON.stringify(old));
  assert.equal(store.reviews().unreadable, 0);
  assert.equal(pastView(store.reviews().all[0]).advice, null);
});

test("the demo company gets one recommendation, with what it rests on, the case against and what would change it", async () => {
  const { advice } = view((await demo()).store);
  assert.equal(advice!.kind, "choose");
  assert.equal(advice!.evidence.length, 3);
  assert.ok(advice!.second && advice!.critique!.against && advice!.critique!.change);
  assert.equal(advice!.open.draft, true);
});

test("a trial they started on purpose is something to wait for, not to test", async () => {
  const context = facts({ customer: [seen("Freelancers send the invoices")], goals: [{ text: "The reminder trial is on purpose and ends in March", how: { kind: "stated", date: "2098-12-01", quote: "The reminder trial is on purpose and ends in March" } }] });
  const trial = (job: Job): Say => { const [raw] = bet(job).bets!; return { verdict: "bets", bets: [{ ...raw, accepted: [job.evidence!.find((e) => e.text.includes("on purpose"))!.id] }] }; };
  const { store } = await setup(pick("wait"), { context, bets: trial, date: "2098-10-01" });
  const list = candidates(store);
  assert.ok(!list.some((c) => c.kind === "test"));
  assert.match(list.find((c) => c.kind === "wait")!.facts, /ends in March/);
});

test("guesses alone ask for a direction, and carrying on isn't offered", async () => {
  const { store } = await setup(pick("direction"), { before: (s) => s.saveDraft({ ...draft(), choices: draft().choices.map((c) => ({ ...c, source: { kind: "guessed" as const, note: "Most commits are about this." } })) }) });
  const kinds = candidates(store).map((c) => c.kind);
  assert.ok(kinds.includes("direction") && !kinds.includes("proceed"));
});

test("something under won't do that was done anyway is drift", async () => {
  const { store } = await demo();
  assert.match(candidates(store).find((c) => c.kind === "drift")!.title, /Design tools/);
});

test("what customers only said doesn't make advice strong, unless a check found that they did it", async () => {
  const from = (text: string, from: "meetings" | "documents"): NewFact => ({ text, how: { kind: "observed", from, where: "Notes", date: "2098-12-20" } });
  const said = await setup(pick("proceed"), { context: facts({ customer: [seen("Freelancers send the invoices")], traction: [from("Seven of eight would pay", "meetings"), from("Two said they need it", "meetings")] }), adviserFacts: ["Seven", "Two"] });
  assert.equal(said.advice!.strength!.level, "thin");
  const did = await setup(pick("proceed"), {
    context: facts({ customer: [seen("Freelancers send the invoices")], traction: [from("Nine signed and paid at the fair", "documents")] }), adviserFacts: ["Nine"],
    bets: (job) => { const [raw] = bet(job).bets!; return { verdict: "bets", bets: [{ ...raw, for: [{ id: job.evidence!.find((e) => e.text.startsWith("Nine"))!.id, shows: "does" }] }] }; },
  });
  assert.equal(did.advice!.strength!.level, "fair", "one finding that settles it");
});

test("every question without an answer is named, also when no more are asked", async () => {
  const { store } = await setup(pick("proceed"), { context: { payer: "unknown", areas: [{ about: "buyer", facts: [], question: "Who pays?" }, { about: "stage", facts: [], question: "How far are you?" }], sources: [] } });
  assert.deepEqual(view(store).advice!.open.questions, ["Who is this for first, and who is it not for?", "Who pays?", "How far are you?"]);
});

test("a source that opens up has the advice worked out again, even with the same findings", async () => {
  const { store, runner } = await setup(pick("proceed"), { context: { ...PAY, sources: [...PAY.sources, { type: "crm", where: "Deals", read: false }] } });
  store.saveContext({ ...PAY, sources: [...PAY.sources, { type: "crm", where: "Deals", read: true }] }, "2098-12-21");
  await check(store, runner);
  assert.equal(runner.jobs.filter((j) => j.task === "advice").length, 6);
});

test("a long reason ends with a whole sentence, and what it depends on has a place of its own", async () => {
  const long = `${"People pay and come back. ".repeat(20)}`;
  const { advice } = await setup(pick("proceed", { why: long, depends: "If they stop paying, test the price first." }));
  assert.ok(advice!.why.length <= 300 && advice!.why.endsWith("come back."));
  assert.equal(advice!.depends, "If they stop paying, test the price first.");
  const { advice: words } = await setup(pick("proceed", { why: "pay ".repeat(100) }));
  assert.ok(words!.why.length <= 300 && words!.why.endsWith("pay…"));
});

test("the critics see what the adviser left out, and what nobody has answered", async () => {
  const { runner } = await setup(pick("proceed"), { context: facts({ traction: [seen("30 of 40 freelancers paid"), seen("35 of them left within a month")] }), adviserFacts: ["30 of 40"] });
  const { facts: said } = runner.jobs.findLast((j) => j.task === "challenge")!.items[0];
  const [cited, rest] = said.split("Also known, but not cited:");
  assert.ok(cited.includes("30 of 40") && !cited.includes("35 of them") && rest.includes("35 of them left") && !rest.includes("30 of 40"));
  assert.match(rest, /Not answered yet:\n- Who is this for first/);
});

test("work stops being fresh when a finding or an answer from a later day comes in, not because the page is opened later", async () => {
  const { store, runner } = await setup(pick("proceed"));
  const fresh = () => candidates(store).some((c) => c.kind === "wait");
  store.startReview([{ title: "Reminders by text message", commits: [], date: "2098-12-23", evidence: { type: "documents", where: "Plan" } }], [], "2098-12-24");
  await check(store, runner);
  assert.ok(fresh());
  store.saveContext(PAY, "2099-01-10");
  assert.ok(fresh(), "less than four weeks later");
  store.saveContext(PAY, "2099-02-20");
  assert.ok(!fresh(), "two months later it isn't new any more");
});

test("moving a choice up on the page works the advice out again, because the order is a priority", async (t) => {
  const { store } = await setup(pick("proceed"), { before: (s) => s.confirm() });
  store.saveChanges([{ title: "Bank payouts the same day", commits: [], date: "2099-01-01" }, { title: "A shorter first form", commits: [], date: "2099-01-01" }]);
  const lines = store.current()!.choices;
  const runner = fakeRunner((_, title) => { const line = lines[title.startsWith("Bank") ? 1 : 0]; return { verdict: "fits", line: line.id, quote: line.text, who: "Freelancers" }; }, undefined, undefined, undefined, bet, undefined, undefined, pick("proceed"));
  await check(store, runner);
  const page = await servePage(store, runner);
  t.after(() => page.close());
  const token = /name="token" content="([a-f0-9]+)"/.exec(await (await fetch(page.url)).text())![1];
  const moved = await fetch(page.url + "api/move", { method: "POST", headers: { "x-tropis-token": token }, body: JSON.stringify({ id: "c2" }) });
  assert.equal(moved.status, 200);
  await page.idle();
  assert.equal(view(store).strategy!.choices[0].id, "c2");
  assert.equal(view(store).advice?.kind, "proceed", "without anyone asking for a check");
});

test("a direction that wasn't found is no fact about the company", async () => {
  const { store } = await setup(pick("direction"), { before: (s) => s.saveDraft({ ...draft(), choices: draft().choices.map((c) => ({ ...c, source: { kind: "guessed" as const, note: "Most commits are about this." } })) }) });
  const { facts } = candidates(store).find((c) => c.kind === "direction")!;
  assert.match(facts, /No chosen direction was found in what was read: /);
  assert.match(facts, /may have chosen one/);
  assert.doesNotMatch(facts, /nobody/i);
  assert.match(view(store).strategy!.choices[0].state.why, /^Nothing Tropis read says you chose this/);
});

/** Payments couldn't be read, so nothing says whether anyone pays. */
const blind = (more: Parameters<typeof setup>[1] = {}) => setup(pick("test"), { context: { payer: "unknown", areas: [{ about: "customer", facts: [{ ...seen("Freelancers send the invoices"), how: { kind: "observed", from: "crm", where: "List", date: "2098-12-20" } }] }], sources: [{ type: "payments", where: "Report", read: false }] }, bets: (job) => ({ verdict: "bets", bets: [{ ...bet(job).bets![0], ask: "How many freelancers pay for reminders?" }] }), ...more });

test("what the founder may know is asked before they are told to find it out", async () => {
  const { store, runner, advice } = await blind();
  assert.equal(view(store).bets[0].state, "unknown");
  assert.deepEqual([advice!.kind, advice!.next, advice!.evidence.length], ["ask", "", 0]);
  assert.match(advice!.why, /couldn’t look up[^]*If you don’t/);
  assert.equal(view(store).ask!.question, "How many freelancers pay for reminders?");
  reply(store, view(store).ask!.id, null, true);
  await check(store, runner);
  assert.deepEqual([view(store).advice!.kind, view(store).ask], ["test", null], "they don't know either, so finding out is the advice");
});

test("an answer has the advice worked out again with it", async () => {
  const { store, runner } = await blind();
  reply(store, view(store).ask!.id, "About 300 freelancers pay", true);
  await check(store, runner);
  assert.ok(runner.jobs.findLast((j) => j.task === "advice")!.evidence!.some((e) => e.text.includes("300 freelancers")));
  assert.notEqual(view(store).advice!.kind, "ask");
});

test("other advice doesn't wait for a question, and neither does a test of something that was looked up", async () => {
  assert.equal((await setup(pick("wait"), { context: { payer: "unknown", areas: [{ about: "customer", facts: [seen("Freelancers send the invoices")] }], sources: [{ type: "payments", where: "Report", read: false }] }, bets: (job) => ({ verdict: "bets", bets: [{ ...bet(job).bets![0], ask: "How many pay?" }] }) })).advice!.kind, "wait");
  const { store, advice } = await setup(pick("test"), { bets: (job) => ({ verdict: "bets", bets: [{ ...bet(job).bets![0], ask: "How many pay?" }] }) });
  assert.deepEqual([view(store).bets[0].state, advice!.kind], ["untested", "test"]);
});

test("words that speak for it don't replace the place that couldn't be read", async () => {
  const { store, advice } = await blind({ bets: (job) => ({ verdict: "bets", bets: [{ ...bet(job).bets![0], ask: "How many pay?", for: [{ id: job.evidence!.find((e) => e.text.startsWith("Freelancers send"))!.id, shows: "says" }] }] }) });
  assert.deepEqual([view(store).bets[0].state, advice!.kind], ["untested", "ask"]);
});

test("advice doesn't wait when no question is left to ask", async () => {
  assert.equal((await blind({ bets: bet })).advice!.kind, "test");
});
