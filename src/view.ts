import { decide } from "./confidence.ts";
import { fitKey, missionKey } from "./judge.ts";
import type { Store } from "./store.ts";
import type { Confidence, FitVerdict, Line, Strategy } from "./types.ts";

const label = (line: Line) => {
  const s = line.source;
  if (s.kind === "written") return { from: `From ${s.file}`, detail: `“${s.quote}”` };
  if (s.kind === "web") return { from: `From ${s.url.replace(/^https?:\/\/(www\.)?/, "").split("/")[0]}, not checked`, detail: `“${s.quote}”` };
  if (s.kind === "guessed") return { from: "Guessed from past work", detail: s.note };
  if (s.kind === "answered") return { from: "From your answer", detail: `“${s.quote}”` };
  return { from: "Written by you", detail: "" };
};
const shown = (line: Line) => ({ id: line.id, text: line.text, ...label(line) });

/** What the page shows. Confidence is worked out here, every time, from the stored runs. */
export function view(store: Store) {
  const strategy = store.current();
  if (!strategy) return { strategy: null, changes: [], needsWontDo: false, score: null, waiting: 0 };
  const answers = store.answers();
  const marks = store.marks();
  const textOf = (s: Strategy, id: string | null) => [s.mission, ...s.choices, ...s.wontDo].find((l) => l.id === id)?.text ?? null;

  const changes = store.changes().map((change) => {
    let s = store.forDate(change.date)!;
    if (!s.wontDo.length) s = strategy;
    const runs = Object.values(answers[fitKey(change, s)] ?? {});
    const decision = decide(runs, () => s.confirmed);
    const toolVerdict = (decision?.verdict ?? null) as FitVerdict | null;
    const mark = marks[change.id] ?? null;
    const overruled = decision && mark && mark !== "right" && mark !== toolVerdict;
    return {
      id: change.id, title: change.title, date: change.date,
      verdict: overruled ? (mark as FitVerdict) : toolVerdict,
      toolVerdict,
      confidence: (decision?.confidence ?? null) as Confidence | null,
      lineId: decision?.line ?? null,
      line: textOf(s, decision?.line ?? null),
      against: decision?.against ?? "",
      runs: runs.map((r) => r.verdict as FitVerdict),
      mark: decision ? mark : null,
    };
  });

  const choices = strategy.choices.map((choice) => {
    const mission = decide(Object.values(answers[missionKey(choice.text, strategy)] ?? {}), () => strategy.confirmed);
    return {
      ...shown(choice),
      // Only a fit the founder can see counts, so an overruled answer moves out of its choice.
      count: changes.filter((c) => c.verdict === "fits" && c.lineId === choice.id && c.toolVerdict === "fits").length,
      offMission: mission ? mission.verdict !== "serves" : false,
    };
  });

  const marked = changes.filter((c) => c.mark);
  const score = marked.length >= 30 ? { agreed: marked.filter((c) => c.mark === "right" || c.mark === c.toolVerdict).length, of: marked.length } : null;

  return {
    strategy: {
      company: strategy.company, confirmed: strategy.confirmed, version: strategy.version, date: strategy.date,
      vision: shown(strategy.vision), mission: shown(strategy.mission), challenge: shown(strategy.challenge), number: shown(strategy.number),
      choices, wontDo: strategy.wontDo.map(shown),
      history: store.versions().slice(1).map((s) => ({ date: s.date, reason: s.reason })),
    },
    changes,
    needsWontDo: !strategy.wontDo.length,
    score,
    waiting: strategy.wontDo.length ? changes.filter((c) => !c.verdict).length : 0,
  };
}

export type View = ReturnType<typeof view>;
