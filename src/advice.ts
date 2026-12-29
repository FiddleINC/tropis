import { strength } from "./confidence.ts";
import { isBusiness, isOld, SOURCES, whatWasRead } from "./context.ts";
import { comes, stillOpen } from "./interview.ts";
import { ASK, conflicting, criticise, critique, deeds, INSTRUCTIONS, known, LABEL, goalWaiting, questionWaiting, rotate, RUNS, type Assessed, type Job } from "./judge.ts";
import { hash, today, type Store } from "./store.ts";
import type { Advice, Advised, Answer, Candidate } from "./types.ts";
import { picture } from "./view.ts";

/** Work this fresh may simply not have shown anything yet. */
const FRESH = 28 * 86_400_000;

const testOf = (bet: string) => `Test this before building more on it: ${bet}`;

/** Everything a recommendation can be about, the most consequential kind first. Each one is a finding that already stands. */
export function candidates(store: Store): Candidate[] {
  const now = picture(store);
  const s = now.strategy;
  if (!s) return [];
  const list: Omit<Candidate, "id">[] = [];
  if (now.openChoice) list.push({ kind: "choose", title: "Make the choice that is open", facts: `${now.openChoice.question} ${now.openChoice.options.map((o) => `${o.text}: ${o.means}`).join(" ")} Why it may be able to wait: ${now.openChoice.against}` });
  if (now.thin) list.push({ kind: "direction", title: "Choose a direction", facts: !s.choices.some((c) => c.state.kind !== "unchosen") ? `No chosen direction was found in ${whatWasRead(store.context()).replace("it read", "was read")}. The founder may have chosen one that isn’t written there, so it isn’t known whether there is one.${s.choices.length ? " The choices are only guesses from past work." : ""}` : "Nothing says what the company turns down, so almost any work seems to fit." });
  // What the critics reject is no ground to stand on.
  const bets = now.bets.filter((b) => b.critique!.agree > 1);
  const facts = (b: (typeof bets)[number]) => `${LABEL[b.state]}. ${b.why} ${b.matters}${b.settle ? ` What would settle it: ${b.settle}` : ""}`;
  for (const b of bets) if (b.state === "contradicted") list.push({ kind: "rethink", title: `Act on the evidence against this: ${b.text}`, facts: facts(b) });
  for (const line of s.choices) if (line.state.kind === "forgotten") list.push({ kind: "drift", title: `Return to a choice the work left behind: ${line.text}`, facts: line.state.why });
  for (const line of s.wontDo) if (line.state.kind === "forgotten") list.push({ kind: "drift", title: `Stop what you said you won't do: ${line.text}`, facts: line.state.why });
  for (const area of now.context?.areas ?? []) if (area.id === "surprise") for (const f of area.facts) if (f.kind === "observed") list.push({ kind: "opportunity", title: `Follow up what nobody expected: ${f.text}`, facts: f.from });
  // A risk they take on purpose is already being tested.
  for (const b of bets) if (["untested", "unknown", "mixed"].includes(b.state) && !b.accepted) list.push({ kind: "test", title: testOf(b.text), facts: facts(b) });
  // The last day anything was learned. Today's date would drop a finished review's advice only because time went by.
  const last = Date.parse(now.scope ? [now.scope.to, s.date, store.context()?.date ?? "", ...store.interview().map((a) => a.date)].sort().at(-1)! : today());
  const trial = bets.filter((b) => b.accepted);
  if (trial.length || now.changes.some((c) => c.kind === "new" && last - Date.parse(c.date) < FRESH)) list.push({ kind: "wait", title: "Wait for what is already on its way", facts: trial.length ? trial.map((b) => `${b.accepted!.text}: ${b.text}`).join(" ") : "Some of the new work is less than four weeks old, so what it does for customers may not show yet." });
  if (!now.thin) list.push({ kind: "proceed", title: "Carry on as planned", facts: `${s.choices.filter((c) => c.state.kind === "chosen").map((c) => `${c.text}: ${c.state.why}`).join(" ")}${bets.some((b) => b.state === "supported") ? ` Backed by evidence: ${bets.filter((b) => b.state === "supported").map((b) => b.text).join("; ")}.` : ""}` });
  return list.map((c, i) => ({ id: `r${i + 1}`, ...c }));
}

/** What the advisers read, once everything it rests on is worked out. */
function brief(store: Store) {
  const s = store.current();
  if (!s || !store.context() || questionWaiting(store) || picture(store).waiting) return null;
  const all = known(store, true);
  const list = candidates(store);
  if (!all || !list.length) return null;
  const questions = stillOpen(store).map((a) => a.question);
  return { s, all, list, questions, key: hash([INSTRUCTIONS.advice, ASK.advice, s.company, s.challenge?.text ?? "", all.evidence, list, questions, store.context()!.sources]) };
}

type Voted = Answer & { advice: Advised };
/** The recommendations in the order the advisers put them. Where they are even, the more consequential kind goes first. */
function voted(list: Candidate[], runs: Answer[]) {
  const picks = runs.filter((r): r is Voted => !!r.advice);
  return list.map((c) => ({ candidate: c, runs: picks.filter((r) => r.advice.about === c.id) })).filter((v) => v.runs.length).sort((a, b) => b.runs.length - a.runs.length);
}

