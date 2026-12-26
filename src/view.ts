import { decide } from "./confidence.ts";
import { TERMS } from "./definitions.ts";
import { answerKey, flat, gap, markKey, missionKey, wordsContext, wordsKey } from "./judge.ts";
import { linesOf, ownerSays, type Store } from "./store.ts";
import type { Confidence, FitVerdict, Line, RunVerdict, Strategy } from "./types.ts";

const label = (line: Line) => {
  const s = line.source;
  if (s.kind === "written") return { from: `From ${s.file}`, detail: `“${s.quote}”` };
  if (s.kind === "web") return { from: `From ${s.url.replace(/^https?:\/\/(www\.)?/, "").split("/")[0]}, not checked`, detail: `“${s.quote}”` };
  if (s.kind === "guessed") return { from: "Guessed from past work", detail: s.note };
  if (s.kind === "answered") return { from: "From your answer", detail: `“${s.quote}”` };
  if (s.kind === "suggested") return { from: "Suggested by Tropis, chosen by you", detail: "" };
  return { from: "Written by you", detail: "" };
};

/** Each dated change, newest first, with the words it replaced. */
function changed<T extends { date: string; reason: string }>(history: T[], parts: (version: T) => [string, Line[]][]) {
  return history.slice(1).map((now, i) => {
    const texts = new Set(parts(now).flatMap(([name, lines]) => lines.map((l) => name + l.text)));
    const was = parts(history[i]).flatMap(([name, lines]) => lines.filter((l) => !texts.has(name + l.text)).map((l) => ({ name, text: l.text })));
    return { date: now.date, reason: now.reason, was };
  }).reverse();
}

/** What the page shows. Confidence is worked out here, every time, from the stored runs. */
export function view(store: Store) {
  const strategy = store.current();
  if (!strategy) return { terms: TERMS, strategy: null, changes: [], needsWontDo: false, score: null, waiting: 0, earlier: 0, yours: 0, question: null };
  const answers = store.answers();
  const context = wordsContext(strategy);
  // Words the strategy already has, in this line or another, are not a better draft.
  const taken = new Set(linesOf(strategy).map((l) => flat(l.text)));
  /** Why a line isn't what it is called, if at least two of the three runs say so and the owner hasn't kept it. */
  const weak = (line: Line) => {
    if (line.source.kind === "suggested" || store.isKept(line)) return null;
    const runs = Object.values(answers[wordsKey(line)] ?? {});
    if (decide(runs, () => true)?.verdict !== "breaks") return null;
    const agreeing = runs.filter((r) => r.verdict === "breaks");
    const best = agreeing.find((r) => r.better && r.context === context && !taken.has(flat(r.better)));
    return { why: (best ?? agreeing[0]).why ?? "", better: best?.better ?? "", agree: agreeing.length };
  };
  const shown = (line: Line) => ({ id: line.id, text: line.text, ...label(line), weak: weak(line) });
  const marks = store.marks();
  const lineOf = (s: Strategy, id: string | null) => [s.mission, ...s.choices, ...s.wontDo].find((l) => l.id === id);

  const changes = store.changes().map((change) => {
    const s = store.strategyOf(change)!;
    const runs = Object.values(answers[answerKey(change, s)] ?? {});
    const key = markKey(change, s);
    const decision = decide(runs, () => s.confirmed);
    const toolVerdict = (decision?.verdict ?? null) as FitVerdict | null;
    const mark = ownerSays(marks[key], toolVerdict);
    const overruled = decision && mark && mark !== "right" && mark !== toolVerdict;
    const line = lineOf(s, decision?.line ?? null);
    return {
      id: change.id, key, title: change.title, date: change.date,
      verdict: overruled ? (mark as FitVerdict) : toolVerdict,
      toolVerdict,
      confidence: (decision?.confidence ?? null) as Confidence | null,
      lineId: decision?.line ?? null,
      line: line?.text ?? null,
      lineFrom: line ? label(line).from : null,
      against: decision?.against ?? "",
      why: decision?.why ?? "",
      who: decision?.who ?? "",
      uncovered: decision?.uncovered ?? false,
      agree: decision?.agree ?? 0,
      runs: runs.map((r) => ({ verdict: r.verdict as RunVerdict, why: r.why ?? "", who: r.who ?? "", line: lineOf(s, r.line)?.text ?? null, against: r.against })),
      mark: decision ? mark : null,
    };
  });

  // Choice ids are reused between versions, so work counts for a choice only if its words were the ones judged.
  const fitting = changes.filter((c) => c.verdict === "fits" && c.toolVerdict === "fits");
  const choices = strategy.choices.map((choice) => {
    const mission = decide(Object.values(answers[missionKey(choice.text, strategy)] ?? {}), () => strategy.confirmed);
    return {
      ...shown(choice),
      // Only a fit the founder can see counts, so an overruled answer moves out of its choice.
      count: fitting.filter((c) => c.lineId === choice.id && c.line === choice.text).length,
      offMission: mission ? mission.verdict !== "serves" : false,
    };
  });
  const earlier = fitting.length - choices.reduce((sum, c) => sum + c.count, 0);

  // The owner can say a change fits without saying which choice, so it gets a row of its own.
  const yours = changes.filter((c) => c.verdict === "fits" && c.toolVerdict !== "fits").length;

  // Asked until the owner has said something about every change it is about.
  const asked = gap(store);
  const about = changes.filter((c) => asked?.changes?.includes(c.id) && !c.mark);
  const question = asked && about.length ? { text: asked.why!, means: asked.against, choice: asked.better!, changes: about.map(({ key, title }) => ({ key, title })), full: strategy.choices.length >= 5 } : null;

  const all = Object.values(marks);
  const score = all.length >= 30 ? { agreed: all.filter((m) => m.mark === "right" || m.mark === m.said).length, of: all.length } : null;

  return {
    terms: TERMS,
    strategy: {
      company: strategy.company, confirmed: strategy.confirmed, version: strategy.version, date: strategy.date,
      values: strategy.values.map(shown), mission: shown(strategy.mission), goal: strategy.goal && shown(strategy.goal), challenge: shown(strategy.challenge), number: shown(strategy.number),
      choices, wontDo: strategy.wontDo.map(shown),
      history: changed(store.versions(), (s) => [[TERMS.challenge.name, [s.challenge]], [TERMS.choice.name, s.choices], [TERMS.wontDo.name, s.wontDo], [TERMS.number.name, [s.number]]]),
      visionHistory: changed(store.visions(), (v) => [[TERMS.mission.name, [v.mission]], [TERMS.goal.name, v.goal ? [v.goal] : []], [TERMS.values.name, v.values]]),
    },
    changes,
    needsWontDo: !strategy.wontDo.length,
    score,
    earlier,
    yours,
    question,
    waiting: strategy.wontDo.length ? changes.filter((c) => !c.verdict).length : 0,
  };
}

export type View = ReturnType<typeof view>;
