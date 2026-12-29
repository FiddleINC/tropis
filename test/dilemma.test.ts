import { test } from "node:test";
import assert from "node:assert/strict";
import { check, openChoice, prompt, validate, type Job, type RawAnswer } from "../src/judge.ts";
import { servePage } from "../src/page/server.ts";
import { Store } from "../src/store.ts";
import type { NewContext, NewFact } from "../src/types.ts";
import { keep, pastView, view } from "../src/view.ts";
import { draft, fakeRunner, project } from "./helpers.ts";

const seen = (text: string): NewFact => ({ text, how: { kind: "observed", from: "payments", where: "Subscriptions", date: "2098-12-20" } });
const guess = (text: string): NewFact => ({ text, how: { kind: "inferred", because: "It looks that way.", from: "the commits" } });
const context = (customer: NewFact[], more: NewContext["areas"] = []): NewContext => ({ payer: "unknown", areas: [{ about: "customer", facts: customer }, ...more], sources: [{ type: "payments", where: "Subscriptions", read: true }] });

/** Picks evidence by its words, the way a judge would pick it by its id. */
const pick = (job: Job, ...words: string[]) => job.evidence!.filter((e) => words.some((w) => e.text.includes(w))).map((e) => e.id);
type Say = (job: Job) => Partial<RawAnswer> & { verdict: RawAnswer["verdict"] };
const freelancersOrAgencies: Say = (job) => ({
  verdict: "open", why: "Which customer are you choosing first: freelancers or agencies?", against: "One tool may serve both for a while.",
  options: [
    { text: "Freelancers first", means: "Agencies have to wait for shared accounts.", evidence: pick(job, "work alone") },
    { text: "Agencies first", means: "The simple first invoice stops coming first.", evidence: pick(job, "Shared client list", "agencies") },
  ],
});

async function setup(say: Say, facts: NewContext | null = context([seen("9 of 40 accounts are agencies")]), titles = ["Shared client list", "Roles for agencies"]) {
  const store = new Store(project());
  store.saveDraft(draft());
  if (facts) store.saveContext(facts, "2098-12-21");
  store.saveChanges(titles.map((title) => ({ title, commits: [], date: "2099-01-01" })));
  const runner = fakeRunner(() => ({ verdict: "uncovered", who: "Agencies" }), undefined, undefined, say);
  await check(store, runner);
  return { store, runner, asked: () => runner.jobs.filter((j) => j.task === "choice") };
}

test("a stated customer and work for another one lead to one question, with the evidence for each side", async () => {
  const { store, asked } = await setup(freelancersOrAgencies);
  assert.equal(asked().length, 1);
  const open = view(store).openChoice!;
  assert.match(open.question, /freelancers or agencies/);
  assert.deepEqual(open.options.map((o) => o.text), ["Freelancers first", "Agencies first"]);
  assert.deepEqual(open.options[1].evidence.map((e) => e.text), ["9 of 40 accounts are agencies", "Shared client list", "Roles for agencies"]);
  assert.match(open.options[1].evidence[0].from, /your payments, Subscriptions, 20 December 2098/);
  assert.match(open.options[0].evidence[0].from, /README\.md/);
});

test("three customers can compete, and each needs its own evidence", async () => {
  const facts = context([seen("9 of 40 accounts are agencies"), seen("6 accounts are charities")]);
  const { store } = await setup((job) => {
    const two = freelancersOrAgencies(job);
    return { ...two, options: [...two.options!, { text: "Charities first", means: "Prices have to come down.", evidence: pick(job, "charities") }] };
  }, facts);
  assert.equal(view(store).openChoice!.options.length, 3);
});

test("a direction nobody can point to is left out, and one side alone is no choice", async () => {
  const invented = await setup((job) => {
    const two = freelancersOrAgencies(job);
    return { ...two, options: [...two.options!, { text: "Sell to banks", means: "It takes years.", evidence: ["bank-1"] }] };
  });
  assert.deepEqual(view(invented.store).openChoice!.options.map((o) => o.text), ["Freelancers first", "Agencies first"]);
  const oneSided = await setup((job) => ({ ...freelancersOrAgencies(job), options: [freelancersOrAgencies(job).options![0], { text: "Banks first", means: "It takes years.", evidence: [] }] }));
  assert.equal(view(oneSided.store).openChoice, null);
});

