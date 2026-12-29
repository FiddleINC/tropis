import { test } from "node:test";
import assert from "node:assert/strict";
import { nextAsk, reply, unanswered } from "../src/interview.ts";
import { check, type Job, type RawAnswer } from "../src/judge.ts";
import { servePage } from "../src/page/server.ts";
import { Store } from "../src/store.ts";
import type { NewContext, NewFact } from "../src/types.ts";
import { keep, pastView, view } from "../src/view.ts";
import { draft, fakeRunner, project } from "./helpers.ts";

const seen = (text: string): NewFact => ({ text, how: { kind: "observed", from: "payments", where: "Report", date: "2098-12-20" } });
const WHO = "People who work alone", AGENCIES = "9 of 40 accounts are agencies";
const context = (customer: NewFact[], more: NewContext["areas"] = []): NewContext => ({ payer: "unknown", areas: [{ about: "customer", facts: customer }, ...more], sources: [{ type: "payments", where: "Report", read: true }] });
const pick = (job: Job, words: string) => job.evidence!.filter((e) => e.text.includes(words)).map((e) => e.id);
const answered = (job: Job, words: string) => job.evidence!.some((e) => e.known === "said by the founder" && e.text.includes(words));

/** A judge that sees two customers until the founder has chosen, and then a new doubt. */
const choice = (wording = "Who comes first, freelancers or agencies?") => (job: Job): Partial<RawAnswer> & { verdict: RawAnswer["verdict"] } => answered(job, "Agencies first") ? { verdict: "none" } : {
  verdict: "open", why: wording, against: "", options: [
    { text: "Freelancers first", means: "Agencies wait.", line: "Serve freelancers first", wont: "Shared accounts for agencies", evidence: pick(job, "Get invoices paid faster") },
    { text: "Agencies first", means: "The simple start waits.", line: "Serve agencies first", wont: "Features only one person needs", evidence: pick(job, AGENCIES) },
  ],
};
const bet = (job: Job): Partial<RawAnswer> & { verdict: RawAnswer["verdict"] } => ({ verdict: "bets", bets: [{
  text: answered(job, "Agencies first") ? "Agencies will move their clients over" : "Freelancers pay for speed", rests: ["c2"], matters: "Now.", limits: "", settle: "",
  ask: answered(job, "Agencies first") ? "Has an agency moved its clients yet?" : "Has a freelancer paid for speed?", where: ["payments"], about: "traction", for: [], against: [], accepted: [],
}] });

function start(facts: NewContext, judges: { choice?: ReturnType<typeof choice>; bets?: typeof bet } = {}, confirmed = false) {
  const root = project();
  const store = new Store(root);
  store.saveDraft(draft());
  if (confirmed) store.confirm();
  store.saveContext(facts, "2098-12-21");
  store.startReview([{ title: "Reminders", commits: [], date: "2099-01-01", evidence: { type: "documents", where: "Plan" } }], [], "2099-01-02");
  const runner = fakeRunner(() => ({ verdict: "fits" }), undefined, undefined, judges.choice, judges.bets);
  return { root, store, runner, look: () => check(store, runner) };
}

test("without a customer that is the first question, and only one is asked at a time", async () => {
  const { store, look } = start(context([]), { choice: choice(), bets: bet });
  assert.equal(nextAsk(store), null, "nothing is asked before the work is read");
  await look();
  const ask = nextAsk(store)!;
  assert.equal(ask.kind, "customer");
  assert.match(ask.question, /who is it not for/);
  assert.match(ask.why, /Nothing Tropis read says who it is for/);
  reply(store, ask.id, "Freelancers, not agencies", true, "2099-01-02");
  const fact = store.context()!.areas.find((a) => a.about === "customer")!.facts[0];
  assert.deepEqual([fact.text, fact.how.kind, fact.how.date], ["Freelancers, not agencies", "stated", "2099-01-02"]);
});

test("a guess about the customer is said to be a guess, and is still asked", async () => {
  const { store, look } = start(context([{ text: "Freelancers", how: { kind: "inferred", because: "It looks so.", from: "the code" } }]));
  await look();
  assert.match(nextAsk(store)!.why, /only has a guess: “Freelancers”/);
});

