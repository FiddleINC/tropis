import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { refuseContact } from "./context.ts";
import type { NewChange, Release, Scope } from "./types.ts";

type Git = (...args: string[]) => string;

export interface Period {
  from: string;
  to: string;
  /** No review came before this one. */
  first: boolean;
  /** The newest commit, so the next review knows exactly where to go on. */
  head: string | null;
  history: Scope["history"];
  marks: boolean;
  releases: (Release & { small: boolean; commits: string[] })[];
  /** Every commit of the period, merges left out. */
  commits: string[];
  /** The same with merges, because a change can name one. */
  all: Set<string>;
  /** Commits from before the period that a release inside it brought out. Only a first review has them. */
  late: Set<string>;
}

/** The same day three months earlier, or the last day of that month if it has no such day. */
export function threeMonthsBefore(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 3, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 4, Math.min(d, last))).toISOString().slice(0, 10);
}

const TRIAL = /(alpha|beta|rc|next|canary|dev|nightly|preview|snapshot)[.\d-]*$/i;
/** A third number above zero is a fix by convention. A year in front means the number is a date. */
function isSmall(name: string) {
  const [, major, , patch] = /(\d+)\.(\d+)\.(\d+)$/.exec(name) ?? [];
  return !!patch && Number(patch) > 0 && Number(major) < 1900;
}
const plain = (name: string) => name.trim().replace(/^v(?=\d)/i, "").toLowerCase();
export const sameRelease = (a: string, b: string) => plain(a) === plain(b);

