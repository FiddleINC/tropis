export type Source =
  | { kind: "written"; file: string; quote: string }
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
  challenge: Line;
  choices: Line[];
  wontDo: Line[];
  number: Line;
}

/** What strategy.json holds. The vision and the strategy each have their own dated history, oldest first. */
export interface Saved {
  company: string;
  confirmed: boolean;
  vision: Vision[];
  strategy: Plan[];
}

/** Both as they stood at one moment. The version, date and reason are the strategy's. */
export interface Strategy extends Plan, Omit<Vision, "date" | "reason"> {
  confirmed: boolean;
  company: string;
}

type NewLine = Omit<Line, "id">;
export interface Draft {
  company: string;
  values: NewLine[];
  mission: NewLine;
  goal: NewLine | null;
  challenge: NewLine;
  choices: NewLine[];
  wontDo: NewLine[];
  number: NewLine;
}

export interface NewChange { title: string; commits: string[]; note?: string; date?: string }
export interface Change { id: string; title: string; date: string; facts: string }

export type FitVerdict = "fits" | "doesnt_fit" | "upkeep" | "cant_tell";
/** What one run may say. "uncovered" is new work that no line mentions, and code decides what that means. */
export type RunVerdict = FitVerdict | "uncovered";
export type MissionVerdict = "serves" | "does_not" | "cant_tell";
export type WordsVerdict = "meets" | "breaks" | "cant_tell";
export type GapVerdict = "ask" | "nothing";
export type Verdict = RunVerdict | MissionVerdict | WordsVerdict | GapVerdict;
export type Confidence = "high" | "medium" | "low" | "none";

export interface Answer { verdict: Verdict; line: string | null; against: string; why?: string; /** Who the change is for. Empty when the facts don't say. */ who?: string; better?: string; /** The strategy as it was when a line was pointed out. */ context?: string; /** The changes a question is about. */ changes?: string[] }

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
}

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
}