test("a guess can't stand for a side, and two sides can't rest on the same evidence", () => {
  const job: Job = { task: "choice", run: 1, company: "x", context: "", lines: [], items: [{ id: "choice", title: "", facts: "" }], evidence: [
    { id: "c1", what: "strategy", text: "Freelancers", known: "chosen" }, { id: "a", what: "work", text: "Shared list", known: "seen" }, { id: "customer.f1", what: "business", text: "Schools may want it", known: "guess" },
  ] };
  const say = (first: string[], second: string[]) => validate(job, { item: "choice", verdict: "open", why: "Which?", against: "", options: [{ text: "One", means: "Less of two.", evidence: first }, { text: "Two", means: "Less of one.", evidence: second }] }).verdict;
  assert.equal(say(["c1"], ["a"]), "open");
  assert.equal(say(["c1"], ["customer.f1"]), "none");
  assert.equal(say(["a"], ["a"]), "none");
});

test("without anything beyond the strategy nothing is asked", async () => {
  const { store, asked } = await setup(freelancersOrAgencies, context([guess("Perhaps agencies")]), ["Dark mode"]);
  assert.equal(asked().length, 1, "one change is something to look at");
  assert.equal(view(store).openChoice, null);
  const store2 = new Store(project());
  store2.saveDraft(draft());
  store2.saveContext(context([guess("Perhaps agencies")]), "2098-12-21");
  assert.equal(openChoice(store2), null);
});

test("a deliberate experiment is not an open choice, and the judge is told so and sees the founder's words", async () => {
  const facts = context([seen("9 of 40 accounts are agencies")], [{ about: "goals", facts: [{ text: "Agencies are a trial until March", how: { kind: "stated", date: "2098-12-01", quote: "We try agencies until March." } }] }]);
  const { store, asked } = await setup((job) => (job.evidence!.some((e) => e.known === "said by the founder" && /trial/.test(e.text)) ? { verdict: "none" } : freelancersOrAgencies(job)), facts);
  assert.equal(view(store).openChoice, null);
  assert.match(prompt(asked()[0]), /on purpose/);
});

test("it is asked again only when what is known changes", async () => {
  const { store, runner, asked } = await setup(freelancersOrAgencies);
  await check(store, runner);
  assert.equal(asked().length, 1);
  store.editFact("customer", "f1", "Only one agency, and it is leaving");
  assert.equal(view(store).openChoice, null, "an old question about facts that changed is not shown");
  await check(store, runner);
  assert.equal(asked().length, 2);
});

test("correcting a finding on the page has the question worked out again", async (t) => {
  const { store, runner, asked } = await setup(freelancersOrAgencies);
  const page = await servePage(store, runner);
  t.after(() => page.close());
  const token = /name="token" content="([a-f0-9]+)"/.exec(await (await fetch(page.url)).text())![1];
  const res = await fetch(page.url + "api/fact", { method: "POST", headers: { "x-tropis-token": token }, body: JSON.stringify({ about: "customer", id: "f1", was: "9 of 40 accounts are agencies", text: "1 of 40 accounts is an agency" }) });
  assert.equal(res.status, 200);
  await page.idle();
  assert.equal(asked().length, 2);
});

test("a kept review shows the open choice of its day, whatever is found later", async () => {
  const { store } = await setup(freelancersOrAgencies);
  keep(store);
  store.saveContext(context([seen("No agencies are left")]), "2099-02-01");
  const past = pastView(store.reviews().all[0]);
  assert.match(past.openChoice!.options[1].evidence[0].text, /9 of 40/);
});

