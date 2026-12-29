import { test } from "node:test";
import assert from "node:assert/strict";
import { bets, check, prompt, questionWaiting, validate, type Job, type RawAnswer } from "../src/judge.ts";
import { Store } from "../src/store.ts";
import type { AreaId, NewContext, NewFact } from "../src/types.ts";
import { keep, pastView, view } from "../src/view.ts";
import { draft, fakeRunner, project } from "./helpers.ts";

const seen = (text: string, from: "payments" | "analytics" | "meetings" = "payments", date = "2098-12-20"): NewFact => ({ text, how: { kind: "observed", from, where: "Report", date } });
const told = (text: string): NewFact => ({ text, how: { kind: "stated", date: "2098-12-01", quote: text } });
const context = (facts: NewFact[], sources: NewContext["sources"] = [{ type: "payments", where: "Report", read: true }], about: AreaId = "traction"): NewContext => ({ payer: "unknown", areas: facts.length ? [{ about, facts }] : [], sources });

type Raw = NonNullable<RawAnswer["bets"]>[number];
/** A judge that picks evidence by its words. `d:` marks what people did, `s:` what they said. */
const say = (bet: Partial<Omit<Raw, "for" | "against" | "accepted">> & { for?: string[]; against?: string[]; accepted?: string[] }) => (job: Job) => {
  const id = (words: string) => job.evidence!.find((e) => e.text.includes(words))?.id ?? "made-up";
  const read = (list: string[] = []) => list.map((t) => ({ id: id(t.slice(2)), shows: t[0] === "d" ? "does" as const : "says" as const }));
  return { verdict: "bets" as const, bets: [{ text: "Freelancers will pay for reminders", rests: ["c2"], matters: "Two of the last changes depend on it.", limits: "", settle: "Ask five users to pay.", ask: "Has anyone paid for this?", where: ["payments"], ...bet, for: read(bet.for), against: read(bet.against), accepted: (bet.accepted ?? []).map(id) }] as Raw[] };
};

async function setup(facts: NewContext | null, judge: (job: Job) => Partial<RawAnswer> & { verdict: RawAnswer["verdict"] }, proof?: Parameters<typeof fakeRunner>[5]) {
  const store = new Store(project());
  store.saveDraft(draft());
  if (facts) store.saveContext(facts, "2098-12-21");
  store.saveChanges([{ title: "Reminders by text message", commits: [], date: "2099-01-01" }]);
  const runner = fakeRunner(() => ({ verdict: "fits", who: "Freelancers" }), undefined, undefined, undefined, judge, proof);
  await check(store, runner);
  return { store, runner, asked: runner.jobs.filter((j) => j.task === "bets"), bet: view(store).bets[0] };
}

test("a customer need nobody has tested is named as untested, not as false", async () => {
  const { bet } = await setup(context([seen("40 people signed up")]), say({}));
  assert.equal(bet.state, "untested");
  assert.match(bet.why, /nothing there tests this/);
  assert.match(bet.why, /your payments/);
  assert.deepEqual([bet.settle, bet.ask], ["Ask five users to pay.", "Has anyone paid for this?"]);
});

test("a source that couldn't be read leaves it unknown, which says nothing against it", async () => {
  const { bet } = await setup(context([], [{ type: "payments", where: "Report", read: false }]), say({}));
  assert.equal(bet.state, "unknown");
  assert.match(bet.why, /says nothing about whether it is true/);
});

test("interest alone never backs a bet, but use does", async () => {
  const facts = context([seen("12 people asked for reminders", "meetings"), seen("31 people use reminders each week", "analytics")]);
  const words = await setup(facts, say({ for: ["s:12 people asked"] }));
  assert.equal(words.bet.state, "untested");
  assert.match(words.bet.why, /say so/);
  const use = await setup(facts, say({ for: ["s:12 people asked", "d:31 people use"] }));
  assert.equal(use.bet.state, "supported");
  assert.deepEqual(use.bet.for.map((e) => e.text), ["12 people asked for reminders", "31 people use reminders each week"]);
});

test("the founder's own conviction and shipped work don't back a bet", async () => {
  const { bet } = await setup(context([told("Everybody wants reminders")]), say({ for: ["d:Everybody wants", "d:Reminders by text"] }));
  assert.equal(bet.state, "untested");
  assert.match(bet.why, /Only you have said so/);
  assert.deepEqual(bet.for.map((e) => e.text), ["Everybody wants reminders"], "work we shipped is no evidence about customers");
});

