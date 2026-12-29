import { whatWasRead } from "./context.ts";
import { bets, flat, isChosen, known, openChoice, questionWaiting } from "./judge.ts";
import { hash, today, type Store } from "./store.ts";
import type { AreaId, Asked } from "./types.ts";

export interface AskOption { text: string; means: string; line: string; wont: string }
export interface Ask {
  id: string;
  kind: Asked["kind"];
  /** Where the answer belongs in the picture of the business. */
  about: AreaId;
  question: string;
  /** Why it is worth the founder's time. */
  why: string;
  options: AskOption[];
  /** What the question rests on, in words. */
  topics: string[];
}

/** More than this is a form, not a conversation. */
export const MOST = 5;
/** Subjects whose answer could change what Tropis advises. The rest can stay unknown. */
const MATTERS: AreaId[] = ["buyer", "stage", "traction", "alternatives", "goals"];

/** Two questions about the same thing, whatever their words. A gap in the picture rests on nothing, and several assumptions can rest on one line, so there the subject counts. */
const alike = (a: Asked, ask: Ask) => ask.kind === "area" ? a.about === ask.about : (ask.kind !== "bet" || a.about === ask.about) && ask.topics.filter((t) => a.topics.includes(t)).length * 2 > ask.topics.length;

/**
 * Whether the founder has dealt with this before. The AI words a question differently each time, so what it rests on counts.
 * It may come back only when it rests on something nobody knew then. What the founder answered here is no such news to them.
 */
function before(store: Store, now: Ask, all: Ask[]): Asked | undefined {
  const said = new Set(store.interview().map((a) => `${a.question} ${a.answer}`));
  const ask = { ...now, topics: now.topics.filter((t) => !said.has(t)) };
  // An entry that is word for word another open question is about that one.
  const other = (a: Asked) => all.some((o) => o.id !== ask.id && o.kind === a.kind && flat(o.question) === flat(a.question));
  return store.interview().findLast((a) => {
    if (a.kind !== ask.kind) return false;
    if (flat(a.question) === flat(ask.question)) return !ask.topics.some((t) => !a.knew.includes(t));
    return !other(a) && alike(a, ask) && !ask.topics.some((t) => !a.knew.includes(t));
  });
}

/** Everything still unknown that could change the advice, the most consequential first. */
function open(store: Store): Ask[] {
  const context = store.context();
  if (!context || !known(store)) return [];
  const list: Omit<Ask, "id">[] = [];
  const area = (about: AreaId) => context.areas.find((a) => a.about === about);
  if (!area("customer")?.facts.some((f) => f.how.kind !== "inferred")) {
    const guess = area("customer")?.facts[0]?.text;
    list.push({ kind: "customer", about: "customer", options: [], topics: [], question: "Who is this for first, and who is it not for?", why: `${guess ? `Tropis only has a guess: “${guess}”.` : "Nothing Tropis read says who it is for."} Every other answer depends on it.` });
  }
  const choice = openChoice(store);
  if (choice) list.push({ kind: "choice", about: "goals", question: choice.question, why: "Both sides have real evidence, and you can’t put both first.", options: choice.options.map(({ text, means, line, wont }) => ({ text, means, line, wont })), topics: choice.options.flatMap((o) => o.evidence.map((e) => e.text)) });
  // Nothing found is no proof that nobody chose, and the founder knows.
  else if (!store.interview().some((a) => a.kind === "choice" && a.answer) && !store.current()!.choices.some((c) => isChosen(c, store.current()!))) {
    const guess = store.current()!.choices[0]?.text;
    list.push({ kind: "choice", about: "goals", options: [], topics: [], question: "What have you decided to put first, and for whom?", why: `Tropis found no chosen direction in ${whatWasRead(context)}.${guess ? ` It only has a guess from past work: “${guess}”.` : ""}` });
  }
  for (const bet of bets(store)) {
    if (!bet.ask || bet.accepted || bet.state === "supported" || bet.critique!.agree < 2) continue;
    list.push({ kind: "bet", about: bet.about, question: bet.ask, why: `Your plan rests on this: “${bet.text.replace(/\.$/, "")}”. ${bet.why}`, options: [], topics: [...bet.rests, ...bet.for.map((e) => e.text), ...bet.against.map((e) => e.text)] });
  }
  for (const id of MATTERS) {
    const { facts, question } = area(id) ?? {};
    if (question && !facts?.length) list.push({ kind: "area", about: id, question, why: "Nothing Tropis read says it, and it could change the advice.", options: [], topics: [] });
  }
  return list.map((ask) => ({ ...ask, id: hash([ask.kind, ask.question, ask.topics]) }));
}

/** The one question whose answer could change the most, or none when enough is known. */
export function nextAsk(store: Store): Ask | null {
  if (questionWaiting(store)) return null;
  const run = store.run();
  if (store.interview().filter((a) => a.run === run).length >= MOST) return null;
  return open(store).find((ask, _, all) => !before(store, ask, all)) ?? null;
}

/** Whether this question will still be put to the founder. */
export const comes = (store: Store, question: string) => !!nextAsk(store) && open(store).some((ask, _, all) => flat(ask.question) === flat(question) && !before(store, ask, all));

/** Skipped, and still unknown. The advice has to say so. */
export const unanswered = (store: Store): Ask[] => open(store).filter((ask, _, all) => before(store, ask, all)?.answer === null);

/** Everything the founder hasn't answered, asked or not. Leaving a question open doesn't change this list. */
export const stillOpen = (store: Store): Ask[] => open(store).filter((ask, _, all) => !before(store, ask, all)?.answer);

/** Whether the founder already said which side comes first. */
export function settled(store: Store): boolean {
  const all = open(store);
  const ask = all.find((a) => a.kind === "choice");
  return !!ask && !!before(store, ask, all)?.answer;
}

/** Saves what the founder said, or that they left it open. The strategy itself never changes here. */
export function reply(store: Store, id: string, answer: string | null, own: boolean, on = today()) {
  const ask = [nextAsk(store), ...unanswered(store)].find((a) => a?.id === id);
  if (!ask) throw new Error("This question has changed. Reload the page.");
  const said = answer?.trim().slice(0, 300) ?? null;
  if (said === "") throw new Error("Write something first.");
  const picked = ask.options.find((o) => said !== null && flat(o.text) === flat(said));
  // Their own words can stand as a choice too, if they are short enough to be one.
  const draft = ask.kind === "choice" && said ? (picked ? { choice: picked.line, wont: picked.wont } : said.length <= 120 ? { choice: said, wont: "" } : undefined) : undefined;
  // Their latest word on a choice counts, so a draft from an earlier answer no longer waits.
  const old = draft ? store.interview().filter((a) => a.id !== ask.id && a.draft?.state === "open" && alike(a, ask)).map((a) => a.id) : [];
  store.answerAsk({
    id: ask.id, run: store.run(), date: on, kind: ask.kind, about: ask.about, question: ask.question, why: ask.why, answer: said,
    topics: ask.topics, knew: known(store, true)!.evidence.map((e) => e.text), ...(draft && { draft: { ...draft, state: "open" as const } }),
  }, own, old);
}