test("work the founder corrected to upkeep no longer speaks for a direction", async () => {
  const { store, runner, asked } = await setup(freelancersOrAgencies);
  const roles = view(store).changes.find((c) => c.title === "Roles for agencies")!;
  store.judgeAnswer(roles.key, "upkeep", roles.toolVerdict!);
  await check(store, runner);
  assert.equal(asked().length, 2);
  assert.ok(!asked()[1].evidence!.some((e) => e.text === "Roles for agencies"));
  store.judgeAnswer(roles.key, null);
  await check(store, runner);
  assert.equal(asked().length, 2, "taking the correction back brings the first question back");
});

test("agreeing that work is upkeep doesn't make it speak for a direction", async () => {
  const store = new Store(project());
  store.saveDraft(draft());
  store.saveContext(context([seen("9 of 40 accounts are agencies")]), "2098-12-21");
  store.saveChanges([{ title: "Shared client list", commits: [], date: "2099-01-01" }, { title: "Fix a crash", commits: [], date: "2099-01-01" }]);
  const runner = fakeRunner((_run, title) => ({ verdict: title === "Fix a crash" ? "upkeep" : "uncovered", who: "Agencies" }), undefined, undefined, freelancersOrAgencies);
  await check(store, runner);
  const crash = view(store).changes.find((c) => c.title === "Fix a crash")!;
  assert.equal(crash.toolVerdict, "upkeep");
  store.judgeAnswer(crash.key, "right", "upkeep");
  await check(store, runner);
  assert.equal(runner.jobs.filter((j) => j.task === "choice").length, 1);
});

test("a trial that only the work itself mentions reaches the judge", async () => {
  const store = new Store(project());
  store.saveDraft(draft());
  store.saveContext(context([seen("9 of 40 accounts are agencies")]), "2098-12-21");
  store.saveChanges([{ title: "Shared client list", commits: [], date: "2099-01-01" }, { title: "Roles for agencies", commits: [], date: "2099-01-01", note: "Trial until March to see if agencies want this." }]);
  const runner = fakeRunner(() => ({ verdict: "uncovered", who: "Agencies" }), undefined, undefined, (job) => (/Trial until March/.test(prompt(job)) ? { verdict: "none" } : freelancersOrAgencies(job)));
  await check(store, runner);
  assert.equal(view(store).openChoice, null);
});

test("work the founder calls a detour no longer speaks for a direction", async () => {
  const { store, runner, asked } = await setup((job) => (pick(job, "Shared client list", "Roles").length ? freelancersOrAgencies(job) : { verdict: "none" }));
  assert.ok(view(store).openChoice);
  for (const c of view(store).changes) store.judgeAnswer(c.key, "doesnt_fit", c.toolVerdict!);
  assert.equal(view(store).openChoice, null, "the old question goes at once");
  await check(store, runner);
  assert.equal(asked().length, 2);
  assert.ok(!asked()[1].evidence!.some((e) => e.what === "work"));
  assert.equal(view(store).openChoice, null);
});

test("an open choice carries its best case against, and most critics can stop it", async () => {
  const critics = async (falls: number) => {
    const store = new Store(project());
    store.saveDraft(draft());
    store.saveContext(context([seen("9 of 40 accounts are agencies")]), "2098-12-21");
    store.saveChanges([{ title: "Shared client list", commits: [], date: "2099-01-01" }]);
    const runner = fakeRunner(() => ({ verdict: "uncovered", who: "Agencies" }), undefined, undefined, freelancersOrAgencies, undefined, undefined, (job) => ({ verdict: job.run > falls ? "stands" : "falls", why: "One list serves both.", change: "Agencies leave." }));
    await check(store, runner);
    return { open: openChoice(store), runner };
  };
  const { open, runner } = await critics(1);
  assert.deepEqual([open!.critique!.agree, open!.critique!.against, open!.critique!.change], [2, "One list serves both.", "Agencies leave."]);
  assert.equal(open!.strength!.level, "thin");
  assert.match(open!.strength!.limits[0], /for “Freelancers first” there is only what you plan, say or built/);
  const seenByCritic = runner.jobs.filter((j) => j.task === "challenge");
  assert.deepEqual(seenByCritic.map((j) => j.run), [1, 2, 3]);
  assert.match(seenByCritic[0].items[0].facts, /9 of 40 accounts are agencies/);
  assert.equal((await critics(2)).open, null);
});
