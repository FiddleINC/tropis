export type Source =
  | { kind: "written"; file: string; quote: string }
  | { kind: "web"; url: string; quote: string }
  | { kind: "guessed"; note: string }
  | { kind: "answered"; quote: string }
  | { kind: "you" };

export interface Line { id: string; text: string; source: Source }

export interface Strategy {
  version: number;
  date: string;
  reason: string;
  confirmed: boolean;
  company: string;
  vision: Line;
  mission: Line;
  challenge: Line;
  choices: Line[];
  wontDo: Line[];
  number: Line;
}

type NewLine = Omit<Line, "id">;
export interface Draft {
  company: string;
  vision: NewLine;
  mission: NewLine;
  challenge: NewLine;
  choices: NewLine[];
  wontDo: NewLine[];
  number: NewLine;
}

export interface NewChange { title: string; commits: string[]; note?: string; date?: string }
export interface Change { id: string; title: string; date: string; facts: string }

export type FitVerdict = "fits" | "doesnt_fit" | "upkeep" | "cant_tell";
export type MissionVerdict = "serves" | "does_not" | "cant_tell";
export type Verdict = FitVerdict | MissionVerdict;
export type Confidence = "high" | "medium" | "low" | "none";

export interface Answer { verdict: Verdict; line: string | null; against: string }
