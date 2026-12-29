import type { AreaId, Context, Fact, FactSource, NewContext } from "./types.ts";

/** What Tropis needs to know about a business before it can advise. The main challenge is a line of the strategy, so it isn't repeated here. */
export const AREAS: Record<AreaId, { name: string; ask: string }> = {
  customer: { name: "Who uses it", ask: "The people the product is for, and who actually uses it" },
  buyer: { name: "Who pays", ask: "Who pays for it, if anyone does" },
  nonCustomer: { name: "Who it’s not for", ask: "Who could use it but doesn't, or is turned away" },
  value: { name: "What they value", ask: "What the people it is for care about, in their own terms, not the features they get" },
  stage: { name: "Where the business is now", ask: "What is true today, such as no users yet, a few who pay, growing or shrinking. Describe it, don't pick a label" },
  traction: { name: "Signs that customers want it", ask: "What people do, pay, come back for or leave over. Shipped work is not a sign" },
  goals: { name: "Goals and limits", ask: "Goals the company has set, and limits such as money, time, people or law" },
  alternatives: { name: "What it must do better", ask: "What people would use instead, doing nothing included, and what has to be better than that" },
  outside: { name: "What is changing outside", ask: "Changes in the market, the technology, the law or people's habits that matter to it" },
  tension: { name: "Where the work and the strategy disagree", ask: "Where the stated strategy and the actual work or evidence pull apart" },
  surprise: { name: "What nobody expected", ask: "Unexpected successes and failures, and uses nobody planned for" },
};
export const AREA_IDS = Object.keys(AREAS) as AreaId[];

export const SOURCES: Record<FactSource, string> = {
  file: "", website: "", git: "the Git history", crm: "your CRM", analytics: "your analytics", payments: "your payments", meetings: "your meeting notes", documents: "your documents", other: "",
};
/** A source in words, such as "your CRM, Deals list". */
export function sourceName(type: FactSource, where: string) {
  const place = type === "website" ? where.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "") : where;
  // Agents often repeat the kind of source as its place.
  if (SOURCES[type] && (place.toLowerCase() === type || SOURCES[type].toLowerCase().includes(place.toLowerCase()))) return SOURCES[type];
  return [SOURCES[type], place].filter(Boolean).join(", ") || type;
}

/** What a claim that something wasn't found rests on. */
export function whatWasRead(context: Pick<Context, "sources"> | null) {
  const read = [...new Set((context?.sources ?? []).filter((s) => s.read).map((s) => sourceName(s.type, s.where)))];
  return read.length ? `what it read: ${read.slice(0, 4).join("; ")}${read.length > 4 ? ` and ${read.length - 4} more` : ""}` : "what it read";
}

/** Where work outside the code shows up. */
export const isBusiness = (type: FactSource) => !["file", "website", "git"].includes(type);

/** Older than about half a year may no longer be true. */
export const isOld = (date: string, on: string) => Date.parse(on) - Date.parse(date) > 183 * 86_400_000;

const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i;
const PHONE = /(?:\+|\b0)\d[\d ().\/-]{6,}\d/g;
const AMERICAN = /(?:\(\d{3}\) ?|\b\d{3}[ .-])\d{3}[ .-]\d{4}\b/;
/** Dates and amounts have digits too, so only what is dialled counts. */
const hasContact = (text: string) => EMAIL.test(text) || AMERICAN.test(text) || (text.match(PHONE) ?? []).some((n) => !/\d{4}-\d{2}-\d{2}/.test(n) && n.replace(/\D/g, "").length >= 9);

