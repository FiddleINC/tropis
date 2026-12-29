import { test } from "node:test";
import assert from "node:assert/strict";
import { sourceName } from "../src/context.ts";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { check } from "../src/judge.ts";
import { servePage } from "../src/page/server.ts";
import { Store } from "../src/store.ts";
import type { NewContext, NewFact } from "../src/types.ts";
import { keep, pastView, view } from "../src/view.ts";
import { draft, fakeRunner, project } from "./helpers.ts";

const DAY = "2026-12-20";
const crm = (text: string, date = "2026-12-01"): NewFact => ({ text, how: { kind: "observed", from: "crm", where: "Deals list", date } });
const guess = (text: string): NewFact => ({ text, how: { kind: "inferred", because: "Most commits are about this.", from: "Git history" } });
const said = (text: string, date = "2026-12-10"): NewFact => ({ text, how: { kind: "stated", date, quote: text } });
const input = (areas: NewContext["areas"], more: Partial<NewContext> = {}): NewContext => ({ payer: "unknown", areas, sources: [{ type: "file", where: "README.md", read: true }], ...more });
const open = () => new Store(project());
const area = (store: Store, id: string) => view(store).context!.areas.find((a) => a.id === id)!;

test("seen, said, guessed and unknown are told apart, each with where it came from", () => {
  const store = open();
  store.saveContext(input([
    { about: "customer", facts: [{ text: "People who work alone", how: { kind: "observed", from: "file", where: "README.md", date: DAY, quote: "People who work alone" } }] },
    { about: "goals", facts: [said("Break even by June")] },
    { about: "stage", facts: [guess("Still looking for its first regular customers")] },
  ]), DAY);
  assert.deepEqual([area(store, "customer").facts[0].kind, area(store, "goals").facts[0].kind, area(store, "stage").facts[0].kind], ["observed", "stated", "inferred"]);
  assert.match(area(store, "customer").facts[0].from, /README\.md.*20 December 2026/);
  assert.match(area(store, "stage").facts[0].from, /Most commits.*Git history/);
  // Nothing was said about these, so they are listed as unknown and not left out.
  assert.deepEqual(area(store, "traction").facts, []);
  assert.equal(view(store).context!.areas.length, 11);
});

test("the person who pays is kept apart from the person who uses it", () => {
  const store = open();
  store.saveContext(input([{ about: "customer", facts: [crm("Nurses")] }, { about: "buyer", facts: [crm("The clinic")] }], { payer: "different" }), DAY);
  assert.equal(view(store).context!.payer, "different");
  assert.equal(area(store, "customer").facts[0].text, "Nurses");
  assert.equal(area(store, "buyer").facts[0].text, "The clinic");
});

test("who pays can't be claimed when nothing says it", () => {
  const store = open();
  assert.throws(() => store.saveContext(input([{ about: "customer", facts: [crm("Nurses")] }], { payer: "same" }), DAY), /who pays/i);
});

test("words quoted from a file must be in it", () => {
  const store = open();
  const fact: NewFact = { text: "Large banks", how: { kind: "observed", from: "file", where: "README.md", date: DAY, quote: "We serve large banks" } };
  assert.throws(() => store.saveContext(input([{ about: "customer", facts: [fact] }]), DAY), /not in README\.md/);
  assert.equal(store.context(), null);
});

test("something seen can't be dated in the future", () => {
  assert.throws(() => open().saveContext(input([{ about: "stage", facts: [crm("Ten paying clinics", "2027-01-05")] }]), DAY), /future/);
});

test("contact details are refused, and dates and amounts are not", () => {
  const store = open();
  for (const text of ["Ask anna@example.com", "Call +49 170 1234567", "Call 0170 123 45 67", "Call (415) 555-1234", "Call 415-555-1234", "Call 1 415.555.1234"]) {
    assert.throws(() => store.saveContext(input([{ about: "traction", facts: [crm(text)] }]), DAY), /contact details/, text);
  }
  store.saveContext(input([{ about: "traction", facts: [crm("From 2026-01-05 to 2026-02-03 revenue rose from 10 000 to 1 200 000 euros")] }]), DAY);
});

