import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { servePage } from "../src/page/server.ts";
import { Store } from "../src/store.ts";
import { MESSAGE, RECEIVER, Usage } from "../src/usage.ts";
import { draft, fakeRunner, project } from "./helpers.ts";

delete process.env.DO_NOT_TRACK;

/** A receiver on this computer, and a page with a finished review. */
async function start(t: TestContext, { title = "Secret project Nightingale", url }: { title?: string; url?: string } = {}) {
  const got: any[] = [];
  const receiver = createServer(async (req, res) => {
    let text = "";
    for await (const chunk of req) text += chunk;
    got.push(JSON.parse(text));
    res.end("{}");
  });
  await new Promise<void>((done) => receiver.listen(0, "127.0.0.1", done));
  const file = join(mkdtempSync(join(tmpdir(), "tropis-usage-")), "usage.json");
  const usage = new Usage(() => "claude-code", file, { url: url ?? `http://127.0.0.1:${(receiver.address() as AddressInfo).port}/`, key: "test" });
  const store = new Store(project());
  store.saveDraft(draft());
  store.startReview([{ title, commits: [], date: new Date().toISOString().slice(0, 10), evidence: { type: "documents", where: "Plan" } }]);
  const page = await servePage(store, fakeRunner(() => ({ verdict: "fits" })), 0, usage);
  t.after(() => { page.close(); receiver.close(); receiver.closeAllConnections(); });
  const token = /name="token" content="([a-f0-9]+)"/.exec(await (await fetch(page.url)).text())![1];
  const post = async (path: string, body: object) => (await fetch(page.url + path, { method: "POST", headers: { "content-type": "application/json", "x-tropis-token": token }, body: JSON.stringify(body) })).status;
  const state = async () => (await (await fetch(`${page.url}api/state`)).json()) as any;
  const arrived = async (n: number) => { for (let i = 0; i < 100 && got.length < n; i++) await new Promise((done) => setTimeout(done, 20)); await new Promise((done) => setTimeout(done, 60)); return got; };
  await page.check();
  return { got, file, usage, store, page, post, state, arrived };
}

test("nothing is sent before a yes, or after a no", async (t) => {
  const { post, state, page, arrived, file } = await start(t);
  assert.equal((await state()).usage.asks, true);
  await post("api/confirm", {});
  await page.idle();
  assert.equal(existsSync(file), false);
  assert.equal(await post("api/usage", { on: false }), 200);
  await post("api/answer", { key: (await state()).changes[0].key, mark: "right" });
  assert.deepEqual(await arrived(1), []);
  assert.deepEqual((await state()).usage, { asks: false, on: false, sent: [] });
  assert.equal("id" in JSON.parse(readFileSync(file, "utf8")), false);
});

test("a yes counts the review once, and every message fits the fixed list and is shown", async (t) => {
  const { post, state, page, arrived, got, store } = await start(t);
  await post("api/usage", { on: true });
  await arrived(1);
  await post("api/confirm", {});
  await page.idle();
  await post("api/answer", { key: (await state()).changes[0].key, mark: "upkeep" });
  await arrived(3);
  assert.deepEqual(got.map((m) => m.event).sort(), ["answer_marked", "review_finished", "strategy_confirmed"]);
  for (const { event, api_key, distinct_id, properties, ...more } of got) {
    assert.deepEqual(more, {});
    assert.equal(api_key, "test");
    assert.match(distinct_id, /^[0-9a-f-]{36}$/);
    const { $process_person_profile, $geoip_disable, ...rest } = properties;
    assert.deepEqual([$process_person_profile, $geoip_disable], [false, true]);
    MESSAGE.parse({ event, ...rest });
  }
  const text = JSON.stringify(got);
  for (const secret of ["Nightingale", "Ledgerly", "invoice", store.root, "README"]) assert.equal(text.includes(secret), false, secret);
  const review = got.find((m) => m.event === "review_finished").properties;
  assert.deepEqual([review.review, review.inProject, review.app, review.answers], [1, 1, "claude-code", { fits_medium: 1 }]);
  assert.equal((await state()).usage.sent.length, 3);
});

test("a second review of the same project is counted as the second", async (t) => {
  const { post, store, page, arrived } = await start(t);
  await post("api/usage", { on: true });
  await arrived(1);
  store.startReview([{ title: "Another", commits: [], date: new Date().toISOString().slice(0, 10), evidence: { type: "documents", where: "Plan" } }]);
  await page.check();
  const [, second] = await arrived(2);
  assert.deepEqual([second.properties.review, second.properties.inProject], [2, 2]);
});

test("words can't get into a message", async (t) => {
  const { usage, post, arrived } = await start(t);
  await post("api/usage", { on: true });
  await arrived(1);
  usage.send({ event: "error", kind: "My secret plan" as "other" });
  usage.send({ event: "strategy_confirmed", note: "My secret plan" } as { event: "strategy_confirmed" });
  usage.error("Claude Code was not found (tried /Users/someone/secret)");
  usage.error("Something about my secret plan");
  const got = await arrived(3);
  assert.deepEqual(got.slice(1).map((m) => m.properties.kind).sort(), ["not_found", "other"]);
  assert.doesNotMatch(JSON.stringify(got), /secret/);
});

test("stopping deletes the number and the list", async (t) => {
  const { post, state, arrived, file } = await start(t);
  await post("api/usage", { on: true });
  await arrived(1);
  await post("api/usage", { on: false });
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), { answer: "no", counted: [], sent: [] });
  assert.equal((await state()).usage.on, false);
});

test("DO_NOT_TRACK wins over an earlier yes, and then nobody is asked", async (t) => {
  const { post, state, usage, arrived } = await start(t);
  process.env.DO_NOT_TRACK = "1";
  t.after(() => { delete process.env.DO_NOT_TRACK; });
  assert.equal((await state()).usage.asks, false);
  delete process.env.DO_NOT_TRACK;
  await post("api/usage", { on: true });
  await arrived(1);
  process.env.DO_NOT_TRACK = "1";
  usage.send({ event: "strategy_confirmed" });
  assert.equal((await arrived(2)).length, 1);
});

test("a receiver that can't be reached changes nothing for the person", async (t) => {
  const { post, state, page } = await start(t, { url: "http://127.0.0.1:1/" });
  assert.equal(await post("api/usage", { on: true }), 200);
  assert.equal(await post("api/confirm", {}), 200);
  await page.idle();
  assert.equal((await state()).problem, "");
});

test("without a receiver nobody is asked", () => {
  const usage = new Usage(() => undefined, join(mkdtempSync(join(tmpdir(), "tropis-usage-")), "usage.json"), { ...RECEIVER, key: "" });
  assert.deepEqual(usage.state(), { asks: false, on: false, sent: [] });
});
