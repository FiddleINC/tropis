import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import * as z from "zod/v4";
import { AREA_IDS, clean, collect, isBusiness, merge, sourceName, webAddress } from "./context.ts";
import { TERMS } from "./definitions.ts";
import { cover, periodOf, type Period } from "./period.ts";
import type { Answer, Asked, AreaId, Change, Context, Draft, FitVerdict, Line, NewChange, NewContext, Plan, Review, Saved, Scope, Source, Spent, Strategy, Vision } from "./types.ts";

export type Mark = "right" | FitVerdict;

export interface Said { mark: Mark; said: FitVerdict }
/** "Right" agrees with the answer the owner saw. If the tool answers differently now, their answer stays, unless they only agreed that nobody could tell. */
export const ownerSays = (s: Said | undefined, now: FitVerdict | null): Mark | null => (!s ? null : s.mark !== "right" || s.said === now ? s.mark : s.said === "cant_tell" ? null : s.said);

export const today = () => new Date().toLocaleDateString("sv-SE");
export const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);
const TURNS_DOWN = /\b(out of scope|outside|won['’]?t|will not|do not|does not|don['’]t|not in scope|deferred|not (yet|doing|building|included)|non-?goals?|excluded|later)\b/i;
/** The same names as in period.ts, without an ending. */
const RELEASE_NOTES = /^(changelog|changes|history|releases?|release[-_]notes)$/i;
const HOUSE_RULES = /(^|[\\/])(contributing|code[-_]of[-_]conduct|support|security|pull_request_template)\.(md|mdx|txt)$/i;
/** Reviews are named after their day, and a second one on that day gets a number. */
const REVIEW = /^(\d{4}-\d{2}-\d{2})(?:-(\d+))?\.json$/;
const source = z.union([
  z.looseObject({ kind: z.literal("written"), file: z.string(), quote: z.string() }),
  z.looseObject({ kind: z.literal("web"), url: z.string(), quote: z.string() }),
  z.looseObject({ kind: z.literal("guessed"), note: z.string() }),
  z.looseObject({ kind: z.literal("answered"), quote: z.string() }),
  z.looseObject({ kind: z.enum(["suggested", "you"]) }),
]);
const line = z.looseObject({ id: z.string(), text: z.string(), source });
const strength = z.looseObject({ level: z.enum(["strong", "fair", "thin", "none"]), limits: z.array(z.string()) }).optional();
const critique = z.looseObject({ against: z.string(), change: z.string(), agree: z.number(), runs: z.array(z.looseObject({ stands: z.boolean(), against: z.string() })) }).optional();
const weighed = z.array(z.looseObject({ text: z.string(), from: z.string(), votes: z.array(z.string()).optional() }));
const answer = z.enum(["fits", "doesnt_fit", "upkeep", "cant_tell"]);
const how = z.union([
  z.looseObject({ kind: z.literal("observed"), from: z.string(), where: z.string(), date: z.string() }),
  z.looseObject({ kind: z.literal("stated"), date: z.string(), quote: z.string() }),
  z.looseObject({ kind: z.literal("inferred"), because: z.string(), from: z.string(), date: z.string() }),
]);
const context = z.looseObject({
  date: z.string(), payer: z.string(),
  areas: z.array(z.looseObject({ about: z.string(), facts: z.array(z.looseObject({ id: z.string(), text: z.string(), how })) })),
  sources: z.array(z.looseObject({ type: z.string(), where: z.string(), read: z.boolean() })),
});
/** Everything the page reads from a kept review. One damaged file must not stop the page. */
const READABLE = z.looseObject({
  format: z.literal(1), date: z.iso.date(), run: z.string(), questions: z.array(z.string()), context: context.nullish(),
  scope: z.looseObject({
    from: z.iso.date(), to: z.iso.date(), first: z.boolean(), history: z.string(), marks: z.boolean(), commits: z.number(), ungrouped: z.number(), routine: z.number().optional(), news: z.number().optional(), rest: z.string().optional(), tips: z.array(z.string()).optional(),
    releases: z.array(z.looseObject({ name: z.string(), date: z.string() })), leftOut: z.array(z.looseObject({ release: z.string(), why: z.string() })),
    outside: z.looseObject({ changes: z.number(), read: z.array(z.string()), unread: z.array(z.string()) }).optional(),
  }).nullish(),
  choice: z.looseObject({ strength, critique, question: z.string(), against: z.string(), options: z.array(z.looseObject({ text: z.string(), means: z.string(), evidence: z.array(z.looseObject({ text: z.string(), from: z.string() })) })) }).nullish(),
  advice: z.looseObject({
    kind: z.string(), text: z.string(), why: z.string(), depends: z.string(), next: z.string(), means: z.string(), evidence: weighed, second: z.looseObject({ text: z.string(), why: z.string() }).nullable(), rejected: z.looseObject({ text: z.string(), against: z.string() }).nullable(), strength, critique,
    runs: z.array(z.looseObject({ text: z.string(), why: z.string(), same: z.boolean() })), open: z.looseObject({ draft: z.boolean(), questions: z.array(z.string()) }),
  }).nullish(),
  bets: z.array(z.looseObject({ strength, critique, text: z.string(), state: z.string(), why: z.string(), matters: z.string(), limits: z.string(), settle: z.string(), rests: z.array(z.string()), for: weighed, against: weighed, accepted: z.looseObject({ text: z.string(), from: z.string() }).nullable() })).optional(),
  interview: z.array(z.looseObject({ question: z.string(), answer: z.string().nullable() })).optional(),
  spent: z.looseObject({ runs: z.number(), seconds: z.number(), tokens: z.number() }).nullish(),
  strategy: z.looseObject({
    company: z.string(), confirmed: z.boolean(), version: z.number(), date: z.string(),
    values: z.array(line), mission: line, goal: line.nullable(), challenge: line.nullable(), choices: z.array(line), wontDo: z.array(line), number: line.nullable(),
  }),
  findings: z.array(z.looseObject({
    id: z.string(), title: z.string(), date: z.string(), verdict: answer, toolVerdict: answer, confidence: z.enum(["high", "medium", "low", "none"]),
    lineId: z.string().nullable(), line: z.string().nullable(), lineFrom: z.string().nullable(), against: z.string(), why: z.string(), who: z.string(),
    uncovered: z.boolean(), agree: z.number(), mark: z.union([z.literal("right"), answer]).nullable(),
    runs: z.array(z.looseObject({ verdict: z.union([answer, z.literal("uncovered")]), why: z.string(), who: z.string(), line: z.string().nullable(), against: z.string() })),
  })).min(1),
});
/** Whether two lines say the same, apart from capitals and the full stop. */
export const sameLine = (a: string, b: string) => flat(a).replace(/\.$/, "") === flat(b).replace(/\.$/, "");
const flat = (text: string) => text.replace(/[*_`>#]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

export const linesOf = (s: Strategy): Line[] => [...s.values, s.mission, ...(s.goal ? [s.goal] : []), ...(s.challenge ? [s.challenge] : []), ...s.choices, ...s.wontDo, ...(s.number ? [s.number] : [])];

/** Ids start with a letter for the kind of line, so a sentence kept as a mission can still be a weak choice. */
const keptKey = (line: Line) => hash([line.id[0], line.text]);

/** Until the vision had its own history, every version held everything. Older still, a strategy had one free vision sentence. */
type Older = Strategy & { vision?: Line };

const at = <T extends { date: string }>(history: T[], date: string): T => history.findLast((v) => v.date <= date) ?? history[0];
const together = (all: Saved, { values, mission, goal }: Vision, plan: Plan): Strategy => ({ ...plan, values, mission, goal, company: all.company, confirmed: all.confirmed, ...(all.confirmedOn && { confirmedOn: all.confirmedOn }) });

/** Reads a file from before the split. For every date it says the same as it did. */
function split(versions: Older[]): Saved | null {
  if (!versions.length) return null;
  const all: Saved = { company: versions.at(-1)!.company, confirmed: versions.at(-1)!.confirmed, vision: [], strategy: [] };
  for (const { vision: sentence, version, date, reason, values, mission, goal, challenge, choices, wontDo, number } of versions) {
    // The big goal is where the old sentence belongs now, and nothing is lost.
    const vision: Vision = { date, reason, mission, ...(sentence ? { values: [], goal: { ...sentence, id: "g" } } : { values, goal }) };
    const plan: Plan = { version, date, reason, challenge, choices, wontDo, number };
    const same = (a: object | undefined, b: object) => !!a && JSON.stringify({ ...a, version: 0, date: "", reason: "" }) === JSON.stringify({ ...b, version: 0, date: "", reason: "" });
    const newVision = !same(all.vision.at(-1), vision);
    if (newVision) all.vision.push(vision);
    if (!newVision || !all.strategy.length || !same(all.strategy.at(-1), plan)) all.strategy.push(plan);
  }
  return all;
}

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

  private saved(name = "strategy.json"): Saved | null {
    const raw = this.read<Saved | Older[] | null>(name, null);
    return Array.isArray(raw) ? split(raw) : raw;
  }
  private save(all: Saved, before?: Saved) {
    const old = this.read<unknown>("strategy.json", null);
    // The first change to a file from before the split keeps the file as it was.
    if (Array.isArray(old)) this.write("strategy.before-split.json", old);
    if (before) this.write("strategy.undo.json", before);
    this.write("strategy.json", all);
  }

  /** Every version of the strategy, with the vision of its first day. The latest has today's vision. */
  versions(): Strategy[] {
    const all = this.saved();
    return all ? all.strategy.map((plan, i) => together(all, i === all.strategy.length - 1 ? all.vision.at(-1)! : at(all.vision, plan.date), plan)) : [];
  }
  visions(): Vision[] { return this.saved()?.vision ?? []; }
  current(): Strategy | null { return this.versions().at(-1) ?? null; }

  /** Old changes are judged by the vision and strategy of their time. */
  forDate(date: string): Strategy | null {
    const all = this.saved();
    return all && together(all, at(all.vision, date), at(all.strategy, date));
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
    if (draft.choices.length > 5) throw new Error("A strategy has at most five choices.");
    const all = collect();
    const line = (name: string, id: string, from: Omit<Line, "id">): Line => all.try((): Line => {
      if (!from.text.trim()) throw new Error(`${name} is empty.`);
      this.verify(name, from.source);
      const since = from.source.kind === "written" && this.since(from.source.file, from.source.quote);
      return { id, text: from.text.trim(), source: since ? { ...from.source, since } as Source : from.source.kind === "web" ? { ...from.source, url: webAddress(name, from.source.url) } : from.source };
    }) ?? { id, text: "", source: from.source };
    const lasting = (name: string, id: string, from: Omit<Line, "id">) => {
      // What a team did shows habits, not beliefs.
      if (from.source.kind === "guessed") throw new Error(`${name} is a guess from past work. Leave it out unless the project says it, and the page shows it as not written yet.`);
      return line(name, id, from);
    };
    const first = { date: today(), reason: "First draft" };
    const vision: Vision = {
      ...first,
      values: draft.values.map((v, i) => lasting(`Core value ${i + 1}`, `v${i + 1}`, v)),
      mission: line("Mission", "m", draft.mission),
      goal: draft.goal && lasting("Big goal", "g", draft.goal),
    };
    const plan: Plan = {
      version: 1, ...first,
      challenge: draft.challenge && line("Main challenge", "h", draft.challenge),
      choices: draft.choices.map((c, i) => line(`Choice ${i + 1}`, `c${i + 1}`, c)),
      wontDo: draft.wontDo.map((w, i) => {
        // What a project asks of its contributors is not what the business turns down.
        if (w.source.kind === "written" && HOUSE_RULES.test(w.source.file)) throw new Error(`Won't do ${i + 1}: ${w.source.file} is written for contributors, so it doesn't say what the business turns down. Leave it out.`);
        return line(`Won't do ${i + 1}`, `w${i + 1}`, w);
      }),
      number: draft.number && line("Main number", "n", draft.number),
    };
    all.done();
    this.save({ company: draft.company.trim(), confirmed: false, vision: [vision], strategy: [plan] });
    return this.current()!;
  }

  /** The project's own documents, without the ones written for contributors. The ones nearest the top come first. */
  documents(): string[] {
    const files: string[] = [];
    const look = (folder: string, depth: number) => {
      for (const f of readdirSync(join(this.root, folder), { withFileTypes: true })) {
        if (f.name.startsWith(".") || /^(node_modules|vendor|dist|build|target|coverage)$/.test(f.name)) continue;
        if (f.isDirectory() && depth < 4) look(join(folder, f.name), depth + 1);
        else if (f.isFile() && (/\.(md|mdx|txt)$/i.test(f.name) || RELEASE_NOTES.test(f.name)) && !HOUSE_RULES.test(f.name)) files.push(join(folder, f.name));
      }
    };
    look(".", 0);
    const depth = (f: string) => f.split(sep).length;
    return files.sort((a, b) => depth(a) - depth(b) || (a < b ? -1 : 1));
  }

  /** For an agent that can't open files itself. "commits" is the list of the period, anything else one of the documents. A long one comes in parts, and "name#2" is the second. */
  readOut(asked: string, most = 30_000): string {
    const [, name, number] = /^(.*?)(?:#(\d+))?$/s.exec(asked)!;
    let text;
    if (name === "commits") {
      const { commits } = this.period();
      const lines: string[] = [];
      // A command line has a limited length.
      for (let i = 0; i < commits.length; i += 500) lines.push(this.git("log", "--no-walk=unsorted", "--date=short", "--format=%h %ad %s", ...commits.slice(i, i + 500)).trim());
      text = lines.join("\n") || "No commits in this period.";
    } else {
      const file = this.documents().find((f) => f === name);
      if (!file) throw new Error(`${name} is not one of the project's documents.`);
      text = readFileSync(join(this.root, file), "utf8");
    }
    const [part, parts] = [Number(number ?? 1), Math.max(1, Math.ceil(text.length / most))];
    if (part < 1 || part > parts) throw new Error(`${name} has ${parts === 1 ? "one part" : `${parts} parts`}.`);
    return text.slice((part - 1) * most, part * most) + (part < parts ? `\n[Part ${part} of ${parts}. Ask for "${name}#${part + 1}" to read on.]` : "");
  }

  /** Headings that sound like a "won't do" list which no line of the draft quotes. Agents often stop reading early. */
  unread(): string[] {
    const quoted = (this.current()?.wontDo ?? []).flatMap((w) => (w.source.kind === "written" ? [w.source] : []));
    return this.documents().slice(0, 300).flatMap((file) => {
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
    if (source.kind === "written") this.verifyQuote(name, source.file, source.quote, "or mark the line as guessed. Leave out a core value or big goal that nothing says.");
  }

  private verifyQuote(name: string, file: string, quote: string, otherwise: string) {
    const path = resolve(this.root, file);
    const inside = existsSync(path) && realpathSync(path).startsWith(this.root + sep);
    if (!inside) throw new Error(`${name}: ${file} is missing or outside the project.`);
    if (statSync(path).size > 2_000_000 || !flat(quote) || !flat(readFileSync(path, "utf8")).includes(flat(quote))) {
      throw new Error(`${name}: the quoted words are not in ${file}. Quote the file exactly, ${otherwise}`);
    }
  }

  /** Puts back the vision and strategy as they were before the owner's last change on the page. */
  undo() {
    const before = this.saved("strategy.undo.json");
    if (!before) return;
    this.save(before);
    // An answer that is taken out of the strategy again waits for the founder once more.
    const back = (a: Asked) => a.draft?.state === "used" && a.draft.before === hash(before);
    const asked = this.interview();
    if (asked.some(back)) this.write("interview.json", asked.map((a) => (back(a) ? { ...a, draft: { choice: a.draft!.choice, wont: a.draft!.wont, state: "open" } } : a)));
  }

  confirm() {
    const all = this.saved();
    if (!all) throw new Error("There is no strategy yet.");
    this.save({ ...all, confirmed: true, confirmedOn: today() }, all);
  }

  /**
   * `fromToday` starts a new version. Without it the line was simply wrong and is corrected.
   * Once confirmed, what lasts is stricter: adding or removing a line is always dated, and a change needs a reason.
   */
  editLine(id: string, text: string, how: { fromToday: boolean; reason?: string; today?: string }, source: Source = { kind: "you" }) {
    const before = this.saved();
    if (!before) throw new Error("There is no strategy yet.");
    const all = structuredClone(before);
    const clean = text.trim().slice(0, 400);
    const reason = how.reason?.trim();
    // A clock set back must not put a change before the one it follows.
    const date = [how.today ?? today(), (/^[vmg]/.test(id) ? all.vision : all.strategy).at(-1)!.date].sort()[1];
    const old = linesOf(this.current()!).find((l) => l.id === id);
    if (!clean && !old) throw new Error("Write something first.");
    if (/^[vmg]/.test(id)) {
      const added = clean && !old;
      if (all.confirmed && (how.fromToday || added || !clean)) {
        if (old?.text === clean) throw new Error("Nothing changed.");
        if (!added && !reason) throw new Error("This is meant to last. Say in a few words why it changes.");
        all.vision.push({ ...structuredClone(all.vision.at(-1)!), date, reason: reason || `${TERMS[id === "g" ? "goal" : "values"].name} written down` });
      }
    } else if (all.confirmed && how.fromToday) {
      if (old?.text === clean) throw new Error("Nothing changed.");
      const plan = all.strategy.at(-1)!;
      all.strategy.push({ ...structuredClone(plan), version: plan.version + 1, date, reason: reason || "No reason given" });
    }
    const vision = all.vision.at(-1)!;
    const plan = all.strategy.at(-1)!;
    const list = id.startsWith("w") ? plan.wontDo : id.startsWith("v") ? vision.values : id.startsWith("c") ? plan.choices : null;
    if (list && id.endsWith("+")) {
      if (list === vision.values && list.length >= 5) throw new Error("A company has at most five core values. Remove one first.");
      if (list === plan.choices && list.length >= 5) throw new Error("A strategy has at most five choices. Change one of them instead.");
      const next = Math.max(0, ...list.map((l) => Number(l.id.slice(1)))) + 1;
      if (clean) list.push({ id: `${id[0]}${next}`, text: clean, source });
    } else if (list && !clean) {
      const found = list.findIndex((l) => l.id === id);
      if (found >= 0) list.splice(found, 1);
    } else if ((id === "h" && !plan.challenge) || (id === "n" && !plan.number)) {
      plan[id === "h" ? "challenge" : "number"] = { id, text: clean, source };
    } else if (id === "g" && (!clean || !vision.goal)) {
      vision.goal = clean ? { id, text: clean, source } : null;
    } else {
      const line = linesOf(together(all, vision, plan)).find((l) => l.id === id);
      if (!line || !clean) throw new Error("That line cannot be changed to nothing.");
      if (line.text !== clean) Object.assign(line, { text: clean, source });
    }
    this.save(all, before);
  }

  /** The owner says a direction was meant all along, so it also joins the older versions that the work is judged by. */
  addChoice(text: string, versions: number[]) {
    const before = this.saved()!;
    const latest = before.strategy.at(-1)!.version;
    this.editLine("c+", text, { fromToday: true, reason: `“${text}” added to your choices` }, { kind: "suggested", was: "" });
    const all = this.saved()!;
    const added = all.strategy.at(-1)!.choices.at(-1)!;
    for (const s of all.strategy.slice(0, -1)) {
      if (!(versions.includes(s.version) || s.version === latest) || s.choices.length >= 5) continue;
      s.choices.push({ ...added, id: `c${Math.max(0, ...s.choices.map((c) => Number(c.id.slice(1)))) + 1}` });
    }
    this.save(all, before);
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
  /** The founder says yes to what their answer means for the strategy. Both lines are one step, so one Undo takes them back. */
  adopt(id: string, use: boolean) {
    const asked = this.interview().find((a) => a.id === id && a.draft?.state === "open");
    const before = this.saved();
    if (!asked?.draft || !before) throw new Error("This has changed. Reload the page.");
    if (use) {
      const { choice, wont } = asked.draft;
      const source: Source = { kind: "answered", quote: asked.answer! };
      const there = this.current()!.choices.find((c) => sameLine(c.text, choice));
      const dated = { fromToday: true, reason: `You were asked: ${asked.question} You said: ${asked.answer}` };
      if (!there) this.editLine("c+", choice, dated, source);
      if (wont && !this.current()!.wontDo.some((w) => sameLine(w.text, wont))) this.editLine("w+", wont, there ? dated : { fromToday: false }, source);
      // They said this comes first, so it does.
      const all = this.saved()!;
      const { choices } = all.strategy.at(-1)!;
      const [first] = choices.splice(there ? choices.findIndex((c) => c.id === there.id) : -1, 1);
      // A guess they have now said themselves is no guess any more.
      if (first.source.kind === "guessed") first.source = source;
      choices.unshift(first);
      this.save(all, before);
    }
    this.write("interview.json", this.interview().map((a) => (a === asked || a.id === id ? { ...a, draft: { ...a.draft!, state: use ? "used" : "dropped", ...(use && { before: hash(before) }) } } : a)));
  }

  /** One place up. The first choice is the one that matters most. */
  moveChoice(id: string) {
    const before = this.saved();
    const all = structuredClone(before);
    const choices = all?.strategy.at(-1)!.choices ?? [];
    const at = choices.findIndex((c) => c.id === id);
    if (!all || at < 1) throw new Error("This choice can't move up.");
    [choices[at - 1], choices[at]] = [choices[at], choices[at - 1]];
    this.save(all, before!);
  }

  /** Every question of the interview the founder dealt with, oldest first. */
  interview(): Asked[] { return this.read<Asked[]>("interview.json", []); }

  answerAsk(asked: Asked, own: boolean, replaces: string[] = []) {
    const before = this.context();
    if (!before) throw new Error("There is nothing to answer yet.");
    this.write("interview.undo.json", { interview: this.interview(), contexts: this.contexts() });
    if (asked.answer !== null) {
      const next = structuredClone(before);
      next.date = [next.date, asked.date].sort()[1];
      let area = next.areas.find((a) => a.about === asked.about);
      if (!area) next.areas.push((area = { about: asked.about, facts: [] }));
      const n = Math.max(0, ...area.facts.map((f) => Number(f.id.slice(1)))) + 1;
      area.facts.push({ id: `f${n}`, text: asked.answer, how: { kind: "stated", date: asked.date, quote: "", ...(own && { own: true as const }), asked: asked.question } });
      delete area.question;
      this.keepContext(next);
      rmSync(join(this.dir, "context.undo.json"), { force: true });
    }
    // A question that was left open and is answered now is one entry, not two.
    this.write("interview.json", [...this.interview().filter((a) => a.id !== asked.id).map((a) => (replaces.includes(a.id) ? { ...a, draft: { ...a.draft!, state: "dropped" } } : a)), asked]);
  }
  undoAsk() {
    const before = this.read<{ interview: Asked[]; contexts: Context[] } | null>("interview.undo.json", null);
    if (!before) throw new Error("There is nothing to undo.");
    this.write("interview.json", before.interview);
    this.write("context.json", before.contexts);
    rmSync(join(this.dir, "interview.undo.json"));
  }

  keepLine(id: string, keep: boolean) {
    const strategy = this.current();
    const line = strategy && linesOf(strategy).find((l) => l.id === id);
    if (!line) throw new Error("That line is no longer there.");
    const rest = this.kept().filter((k) => k !== keptKey(line));
    this.write("kept.json", keep ? [...rest, keptKey(line)] : rest);
  }

  /** Every dated picture of the business, oldest first. */
  contexts(): Context[] { return this.read<Context[]>("context.json", []); }
  context(): Context | null { return this.contexts().at(-1) ?? null; }

  /** One picture a day. An earlier day's is never written again. */
  private keepContext(next: Context) {
    const all = this.contexts();
    this.write("context.json", [...(all.at(-1)?.date === next.date ? all.slice(0, -1) : all), next]);
  }

  saveContext(input: NewContext, on = today()): Context {
    const before = this.context();
    // A clock set back must not put a newer picture before an older one.
    const date = before && before.date > on ? before.date : on;
    const next = merge(before, clean(input, date, (name, file, quote) => { for (const piece of quote.split(/…|\.{3}/).filter((p, _, all) => p.trim() || all.every((other) => !other.trim()))) this.verifyQuote(name, file, piece, "or save it as inferred."); }));
    this.keepContext(next);
    // Undo belongs to the picture the founder was looking at.
    rmSync(join(this.dir, "context.undo.json"), { force: true });
    rmSync(join(this.dir, "interview.undo.json"), { force: true });
    return next;
  }

  /** The founder corrects a finding, removes it with an empty text, or fills in something unknown (id null). */
  editFact(about: AreaId, id: string | null, text: string, on = today()) {
    const before = this.contexts();
    const next = structuredClone(before.at(-1));
    if (!next || !AREA_IDS.includes(about)) throw new Error("There is nothing to change here.");
    next.date = [next.date, on].sort()[1];
    let area = next.areas.find((a) => a.about === about);
    if (!area) next.areas.push((area = { about, facts: [] }));
    const clean = text.trim().slice(0, 300);
    const at = id === null ? area.facts.length : area.facts.findIndex((f) => f.id === id);
    if (at < 0) throw new Error("This has changed. Reload the page.");
    if (id === null && !clean) throw new Error("Write something first.");
    const was = area.facts[at];
    if (was?.text === clean) return;
    if (was) next.corrected.push({ about, text: was.text });
    // Their own words are never held back, even if they removed the same ones before.
    next.corrected = next.corrected.filter((c) => c.about !== about || c.text !== clean);
    const n = Math.max(0, ...area.facts.map((f) => Number(f.id.slice(1)))) + 1;
    area.facts.splice(at, 1, ...(clean ? [{ id: `f${n}`, text: clean, how: { kind: "stated" as const, date: on, quote: "", own: true as const } }] : []));
    // They have settled it.
    delete area.conflict;
    if (area.facts.length) delete area.question;
    if (about === "buyer" && !area.facts.length) next.payer = "unknown";
    this.write("context.undo.json", before);
    rmSync(join(this.dir, "interview.undo.json"), { force: true });
    this.keepContext(next);
  }

  undoFact() {
    const before = this.read<Context[] | null>("context.undo.json", null);
    if (!before) throw new Error("There is nothing to undo.");
    this.write("context.json", before);
    rmSync(join(this.dir, "context.undo.json"));
  }

  /** The day a quoted sentence first came into its file. */
  private since(file: string, quote: string) {
    try {
      return this.git("log", "--reverse", "--format=%cs", `-S${quote}`, "--", file).split("\n")[0] || undefined;
    } catch {
      return undefined;
    }
  }

  private git(...args: string[]) {
    return execFileSync("git", ["-C", this.root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 10_000_000 });
  }

  /** The time the next review covers. */
  period(on = today()): Period {
    const { all } = this.reviews();
    // Checking again on the same day belongs to the same review, and so does a correction made later.
    const began = (run: string) => all.find((r) => r.run === run)!.date;
    const last = all.findLast((r) => began(r.run) < on);
    return periodOf(this.root, (...args) => this.git(...args), on, last ? { to: last.scope?.to ?? began(last.run), scope: last.scope } : null);
  }

  /** Saves the work to judge, once it covers every release of the period. */
  startReview(changes: NewChange[], leftOut: Scope["leftOut"] = [], on = today(), rest = "") {
    const { scope, releases } = cover(this.period(on), changes, leftOut, (...args) => this.git(...args), rest);
    // Sources of an earlier review say nothing about this one.
    const context = this.context();
    const tools = (context && context.date > scope.from || scope.first ? context?.sources ?? [] : []).filter((s) => isBusiness(s.type));
    const names = (read: boolean) => tools.filter((s) => s.read === read).map((s) => sourceName(s.type, s.where));
    const outside = { changes: changes.filter((c) => c.evidence && !c.commits.length).length, read: names(true), unread: names(false) };
    this.saveChanges(changes, { ...scope, outside }, releases);
  }

  /** The judge reads what Git recorded, not only the agent's summary of it. */
  saveChanges(changes: NewChange[], scope: Scope | null = null, releases: (string | null | undefined)[] = []) {
    const saved = changes.map((change, i): Change => {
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
      const seen = change.evidence && sourceName(change.evidence.type, change.evidence.where);
      const outside = seen && !commits.length ? seen : undefined;
      const where = seen && (outside ? `Work outside the code, seen in ${seen}.` : `Also seen in ${seen}.`);
      const facts = [where, part, change.note?.trim().slice(0, 600), ...commits.map((c) => c.text)].filter(Boolean).join("\n\n").slice(0, 4000);
      const date = commits.map((c) => c.date).sort().at(-1) ?? change.date ?? today();
      const title = change.title.trim().slice(0, 160);
      // Everything that tells two changes apart is in the id, so one never receives the other's answers.
      return { id: hash([change.commits, title, date, facts]), title, date, facts, ...(releases[i] !== undefined && { release: releases[i] }), ...(outside && { outside }) };
    });
    const unique = [...new Map(saved.map((c) => [c.id, c])).values()];
    this.write("changes.json", unique.sort((a, b) => b.date.localeCompare(a.date)));
    this.write("check.json", { started: new Date().toISOString(), scope });
  }

  /** The check the changes belong to. Empty if they were saved before reviews were kept. */
  run(): string { return this.read("check.json", { started: "" }).started; }

  scope(): Scope | null { return this.read<{ scope?: Scope | null }>("check.json", {}).scope ?? null; }
  spent(): Spent | null { return this.read<{ spent?: Spent }>("check.json", {}).spent ?? null; }
  addSpent(more: Spent) {
    const now = this.read<{ started?: string; spent?: Spent }>("check.json", {});
    const { runs, seconds, tokens, by } = now.spent ?? { runs: 0, seconds: 0, tokens: 0 } as Spent;
    const who = [...new Set([...(by?.split(" and ") ?? []), ...(more.by ? [more.by] : [])])].join(" and ");
    this.write("check.json", { started: "", ...now, spent: { runs: runs + more.runs, seconds: seconds + more.seconds, tokens: tokens + more.tokens, ...(who && { by: who }) } });
  }

  /** Every review that was kept, oldest first. A file that can't be read is counted and left alone. */
  reviews(): { all: (Review & { id: string })[]; unreadable: number } {
    const folder = join(this.dir, "reviews");
    const files = existsSync(folder) ? readdirSync(folder).filter((name) => REVIEW.test(name)) : [];
    const order = (name: string) => { const [, day, n] = REVIEW.exec(name)!; return [day, Number(n ?? 1)] as const; };
    files.sort((a, b) => order(a)[0].localeCompare(order(b)[0]) || order(a)[1] - order(b)[1]);
    const all = files.flatMap((name) => {
      try {
        const review = this.read<Review>(join("reviews", name), null!);
        return READABLE.safeParse(review).success ? [{ ...review, id: name.slice(0, -5) }] : [];
      } catch {
        return [];
      }
    });
    return { all, unreadable: files.length - all.length };
  }

  /**
   * Keeps a finished review. On its own day a review still follows the owner's corrections.
   * After that its file is never written again: a different outcome of the same work becomes a new, dated review.
   */
  keepReview(found: Pick<Review, "strategy" | "findings" | "questions" | "context" | "scope" | "spent" | "choice" | "bets" | "advice" | "interview">, on?: string) {
    const run = this.run();
    const last = this.reviews().all.findLast((r) => r.run === run);
    const days = found.findings.map((f) => f.date).sort();
    // A review from before reviews were kept gets the day its answers were saved.
    const answered = join(this.dir, "answers.json");
    const now = on ?? (run || last || !existsSync(answered) ? today() : statSync(answered).mtime.toLocaleDateString("sv-SE"));
    // A clock set back must not file a newer outcome before an older one.
    const date = last && last.date > now ? last.date : now;
    const review: Review = { format: 1, date, run, period: { from: days[0], to: days.at(-1)! }, ...found, questions: [...new Set([...(last?.questions ?? []), ...found.questions])] };
    // What is learned about the business on a later day belongs to the next review, not to this work.
    const said = ({ strategy, findings, questions, context, choice, bets, advice, interview }: typeof found) => JSON.stringify([strategy, findings, questions, choice ?? null, bets ?? [], advice ?? null, interview ?? [], last?.date === date ? context : null]);
    // Until there is a new recommendation, a missing one is no different outcome.
    if (last && said({ ...last, advice: review.advice ? last.advice : null }) === said(review)) return;
    mkdirSync(join(this.dir, "reviews"), { recursive: true });
    let id = last?.date === date ? last.id : date;
    for (let n = 2; id !== last?.id && existsSync(join(this.dir, "reviews", `${id}.json`)); n++) id = `${date}-${n}`;
    this.write(join("reviews", `${id}.json`), review);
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