test("an answer that turns the direction around changes the next question and drafts the change, but not the strategy", async () => {
  const { store, look, runner } = start(context([seen(WHO), seen(AGENCIES)]), { choice: choice(), bets: bet }, true);
  await look();
  const ask = nextAsk(store)!;
  assert.deepEqual([ask.kind, ask.options.map((o) => o.text)], ["choice", ["Freelancers first", "Agencies first"]]);
  const lines = JSON.stringify(store.current());
  reply(store, ask.id, "Agencies first", true);
  assert.equal(view(store).openChoice, null);
  await look();
  assert.equal(JSON.stringify(store.current()), lines, "only the founder changes the strategy");
  assert.deepEqual([nextAsk(store)!.kind, nextAsk(store)!.question], ["bet", "Has an agency moved its clients yet?"]);
  const evidence = runner.jobs.filter((j) => j.task === "bets").at(-1)!.evidence!;
  assert.ok(evidence.some((e) => e.known === "said by the founder" && /Who comes first.*Agencies first/.test(e.text)), "an answer is read with its question");
  assert.deepEqual(view(store).strategyDraft, { id: ask.id, choice: "Serve agencies first", wont: "Features only one person needs", there: false, full: false });
});

test("the drafted change enters the strategy only on the founder's yes, with date and reason, and can be undone", async (t) => {
  const { store, look, runner } = start(context([seen(WHO), seen(AGENCIES)]), { choice: choice() }, true);
  await look();
  const page = await servePage(store, runner);
  t.after(() => page.close());
  const token = /name="token" content="([a-f0-9]+)"/.exec(await (await fetch(page.url)).text())![1];
  const post = async (path: string, body: object) => { const res = await fetch(page.url + path, { method: "POST", headers: { "x-tropis-token": token }, body: JSON.stringify(body) }); await page.idle(); return res.status; };
  const { id } = nextAsk(store)!;
  assert.equal(await post("api/ask", { id: "other", answer: "Agencies first" }), 400);
  assert.equal(await post("api/ask", { id, answer: "Agencies first" }), 200);
  assert.equal(await post("api/adopt", { id, use: true }), 200);
  const now = store.versions().at(-1)!;
  assert.deepEqual([now.version, now.choices[0].text, now.wontDo.at(-1)!.text], [2, "Serve agencies first", "Features only one person needs"]);
  assert.match(now.reason, /Agencies first/);
  assert.deepEqual(now.choices[0].source, { kind: "answered", quote: "Agencies first" });
  assert.equal(view(store).strategyDraft, null);
  assert.equal(await post("api/undo", {}), 200);
  assert.equal(store.versions().length, 1);
  assert.ok(view(store).strategyDraft, "after Undo the draft is there again");
  assert.equal(await post("api/adopt", { id, use: false }), 200);
  assert.deepEqual([store.versions().length, view(store).strategyDraft], [1, null]);
});

test("a skipped question isn't asked again in other words, and stays visible as open", async () => {
  const judges = { choice: choice() };
  const { store, runner, look } = start(context([seen(WHO), seen(AGENCIES)]), judges);
  await look();
  reply(store, nextAsk(store)!.id, null, true);
  assert.equal(nextAsk(store), null);
  assert.deepEqual(view(store).unanswered.map((a) => a.question), ["Who comes first, freelancers or agencies?"]);
  assert.ok(view(store).openChoice, "the choice itself is still open");
  // The next review words it differently.
  store.saveContext({ ...context([seen(WHO), seen(AGENCIES)]), sources: [{ type: "payments", where: "Report", read: true }, { type: "crm", where: "", read: false }] }, "2099-02-01");
  const other = fakeRunner(() => ({ verdict: "fits" }), undefined, undefined, choice("Agencies or freelancers: which one?"));
  store.saveChanges([{ title: "Reminders again", commits: [], date: "2099-02-01" }]);
  await check(store, other);
  assert.equal(nextAsk(store), null);
  assert.equal(unanswered(store)[0].question, "Agencies or freelancers: which one?");
  // It can still be answered.
  reply(store, unanswered(store)[0].id, "Agencies first", true);
  assert.equal(unanswered(store).length, 0);
  void runner;
});