/** Dated headings of a changelog in the project's own folder. */
function changelog(root: string): Release[] {
  return readdirSync(root).filter((f) => /^(changelog|changes|history|releases?|release[-_]notes)(\.(md|mdx|txt))?$/i.test(f)).flatMap((file) => {
    let text = "";
    // A folder can have such a name too.
    try { text = readFileSync(join(root, file), "utf8"); } catch { return []; }
    return text.split("\n").flatMap((line) => {
      const date = /^#{1,3}\s.*?\b(\d{4}-\d{2}-\d{2})\b/.exec(line)?.[1];
      if (!date) return [];
      const rest = line.replace(/^#+\s*/, "").replace(date, "").replace(/\]\([^)]*\)/g, "]");
      const name = /v?\d+\.\d+(\.\d+)?[\w.-]*/i.exec(rest)?.[0] ?? rest.replace(/[[\]()*:,–—-]+/g, " ").trim();
      return name ? [{ name: name.slice(0, 60), date }] : [];
    });
  });
}

/**
 * The time a review covers. The first one goes back three months, or to the first commit.
 * A later one starts exactly where the last one stopped.
 */
export function periodOf(root: string, git: Git, to: string, last: { to: string; scope?: Scope | null } | null): Period {
  const run = (...args: string[]) => { try { return git(...args).trim(); } catch { return ""; } };
  const lines = (text: string) => text.split("\n").filter(Boolean);
  const head = existsSync(root) ? run("rev-parse", "--verify", "-q", "HEAD") || null : null;
  const history = !head ? "none" : run("rev-parse", "--is-shallow-repository") === "true" ? "cut" : "git";

  let from = last ? last.to : threeMonthsBefore(to);
  if (!last && head) {
    const start = lines(run("log", "--max-parents=0", "--format=%cs", head)).sort()[0];
    if (start > from) from = start;
  }

  const tags = lines(run("for-each-ref", "refs/tags", "--sort=creatordate", "--format=%(refname:short)%09%(creatordate:short)")).map((l) => { const [name, date] = l.split("\t"); return { name, date, tag: true }; });
  const named = [...tags, ...changelog(root).filter((r) => !tags.some((t) => sameRelease(t.name, r.name))).map((r) => ({ ...r, tag: false }))];
  const real = named.filter((r) => !TRIAL.test(r.name));
  const seen = last?.scope?.releases ?? [];
  const inPeriod = real.filter((r) => r.date >= from && r.date <= to && !seen.some((s) => sameRelease(s.name, r.name))).sort((a, b) => a.date.localeCompare(b.date));

  // The last commit of the last review marks the place, unless the history was rewritten since.
  const before = last?.scope?.head;
  let exact = false;
  if (before && head) try { git("merge-base", "--is-ancestor", before, head); exact = true; } catch { /* Go by date. */ }
  // Without a time Git would read the date as "that day, at this hour".
  const since = exact ? [`^${before}`] : [`--since=${from}T00:00:00`];
  const list = (what: string[], ...more: string[]) => (head ? lines(run("rev-list", ...more, ...what, ...since, "--")) : []);
  const ends = [head!, ...inPeriod.filter((r) => r.tag).map((r) => `refs/tags/${r.name}`)];
  const all = new Set(list(ends));
  // Work can be older than its release. In a first review nothing of it was looked at before, so it counts as well.
  const earlier = real.filter((r) => r.tag && r.date < from).map((r) => `^refs/tags/${r.name}`);
  const older = (tag: string) => (last ? [] : lines(run("rev-list", tag, ...earlier, "--")).filter((c) => !all.has(c)));
  const late = new Set<string>();
  const taken = new Set<string>();
  const releases = inPeriod.map(({ name, date, tag }) => {
    const old = tag ? older(`refs/tags/${name}`) : [];
    const commits = tag ? [...list([`refs/tags/${name}`]), ...old].filter((c) => !taken.has(c)) : [];
    for (const c of commits) taken.add(c);
    for (const c of old) late.add(c);
    // A release of work that was already reviewed needs no second look.
    return { name, date, commits, small: isSmall(name) || (tag && !commits.length) };
  });
  return { from, to, first: !last, head, history, marks: named.length > 0, releases, commits: list(ends, "--no-merges"), all, late };
}

/** Checks that the work belongs to the period and that no release is missing, then says what the review covers. */
export function cover(period: Period, changes: NewChange[], leftOut: Scope["leftOut"], git: Git): { scope: Scope; releases: (string | null | undefined)[] } {
  const full = (sha: string) => {
    if (!/^[0-9a-f]{4,40}$/i.test(sha)) throw new Error(`There is no commit ${sha}.`);
    try { return git("rev-parse", "--verify", "-q", `${sha}^{commit}`).trim(); } catch { throw new Error(`There is no commit ${sha}.`); }
  };
  const titles = changes.map((c) => c.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim());
  const twice = changes.find((_, i) => titles.indexOf(titles[i]) !== i);
  if (twice) throw new Error(`“${twice.title}” is there twice. If a commit and a business tool show the same work, make it one change with both.`);
  const grouped = new Set<string>();
  const releases = changes.map((change) => {
    const named = change.release && period.releases.find((r) => sameRelease(r.name, change.release!));
    if (change.release && !named) throw new Error(`${change.title}: there is no release ${change.release} between ${period.from} and ${period.to}.`);
    const commits = change.commits.map(full);
    if (!commits.length && !named && !change.evidence) throw new Error(`“${change.title}” has no commit. Say where you saw it under evidence.`);
    if (!commits.length && !change.date) throw new Error(`“${change.title}” needs the date it happened.`);
    if (change.evidence) for (const text of [change.title, change.note ?? "", change.evidence.where]) refuseContact(`“${change.title.slice(0, 40)}”`, text);
    const older = commits.length ? !commits.some((c) => period.all.has(c) || period.late.has(c)) : !!change.date && change.date < period.from;
    if (older) throw new Error(`“${change.title}” is from before ${period.from}, or was already reviewed. Leave it out. If it explains the business, use save_context.`);
    for (const c of commits) {
      grouped.add(c);
      // A merge stands for everything it brought in.
      for (const part of git("rev-list", "--parents", "-n", "1", c).trim().split(" ").length > 2 ? git("rev-list", `${c}^1..${c}`).trim().split("\n") : []) grouped.add(part);
    }
    return named || period.releases.findLast((r) => r.commits.some((c) => commits.includes(c)));
  });
  const reasons = leftOut.flatMap(({ release, why }) => {
    const known = period.releases.find((r) => sameRelease(r.name, release));
    return known && why.trim() ? [{ release: known.name, why: why.trim().slice(0, 200) }] : [];
  });
  const missing = period.releases.filter((r) => !r.small && !reasons.some((l) => l.release === r.name) && !releases.includes(r) && !r.commits.some((c) => grouped.has(c)));
  if (missing.length) {
    throw new Error(`Nothing was judged, because these releases have no change: ${missing.slice(0, 20).map((r) => `${r.name} (${r.date})`).join(", ")}. Read what each one brought and add its main change. If one holds nothing a customer would notice, list it under leftOut and say why.`);
  }
  const single = (c: string) => git("rev-list", "--parents", "-n", "1", c).trim().split(" ").length <= 2;
  const late = [...grouped].filter((c) => period.late.has(c) && single(c)).length;
  return {
    scope: {
      from: period.from, to: period.to, first: period.first, head: period.head, history: period.history, marks: period.marks,
      releases: period.releases.map(({ name, date }) => ({ name, date })), leftOut: reasons,
      commits: period.commits.length + late, ungrouped: period.commits.filter((c) => !grouped.has(c)).length,
    },
    releases: releases.map((r) => (r ? r.name : period.marks ? null : undefined)),
  };
}