/** Two letters and digits can be anything. A real bank account number passes its own check. */
const isAccount = (text: string) => {
  const code = text.replace(/ /g, "");
  let rest = 0;
  for (const c of code.slice(4) + code.slice(0, 4)) for (const d of String(parseInt(c, 36))) rest = (rest * 10 + Number(d)) % 97;
  return code.length >= 15 && rest === 1;
};
/** A word in capitals can follow the number, so every part up to a space is tried. */
const holdsAccount = (found: string) => found.split(" ").some((_, i, words) => isAccount(words.slice(0, i + 1).join(" ")));
const ACCOUNT = /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/g;
const KEY = /https?:\/\/[^\s/@]*:[^\s/@]*@|[?&#][\w-]*(?:key|token|secret|sig|signature|password|auth)=[^\s&]{6,}|\b(?:sk|pk|rk|ghp|gho|github_pat|xox[abp])[-_][\w-]{12,}/i;

/** All problems at once, so whoever saves can fix them in one go. */
export function collect() {
  const problems: string[] = [];
  return {
    try<T>(step: () => T): T | null { try { return step(); } catch (error) { problems.push((error as Error).message); return null; } },
    done() { if (problems.length) throw new Error(`Nothing was saved. ${problems.length > 1 ? `${problems.length} things to fix:\n- ` : ""}${problems.join("\n- ")}`); },
  };
}

/** A web address without what follows the path, because that can hold a key. */
export function webAddress(name: string, where: string): string {
  let url: URL | null = null;
  try { url = new URL(/^[\w-]+(\.[\w-]+)+([/:?#]|$)/.test(where.trim()) ? `https://${where.trim()}` : where); } catch { /* Said below. */ }
  if (!url || !/^https?:$/.test(url.protocol)) throw new Error(`${name}: ${where} is not a web address.`);
  return url.origin + url.pathname.replace(/^\/$/, "");
}

export function refuseContact(name: string, text: string) {
  if ((text.match(ACCOUNT) ?? []).some(holdsAccount)) throw new Error(`${name} holds a bank account number. Save only what was found.`);
  if (KEY.test(text)) throw new Error(`${name} holds a key or a link with one. Leave it out.`);
  if (hasContact(text)) throw new Error(`${name} holds contact details. Save only what was found, never names, addresses or numbers of people.`);
}

/** The numbers in a text with what they are worth, so 1,250 and 1250.00 are the same and 1.50 is not 150. Three digits after a separator are thousands. */
const numbers = (text: string) => [...text.matchAll(/(\d{1,3}(?:[.,’' \u00a0\u202f]\d{3})+(?!\d))(?:[.,](\d+))?|\d+(?:[.,]\d+)*/g)].map(([said, thousands, rest]) => {
  const plain = thousands ? `${thousands.replace(/\D/g, "")}.${rest ?? 0}` : said.replace(",", ".");
  return { said, worth: String(Number.isNaN(Number(plain)) ? said : Number(plain)) };
});
const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";
/** The day it was seen says itself where it comes from. */
const DATES = new RegExp(`\\b\\d{4}-\\d{2}-\\d{2}\\b|\\b\\d{1,2} (?:${MONTHS})(?: \\d{4})?\\b`, "g");
/** A quote that exists can still be about something else. A number in the finding has to be in the words quoted for it. */
function backed(name: string, text: string, quote: string, date: string) {
  const there = new Set(numbers(quote).map((n) => n.worth));
  const year = date.slice(0, 4);
  // Only where it can be nothing but a year: "in 2026." is one, "2026 euros" and "in 2026 cities" are amounts.
  const asYear = new RegExp(`\\b(?:(?:[Ii]n|[Ss]ince|until|during) |(?:${MONTHS}) )${year}(?=$|[.,;:)](?!\\d))`, "g");
  const missing = numbers(text.replace(DATES, "").replace(asYear, "")).filter((n) => !there.has(n.worth)).map((n) => n.said);
  if (missing.length) throw new Error(`${name}: ${missing.join(" and ")} ${missing.length > 1 ? "are" : "is"} not in the words you quoted. Go back to the page or file and quote the words with ${missing.length > 1 ? "those numbers" : "that number"}. You can join short pieces of it with “…”, such as “Small € 18 … Large € 29”. If you can’t find it there, leave the number out and quote words that say the rest.`);
}

/** Checks and tidies what the agent found. `verify` makes sure words quoted from a file are in it. */
export function clean(input: NewContext, date: string, verify: (name: string, file: string, quote: string) => void): Omit<Context, "corrected"> {
  const tidy = (name: string, text: string, max = 300) => {
    const short = text.trim().slice(0, max);
    refuseContact(name, short);
    return short;
  };
  const place = (name: string, type: FactSource, where: string) => {
    if (type !== "website") return tidy(name, where, 200);
    return tidy(name, webAddress(name, where), 200);
  };
  const all = collect();
  const areas = input.areas.map(({ about, facts, conflict, question }) => {
    const { name } = AREAS[about];
    const found = facts.flatMap(({ text, how }, i) => all.try((): Fact => {
      const what = tidy(name, text);
      if (!what) throw new Error(`${name}: a finding is empty.`);
      const id = `f${i + 1}`;
      if (how.kind === "inferred") {
        const because = tidy(name, how.because), from = tidy(name, how.from, 200);
        if (!because || !from) throw new Error(`${name}: say why you think so and where you saw it.`);
        return { id, text: what, how: { kind: "inferred", because, from, date } };
      }
      if (how.date > date) throw new Error(`${name}: ${how.date} is in the future.`);
      const quote = how.quote ? tidy(name, how.quote) : "";
      if (how.kind === "stated") {
        if (!quote) throw new Error(`${name}: give the founder's own words, or save it as inferred.`);
        return { id, text: what, how: { kind: "stated", date: how.date, quote } };
      }
      const where = place(name, how.from, how.where);
      if (how.from === "file") verify(name, where, quote);
      if (how.from === "website" && !quote) throw new Error(`${name}: quote the words from ${where} that say this, not just any words from the page. If none do, save it as inferred.`);
      if (how.from === "file" || how.from === "website") backed(name, what, quote, how.date);
      // Words from private sources stay there. Only the finding is kept.
      const keep = how.from === "file" || how.from === "website";
      return { id, text: what, how: { kind: "observed", from: how.from, where, date: how.date, ...(keep && { quote }) } };
    }) ?? []);
    if (conflict && facts.length < 2) all.try(() => { throw new Error(`${name}: sources can only disagree about two findings or more. Save both.`); });
    return { about, facts: found, ...(conflict && { conflict: all.try(() => tidy(name, conflict)) ?? "" }), ...(question && { question: all.try(() => tidy(name, question)) ?? "" }) };
  });
  if (new Set(areas.map((a) => a.about)).size !== areas.length) throw new Error("Each subject can be sent once.");
  const sources = input.sources.flatMap((s) => all.try(() => ({ type: s.type, where: s.where ? place("Sources", s.type, s.where) : "", read: s.read, ...(s.note && { note: tidy("Sources", s.note, 200) }) })) ?? []);
  all.done();
  return { date, payer: input.payer, areas, sources };
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * A repeat review sends only what changed. The rest stays as it was, with its own dates.
 * The founder's own words stay until the founder changes them, and so does what a source said that can't be read now.
 */
export function merge(before: Context | null, now: Omit<Context, "corrected">): Context {
  const corrected = before?.corrected ?? [];
  const lost = (f: Fact) => f.how.kind === "observed" && now.sources.some((s) => !s.read && f.how.kind === "observed" && s.type === f.how.from && (!s.where || s.where === f.how.where));
  const areas = AREA_IDS.flatMap((about) => {
    const old = before?.areas.find((a) => a.about === about);
    const sent = now.areas.find((a) => a.about === about);
    if (!sent) return old ? [old] : [];
    const own = (old?.facts ?? []).filter((f) => f.how.kind === "stated" && (f.how.own || f.how.asked));
    const facts = sent.facts.filter((f) => !corrected.some((c) => c.about === about && same(c.text, f.text)) && !own.some((o) => same(o.text, f.text)));
    const stay = (old?.facts ?? []).filter((f) => own.includes(f) || (lost(f) && !facts.some((n) => same(n.text, f.text))));
    const all = [...facts, ...stay].map((f, i) => ({ ...f, id: `f${i + 1}` }));
    const { conflict, question } = sent;
    return [{ about, facts: all, ...(conflict && all.length > 1 && { conflict }), ...(question && !all.length && { question }) }];
  });
  const paid = areas.some((a) => a.about === "buyer" && a.facts.length);
  if (now.payer !== "unknown" && !paid && !now.areas.some((a) => a.about === "buyer" && a.facts.length)) throw new Error("Say who pays before saying whether they also use it, or leave that unknown.");
  return { date: now.date, payer: paid ? now.payer : "unknown", areas, sources: now.sources, corrected };
}