test("an answered question comes back only when it rests on something new", async () => {
  const stubborn = (more: string) => (job: Job) => ({ verdict: "open" as const, why: "Freelancers or agencies?", against: "", options: [
    { text: "Freelancers first", means: "Agencies wait.", line: "Freelancers", wont: "", evidence: pick(job, "Get invoices paid faster") },
    { text: "Agencies first", means: "Freelancers wait.", line: "Agencies", wont: "", evidence: [...pick(job, AGENCIES), ...(more ? pick(job, more) : [])] },
  ] });
  const { store, look } = start(context([seen(WHO), seen(AGENCIES)]), { choice: stubborn("Half of all accounts") });
  await look();
  reply(store, nextAsk(store)!.id, "Freelancers first", true);
  await look();
  assert.deepEqual([nextAsk(store), view(store).openChoice], [null, null]);
  store.saveContext(context([seen(WHO), seen(AGENCIES), seen("Half of all accounts are agencies now")]), "2099-03-01");
  await look();
  assert.equal(nextAsk(store)!.kind, "choice");
});

test("the interview goes on where it stopped, and an answer can be undone", async () => {
  const { root, store, look } = start(context([]), { bets: bet });
  await look();
  const first = nextAsk(store)!;
  const later = new Store(root);
  assert.equal(nextAsk(later)!.id, first.id);
  reply(later, first.id, "Freelancers", true);
  assert.equal(later.interview().length, 1);
  // What the agent finds later doesn't push the founder's answer out.
  assert.deepEqual(later.context()!.areas[0].facts.map((f) => f.text), ["Freelancers"]);
  later.undoAsk();
  assert.deepEqual([later.interview().length, later.context()!.areas.find((a) => a.about === "customer")!.facts.length], [0, 0]);
  assert.equal(nextAsk(later)!.id, first.id);
});

test("nothing is asked when enough is known, and never more than five questions", async () => {
  const enough = start(context([seen(WHO)]));
  await enough.look();
  assert.equal(nextAsk(enough.store), null);
  const ids = ["buyer", "stage", "traction", "alternatives", "goals"] as const;
  const { store, look } = start(context([], ids.map((about) => ({ about, facts: [], question: `What about ${about}?` }))));
  await look();
  let asked = 0;
  for (let ask = nextAsk(store); ask; ask = nextAsk(store)) { reply(store, ask.id, null, true); asked++; }
  assert.equal(asked, 5);
});

test("the review keeps what was asked and answered", async () => {
  const { store, look } = start(context([]));
  await look();
  reply(store, nextAsk(store)!.id, "Freelancers", true);
  await look();
  keep(store);
  assert.deepEqual(pastView(store.reviews().all.at(-1)!).past.asked, [{ question: "Who is this for first, and who is it not for?", answer: "Freelancers" }]);
});

test("choices can be moved, removed and added, and moving one judges nothing again", async () => {
  const { store, look, runner } = start(context([seen(WHO)]));
  await look();
  const calls = runner.jobs.length;
  store.moveChoice("c3");
  assert.deepEqual(store.current()!.choices.map((c) => c.id), ["c1", "c3", "c2"]);
  await look();
  assert.equal(runner.jobs.filter((j, i) => i >= calls && j.task === "fit").length, 0);
  store.undo();
  assert.deepEqual(store.current()!.choices.map((c) => c.id), ["c1", "c2", "c3"]);
  store.editLine("c2", "", { fromToday: false });
  assert.deepEqual(store.current()!.choices.map((c) => c.id), ["c1", "c3"]);
});

test("moving a choice up leaves the open question and the assumptions where they are", async () => {
  const { store, look } = start(context([seen(WHO), seen(AGENCIES)]), { choice: choice(), bets: bet });
  await look();
  const before = view(store);
  assert.ok(before.openChoice && before.ask && before.bets.length);
  store.moveChoice("c3");
  const after = view(store);
  assert.deepEqual([after.openChoice, after.ask, after.bets], [before.openChoice, before.ask, before.bets]);
});

