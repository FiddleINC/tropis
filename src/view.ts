import { advice } from "./advice.ts";
import { decide } from "./confidence.ts";
import { AREAS, AREA_IDS, isOld, sourceName } from "./context.ts";
import { TERMS } from "./definitions.ts";
import { answerKey, bets, flat, gap, goalDrafts, inWords, isChosen, markKey, missionKey, openChoice, wordsContext, wordsKey } from "./judge.ts";
import { partial } from "./period.ts";
import { nextAsk, settled, unanswered } from "./interview.ts";
import { linesOf, ownerSays, sameLine, today, type Store } from "./store.ts";
import type { ChoiceState, Confidence, Context, Fact, Finding, FitVerdict, Line, Review, RunVerdict, Strategy } from "./types.ts";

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

const upper = (text: string) => text[0].toUpperCase() + text.slice(1);

/** What is known about the business, as the page shows it. Every subject is there, so what isn't known is as clear as what is. */
function business(contexts: Context[], on: string) {
  const now = contexts.at(-1);
  if (!now) return null;
  const from = ({ how }: Fact) =>
    how.kind === "observed" ? `Seen in ${sourceName(how.from, how.where)}, ${inWords(how.date)}`
    : how.kind === "stated" ? `${how.own ? "Written" : "Said"} by you, ${inWords(how.date)}`
    : `${how.because} Seen in ${how.from}.`;
  const factsOf = (c: Context) => c.areas.map((a) => ({ name: AREAS[a.about].name, texts: a.facts.map((f) => f.text) }));
  return {
    date: now.date, payer: now.payer,
    areas: AREA_IDS.map((id) => {
      const area = now.areas.find((a) => a.about === id);
      return {
        id, name: AREAS[id].name, conflict: area?.conflict ?? "",
        facts: (area?.facts ?? []).map((f) => ({ id: f.id, text: f.text, kind: f.how.kind, from: from(f), quote: f.how.kind === "observed" ? f.how.quote ?? "" : f.how.kind === "stated" && f.how.asked ? f.how.asked : f.how.kind === "stated" && f.how.quote !== f.text ? f.how.quote : "", old: isOld(f.how.date, on) })),
      };
    }),
    unread: now.sources.filter((s) => !s.read).map((s) => ({ name: upper(sourceName(s.type, s.where)), note: s.note ?? "" })),
    history: contexts.slice(1).map((c, i) => {
      const before = factsOf(contexts[i]);
      const after = factsOf(c);
      const was = before.flatMap((b) => b.texts.filter((t) => !after.find((a) => a.name === b.name)?.texts.includes(t)).map((text) => ({ name: b.name, text })));
      // Something newly known where nothing was replaced.
      const added = after.filter((a) => !was.some((w) => w.name === a.name) && a.texts.some((t) => !before.find((b) => b.name === a.name)?.texts.includes(t))).map((a) => a.name);
      return { date: c.date, was, added };
    }).filter((c) => c.was.length || c.added.length).reverse(),
  };
}

/**
 * Where the work went. Choice ids are reused between versions, so work counts for a choice only if its words were the ones judged.
 * Only a fit the founder can see counts, so an overruled answer moves out of its choice.
 */
function tally(choices: Line[], findings: Finding[]) {
  const fitting = findings.filter((c) => c.verdict === "fits" && c.toolVerdict === "fits");
  const counts = choices.map((choice) => fitting.filter((c) => c.lineId === choice.id && c.line === choice.text).length);
  return {
    counts,
    earlier: fitting.length - counts.reduce((sum, n) => sum + n, 0),
    // The owner can say a change fits without saying which choice, so it gets a row of its own.
    yours: findings.filter((c) => c.verdict === "fits" && c.toolVerdict !== "fits").length,
  };
}

/** Nothing can be checked against a strategy that turns nothing down or that nobody chose. */
const isThin = (s: Strategy) => !s.wontDo.length || !s.choices.some((c) => isChosen(c, s));
/** Sooner than this, work can hardly have followed a choice yet. */
const WEEKS = 4;
/** With less new work than this, a choice without any is no news. */
const ENOUGH = 5;

