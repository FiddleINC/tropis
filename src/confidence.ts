import type { Answer, Confidence, Verdict } from "./types.ts";

export interface Decision {
  verdict: Verdict;
  confidence: Confidence;
  line: string | null;
  against: string;
  why: string;
  /** Who the change is for. Empty when most of the agreeing runs couldn't tell. */
  who: string;
  /** How many runs gave this answer. */
  agree: number;
  /** The change is clear, but no line of the strategy mentions work like it. */
  uncovered: boolean;
}

/** Plain code sets the confidence. The AI is never asked how sure it is. */
export function decide(answers: Answer[], confirmed: (line: string | null) => boolean): Decision | null {
  if (answers.length < 3) return null;
  const counts = new Map<Verdict, Answer[]>();
  for (const answer of answers) counts.set(answer.verdict, [...(counts.get(answer.verdict) ?? []), answer]);
  const agreeing = [...counts.values()].sort((a, b) => b.length - a.length)[0];
  const { verdict } = agreeing[0];
  const agree = agreeing.length;
  if (agree < 2 || verdict === "cant_tell") {
    const why = agree < 2 ? "The three checks gave different answers." : agreeing.find((a) => a.why)?.why ?? "Most checks couldn't back their answer with a reason and a line of your strategy.";
    return { verdict: "cant_tell", confidence: "none", line: null, against: answers.find((a) => a.against)?.against ?? "", why, who: "", agree, uncovered: false };
  }
  const quoted = (line: string | null) => agreeing.filter((a) => a.line === line).length;
  const best = [...agreeing].sort((a, b) => quoted(b.line) - quoted(a.line) || String(a.line).localeCompare(String(b.line)))[0];
  const sure = confirmed(best.line);
  const confidence = agree === 3 ? (sure ? "high" : "medium") : sure ? "medium" : "low";
  const named = agreeing.filter((a) => a.who);
  const who = named.length * 2 > agree ? best.who || named[0].who! : "";
  const shared = { line: best.line, against: best.against, why: best.why ?? "", who, agree };
  if (verdict !== "uncovered") return { verdict, confidence, ...shared, uncovered: false };
  // A draft may simply have missed it. Once the owner says the strategy is complete, work it doesn't mention is outside it.
  return sure ? { verdict: "doesnt_fit", confidence, ...shared, uncovered: true } : { verdict: "cant_tell", confidence: "none", ...shared, uncovered: true };
}
