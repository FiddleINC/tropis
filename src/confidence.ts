import type { Answer, Confidence, Strength, Verdict } from "./types.ts";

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

/** What is known about the evidence behind an assessment. */
export interface Grounds {
  /** Findings that settle it by themselves. */
  settling: number;
  /** Findings that say something about it, but don't settle it. */
  other: number;
  bothSides: boolean;
  few: boolean;
  early: boolean;
  old: boolean;
  /** Two sources say different things about it. */
  conflict: boolean;
  /** Places that could show more, but couldn't be read. */
  unread: string;
  /** Not all three checks read every finding the same way. */
  split: boolean;
  /** It is about finding something out, so the point itself is still open. */
  unknown?: boolean;
  /** Most critics say the assessment doesn't stand. */
  doubted: boolean;
}

const WORDS = { unsettled: "nothing found settles it", split: "the checks don’t all read it the same way" };

/** Plain code says how strong the evidence is. Three checks that agree about weak evidence don't make it strong. */
export function strength(g: Grounds, words = WORDS): Strength {
  if (!g.settling && !g.other) return { level: "none", limits: [] };
  const limits = [
    g.doubted && "most checks don’t agree with it",
    !g.settling && words.unsettled,
    g.few && "it is about few people",
    g.early && "it is too early to tell",
    g.settling === 1 && "it is a single finding",
    g.bothSides && "the findings point both ways",
    g.conflict && "two sources don’t agree",
    g.old && "it is more than half a year old",
    g.split && words.split,
    g.unknown && "what you would test isn’t known yet",
    g.unread && `${g.unread} couldn’t be read`,
  ].filter((l): l is string => !!l);
  // These alone are reason enough not to lean on it.
  const shaky = g.doubted || !g.settling || g.few || g.early;
  return { level: shaky || limits.length > 2 ? "thin" : limits.length ? "fair" : "strong", limits };
}
