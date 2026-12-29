import { test } from "node:test";
import assert from "node:assert/strict";
import { check } from "../src/judge.ts";
import { Store } from "../src/store.ts";
import type { NewChange } from "../src/types.ts";
import { keep, pastView, view } from "../src/view.ts";
import { commit, draft, fakeRunner, project } from "./helpers.ts";

const TODAY = "2099-01-10";
const setup = (dir = project()) => {
  const store = new Store(dir);
  store.saveDraft(draft());
  store.confirm();
  return { dir, store };
};
const campaign: NewChange = { title: "Wrote to 200 design studios", commits: [], date: "2099-01-05", note: "Offered them invoices with their own artwork.", evidence: { type: "crm", where: "Campaigns" } };

test("a sales campaign aimed at someone else is judged like any other work", async () => {
  const { store } = setup();
  const runner = fakeRunner((_, title) => (title.includes("studios") ? { verdict: "doesnt_fit" } : { verdict: "fits" }));
  store.startReview([campaign, { title: "Send an invoice twice", commits: [], date: "2099-01-04", evidence: { type: "documents", where: "Release notes" } }], [], TODAY);
  await check(store, runner);
  keep(store, TODAY);
  const found = view(store).changes.find((c) => c.title === campaign.title)!;
  assert.equal(found.verdict, "doesnt_fit");
  assert.equal(found.outside, "your CRM, Campaigns");
  // The judge knows that this is not a feature.
  const item = runner.jobs.flatMap((j) => j.items).find((i) => i.title === campaign.title)!;
  assert.match(item.facts, /^Work outside the code, seen in your CRM, Campaigns\./);
  assert.equal(pastView(store.reviews().all[0]).changes.find((c) => c.title === campaign.title)!.outside, "your CRM, Campaigns");
});

test("a price change that is both a decision and a commit is one change", () => {
  const { dir, store } = setup();
  const sha = commit(dir, "New price", "price.txt");
  const on = new Date().toLocaleDateString("sv-SE");
  const evidence = { type: "documents" as const, where: "Pricing decision" };
  assert.throws(() => store.startReview([{ title: "The price went up", commits: [sha] }, { title: "The price went up.", commits: [], date: on, evidence }], [], on), /same.*one change/i);
  store.startReview([{ title: "The price went up", commits: [sha], evidence }], [], on);
  const [change] = store.changes();
  assert.match(change.facts, /Also seen in your documents, Pricing decision\.[\s\S]*New price/);
  assert.equal(view(store).changes[0].outside, "");
});

test("work without a commit says where it was seen", () => {
  const { store } = setup();
  assert.throws(() => store.startReview([{ title: "Called twelve customers", commits: [], date: "2099-01-05" }], [], TODAY), /where you saw/);
  assert.throws(() => store.startReview([{ ...campaign, evidence: { type: "crm", where: " " } }], [], TODAY), /where you saw/);
  assert.throws(() => store.startReview([{ ...campaign, date: undefined }], [], TODAY), /date/);
  assert.deepEqual(store.changes(), []);
});

test("contact details in work from a business tool are refused", () => {
  const { store } = setup();
  assert.throws(() => store.startReview([{ ...campaign, note: "Started with anna@example.com" }], [], TODAY), /contact details/);
  assert.throws(() => store.startReview([{ ...campaign, title: "Called +49 170 1234567" }], [], TODAY), /contact details/);
});

test("no work outside the code is told apart from sources that couldn't be read", () => {
  const { dir, store } = setup();
  const sha = commit(dir, "A", "a.txt");
  const on = new Date().toLocaleDateString("sv-SE");
  store.saveContext({ payer: "unknown", areas: [], sources: [{ type: "crm", where: "", read: false }, { type: "meetings", where: "", read: true }] }, on);
  store.startReview([{ title: "A", commits: [sha] }], [], on);
  assert.deepEqual(view(store).scope!.outside, { changes: 0, read: ["your meeting notes"], unread: ["your CRM"] });
});