/** Chosen and followed, chosen and forgotten, never chosen, or too early to tell. */
function choiceState(line: Line, s: Strategy, versions: Strategy[], from: string, to: string, work: { serves: number; breaks: string[]; all: number }): ChoiceState {
  if (!isChosen(line, s)) return { kind: "unchosen", why: "Nothing Tropis read says you chose this. It is a guess from past work." };
  const first = versions.find((v) => linesOf(v).some((l) => l.id[0] === line.id[0] && l.text === line.text))!.date;
  const since = line.source.kind === "written" ? line.source.since ?? null : line.source.kind === "guessed" ? s.confirmedOn ?? first : first;
  const chosen = since ? `Chosen since ${inWords(since)}.` : "Chosen in writing, on an unknown date.";
  const many = (n: number) => `${n} ${n === 1 ? "change" : "changes"}`;
  if (line.id.startsWith("w")) {
    // Work from before the line was written can't have forgotten it.
    const after = work.breaks.filter((date) => date >= (since ?? first)).length;
    if (after) return { kind: "forgotten", why: `${chosen} But ${many(after)} did it anyway.` };
    return work.breaks.length ? { kind: "unknown", why: `${chosen} ${many(work.breaks.length)} did it, but ${since ? "before that" : "maybe before that"}.` } : { kind: "chosen", why: chosen };
  }
  if (work.serves) return { kind: "chosen", why: `${chosen} ${many(work.serves)} ${work.serves === 1 ? "serves" : "serve"} it.` };
  const young = (date: string) => date > from || Date.parse(to) - Date.parse(date) < WEEKS * 7 * 86_400_000;
  if (since && young(since)) return { kind: "unknown", why: `${chosen} That is too recent to tell whether the work follows it.` };
  // It may be younger than the work, unless an earlier review already read it.
  if (!since && young(first)) return { kind: "unknown", why: `${chosen} So it isn’t clear whether the work came before it.` };
  if (work.all < ENOUGH) return { kind: "unknown", why: `${chosen} There is too little new work to tell whether it is followed.` };
  return { kind: "forgotten", why: `${chosen} None of the ${work.all} new changes serve it.` };
}

/** The answer as the agent reads it. What the founder said counts above what the checks saw. */
export const answerOf = (c: { verdict: FitVerdict | null; uncovered: boolean; open: string | null }) =>
  c.verdict !== "cant_tell" ? c.verdict : c.open === "unchosen" ? "serves only a guess, not a choice" : c.open === "thin" ? "nothing to check against" : c.uncovered ? "not in the strategy" : c.verdict;

/** The numbers in one sentence, so nobody has to count them. */
export function summary(changes: { verdict: FitVerdict | null; uncovered: boolean; open: string | null }[]) {
  const words: Record<string, string> = { fits: "serve a choice", doesnt_fit: "don't fit", upkeep: "keep things working", "not in the strategy": "aren't mentioned in the strategy", "serves only a guess, not a choice": "serve only a guess", "nothing to check against": "have nothing to be checked against", cant_tell: "can't be placed" };
  const counts = Object.entries(words).map(([key, text]) => [changes.filter((c) => answerOf(c) === key).length, text] as const).filter(([n]) => n);
  return `Of ${changes.length} changes: ${counts.map(([n, text]) => `${n} ${text}`).join(", ")}.`;
}

/** Whether a change brought something new. "unclear" is work the checks couldn't place, or haven't yet. */
export const kindOf = (c: { verdict: FitVerdict | null; uncovered?: boolean; open?: string | null }) =>
  !c.verdict || (c.verdict === "cant_tell" && !c.uncovered && !c.open) ? "unclear" as const : c.verdict === "upkeep" ? "upkeep" as const : "new" as const;

/** What the page shows. Confidence is worked out here, every time, from the stored runs. */
export const view = (store: Store) => ({ ...picture(store), advice: advice(store) });