test("an answer the strategy already holds moves that choice to the front instead of adding it twice", async () => {
  const same = choice();
  const { store, look } = start(context([seen(WHO), seen(AGENCIES)]), { choice: (job) => { const said = same(job); return { ...said, options: said.options?.map((o) => (o.text === "Agencies first" ? { ...o, line: "get invoices paid faster." } : o)) }; } });
  await look();
  const ask = nextAsk(store)!;
  assert.equal(ask.kind, "choice");
  reply(store, ask.id, "Agencies first", true);
  store.adopt(ask.id, true);
  assert.deepEqual(store.current()!.choices.map((c) => c.text), ["Get invoices paid faster", "Make the first invoice effortless", "Remove steps before adding features"]);
  store.undo();
  assert.equal(store.current()!.choices[0].text, "Make the first invoice effortless");
  assert.equal(view(store).strategyDraft?.id, ask.id, "after Undo it waits for a yes again");
});

test("a skipped question about the main number isn't asked again at once", async () => {
  const { store, look } = start(context([seen(WHO)]), { bets: (job) => { const said = bet(job); return { ...said, bets: said.bets!.map((b) => ({ ...b, rests: ["n"] })) }; } });
  await look();
  const ask = nextAsk(store)!;
  assert.equal(ask.kind, "bet");
  reply(store, ask.id, null, true);
  assert.notEqual(nextAsk(store)?.question, ask.question);
  assert.deepEqual(unanswered(store).map((a) => a.question), [ask.question]);
});

test("a new answer to a choice that came back replaces the draft of the old one", async () => {
  const TEAMS = "4 agencies asked for shared accounts";
  const reopened = (job: Job): Partial<RawAnswer> & { verdict: RawAnswer["verdict"] } => {
    const said = choice()({ ...job, evidence: job.evidence!.filter((e) => e.known !== "said by the founder") });
    const more = pick(job, TEAMS);
    if (answered(job, "Agencies first") && !more.length) return { verdict: "none" };
    if (answered(job, "Freelancers first")) return { verdict: "none" };
    return { ...said, options: said.options!.map((o) => (o.text === "Agencies first" ? { ...o, evidence: [...o.evidence!, ...more] } : o)) };
  };
  const { store, look } = start(context([seen(WHO), seen(AGENCIES)]), { choice: reopened });
  await look();
  reply(store, nextAsk(store)!.id, "Agencies first", true);
  await look();
  store.saveContext(context([seen(WHO), seen(AGENCIES), seen(TEAMS)]), "2099-01-05");
  await look();
  const again = nextAsk(store)!;
  assert.equal(again.kind, "choice");
  reply(store, again.id, "Freelancers first", true);
  assert.equal(view(store).strategyDraft?.choice, "Serve freelancers first");
  store.adopt(again.id, false);
  assert.equal(view(store).strategyDraft, null, "the old answer is not offered again");
  assert.equal(store.interview().filter((a) => a.kind === "choice").length, 2, "both answers stay in the record");
});

test("a skipped question about the business isn't asked again in other words", async () => {
  const about = (question: string) => context([seen(WHO)], [{ about: "buyer", facts: [], question }]);
  const { store, look } = start(about("Who pays for it?"));
  await look();
  reply(store, nextAsk(store)!.id, null, true);
  store.saveContext(about("Which person gives the money?"), "2099-02-01");
  assert.equal(nextAsk(store), null);
  assert.deepEqual(unanswered(store).map((a) => a.question), ["Which person gives the money?"]);
});

