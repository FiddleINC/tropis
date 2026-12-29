export type Source =
  | { kind: "written"; file: string; quote: string; /** The day these words first appeared, if Git knows. */ since?: string }
  | { kind: "web"; url: string; quote: string }
  | { kind: "guessed"; note: string }
  | { kind: "answered"; quote: string }
  | { kind: "suggested"; was: string }
  | { kind: "you" };

export interface Line { id: string; text: string; source: Source }

/** What lasts. Nobody invents a value or a goal, so they can be missing. */
export interface Vision {
  date: string;
  reason: string;
  values: Line[];
  mission: Line;
  goal: Line | null;
}

/** What changes: the strategy from one date on. */
export interface Plan {
  version: number;
  date: string;
  reason: string;
  /** Missing until someone names one, like the main number. */
  challenge: Line | null;
  choices: Line[];
  wontDo: Line[];
  number: Line | null;
}

/** What strategy.json holds. The vision and the strategy each have their own dated history, oldest first. */
export interface Saved {
  company: string;
  confirmed: boolean;
  confirmedOn?: string;
  vision: Vision[];
  strategy: Plan[];
}

/** Both as they stood at one moment. The version, date and reason are the strategy's. */
export interface Strategy extends Plan, Omit<Vision, "date" | "reason"> {
  confirmedOn?: string;
  confirmed: boolean;
  company: string;
}

type NewLine = Omit<Line, "id">;
export interface Draft {
  company: string;
  values: NewLine[];
  mission: NewLine;
  goal: NewLine | null;
  challenge: NewLine | null;
  choices: NewLine[];
  wontDo: NewLine[];
  number: NewLine | null;
}

export type AreaId = "customer" | "buyer" | "nonCustomer" | "value" | "stage" | "traction" | "goals" | "alternatives" | "outside" | "tension" | "surprise";
export type FactSource = "file" | "website" | "git" | "crm" | "analytics" | "payments" | "meetings" | "documents" | "other";

/** How Tropis knows something. A guess never looks like something that was seen. */
export type How =
  | { kind: "observed"; from: FactSource; where: string; /** The day it was true or written. */ date: string; quote?: string }
  | { kind: "stated"; date: string; quote: string; /** Written on the page by the founder. */ own?: true; /** The question it answers. An answer means little without it. */ asked?: string }
  | { kind: "inferred"; because: string; from: string; date: string };
export interface Fact { id: string; text: string; how: How }
export interface Area {
  about: AreaId;
  /** Empty when it isn't known. */
  facts: Fact[];
  /** How the sources disagree, if they do. */
  conflict?: string;
  /** What to ask the founder, because the answer could change the advice. */
  question?: string;
}
export interface SourceTried { type: FactSource; where: string; read: boolean; note?: string }

/** The business as it was understood on one day. */
export interface Context {
  date: string;
  /** Whether the people who pay are the people who use it. */
  payer: "same" | "different" | "mixed" | "unknown";
  areas: Area[];
  sources: SourceTried[];
  /** Findings the founder replaced or removed, so the agent doesn't bring them back. */
  corrected: { about: AreaId; text: string }[];
}

export interface NewFact { text: string; how: Extract<How, { kind: "observed" }> | { kind: "stated"; date: string; quote: string } | { kind: "inferred"; because: string; from: string } }
export interface NewContext {
  payer: Context["payer"];
  areas: (Omit<Area, "facts"> & { facts: NewFact[] })[];
  sources: SourceTried[];
}

export interface NewChange { title: string; commits: string[]; note?: string; date?: string; /** For work that only a changelog names. */ release?: string; /** Where work outside the code was seen. */ evidence?: { type: FactSource; where: string } }
export interface Change { id: string; title: string; date: string; facts: string; /** Null if it is in no release yet, missing if that isn't known. */ release?: string | null; /** Where it was seen, if no code shows it. */ outside?: string }

