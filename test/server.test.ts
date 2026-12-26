import { test } from "node:test";
import assert from "node:assert/strict";
import { request } from "node:http";
import { servePage } from "../src/page/server.ts";
import { Store } from "../src/store.ts";
import { draft, fakeRunner, project } from "./helpers.ts";

async function start() {
  const store = new Store(project());
  store.saveDraft(draft());
  store.saveChanges([{ title: "<img src=x onerror=alert(1)>", commits: [] }]);
  const page = await servePage(store, fakeRunner(() => ({ verdict: "fits" })));
  const html = await (await fetch(page.url)).text();
  const token = /name="token" content="([a-f0-9]+)"/.exec(html)![1];
  return { store, page, html, token };
}
const post = (url: string, token: string, body: object) => fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-tropis-token": token }, body: JSON.stringify(body) });

test("the page listens on this computer only", async () => {
  const { page } = await start();
  assert.match(page.url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
  page.close();
});

test("another site's host name is refused", async () => {
  const { page } = await start();
  const status = await new Promise<number>((resolve) => {
    request({ host: "127.0.0.1", port: page.port, path: "/api/state", headers: { host: "evil.example" } }, (res) => resolve(res.statusCode!)).end();
  });
  assert.equal(status, 403);
  page.close();
});

test("a change without the page's token is refused", async () => {
  const { page, store } = await start();
  const res = await post(`${page.url}api/confirm`, "nope", {});
  assert.equal(res.status, 403);
  assert.equal(store.current()!.confirmed, false);
  page.close();
});

test("confirming on the page starts the check, with no second step", async () => {
  const { page, token } = await start();
  assert.equal((await post(`${page.url}api/confirm`, token, {})).status, 200);
  await page.idle();
  const state = (await (await fetch(`${page.url}api/state`)).json()) as { changes: { confidence: string }[] };
  assert.equal(state.changes[0].confidence, "high");
  page.close();
});

test("only the better draft the owner saw is used, never a newer one or one Tropis did not write", async (t) => {
  const store = new Store(project());
  store.saveDraft(draft());
  store.saveChanges([{ title: "One", commits: [] }]);
  const words = (_run: number, text: string) => (text === draft().mission.text ? { verdict: "breaks" as const, why: "It says how.", better: "So people are paid." } : { verdict: "meets" as const });
  const page = await servePage(store, fakeRunner(() => ({ verdict: "fits" }), words));
  t.after(() => page.close());
  const token = /name="token" content="([a-f0-9]+)"/.exec(await (await fetch(page.url)).text())![1];
  await page.check();
  assert.equal((await post(`${page.url}api/better`, token, { id: "c1", use: true, better: "Mine" })).status, 409);
  assert.equal((await post(`${page.url}api/better`, token, { id: "m", use: true, better: "Mine" })).status, 409);
  assert.equal(store.current()!.mission.text, draft().mission.text);
  assert.equal((await post(`${page.url}api/better`, token, { id: "m", use: true, better: "So people are paid." })).status, 200);
  assert.equal(store.current()!.mission.text, "So people are paid.");
  await page.idle();
});