/** All the findings, without the recommendation that rests on them. */
export function picture(store: Store) {
  const strategy = store.current();
  const context = business(store.contexts(), today());
  if (!strategy) return { context, terms: TERMS, strategy: null, changes: [], needsWontDo: false, score: null, waiting: 0, earlier: 0, yours: 0, question: null, openChoice: null, bets: [], ask: null, unanswered: [], strategyDraft: null, asked: 0, reviews: [], unreadable: 0, scope: null, partial: null, spent: null, thin: false };
  const answers = store.answers();
  const wording = wordsContext(strategy);
  // Words the strategy already has, in this line or another, are not a better draft.
  const taken = new Set(linesOf(strategy).map((l) => flat(l.text)));
  /** Why a line isn't what it is called, if at least two of the three runs say so and the owner hasn't kept it. */
  const weak = (line: Line) => {
    if (line.source.kind === "suggested" || store.isKept(line)) return null;
    const runs = Object.values(answers[wordsKey(line)] ?? {});
    if (decide(runs, () => true)?.verdict !== "breaks") return null;
    const agreeing = runs.filter((r) => r.verdict === "breaks");
    const best = agreeing.find((r) => r.better && r.context === wording && !taken.has(flat(r.better)));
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
    const cited = lineOf(s, decision?.line ?? null);
    // The judges can see a link to a line that nobody chose, or that almost anything would fit.
    const claims = decision && ["fits", "doesnt_fit"].includes(decision.verdict);
    const open = !claims ? null : cited && !isChosen(cited, s) ? "unchosen" as const : isThin(s) ? "thin" as const : null;
    const toolVerdict = (open ? "cant_tell" : decision?.verdict ?? null) as FitVerdict | null;
    const mark = ownerSays(marks[key], toolVerdict);
    const overruled = decision && mark && mark !== "right" && mark !== toolVerdict;
    const line = cited;
    return {
      id: change.id, key, title: change.title, date: change.date,
      verdict: overruled ? (mark as FitVerdict) : toolVerdict,
      toolVerdict,
      confidence: (open ? "none" : decision?.confidence ?? null) as Confidence | null,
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
      ...(change.release !== undefined && { release: change.release }),
      outside: change.outside ?? "",
      open,
    };
  });

  const { counts, earlier, yours } = tally(strategy.choices, changes);
  const from = store.scope()?.from ?? changes.map((c) => c.date).sort()[0] ?? today();
  const to = store.scope()?.to ?? changes.map((c) => c.date).sort().at(-1) ?? today();
  const fresh = changes.filter((c) => kindOf(c) === "new");
  const state = (line: Line) => {
    const cites = (kind: string) => changes.filter((c) => c.verdict === kind && c.toolVerdict === kind && c.line === line.text).map((c) => c.date);
    return choiceState(line, strategy, store.versions(), from, to, { serves: changes.filter((c) => (c.verdict === "fits" || (c.open === "thin" && c.verdict === "cant_tell")) && c.lineId?.startsWith("c") && c.line === line.text).length, breaks: cites("doesnt_fit"), all: fresh.length });
  };
  const choices = strategy.choices.map((choice, i) => {
    const mission = decide(Object.values(answers[missionKey(choice.text, strategy)] ?? {}), () => strategy.confirmed);
    return { ...shown(choice), state: state(choice), count: counts[i], offMission: mission ? mission.verdict !== "serves" : false };
  });

  // Asked until the owner has said something about every change it is about.
  const asked = gap(store);
  const about = changes.filter((c) => asked?.changes?.includes(c.id) && !c.mark);
  const question = asked && about.length ? { text: asked.why!, means: asked.against, choice: asked.better!, changes: about.map(({ key, title }) => ({ key, title })), full: strategy.choices.length >= 5 } : null;

  const drafted = store.interview().findLast((a) => a.draft?.state === "open");
  const there = !!drafted && strategy.choices.some((c) => sameLine(c.text, drafted.draft!.choice));
  const strategyDraft = drafted ? { id: drafted.id, choice: drafted.draft!.choice, wont: drafted.draft!.wont, there, full: strategy.choices.length >= 5 && !there } : null;

  const all = Object.values(marks);
  const score = all.length >= 30 ? { agreed: all.filter((m) => m.mark === "right" || m.mark === m.said).length, of: all.length } : null;

  const kept = store.reviews();
  // The last review of this check is what the page already shows.
  const run = store.run();
  const shownNow = kept.all.findLast((r) => r.run === run);
  const reviews = kept.all.filter((r) => r !== shownNow).map((r) => ({
    id: r.id, date: r.date, of: r.findings.length, fits: r.findings.filter((f) => f.verdict === "fits").length,
    // The same work was reviewed again after the owner changed something on a later day.
    again: kept.all.some((other) => other !== r && other.run === r.run && other.date < r.date),
  })).reverse();

  return {
    context,
    terms: TERMS,
    strategy: {
      company: strategy.company, confirmed: strategy.confirmed, version: strategy.version, date: strategy.date,
      values: strategy.values.map(shown), mission: shown(strategy.mission), goal: strategy.goal && shown(strategy.goal), goalDrafts: goalDrafts(store), challenge: strategy.challenge && shown(strategy.challenge), number: strategy.number && shown(strategy.number),
      choices, wontDo: strategy.wontDo.map((w) => ({ ...shown(w), state: state(w) })),
      history: changed(store.versions(), (s) => [[TERMS.challenge.name, s.challenge ? [s.challenge] : []], [TERMS.choice.name, s.choices], [TERMS.wontDo.name, s.wontDo], [TERMS.number.name, s.number ? [s.number] : []]]),
      visionHistory: changed(store.visions(), (v) => [[TERMS.mission.name, [v.mission]], [TERMS.goal.name, v.goal ? [v.goal] : []], [TERMS.values.name, v.values]]),
    },
    changes: changes.map((c) => ({ ...c, kind: kindOf(c) })),
    needsWontDo: !strategy.wontDo.length,
    score,
    earlier,
    yours,
    question,
    openChoice: settled(store) ? null : openChoice(store),
    ask: nextAsk(store),
    unanswered: unanswered(store),
    /** How many questions of this review the owner has dealt with. */
    asked: store.interview().filter((a) => a.run === store.run()).length,
    strategyDraft,
    bets: bets(store),
    waiting: changes.filter((c) => !c.verdict).length,
    thin: isThin(strategy),
    reviews,
    unreadable: kept.unreadable,
    scope: store.scope(),
    partial: partial(store.scope()),
    spent: store.spent(),
  };
}

