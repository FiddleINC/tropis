export type Source =
  | { kind: "written"; file: string; quote: string }
  | { kind: "web"; url: string; quote: string }
  | { kind: "guessed"; note: string }
  | { kind: "answered"; quote: string }
  | { kind: "suggested"; was: string }
  | { kind: "you" };

export interface Line { id: string; text: string; source: Source }

export interface Strategy {
  version: number;
  date: string;
  reason: string;
  confirmed: boolean;
  company: string;
  /** Values, mission and big goal are the vision. Nobody invents a value or a goal, so they can be missing. */
  values: Line[];
  mission: Line;
  goal: Line | null;
  challenge: Line;
  choices: Line[];
  wontDo: Line[];
  number: Line;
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