test("a new line under won't do counts from today, also when the choice was there already", async () => {
  const same = choice();
  const { store, look } = start(context([seen(WHO), seen(AGENCIES)]), { choice: (job) => { const said = same(job); return { ...said, options: said.options?.map((o) => (o.text === "Agencies first" ? { ...o, line: "Get invoices paid faster" } : o)) }; } }, true);
  await look();
  const was = structuredClone(store.versions());
  const ask = nextAsk(store)!;
  reply(store, ask.id, "Agencies first", true);
  store.adopt(ask.id, true);
  assert.deepEqual(store.versions().slice(0, -1), was, "earlier work is still judged by the old strategy");
  const now = store.versions().at(-1)!;
  assert.deepEqual([now.version, now.choices[0].text, now.wontDo.at(-1)!.text], [2, "Get invoices paid faster", "Features only one person needs"]);
  assert.match(now.reason, /Agencies first/);
  store.undo();
  assert.deepEqual(store.versions(), was);
});

test("two assumptions that rest on the same line are two questions", async () => {
  const two = (second: "traction" | "buyer") => (job: Job) => { const [b] = bet(job).bets!; return { verdict: "bets" as const, bets: [b, { ...b, text: "Freelancers move their clients over", ask: "Have freelancers moved their clients over?", about: second }] }; };
  for (const second of ["traction", "buyer"] as const) {
    const { store, look } = start(context([seen(WHO)]), { bets: two(second) });
    await look();
    reply(store, nextAsk(store)!.id, null, true);
    assert.equal(nextAsk(store)!.question, "Have freelancers moved their clients over?", second);
    assert.deepEqual(unanswered(store).map((a) => a.question), ["Has a freelancer paid for speed?"]);
  }
});

test("a question isn't asked again because of its own answer, also not in other words", async () => {
  for (const again of ["Has a freelancer paid for speed?", "Did any freelancer pay for speed yet?"]) {
    const { store, look } = start(context([seen(WHO)]), { bets: (job) => { const said = bet(job); const own = pick(job, "three of them paid"); return { ...said, bets: said.bets!.map((b) => ({ ...b, ...(own.length && { ask: again, for: own.map((id) => ({ id, shows: "says" as const })) }) })) }; } });
    await look();
    reply(store, nextAsk(store)!.id, "Yes, three of them paid", true);
    await look();
    assert.deepEqual([view(store).bets[0].state, view(store).bets[0].for.length], ["untested", 1], "it is still not tested, and the answer is shown");
    assert.equal(nextAsk(store), null);
  }
});

const guessed = () => ({ ...draft(), choices: draft().choices.map((c) => ({ ...c, source: { kind: "guessed" as const, note: "Most commits are about this." } })) });

test("without a chosen direction the founder is asked for it, and told where Tropis looked", async () => {
  const { store, look } = start(context([seen(WHO)]));
  store.saveDraft(guessed());
  await look();
  const ask = nextAsk(store)!;
  assert.deepEqual([ask.kind, ask.options], ["choice", []]);
  assert.match(ask.question, /decided to put first/);
  assert.match(ask.why, /found no chosen direction in what it read: your payments, Report\. .*only has a guess.*“Make the first invoice effortless”/);
  reply(store, ask.id, "Agencies first", true, "2099-01-02");
  assert.equal(view(store).strategyDraft!.choice, "Agencies first");
  assert.ok(!nextAsk(store) || nextAsk(store)!.kind !== "choice", "it isn't asked twice");
});

test("a direction somebody chose is not asked for, and an open choice is asked instead", async () => {
  const chosen = start(context([seen(WHO)]));
  await chosen.look();
  assert.notEqual(nextAsk(chosen.store)?.kind, "choice");
  // The judge sees two customers, each with a finding of its own, until the founder has said who comes first.
  const sides = (job: Job): ReturnType<ReturnType<typeof choice>> => {
    const found = choice()(job);
    return found.options ? { ...found, options: found.options.map((o, i) => (i ? o : { ...o, evidence: pick(job, WHO) })) } : found;
  };
  const both = start(context([seen(WHO), seen(AGENCIES)]), { choice: sides });
  both.store.saveDraft(guessed());
  await both.look();
  const ask = nextAsk(both.store)!;
  assert.equal(ask.options.length, 2);
  reply(both.store, ask.id, "Agencies first", true, "2099-01-02");
  await both.look();
  assert.notEqual(nextAsk(both.store)?.kind, "choice", "an answer about who comes first is a direction");
});