test("evidence against a bet is shown with it, and both sides together are mixed", async () => {
  const facts = context([seen("3 people pay for reminders"), seen("20 people switched reminders off", "analytics")]);
  const against = await setup(facts, say({ against: ["d:20 people switched"] }));
  assert.equal(against.bet.state, "contradicted");
  assert.match(against.bet.against[0].from, /your analytics, Report, 20 December 2098/);
  const both = await setup(facts, say({ for: ["d:3 people pay"], against: ["d:20 people switched"], limits: "Three people is a small sample." }));
  assert.deepEqual([both.bet.state, both.bet.limits], ["mixed", "Three people is a small sample."]);
});

test("what people say on both sides is mixed, and what they do weighs more", async () => {
  const facts = context([seen("12 people asked for reminders", "meetings"), seen("5 people said reminders annoy them", "meetings"), seen("20 people switched reminders off", "analytics")]);
  const words = await setup(facts, say({ for: ["s:12 people asked"], against: ["s:5 people said"] }));
  assert.equal(words.bet.state, "mixed");
  const use = await setup(facts, say({ for: ["s:12 people asked"], against: ["d:20 people switched"] }));
  assert.equal(use.bet.state, "contradicted");
  assert.match(use.bet.why, /what people do/);
  const only = await setup(facts, say({ against: ["s:5 people said"] }));
  assert.equal(only.bet.state, "contradicted");
  assert.match(only.bet.why, /nothing shows what they do/);
});

test("a finding named on both sides counts for neither", async () => {
  const { bet } = await setup(context([seen("40 people signed up")]), say({ for: ["d:40 people"], against: ["d:40 people"] }));
  assert.deepEqual([bet.state, bet.for, bet.against], ["untested", [], []]);
});

test("old evidence is marked as old", async () => {
  const { bet } = await setup(context([seen("3 people pay for reminders", "payments", "2020-01-05")]), say({ for: ["d:3 people pay"] }));
  assert.match(bet.for[0].from, /more than half a year old/);
});

test("a trial the founder started on purpose is shown as a risk they accept", async () => {
  const facts = context([told("Reminders are a trial until March")], undefined, "goals");
  const { bet, asked } = await setup(facts, say({ accepted: ["trial until March"] }));
  assert.deepEqual([bet.state, bet.accepted?.text], ["untested", "Reminders are a trial until March"]);
  assert.match(prompt(asked[0]), /too early/);
  // Something that was only seen isn't the founder's word.
  const other = await setup(context([seen("40 people signed up")]), say({ accepted: ["40 people"] }));
  assert.equal(other.bet.accepted, null);
});

test("a bet that nothing in the company rests on is dropped, and at most three are kept", () => {
  const job: Job = { task: "bets", run: 1, company: "x", context: "", lines: [], items: [{ id: "bets", title: "", facts: "" }], evidence: [{ id: "c1", what: "strategy", text: "Reminders", known: "chosen" }, { id: "customer.f1", what: "business", text: "Freelancers", known: "seen" }] };
  const bet = (rests: string[]): Raw => ({ text: "People will pay", rests, matters: "Now.", limits: "", settle: "", ask: "", where: [], for: [], against: [], accepted: [] });
  const say = (list: Raw[]) => validate(job, { item: "bets", verdict: "bets", bets: list });
  assert.equal(say([bet(["customer.f1"]), bet(["nowhere"])]).verdict, "none");
  assert.equal(say([bet(["c1"]), bet(["c1"]), bet(["c1"]), bet(["c1"])]).bets!.length, 3);
});

test("nothing is asked when nothing is known about the business, and a review keeps its bets", async () => {
  const none = await setup(null, say({}));
  assert.deepEqual([none.asked.length, bets(none.store)], [0, []]);
  const { store } = await setup(context([seen("40 people signed up")]), say({}));
  keep(store);
  store.saveContext(context([seen("Nobody signed up")]), "2099-02-01");
  assert.equal(view(store).bets.length, 0);
  assert.equal(pastView(store.reviews().all[0]).bets[0].state, "untested");
});

test("when one of the last two runs fails, the other is finished and kept before the error is told", async () => {
  const store = new Store(project());
  store.saveDraft(draft());
  store.saveContext(context([seen("40 people signed up")]), "2098-12-21");
  store.saveChanges([{ title: "Reminders by text message", commits: [], date: "2099-01-01" }]);
  const inner = fakeRunner(() => ({ verdict: "fits", who: "Freelancers" }), undefined, undefined, undefined, say({}));
  await assert.rejects(check(store, async (job) => {
    if (job.task === "choice") throw new Error("Claude stopped.");
    if (job.task === "bets") await new Promise((done) => setTimeout(done, 40));
    return inner(job);
  }), /Claude stopped/);
  assert.equal(bets(store).length, 1);
  assert.equal(inner.jobs.filter((j) => j.task === "bets").length, 1);
});

