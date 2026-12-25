import { test } from "node:test";
import assert from "node:assert/strict";
import { decide } from "../src/confidence.ts";
import type { Answer } from "../src/types.ts";

const a = (verdict: Answer["verdict"], line: string | null = "c1"): Answer => ({ verdict, line, against: "x" });
const confirmed = (yes: boolean) => () => yes;

test("three runs agree on a confirmed line: high", () => {
  assert.equal(decide([a("fits"), a("fits"), a("fits")], confirmed(true))!.confidence, "high");
});
test("three agree on an unconfirmed line: medium", () => {
  assert.equal(decide([a("fits"), a("fits"), a("fits")], confirmed(false))!.confidence, "medium");
});
test("two of three on a confirmed line: medium", () => {
  assert.equal(decide([a("fits"), a("fits"), a("doesnt_fit", "w1")], confirmed(true))!.confidence, "medium");
});
test("two of three on an unconfirmed line: low", () => {
  assert.equal(decide([a("fits"), a("doesnt_fit", "w1"), a("fits")], confirmed(false))!.confidence, "low");
});
test("all runs differ: can't tell", () => {
  const d = decide([a("fits"), a("doesnt_fit", "w1"), a("upkeep", null)], confirmed(true))!;
  assert.deepEqual([d.verdict, d.confidence], ["cant_tell", "none"]);
});
test("most runs say no line covers it: can't tell", () => {
  const d = decide([a("cant_tell", null), a("cant_tell", null), a("fits")], confirmed(true))!;
  assert.deepEqual([d.verdict, d.confidence], ["cant_tell", "none"]);
});
test("fewer than three runs is not an answer", () => {
  assert.equal(decide([a("fits"), a("fits")], confirmed(true)), null);
});
test("the line shown is the one the agreeing runs quoted most", () => {
  assert.equal(decide([a("fits", "c2"), a("fits", "c3"), a("fits", "c3")], confirmed(true))!.line, "c3");
});
