import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import * as z from "zod/v4";
import { hash, type Store } from "./store.ts";
import type { View } from "./view.ts";
import { VERSION } from "./version.ts";

/**
 * Where the counts go. The key only lets someone add counts, not read them, so it may be public.
 * Without one nobody is asked and nothing is sent.
 */
export const RECEIVER = { url: "https://eu.i.posthog.com/i/v0/e/", key: "" };

const verdict = z.enum(["fits", "doesnt_fit", "upkeep", "cant_tell"]);
const sure = z.enum(["high", "medium", "low", "none"]);
const ERRORS = { not_found: /not found/i, signed_out: /sign|log ?in|authenticat|unauthori[sz]ed|401/i, limit: /limit|quota|429/i, no_answer: /no answer/i } as const;
const every = { version: z.string().regex(/^\d+\.\d+\.\d+$/), app: z.enum(["claude-code", "claude", "codex", "chatgpt", "other"]) };

/** Everything that can ever be sent. Words are from a fixed list and the rest are small numbers, so nothing a person wrote fits in. */
export const MESSAGE = z.discriminatedUnion("event", [
  z.strictObject({
    event: z.literal("review_finished"), ...every,
    /** Which review this is on this computer, and in this project. */
    review: z.int().min(1).max(10_000), inProject: z.int().min(1).max(10_000),
    confirmed: z.boolean(), judge: z.enum(["claude", "codex", "other"]),
    /** How many answers of each kind and confidence, such as "fits_high": 6. */
    answers: z.partialRecord(z.templateLiteral([verdict, "_", sure]), z.int().min(0).max(1000)),
  }),
  z.strictObject({ event: z.literal("strategy_confirmed"), ...every }),
  z.strictObject({ event: z.literal("answer_marked"), ...every, said: verdict, confidence: sure, mark: z.enum(["right", ...verdict.options]) }),
  z.strictObject({ event: z.literal("error"), ...every, kind: z.enum([...Object.keys(ERRORS) as (keyof typeof ERRORS)[], "other"]) }),
]);
export type Message = z.infer<typeof MESSAGE>;
type Without<T> = T extends unknown ? Omit<T, "version" | "app"> : never;

interface Saved {
  answer: "yes" | "no" | null;
  /** Random, made at the yes and gone at the no. */
  id?: string;
  /** Reviews that were counted, as fingerprints: which project, and which review in it. */
  counted: { project: string; run: string }[];
  sent: { at: string; message: Message }[];
}

const appOf = (name = ""): Message["app"] => /claude-code/i.test(name) ? "claude-code" : /chatgpt|openai/i.test(name) ? "chatgpt" : /codex/i.test(name) ? "codex" : /claude/i.test(name) ? "claude" : "other";

/** Whether the person has switched counting off for all their tools. */
const refused = () => !!process.env.DO_NOT_TRACK && !/^(0|false)$/i.test(process.env.DO_NOT_TRACK);

/** The counts for the makers of Tropis. Nothing leaves the computer before a yes. */
export class Usage {
  private readonly app: () => string | undefined;
  private readonly file: string;
  private readonly to: { url: string; key: string };

  constructor(app: () => string | undefined = () => undefined, file = join(homedir(), ".tropis", "usage.json"), to = RECEIVER) {
    this.app = app;
    this.file = file;
    this.to = to;
  }

  private read(): Saved {
    try { return { answer: null, counted: [], sent: [], ...JSON.parse(readFileSync(this.file, "utf8")) }; } catch { return { answer: null, counted: [], sent: [] }; }
  }
  /** False if it can't be kept, and then nothing is sent either. */
  private write(saved: Saved): boolean {
    try {
      mkdirSync(join(this.file, ".."), { recursive: true });
      writeFileSync(`${this.file}.tmp`, JSON.stringify(saved, null, 2) + "\n");
      renameSync(`${this.file}.tmp`, this.file);
      return true;
    } catch { return false; }
  }

  /** What the page shows. "off" also covers a Tropis that has nowhere to send to. */
  state(): { asks: boolean; on: boolean; sent: Saved["sent"] } {
    const { answer, sent } = this.read();
    const can = !!this.to.key && !refused();
    return { asks: can && answer === null, on: can && answer === "yes", sent };
  }

  /** A yes counts the review they are looking at. A no deletes the number and the list. */
  answer(yes: boolean, store: Store, now: View) {
    if (yes && !this.state().on) {
      if (!this.write({ ...this.read(), answer: "yes", id: randomUUID(), sent: [] })) throw new Error("This could not be saved, so nothing will be sent.");
      this.review(store, now);
      if (now.strategy?.confirmed) this.send({ event: "strategy_confirmed" });
    } else if (!yes) {
      if (!this.write({ answer: "no", counted: [], sent: [] })) throw new Error("This could not be saved. Set DO_NOT_TRACK=1 to stop it.");
    }
  }

  /** Counts a finished review once, however often it is checked again after a correction. */
  review(store: Store, now: View) {
    if (!this.state().on || !now.changes.length || now.waiting) return;
    const saved = this.read();
    const one = { project: hash([saved.id, store.root]), run: hash([saved.id, store.run()]) };
    if (saved.counted.some((c) => c.project === one.project && c.run === one.run)) return;
    saved.counted.push(one);
    if (!this.write(saved)) return;
    const answers: Record<string, number> = {};
    for (const c of now.changes) {
      const kind = `${c.toolVerdict}_${c.confidence}`;
      answers[kind] = (answers[kind] ?? 0) + 1;
    }
    const by = now.spent?.by?.toLowerCase();
    this.send({
      event: "review_finished", review: saved.counted.length, inProject: saved.counted.filter((c) => c.project === one.project).length,
      confirmed: now.strategy!.confirmed, judge: by === "claude" || by === "codex" ? by : "other", answers,
    });
  }

  /** Only the kind of error. Its text could hold anything. */
  error(message: string) {
    const kind = (Object.keys(ERRORS) as (keyof typeof ERRORS)[]).find((k) => ERRORS[k].test(message));
    this.send({ event: "error", kind: kind ?? "other" });
  }

  /** Never waits and never fails: a review doesn't depend on it. */
  send(message: Without<Message>) {
    if (!this.state().on) return;
    const checked = MESSAGE.safeParse({ ...message, version: VERSION, app: appOf(this.app()) });
    const saved = this.read();
    if (!checked.success || !saved.id) return;
    // Shown to the person before it leaves, so the list can't miss one.
    if (!this.write({ ...saved, sent: [...saved.sent, { at: new Date().toISOString(), message: checked.data }].slice(-200) })) return;
    const { event, ...rest } = checked.data;
    void fetch(this.to.url, {
      method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(5000), redirect: "error",
      body: JSON.stringify({ api_key: this.to.key, event, distinct_id: saved.id, properties: { ...rest, $process_person_profile: false, $geoip_disable: true } }),
    }).then((res) => res.body?.cancel(), () => {});
  }
}
