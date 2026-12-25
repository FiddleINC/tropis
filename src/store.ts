import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import type { Answer, Change, Draft, FitVerdict, Line, NewChange, Source, Strategy } from "./types.ts";

export type Mark = "right" | FitVerdict;

export const today = () => new Date().toLocaleDateString("sv-SE");
export const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);
const TURNS_DOWN = /\b(out of scope|outside|won['’]?t|will not|do not|does not|don['’]t|not (yet|doing|building|included)|non-?goals?|excluded|later)\b/i;
const flat = (text: string) => text.replace(/[*_`>#]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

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

  versions(): Strategy[] { return this.read<Strategy[]>("strategy.json", []); }
  current(): Strategy | null { return this.versions().at(-1) ?? null; }

  /** Old changes are judged by the strategy of their time. */
  forDate(date: string): Strategy | null {
    const all = this.versions();
    return all.findLast((s) => s.date <= date) ?? all[0] ?? null;
  }

  saveDraft(draft: Draft): Strategy {
    if (this.current()?.confirmed) throw new Error("This strategy is already confirmed. Only its owner changes it, on the page.");
    if (draft.choices.length < 3 || draft.choices.length > 5) throw new Error("A strategy needs three to five choices.");
    const line = (name: string, id: string, from: Omit<Line, "id">): Line => {
      if (!from.text.trim()) throw new Error(`${name} is empty.`);
      this.verify(name, from.source);
      return { id, text: from.text.trim(), source: from.source };
    };
    const strategy: Strategy = {
      version: 1, date: today(), reason: "First draft", confirmed: false, company: draft.company.trim(),
      vision: line("Vision", "v", draft.vision),
      mission: line("Mission", "m", draft.mission),
      challenge: line("Main challenge", "h", draft.challenge),
      choices: draft.choices.map((c, i) => line(`Choice ${i + 1}`, `c${i + 1}`, c)),
      wontDo: draft.wontDo.map((w, i) => line(`Won't do ${i + 1}`, `w${i + 1}`, w)),
      number: line("Main number", "n", draft.number),
    };
    // A new draft never undoes what the owner typed on the page.
    const before = this.current();
    if (before) {
      for (const key of ["vision", "mission", "challenge", "number"] as const) {
        if (before[key].source.kind === "you") strategy[key] = before[key];
      }
      strategy.choices = strategy.choices.map((c) => before.choices.find((old) => old.id === c.id && old.source.kind === "you") ?? c);
      const typed = before.wontDo.filter((w) => w.source.kind === "you");
      strategy.wontDo = [...strategy.wontDo, ...typed.filter((t) => !strategy.wontDo.some((w) => flat(w.text) === flat(t.text)))]
        .map((w, i) => ({ ...w, id: `w${i + 1}` }));
    }
    this.write("strategy.json", [strategy]);
    return strategy;
  }

  /** Headings that sound like a "won't do" list which no line of the draft quotes. Agents often stop reading early. */
  unread(): string[] {
    const quoted = (this.current()?.wontDo ?? []).flatMap((w) => (w.source.kind === "written" ? [w.source] : []));
    const files = [".", "docs"].flatMap((folder) => {
      const path = join(this.root, folder);
      if (!existsSync(path)) return [];
      return readdirSync(path, { withFileTypes: true }).filter((f) => f.isFile() && /\.(md|mdx|txt)$/i.test(f.name)).map((f) => join(folder, f.name));
    });
    return files.slice(0, 40).flatMap((file) => {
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
  editLine(id: string, text: string, how: { fromToday: boolean; reason?: string; today?: string }) {
    const all = this.versions();
    const before = structuredClone(all);
    let strategy = all.at(-1);
    if (!strategy) throw new Error("There is no strategy yet.");
    if (how.fromToday && strategy.confirmed) {
      strategy = { ...structuredClone(strategy), version: strategy.version + 1, date: how.today ?? today(), reason: how.reason?.trim() || "No reason given" };
      all.push(strategy);
    }
    const clean = text.trim().slice(0, 400);
    const source: Source = { kind: "you" };
    if (id === "w+") {
      const next = Math.max(0, ...strategy.wontDo.map((w) => Number(w.id.slice(1)))) + 1;
      if (clean) strategy.wontDo.push({ id: `w${next}`, text: clean, source });
    } else if (!clean && id.startsWith("w")) {
      strategy.wontDo = strategy.wontDo.filter((w) => w.id !== id);
    } else {
      const line = [strategy.vision, strategy.mission, strategy.challenge, strategy.number, ...strategy.choices, ...strategy.wontDo].find((l) => l.id === id);
      if (!line || !clean) throw new Error("That line cannot be changed to nothing.");
      if (line.text !== clean) Object.assign(line, { text: clean, source });
    }
    this.write("strategy.undo.json", before);
    this.write("strategy.json", all);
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
  marks(): Record<string, { mark: Mark; said: FitVerdict }> { return this.read("marks.json", {}); }
  judgeAnswer(key: string, mark: Mark | null, said?: FitVerdict) {
    const all = this.marks();
    if (mark && said) all[key] = { mark, said };
    else delete all[key];
    this.write("marks.json", all);
  }
}