test("an assumption can rest on any line of the strategy, and a new main number has it worked out again", async () => {
  const store = new Store(project());
  store.saveDraft(draft());
  store.saveContext(context([seen("40 people signed up")]), "2098-12-21");
  store.saveChanges([{ title: "Reminders by text message", commits: [], date: "2099-01-01" }]);
  const runner = fakeRunner(() => ({ verdict: "fits", who: "Freelancers" }), undefined, undefined, undefined, say({ rests: ["n"] }));
  await check(store, runner);
  assert.deepEqual(view(store).bets[0]?.rests, ["New users who send an invoice in their first week"]);
  store.editLine("n", "Invoices paid within a week", { fromToday: false });
  assert.deepEqual(view(store).bets, [], "what rested on the old number is not shown");
  await check(store, runner);
  assert.deepEqual(view(store).bets[0].rests, ["Invoices paid within a week"]);
});

test("what nobody looked at yet counts neither for nor against", async () => {
  const facts = context([seen("No income numbers are in the files"), seen("The move to a new payment system has started")]);
  const { bet } = await setup(facts, say({ for: ["d:The move"], against: ["d:No income"] }), () => "silent");
  assert.deepEqual([bet.state, bet.for, bet.against], ["untested", [], []]);
});

test("a finding that only points somewhere doesn't settle it", async () => {
  const facts = context([seen("11 ferry companies renewed"), seen("2 of 40 left")]);
  const up = await setup(facts, say({ for: ["d:11 ferry"] }), () => "hints");
  assert.deepEqual([up.bet.state, up.bet.for.length, up.bet.limits], ["untested", 1, "It says no more than that."]);
  assert.match(up.bet.why, /doesn’t show it/);
  const down = await setup(facts, say({ against: ["d:2 of 40"] }), () => "doubts");
  assert.deepEqual([down.bet.state, down.bet.against.length], ["untested", 1]);
  const both = await setup(facts, say({ for: ["d:11 ferry"], against: ["d:2 of 40"] }), (side) => (side === "for" ? "shows" : "doubts"));
  assert.equal(both.bet.state, "mixed", "a doubt that is shown next to it can't be passed over");
  assert.match(both.bet.why, /raises doubt/);
});

test("evidence needs two of three separate checks, which aren't told what it was named for", async () => {
  const facts = context([seen("3 people pay for reminders")]);
  const one = await setup(facts, say({ for: ["d:3 people pay"] }), (_side, _text, run) => (run === 1 ? "shows" : "silent"));
  assert.deepEqual([one.bet.state, one.bet.for], ["untested", []]);
  const two = await setup(facts, say({ for: ["d:3 people pay"] }), (_side, _text, run) => (run < 3 ? "shows" : "silent"));
  assert.equal(two.bet.state, "supported");
  const split = await setup(facts, say({ for: ["d:3 people pay"] }), (_side, _text, run) => (run === 1 ? "shows" : run === 2 ? "hints" : "silent"));
  assert.equal(split.bet.state, "untested");
  const turned = await setup(facts, say({ for: ["d:3 people pay"] }), () => "contradicts");
  assert.deepEqual([turned.bet.for, turned.bet.against], [[], []], "the checks contradict the first reading, so it counts for neither");
  const jobs = two.runner.jobs.filter((j) => j.task === "proof");
  assert.deepEqual(jobs.map((j) => j.run), [1, 2, 3]);
  assert.doesNotMatch(JSON.stringify(jobs[0].items), /"for"|"against"|does|supports/);
});

test("nothing is shown or asked about an assumption until its evidence is checked", async () => {
  const store = new Store(project());
  store.saveDraft(draft());
  store.saveContext(context([seen("3 people pay for reminders")]), "2098-12-21");
  store.saveChanges([{ title: "Reminders by text message", commits: [], date: "2099-01-01" }]);
  const inner = fakeRunner(() => ({ verdict: "fits" }), undefined, undefined, undefined, say({ for: ["d:3 people pay"] }));
  await assert.rejects(check(store, async (job) => { if (job.task === "proof") throw new Error("Claude stopped."); return inner(job); }), /Claude stopped/);
  assert.deepEqual([bets(store), view(store).ask, questionWaiting(store)], [[], null, true]);
  await check(store, inner);
  assert.equal(bets(store)[0].state, "supported");
  assert.equal(inner.jobs.filter((j) => j.task === "bets").length, 1);
});