/** Keeps what the page shows as a dated review, once every change has its answer. */
export function keep(store: Store, on?: string) {
  const now = view(store);
  if (!now.strategy || !now.changes.length || now.waiting) return;
  store.keepReview({ strategy: store.current()!, findings: now.changes.map(({ key: _, kind: _kind, ...finding }) => finding), questions: now.question ? [now.question.text] : [], context: store.context(), scope: store.scope(), spent: store.spent(), choice: now.openChoice, bets: now.bets, advice: now.advice, interview: store.interview().filter((a) => a.run === store.run()).map(({ question, answer }) => ({ question, answer })) }, on);
}

/** A kept review in the shape the page already knows. Nothing is judged or worked out again. */
export function pastView(review: Review & { id: string }) {
  const { strategy: s, findings } = review;
  const shown = (line: Line) => ({ id: line.id, text: line.text, ...label(line), weak: null });
  const { counts, earlier, yours } = tally(s.choices, findings);
  return {
    context: business(review.context ? [review.context] : [], review.date),
    terms: TERMS,
    past: { id: review.id, date: review.date, asked: [...review.questions.map((question) => ({ question, answer: null as string | null })), ...(review.interview ?? [])] },
    strategy: {
      company: s.company, confirmed: s.confirmed, version: s.version, date: s.date,
      values: s.values.map(shown), mission: shown(s.mission), goal: s.goal && shown(s.goal), goalDrafts: [] as ReturnType<typeof goalDrafts>, challenge: s.challenge && shown(s.challenge), number: s.number && shown(s.number),
      choices: s.choices.map((c, i) => ({ ...shown(c), state: null, count: counts[i], offMission: false })), wontDo: s.wontDo.map((w) => ({ ...shown(w), state: null })),
      history: [], visionHistory: [],
    },
    changes: findings.map((f) => ({ ...f, key: f.id, kind: kindOf(f) })),
    needsWontDo: false, score: null, earlier, yours, question: null, openChoice: review.choice ?? null, bets: review.bets ?? [], advice: review.advice ?? null, ask: null, unanswered: [], strategyDraft: null, asked: 0, waiting: 0, thin: isThin(s), reviews: [], unreadable: 0, scope: review.scope ?? null, partial: partial(review.scope ?? null), spent: review.spent ?? null, checking: false, problem: "",
  };
}

export type View = ReturnType<typeof view>;