/** What the critics read. They also get what the adviser left out, or nobody would notice. */
const item = (v: ReturnType<typeof voted>[number], { list, all, questions }: NonNullable<ReturnType<typeof brief>>): Assessed => {
  const { advice, why } = v.runs[0];
  const lines = (cited: boolean) => all.evidence.filter((e) => advice.evidence.includes(e.id) === cited).map((e) => `- ${e.text}${e.what === "work" ? " (finished work)" : e.what === "strategy" ? " (their strategy)" : ` (${e.known})`}`).join("\n");
  return { title: advice.text, facts: `A recommendation for what comes next.\nWhy: ${why}${advice.depends && ` ${advice.depends}`}\nFirst step: ${advice.next}\nIt rests on:\n${lines(true)}\nAlso known, but not cited:\n${lines(false)}${questions.length ? `\nNot answered yet:\n${questions.map((q) => `- ${q}`).join("\n")}` : ""}\nEverything that was considered:\n${list.map((c) => `- ${c.title}. ${c.facts}`).join("\n")}` };
};

/** The runs that are still needed for the recommendation: three advisers, then three critics for the one that is up. */
export function adviceJobs(store: Store): { job: Job; keys: Map<string, string> }[] {
  const now = brief(store);
  if (!now) return [];
  const { s, all, list, questions, key } = now;
  const done = store.answers()[key] ?? {};
  const open = RUNS.filter((run) => !done[run]);
  if (open.length) return open.map((run) => ({ job: { task: "advice", run, company: s.company, context: s.challenge?.text ?? "", lines: [], items: [{ id: "advice", title: "What this company needs next", facts: "" }], evidence: all.evidence, sources: store.context()!.sources, candidates: rotate(list, run), questions }, keys: new Map([["advice", key]]) }));
  for (const v of voted(list, Object.values(done))) {
    const a = item(v, now);
    const said = critique(store, a);
    if (!said) return criticise(store, [a]);
    if (said.agree > 1) return [];
  }
  return [];
}

/** The one recommendation, or an honest "unsure" when none stood up. Null while it is being worked out. */
export function advice(store: Store): Advice | null {
  const now = brief(store);
  if (!now) return null;
  const { s, all, list, key } = now;
  const runs = Object.values(store.answers()[key] ?? {});
  if (runs.length < RUNS.length) return null;
  const open = { draft: !s.confirmed, questions: now.questions };
  const order = voted(list, runs);
  let rejected: Advice["rejected"] = null;
  for (const v of order) {
    const said = critique(store, item(v, now));
    if (!said) return null;
    if (said.agree < 2) {
      rejected ??= { text: v.runs[0].advice.text, against: said.critique.against };
      continue;
    }
    // Nobody could look it up, but the founder may know. Telling them to find out comes only after asking.
    const bet = v.candidate.kind === "test" ? picture(store).bets.find((b) => v.candidate.title === testOf(b.text)) : undefined;
    if (bet?.blind && comes(store, bet.ask)) return {
      kind: "ask", text: "Tropis needs an answer from you first", depends: "", rejected, next: "", means: "", evidence: [], second: null, open,
      why: "The advice depends on something Tropis couldn’t look up, and you may know it. If you don’t, say so. Then the advice is about how to find out.",
      runs: runs.map((r) => ({ text: r.advice?.text ?? "Nothing stands out", why: r.why ?? "", same: r.advice?.about === v.candidate.id })),
    };
    const { advice: a, why } = v.runs[0];
    const cited = all.evidence.filter((e) => a.evidence.includes(e.id));
    const did = deeds(store);
    const seen = cited.filter((e) => e.what === "business" && e.known === "seen" && did.has(e.text));
    const conflicts = conflicting(store);
    const unread = [...new Set(store.context()!.sources.filter((x) => !x.read && isBusiness(x.type)).map((x) => SOURCES[x.type] || "another source"))];
    const second = list.find((c) => c.id === a.second);
    return {
      kind: v.candidate.kind, text: a.text, why: why!, depends: a.depends, next: a.next, means: a.means, evidence: cited.map((e) => ({ text: e.text, from: all.from.get(e.id)! })),
      second: second ? { text: second.title, why: a.secondWhy } : null, rejected,
      strength: strength({
        settling: seen.length, other: 1, bothSides: false, few: said.weak.has("few"), early: said.weak.has("early"), doubted: false,
        old: seen.length > 0 && seen.every((e) => isOld(e.date!, today())), conflict: seen.some((e) => conflicts.has(e.about!)), unread: unread.length < 2 ? unread.join("") : `${unread.slice(0, -1).join(", ")} and ${unread.at(-1)}`, split: v.runs.length < 3, unknown: v.candidate.kind === "test",
      }, { unsettled: "it rests on plans, work or words, not on what customers do", split: "not all three advisers put it first" }),
      critique: said.critique,
      runs: runs.map((r) => ({ text: r.advice?.text ?? "Nothing stands out", why: r.why ?? "", same: r.advice?.about === v.candidate.id })), open,
    };
  }
  return {
    kind: "unsure", text: "Nothing stands out clearly enough to recommend one thing", depends: "", rejected, next: "", means: "", evidence: [], second: null, open,
    why: order.length ? "Three advisers looked, but what they recommended didn’t hold up when it was criticised." : "Three advisers looked at everything that is known, and none could name one thing that comes before the rest.",
    runs: runs.map((r) => ({ text: r.advice?.text ?? "Nothing stands out", why: r.why ?? "", same: false })),
  };
}

/** Whether the picture changed and the recommendation has to be worked out again. */
export const unsettled = (store: Store) => questionWaiting(store) || goalWaiting(store) || adviceJobs(store).length > 0;