export interface Release { name: string; date: string }
/** What a review covers and what it can't show. */
export interface Scope {
  from: string;
  to: string;
  /** The day of the last work, if a first review had to go back further because of a pause. */
  idle?: string;
  first: boolean;
  head: string | null;
  /** Where releases from other branches ended, so their work isn't reviewed twice. */
  tips?: string[];
  /** "cut" is a copy that holds only the latest part. */
  history: "git" | "cut" | "none";
  /** Whether the project marks its releases at all. */
  marks: boolean;
  releases: Release[];
  leftOut: { release: string; why: string }[];
  commits: number;
  /** Commits that are in none of the changes. */
  ungrouped: number;
  /** How many of those call themselves fixes or upkeep. Missing in earlier reviews. */
  routine?: number;
  /** How many commits of the whole period don't. Missing in earlier reviews. */
  news?: number;
  /** What the agent says the rest of them are. */
  rest?: string;
  /** Work without code, and the business tools that could have shown it. Missing in the first reviews with a scope. */
  outside?: { changes: number; read: string[]; unread: string[] };
}
/** What the checks really took. */
export interface Spent { runs: number; seconds: number; tokens: number; /** "Claude", "Codex" or both. */ by?: string }

export type FitVerdict = "fits" | "doesnt_fit" | "upkeep" | "cant_tell";
/** What one run may say. "uncovered" is new work that no line mentions, and code decides what that means. */
export type RunVerdict = FitVerdict | "uncovered";
export type MissionVerdict = "serves" | "does_not" | "cant_tell";
export type WordsVerdict = "meets" | "breaks" | "cant_tell";
export type GapVerdict = "ask" | "nothing";
export type ChoiceVerdict = "open" | "none";
export type BetsVerdict = "bets" | "none";
/** What one finding shows about one assumption. */
export type ProofVerdict = "shows" | "hints" | "contradicts" | "doubts" | "silent";
/** What a critic says about an assessment after making the best case against it. */
export type ChallengeVerdict = "stands" | "falls";
export type AdviceVerdict = "one" | "none";
export type GoalVerdict = "goals" | "none";
export type Verdict = GoalVerdict | AdviceVerdict | ChallengeVerdict | ProofVerdict | RunVerdict | MissionVerdict | WordsVerdict | GapVerdict | ChoiceVerdict | BetsVerdict;
export type Confidence = "high" | "medium" | "low" | "none";

export interface Answer { verdict: Verdict; line: string | null; against: string; why?: string; /** Who the change is for. Empty when the facts don't say. */ who?: string; better?: string; /** The strategy as it was when a line was pointed out. */ context?: string; /** The changes a question is about. */ changes?: string[]; /** The directions of an open choice, with the ids of what speaks for each. */ options?: { text: string; means: string; line: string; wont: string; evidence: string[] }[]; bets?: FoundBet[]; /** What would turn an assessment round. */ change?: string; /** Few people, or too early. */ weak?: Weak[]; advice?: Advised; /** Drafts of a big goal, with the ids of what each is drawn from. */ goals?: { text: string; evidence: string[] }[] }
/** What a recommendation can be about. Code lists the candidates, so nobody recommends something no finding shows. */
export type AdviceKind = "choose" | "direction" | "rethink" | "drift" | "opportunity" | "test" | "wait" | "proceed";
export interface Candidate { id: string; kind: AdviceKind; title: string; facts: string }
/** One adviser's recommendation, as it came back. */
export interface Advised { about: string; text: string; depends: string; next: string; means: string; second: string | null; secondWhy: string; evidence: string[] }
/** What the business needs next. Three advisers chose it and three critics argued against it. */
export interface Advice {
  /** "unsure" when no recommendation stood up, "ask" when the founder may know what it depends on. */
  kind: AdviceKind | "unsure" | "ask";
  text: string;
  why: string;
  /** What could turn it round, and what to do then. */
  depends: string;
  /** The first step. */
  next: string;
  /** What it takes effort from. */
  means: string;
  evidence: { text: string; from: string }[];
  /** The other thing that asks for attention, and why it comes second. */
  second: { text: string; why: string } | null;
  strength?: Strength;
  critique?: Critique;
  /** What more advisers put first, but the critics rejected. */
  rejected: { text: string; against: string } | null;
  /** What each adviser said. */
  runs: { text: string; why: string; same: boolean }[];
  /** What can still turn it round. */
  open: { draft: boolean; questions: string[] };
}
export type Weak = "few" | "early";

/** How good the evidence is. That is something else than how many checks agree. */
export interface Strength { level: "strong" | "fair" | "thin" | "none"; /** What holds it back, in words. */ limits: string[] }
/** Three critics made the best case against an assessment, and then said whether it still stands. */
export interface Critique {
  against: string;
  change: string;
  /** How many of the three say it stands. */
  agree: number;
  runs: { stands: boolean; against: string }[];
}