test("a web address is kept without the part that may hold a key", () => {
  const store = open();
  store.saveContext(input([{ about: "value", facts: [{ text: "Less paperwork", how: { kind: "observed", from: "website", where: "https://user:pw@ledgerly.example/about?key=secret#x", date: DAY, quote: "Less paperwork" } }] }]), DAY);
  const text = readFileSync(join(store.dir, "context.json"), "utf8");
  assert.match(text, /https:\/\/ledgerly\.example\/about"/);
  assert.doesNotMatch(text, /secret|pw@/);
});

test("a source that couldn't be read is listed, and what it said before stays", () => {
  const store = open();
  store.saveContext(input([{ about: "traction", facts: [crm("Ten clinics pay", "2026-10-20")] }], { sources: [{ type: "crm", where: "Deals list", read: true }] }), "2026-11-01");
  store.saveContext(input([{ about: "traction", facts: [guess("Nobody pays yet")] }], { sources: [{ type: "crm", where: "Deals list", read: false, note: "Not connected" }] }), DAY);
  assert.deepEqual(area(store, "traction").facts.map((f) => f.text), ["Nobody pays yet", "Ten clinics pay"]);
  assert.deepEqual(view(store).context!.unread, [{ name: "Your CRM, Deals list", note: "Not connected" }]);
});

test("a later review sends only what changed, and the earlier picture stays", () => {
  const store = open();
  store.saveContext(input([{ about: "stage", facts: [crm("Free trial only", "2026-10-20")] }, { about: "customer", facts: [crm("Nurses", "2026-10-20")] }]), "2026-11-01");
  store.saveContext(input([{ about: "stage", facts: [crm("Ten clinics pay", "2026-12-15")] }]), DAY);
  assert.equal(area(store, "customer").facts[0].text, "Nurses");
  assert.equal(area(store, "stage").facts[0].text, "Ten clinics pay");
  assert.deepEqual(store.contexts().map((c) => [c.date, c.areas.find((a) => a.about === "stage")!.facts[0].text]), [["2026-11-01", "Free trial only"], [DAY, "Ten clinics pay"]]);
  const [last] = view(store).context!.history;
  assert.equal(last.date, DAY);
  assert.deepEqual(last.was, [{ name: "Where the business is now", text: "Free trial only" }]);
  assert.deepEqual(last.added, []);
});

test("old findings say so, and sources that disagree are both shown", () => {
  const store = open();
  assert.throws(() => store.saveContext(input([{ about: "stage", facts: [crm("Ten clinics pay")], conflict: "They differ." }]), DAY), /two findings/);
  store.saveContext(input([{ about: "stage", facts: [crm("Three clinics pay", "2026-03-01"), crm("Ten clinics pay")], conflict: "The older list counts three clinics, the newer one ten." }]), DAY);
  const stage = area(store, "stage");
  assert.deepEqual(stage.facts.map((f) => f.old), [true, false]);
  assert.match(stage.conflict, /older list/);
});

test("what the founder corrects is theirs: dated, undoable and not overwritten by the agent", () => {
  const store = open();
  store.saveContext(input([{ about: "customer", facts: [guess("Hospitals")] }]), DAY);
  store.editFact("customer", area(store, "customer").facts[0].id, "Small clinics", "2026-12-21");
  assert.deepEqual(area(store, "customer").facts.map((f) => [f.text, f.kind, f.from]), [["Small clinics", "stated", "Written by you, 21 December 2026"]]);
  // The agent finds the same thing again.
  store.saveContext(input([{ about: "customer", facts: [guess("Hospitals"), crm("Dentists")] }]), "2026-12-22");
  assert.deepEqual(area(store, "customer").facts.map((f) => f.text), ["Dentists", "Small clinics"]);
  store.editFact("customer", area(store, "customer").facts[1].id, "", "2026-12-22");
  assert.deepEqual(area(store, "customer").facts.map((f) => f.text), ["Dentists"]);
  store.undoFact();
  assert.deepEqual(area(store, "customer").facts.map((f) => f.text), ["Dentists", "Small clinics"]);
});

test("a source that says the same doesn't take a line away from the founder", () => {
  const store = open();
  store.saveContext(input([{ about: "customer", facts: [guess("Hospitals")] }]), DAY);
  store.editFact("customer", "f1", "Small clinics", DAY);
  store.saveContext(input([{ about: "customer", facts: [crm("Small clinics")] }]), "2026-12-21");
  store.saveContext(input([{ about: "customer", facts: [crm("Dentists")] }]), "2026-12-22");
  assert.deepEqual(area(store, "customer").facts.map((f) => f.text), ["Dentists", "Small clinics"]);
});

test("a founder's answer fills something unknown", () => {
  const store = open();
  store.saveContext(input([{ about: "nonCustomer", facts: [], question: "Who do you turn away?" }]), DAY);
  assert.equal(store.context()!.areas.find((a) => a.about === "nonCustomer")!.question, "Who do you turn away?");
  store.editFact("nonCustomer", null, "Hospitals", DAY);
  assert.equal(area(store, "nonCustomer").facts[0].text, "Hospitals");
  assert.equal(store.context()!.areas.find((a) => a.about === "nonCustomer")!.question, undefined);
});

test("a review keeps what was known that day, and older reviews still open", async () => {
  const store = open();
  store.saveDraft(draft());
  store.confirm();
  store.saveContext(input([{ about: "stage", facts: [crm("Free trial only")] }]), DAY);
  store.saveChanges([{ title: "A", commits: [], date: "2026-12-19" }]);
  await check(store, fakeRunner(() => ({ verdict: "fits" })));
  keep(store, DAY);
  // New findings on a later day don't rewrite the review, nor count as a new review of the same work.
  store.saveContext(input([{ about: "stage", facts: [crm("Ten clinics pay")] }]), "2026-12-23");
  keep(store, "2026-12-23");
  const { all } = store.reviews();
  assert.equal(all.length, 1);
  assert.equal(pastView(all[0]).context!.areas.find((a) => a.id === "stage")!.facts[0].text, "Free trial only");

  const { context: _, ...before } = all[0];
  writeFileSync(join(store.dir, "reviews", "2026-12-01.json"), JSON.stringify({ ...before, id: undefined, date: "2026-12-01", run: "older" }));
  writeFileSync(join(store.dir, "reviews", "2026-12-02.json"), JSON.stringify({ ...before, id: undefined, date: "2026-12-02", run: "damaged", context: { date: "2026-12-02" } }));
  const again = store.reviews();
  assert.equal(again.unreadable, 1);
  assert.equal(pastView(again.all[0]).context, null);
});

test("the page saves a correction and takes it back", async (t) => {
  const store = open();
  store.saveDraft(draft());
  store.saveContext(input([{ about: "customer", facts: [guess("Hospitals")] }]), DAY);
  const page = await servePage(store, fakeRunner(() => ({ verdict: "fits" })));
  t.after(() => page.close());
  const token = /name="token" content="(\w+)"/.exec(await (await fetch(page.url)).text())![1];
  const post = (body: object) => fetch(page.url + "api/fact", { method: "POST", headers: { "x-tropis-token": token }, body: JSON.stringify(body) });
  assert.equal((await post({ about: "customer", id: "f1", was: "Hospitals", text: "Small clinics" })).status, 200);
  assert.equal(area(store, "customer").facts[0].text, "Small clinics");
  assert.equal((await post({ undo: true })).status, 200);
  assert.equal(area(store, "customer").facts[0].text, "Hospitals");
  // The agent saved other findings while the page was open, so f1 is something else now.
  store.saveContext(input([{ about: "customer", facts: [guess("Dentists")] }]), "2026-12-21");
  assert.equal((await post({ about: "customer", id: "f1", was: "Hospitals", text: "Small clinics" })).status, 409);
  assert.equal(area(store, "customer").facts[0].text, "Dentists");
  assert.equal((await post({ about: "weather", id: null, text: "Rain" })).status, 400);
});

test("if the founder said nobody pays that way, a repeated finding leaves who pays unknown", () => {
  const store = open();
  const paying = input([{ about: "buyer", facts: [guess("The clinic")] }], { payer: "different" });
  store.saveContext(paying, DAY);
  store.editFact("buyer", "f1", "", DAY);
  store.saveContext(paying, "2026-12-21");
  assert.equal(store.context()!.payer, "unknown");
  assert.deepEqual(area(store, "buyer").facts, []);
});

test("a web address without https is understood", () => {
  const store = open();
  store.saveContext(input([], { sources: [{ type: "website", where: "example.com/pricing?ref=1", read: true }] }), DAY);
  assert.equal(store.context()!.sources[0].where, "https://example.com/pricing");
  assert.throws(() => store.saveContext(input([], { sources: [{ type: "website", where: "our site", read: true }] }), DAY), /not a web address/);
  store.saveDraft({ ...draft(), mission: { text: "So people get paid", source: { kind: "web", url: "example.com/about?key=1", quote: "get paid" } } });
  assert.deepEqual(store.current()!.mission.source, { kind: "web", url: "https://example.com/about", quote: "get paid" });
});

test("everything wrong with a save is said at once", () => {
  const store = open();
  const quote = (quote: string): NewFact => ({ text: "Something", how: { kind: "observed", from: "file", where: "README.md", date: DAY, quote } });
  assert.throws(() => store.saveContext(input([{ about: "customer", facts: [quote("not there")] }, { about: "buyer", facts: [crm("Nurses", "2027-01-01")] }], { sources: [{ type: "website", where: "our site", read: true }] }), DAY), /README\.md[^]*future[^]*not a web address/);
  assert.equal(store.context(), null);
  const bad = { kind: "written" as const, file: "README.md", quote: "not there" };
  assert.throws(() => store.saveDraft({ ...draft(), mission: { text: "A", source: bad }, choices: [{ text: "B", source: bad }] }), /Mission[^]*Choice 1/);
});

test("bank accounts and links that hold a key are refused", () => {
  const store = open();
  const save = (text: string) => store.saveContext(input([{ about: "stage", facts: [crm(text)] }]), DAY);
  for (const text of ["Paid to DE89 3704 0044 0532 0130 00 each month", "Paid to GB29NWBK60161331926819", "Paid to BE68539007547034 FROM the monthly report", "Paid to BE68 5390 0754 7034 FROM US", "See https://example.com/list?access_token=a1b2c3d4e5", "See https://me:pass123@example.com/list", "The key is sk-live-abcdefghij123456"]) assert.throws(() => save(text), /bank account|key/, text);
  for (const text of ["See https://example.com/list?page=2", "Order NL12 ABCD 2026 has 40 lines", "ISO 9001 2015 was renewed"]) save(text);
});

test("a number in a finding has to be in the words that are quoted for it", () => {
  const store = open();
  const site = (text: string, quote: string): NewFact => ({ text, how: { kind: "observed", from: "website", where: "https://ledgerly.example/pricing", date: DAY, quote } });
  const save = (fact: NewFact) => store.saveContext(input([{ about: "buyer", facts: [fact] }]), DAY);
  assert.throws(() => save(site("Teams pay 1,250 euros a year", "Free forever")), /1,250[^]*not in the words you quoted[^]*leave the number out/);
  assert.throws(() => save(site("Teams pay 1,250 euros a year", "Free forever")), (e: Error) => !/inferred/.test(e.message), "what is on the page is no guess");
  assert.throws(() => save(site("Teams have paid since 2019", "Teams pay")), /2019/);
  assert.throws(() => save(site("Teams pay 12 euros", "Teams: 125 euros")), /12/);
  for (const [text, quote] of [["Teams pay 150 euros", "€1.50"], ["Teams pay 1829 euros", "Small 18 29 large"], ["Teams pay 10 euros", "€10,000"], ["Version 201 is out", "2.0.1"]]) assert.throws(() => save(site(text, quote)), /not in the words you quoted/, `${text}: ${quote}`);
  for (const text of ["Teams pay 2026 euros a year", "Used in 2026 cities", "In 2026 cities teams pay", "Teams pay in 2026.50 euros", "It had 40 teams in 2025"]) assert.throws(() => save(site(text, "Free forever")), /not in the words you quoted/, text);
  for (const text of ["In 2026, teams pay", "Teams pay since 2026, not before", "Teams pay as of December 2026"]) save(site(text, "Pay per team"));
  for (const [text, quote] of [["Teams pay 10 euros", "€10.00"], ["Teams pay 1250.5 euros", "1.250,50 €"], ["Teams pay 1,000,000 euros", "1 000 000 €"], ["Teams pay 1,250 euros a year", "Teams: € 1250 / year"], ["Teams pay 9.50 euros", "9,50 € per team"], ["Teams pay, seen on 20 December 2026", "Teams pay"], ["Teams pay", "Pay per team"], ["Teams pay in 2026", "Pay per team"], ["Small teams pay 18 euros, large ones 29", "Small € 18 … Large € 29"]]) save(site(text, quote));
  const file = (text: string): NewFact => ({ text, how: { kind: "observed", from: "file", where: "README.md", date: DAY, quote: "People who work alone" } });
  assert.throws(() => save(file("40 people who work alone")), /40/);
  const pieces = (quote: string): NewFact => ({ text: "They work alone", how: { kind: "observed", from: "file", where: "README.md", date: DAY, quote } });
  save(pieces("People who … work alone"));
  assert.throws(() => save(pieces("People who … work in teams")), /not in README\.md/);
  assert.throws(() => save(pieces("…")), /not in README\.md/);
  // Private sources give no quote, so there is nothing to compare.
  save(crm("9 of 40 accounts are agencies"));
});

test("a source isn't named twice when its place only repeats its kind", () => {
  assert.equal(sourceName("analytics", "analytics"), "your analytics");
  assert.equal(sourceName("crm", "CRM"), "your CRM");
  assert.equal(sourceName("meetings", "meetings"), "your meeting notes");
  assert.equal(sourceName("crm", "Deals"), "your CRM, Deals");
  assert.equal(sourceName("other", "told by the founder"), "told by the founder");
});
