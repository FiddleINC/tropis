import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import type { Answer, Change, Draft, FitVerdict, Line, NewChange, Source, Strategy } from "./types.ts";

export type Mark = "right" | FitVerdict;

export interface Said { mark: Mark; said: FitVerdict }
/** "Right" agrees with the answer the owner saw. If the tool answers differently now, their answer stays, unless they only agreed that nobody could tell. */
export const ownerSays = (s: Said | undefined, now: FitVerdict | null): Mark | null => (!s ? null : s.mark !== "right" || s.said === now ? s.mark : s.said === "cant_tell" ? null : s.said);

export const today = () => new Date().toLocaleDateString("sv-SE");
export const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);
const TURNS_DOWN = /\b(out of scope|outside|won['’]?t|will not|do not|does not|don['’]t|not in scope|deferred|not (yet|doing|building|included)|non-?goals?|excluded|later)\b/i;
const flat = (text: string) => text.replace(/[*_`>#]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

export const linesOf = (s: Strategy): Line[] => [...s.values, s.mission, ...(s.goal ? [s.goal] : []), s.challenge, ...s.choices, ...s.wontDo, s.number];

/** Ids start with a letter for the kind of line, so a sentence kept as a mission can still be a weak choice. */
const keptKey = (line: Line) => hash([line.id[0], line.text]);

/** Everything the tool keeps, as readable files in the project's .tropis folder. */
export class Store {
  readonly root: string;
  readonly dir: string;

  constructor(root: string) {
    this.root = realpathSync(root);
    this.dir = join(this.root, ".tropis");
  }

  private read<T>(name: string, fallback: T): T {
    const path = join(this.dir, name);
    return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as T) : fallback;
  }

  private write(name: string, value: unknown) {
    mkdirSync(this.dir, { recursive: true });
    // A strategy must never reach a public repository by accident.
    if (!existsSync(join(this.dir, ".gitignore"))) writeFileSync(join(this.dir, ".gitignore"), "*\n");
    const path = join(this.dir, name);
    writeFileSync(`${path}.tmp`, JSON.stringify(value, null, 2) + "\n");
    renameSync(`${path}.tmp`, path);
  }

  versions(): Strategy[] {
    // Before the definitions, a strategy had one free vision sentence. The big goal is where it now belongs, and nothing is lost.
    return this.read<(Strategy & { vision?: Line })[]>("strategy.json", []).map(({ vision, ...s }) => (vision ? { ...s, values: [], goal: { ...vision, id: "g" } } : s));
  }
  current(): Strategy | null { return this.versions().at(-1) ?? null; }

  /** Old changes are judged by the strategy of their time. */
  forDate(date: string): Strategy | null {
    const all = this.versions();
    return all.findLast((s) => s.date <= date) ?? all[0] ?? null;
  }

  /** The strategy a change is judged by. Without a "won't do" list almost everything fits, so then the latest one counts. */
  strategyOf(change: Change): Strategy | null {
    const then = this.forDate(change.date);
    return then?.wontDo.length ? then : this.current();
  }

  saveDraft(draft: Draft): Strategy {
    if (this.current()?.confirmed) throw new Error("This strategy is already confirmed. Only its owner changes it, on the page.");
    // Every change made on the page leaves this file. After that the draft is the owner's, removals included.
    if (existsSync(join(this.dir, "strategy.undo.json"))) throw new Error("The owner has edited this draft on the page, so it can't be replaced. Tell them what you found and they can add it there.");
    if (draft.choices.length < 3 || draft.choices.length > 5) throw new Error("A strategy needs three to five choices.");
    const line = (name: string, id: string, from: Omit<Line, "id">): Line => {
      if (!from.text.trim()) throw new Error(`${name} is empty.`);
      this.verify(name, from.source);
      return { id, text: from.text.trim(), source: from.source };
    };
    const strategy: Strategy = {
      version: 1, date: today(), reason: "First draft", confirmed: false, company: draft.company.trim(),
      values: draft.values.map((v, i) => line(`Core value ${i + 1}`, `v${i + 1}`, v)),
      mission: line("Mission", "m", draft.mission),
      goal: draft.goal && line("Big goal", "g", draft.goal),
      challenge: line("Main challenge", "h", draft.challenge),
      choices: draft.choices.map((c, i) => line(`Choice ${i + 1}`, `c${i + 1}`, c)),
      wontDo: draft.wontDo.map((w, i) => line(`Won't do ${i + 1}`, `w${i + 1}`, w)),
      number: line("Main number", "n", draft.number),
    };
    this.write("strategy.json", [strategy]);
    return strategy;
  }

  /** Headings that sound like a "won't do" list which no line of the draft quotes. Agents often stop reading early. */
  unread(): string[] {
    const quoted = (this.current()?.wontDo ?? []).flatMap((w) => (w.source.kind === "written" ? [w.source] : []));
    const files: string[] = [];
    const look = (folder: string, depth: number) => {
      for (const f of readdirSync(join(this.root, folder), { withFileTypes: true })) {
        if (f.name.startsWith(".") || /^(node_modules|vendor|dist|build|target|coverage)$/.test(f.name)) continue;
        if (f.isDirectory() && depth < 4) look(join(folder, f.name), depth + 1);
        else if (f.isFile() && /\.(md|mdx|txt)$/i.test(f.name)) files.push(join(folder, f.name));
      }
    };
    look(".", 0);
    return files.sort().slice(0, 300).flatMap((file) => {
      const path = join(this.root, file);
      if (statSync(path).size > 2_000_000) return [];
      const lines = readFileSync(path, "utf8").split("\n");
      return lines.flatMap((text, i) => {
        const heading = /^(#{1,6})\s+(.*)/.exec(text);
        if (!heading || !TURNS_DOWN.test(heading[2])) return [];
        const end = lines.findIndex((l, j) => j > i && new RegExp(`^#{1,${heading[1].length}}\\s`).test(l));
        const section = flat(lines.slice(i, end < 0 ? undefined : end).join("\n"));
        const used = quoted.some((q) => resolve(this.root, q.file) === path && section.includes(flat(q.quote)));
        return used ? [] : [`${file}, line ${i + 1}: ${heading[2].trim()}`];
      });
    }).slice(0, 10);
  }

  private verify(name: string, source: Source) {
    if (source.kind !== "written") return;
    const path = resolve(this.root, source.file);
    const inside = existsSync(path) && realpathSync(path).startsWith(this.root + sep);
    if (!inside) throw new Error(`${name}: ${source.file} is missing or outside the project.`);
    if (statSync(path).size > 2_000_000 || !flat(source.quote) || !flat(readFileSync(path, "utf8")).includes(flat(source.quote))) {
      throw new Error(`${name}: the quoted words are not in ${source.file}. Quote the file exactly, or mark the line as guessed.`);
    }
  }

  /** Puts back the strategy as it was before the owner's last change on the page. */
  undo() {
    const before = this.read<Strategy[] | null>("strategy.undo.json", null);
    if (before) this.write("strategy.json", before);
  }

  confirm() {
    const all = this.versions();
    if (!all.length) throw new Error("There is no strategy yet.");
    this.write("strategy.undo.json", all);
    all[all.length - 1].confirmed = true;
    this.write("strategy.json", all);
  }

  /** `fromToday` starts a new version. Without it the line was simply wrong and is corrected. */
  editLine(id: string, text: string, how: { fromToday: boolean; reason?: string; today?: string }, source: Source = { kind: "you" }) {
    const all = this.versions();
    const before = structuredClone(all);
    let strategy = all.at(-1);
    if (!strategy) throw new Error("There is no strategy yet.");
    if (how.fromToday && strategy.confirmed) {
      strategy = { ...structuredClone(strategy), version: strategy.version + 1, date: how.today ?? today(), reason: how.reason?.trim() || "No reason given" };
      all.push(strategy);
    }
    const clean = text.trim().slice(0, 400);
    const list = id.startsWith("w") ? strategy.wontDo : id.startsWith("v") ? strategy.values : id === "c+" ? strategy.choices : null;
    if (list && id.endsWith("+")) {
      if (list === strategy.values && list.length >= 5) throw new Error("A company has at most five core values. Remove one first.");
      if (list === strategy.choices && list.length >= 5) throw new Error("A strategy has at most five choices. Change one of them instead.");
      const next = Math.max(0, ...list.map((l) => Number(l.id.slice(1)))) + 1;
      if (clean) list.push({ id: `${id[0]}${next}`, text: clean, source });
    } else if (list && !clean) {
      const at = list.findIndex((l) => l.id === id);
      if (at >= 0) list.splice(at, 1);
    } else if (id === "g" && (!clean || !strategy.goal)) {
      strategy.goal = clean ? { id, text: clean, source } : null;
    } else {
      const line = linesOf(strategy).find((l) => l.id === id);
      if (!line || !clean) throw new Error("That line cannot be changed to nothing.");
      if (line.text !== clean) Object.assign(line, { text: clean, source });
    }
    this.write("strategy.undo.json", before);
    this.write("strategy.json", all);
  }

  /** The owner says a direction was meant all along, so it also joins the older versions that the work is judged by. */
  addChoice(text: string, versions: number[]) {
    const before = this.versions();
    this.editLine("c+", text, { fromToday: false }, { kind: "suggested", was: "" });
    const all = this.versions();
    const added = all.at(-1)!.choices.at(-1)!;
    for (const s of all.slice(0, -1)) {
      if (!versions.includes(s.version) || s.choices.length >= 5) continue;
      s.choices.push({ ...added, id: `c${Math.max(0, ...s.choices.map((c) => Number(c.id.slice(1)))) + 1}` });
    }
    this.write("strategy.undo.json", before);
    this.write("strategy.json", all);
  }

  /** Puts the better draft Tropis wrote in place of a line. It says the same thing more clearly, so it is not a new direction. */
  useBetter(id: string, better: string) {
    const strategy = this.current();
    const was = (strategy && linesOf(strategy).find((l) => l.id === id)?.text) ?? "";
    this.editLine(id, better, { fromToday: false }, { kind: "suggested", was });
  }

  /** The owner likes a line as it is. That holds until its words change. */
  private kept(): string[] { return this.read<string[]>("kept.json", []); }
  isKept(line: Line) { return this.kept().includes(keptKey(line)); }
  keepLine(id: string, keep: boolean) {
    const strategy = this.current();
    const line = strategy && linesOf(strategy).find((l) => l.id === id);
    if (!line) throw new Error("That line is no longer there.");
    const rest = this.kept().filter((k) => k !== keptKey(line));
    this.write("kept.json", keep ? [...rest, keptKey(line)] : rest);
  }

  private git(...args: string[]) {
    return execFileSync("git", ["-C", this.root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 10_000_000 });
  }

  /** The judge reads what Git recorded, not only the agent's summary of it. */
  saveChanges(changes: NewChange[]) {
    const saved = changes.map((change): Change => {
      const commits = change.commits.map((sha) => {
        if (!/^[0-9a-f]{4,40}$/i.test(sha)) throw new Error(`There is no commit ${sha}.`);
        try {
          const date = this.git("show", "-s", "--format=%cs", `${sha}^{commit}`).trim();
          const text = this.git("show", "--no-ext-diff", "--no-textconv", "--stat=100,80,12", "--format=%s%n%b", `${sha}^{commit}`);
          return { date, text: text.trim().slice(0, 1200) };
        } catch {
          throw new Error(`There is no commit ${sha}.`);
        }
      });
      const shared = changes.some((other) => other !== change && other.title !== change.title && other.commits.some((c) => change.commits.includes(c)));
      const part = shared ? `This commit holds other work too. Judge only: ${change.title.trim()}` : "";
      const facts = [part, change.note?.trim().slice(0, 600), ...commits.map((c) => c.text)].filter(Boolean).join("\n\n").slice(0, 4000);
      const date = commits.map((c) => c.date).sort().at(-1) ?? change.date ?? today();
      const title = change.title.trim().slice(0, 160);
      // Everything that tells two changes apart is in the id, so one never receives the other's answers.
      return { id: hash([change.commits, title, date, facts]), title, date, facts };
    });
    const unique = [...new Map(saved.map((c) => [c.id, c])).values()];
    this.write("changes.json", unique.sort((a, b) => b.date.localeCompare(a.date)));
  }

  changes(): Change[] { return this.read<Change[]>("changes.json", []); }

  answers(): Record<string, Record<string, Answer>> { return this.read("answers.json", {}); }
  saveAnswer(key: string, run: number, answer: Answer) {
    const all = this.answers();
    all[key] = { ...all[key], [run]: answer };
    this.write("answers.json", all);
  }

  /** What the owner said, kept with the answer they saw. A new answer starts without it. */
  marks(): Record<string, Said> { return this.read("marks.json", {}); }
  judgeAnswer(key: string, mark: Mark | null, said?: FitVerdict) {
    const all = this.marks();
    if (mark && said) all[key] = { mark, said };
    else delete all[key];
    this.write("marks.json", all);
  }
}