/** What Tropis said about one change, and what the owner said back. */
export interface Finding {
  id: string;
  title: string;
  date: string;
  /** What counts: the owner's correction if there is one, otherwise Tropis's answer. */
  verdict: FitVerdict | null;
  toolVerdict: FitVerdict | null;
  confidence: Confidence | null;
  lineId: string | null;
  line: string | null;
  lineFrom: string | null;
  against: string;
  why: string;
  who: string;
  uncovered: boolean;
  agree: number;
  runs: { verdict: RunVerdict; why: string; who: string; line: string | null; against: string }[];
  mark: "right" | FitVerdict | null;
  release?: string | null;
  outside?: string;
  /**
   * Why there is no verdict although the judges saw a link to `line`: nobody chose that line,
   * or the strategy says too little to check anything against.
   */
  open?: "unchosen" | "thin" | null;
}

/** A choice the company has to make and hasn't, with what really speaks for each side. */
export interface OpenChoice {
  question: string;
  /** Why it may not have to be made now. */
  against: string;
  options: { text: string; /** What it takes to choose this. */ means: string; /** The choice as it would stand in the strategy, and what it turns down. */ line: string; wont: string; evidence: { text: string; from: string }[] }[];
  /** Missing in earlier reviews. */
  strength?: Strength;
  critique?: Critique;
}

/** What someone did says more than what they said. */
export interface Shown { id: string; shows: "does" | "says" }
/** Something that has to be true for the company's plan to work, as the judge found it. */
export interface FoundBet {
  text: string;
  /** The strategy lines and the work that depend on it. */
  rests: string[];
  matters: string;
  /** How weak the evidence is: few people, early days. */
  limits: string;
  /** The cheapest thing that would settle it. */
  settle: string;
  /** What only the founder may know. */
  ask: string;
  /** The subject their answer belongs to. */
  about: AreaId;
  /** The kinds of source that would show it. */
  where: FactSource[];
  for: Shown[];
  against: Shown[];
  /** Where the founder says they take this risk on purpose. */
  accepted: string[];
}
/** A finding, with what each of the three checks said it shows. */
export interface Weighed { text: string; from: string; votes?: ProofVerdict[] }
/** The state is set by code from the evidence, never by the judge. "unknown" means the places that could show it weren't read. */
export interface Bet extends Pick<FoundBet, "text" | "matters" | "limits" | "settle" | "ask" | "about"> {
  state: "supported" | "contradicted" | "mixed" | "untested" | "unknown";
  why: string;
  rests: string[];
  for: Weighed[];
  against: Weighed[];
  accepted: { text: string; from: string } | null;
  /** Nothing settles it, and a place that could show it wasn't read. Missing in earlier reviews. */
  blind?: boolean;
  /** Missing in earlier reviews. */
  strength?: Strength;
  critique?: Critique;
}

/** One question of the interview and what the founder said. A null answer means they left it open. */
export interface Asked {
  id: string;
  /** The review it was asked in. */
  run: string;
  date: string;
  kind: "customer" | "choice" | "bet" | "area";
  about: AreaId;
  question: string;
  why: string;
  answer: string | null;
  topics: string[];
  /** All that was known when they answered, so the question comes back only with something new. */
  knew: string[];
  /** What the answer would mean for the strategy. It waits for the founder's yes. */
  draft?: { choice: string; wont: string; state: "open" | "used" | "dropped"; /** The strategy just before the yes, so Undo can tell that it was this step. */ before?: string };
}

/** What became of a choice. "unknown" is chosen, with too little to tell whether the work follows it. */
export interface ChoiceState { kind: "chosen" | "forgotten" | "unchosen" | "unknown"; why: string }

/**
 * One review as it stood on its date, in a file of its own under .tropis/reviews.
 * Later versions of Tropis may add fields, so whoever reads one must expect that a field is missing. A field never changes its meaning.
 */
export interface Review {
  format: 1;
  date: string;
  /** The check it came from. Empty for one made before reviews were kept. */
  run: string;
  /** The first and last day of the work. */
  period: { from: string; to: string };
  /** The vision and strategy of that day, with the source of every line. */
  strategy: Strategy;
  findings: Finding[];
  /** What Tropis asked about work the strategy doesn't mention, answered or not, in order. */
  questions: string[];
  /** What was known about the business that day. Missing in reviews from before this was kept. */
  context?: Context | null;
  /** Missing in reviews from before the period was chosen. */
  scope?: Scope | null;
  spent?: Spent | null;
  /** Missing in reviews from before this was looked for. */
  choice?: OpenChoice | null;
  bets?: Bet[];
  advice?: Advice | null;
  interview?: { question: string; answer: string | null }[];
}
