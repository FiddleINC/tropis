import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Draft } from "../src/types.ts";
import type { Job, Runner, RawAnswer } from "../src/judge.ts";

export function project(files: Record<string, string> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), "tropis-test-"));
  for (const [name, text] of Object.entries({ "README.md": README, ...files })) writeFileSync(join(dir, name), text);
  return dir;
}

export function commit(dir: string, message: string, file: string): string {
  const git = (...args: string[]) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { encoding: "utf8" }).trim();
  git("init", "-q");
  writeFileSync(join(dir, file), message);
  git("add", file);
  git("commit", "-q", "-m", message);
  return git("rev-parse", "HEAD");
}

export const README = `# Ledgerly
People who work alone deserve to be paid without fear or chasing.
We never sell a customer's data.
We will not build design tools.
`;

const written = (quote: string) => ({ kind: "written" as const, file: "README.md", quote });
const guessed = { kind: "guessed" as const, note: "Most commits are about this." };
/** Chosen, so work can be checked against it. What a guess does is in chosen.test.ts. */
const answered = (quote: string) => ({ kind: "answered" as const, quote });

export const draft = (): Draft => ({
  company: "Ledgerly",
  values: [{ text: "We never sell a customer's data", source: written("We never sell a customer's data.") }],
  mission: { text: "So people who work alone get paid without fear or chasing.", source: written("paid without fear or chasing") },
  goal: null,
  challenge: { text: "New users give up before the first invoice.", source: guessed },
  choices: [
    { text: "Make the first invoice effortless", source: answered("Make the first invoice effortless") },
    { text: "Get invoices paid faster", source: answered("Get invoices paid faster") },
    { text: "Remove steps before adding features", source: answered("Remove steps before adding features") },
  ],
  wontDo: [{ text: "Design tools", source: written("We will not build design tools.") }],
  number: { text: "New users who send an invoice in their first week", source: guessed },
});

type Proof = (side: "for" | "against", finding: string, run: number) => "shows" | "hints" | "doubts" | "contradicts" | "silent";

/** A judge whose verdict depends on the run number, so tests can stage agreement and disagreement. */
export function fakeRunner(verdicts: (run: number, title: string) => Partial<RawAnswer> & { verdict: RawAnswer["verdict"] }, words: (run: number, text: string) => Partial<RawAnswer> & { verdict: RawAnswer["verdict"] } = () => ({ verdict: "meets" }), question: (job: Job) => Partial<RawAnswer> & { verdict: RawAnswer["verdict"] } = () => ({ verdict: "nothing" }), choice: (job: Job) => Partial<RawAnswer> & { verdict: RawAnswer["verdict"] } = () => ({ verdict: "none" }), bets: (job: Job) => Partial<RawAnswer> & { verdict: RawAnswer["verdict"] } = () => ({ verdict: "none" }), proof: Proof = (side) => (side === "for" ? "shows" : "contradicts"), critic: (job: Job, title: string) => Partial<RawAnswer> & { verdict: RawAnswer["verdict"] } = () => ({ verdict: "stands" }), adviser: (job: Job) => Partial<RawAnswer> & { verdict: RawAnswer["verdict"] } = () => ({ verdict: "none" }), goal: (job: Job) => Partial<RawAnswer> & { verdict: RawAnswer["verdict"] } = () => ({ verdict: "none" })): Runner & { jobs: Job[] } {
  const jobs: Job[] = [];
  let named: { job: Job; bets: NonNullable<RawAnswer["bets"]> } | null = null;
  const run = (async (job: Job) => {
    jobs.push(job);
    return job.items.map((item) => {
      if (job.task === "words") return { item: item.id, ...words(job.run, item.title) };
      if (job.task === "gap") return { item: item.id, ...question(job) };
      if (job.task === "goal") return { item: item.id, ...goal(job) };
      if (job.task === "choice") return { item: item.id, ...choice(job) };
      if (job.task === "bets") {
        const answer = bets(job);
        named = { job, bets: answer.bets ?? [] };
        return { item: item.id, ...answer };
      }
      if (job.task === "proof") {
        // The real one isn't told which side a finding was named for. This one looks it up.
        const at = named!.job.evidence!.find((e) => item.facts.startsWith(e.text))!.id;
        const side = named!.bets.some((b) => b.text === item.title && b.for?.some((f) => f.id === at)) ? "for" : "against";
        return { item: item.id, verdict: proof(side, item.facts, job.run), why: "It says no more than that." };
      }
      if (job.task === "advice") return { item: item.id, ...adviser(job) };
      if (job.task === "challenge") return { item: item.id, why: "It may be too early to say.", change: "Two months without a new customer.", weak: [], ...critic(job, item.title) };
      const answer = verdicts(job.run, item.title);
      const line = answer.verdict === "fits" ? job.lines.find((l) => l.id === "c1")! : answer.verdict === "serves" ? job.lines.find((l) => l.kind === "mission")! : answer.verdict === "doesnt_fit" ? job.lines.find((l) => l.kind === "wont")! : undefined;
      return { item: item.id, line: line?.id ?? null, quote: line?.text ?? "", why: "It does something for someone.", against: "It could be read the other way.", ...answer };
    });
  }) as Runner & { jobs: Job[] };
  run.jobs = jobs;
  return run;
}
