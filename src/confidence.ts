import type { Answer, Confidence, Verdict } from "./types.ts";

export interface Decision { verdict: Verdict; confidence: Confidence; line: string | null; against: string }

/** Plain code sets the confidence. The AI is never asked how sure it is. */
export function decide(answers: Answer[], confirmed: (line: string | null) => boolean): Decision | null {
  if (answers.length < 3) return null;
  const counts = new Map<Verdict, Answer[]>();
  for (const answer of answers) counts.set(answer.verdict, [...(counts.get(answer.verdict) ?? []), answer]);
  const agreeing = [...counts.values()].sort((a, b) => b.length - a.length)[0];
  const { verdict } = agreeing[0];
  if (agreeing.length < 2 || verdict === "cant_tell") {
    return { verdict: "cant_tell", confidence: "none", line: null, against: answers.find((a) => a.against)?.against ?? "" };
  }
  const quoted = (line: string | null) => agreeing.filter((a) => a.line === line).length;
  const best = [...agreeing].sort((a, b) => quoted(b.line) - quoted(a.line) || String(a.line).localeCompare(String(b.line)))[0];
  const sure = confirmed(best.line);
  const confidence = agreeing.length === 3 ? (sure ? "high" : "medium") : sure ? "medium" : "low";
  return { verdict, confidence, line: best.line, against: best.against };
}
