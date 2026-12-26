/**
 * What every strategy term means. The agent that drafts, the judges, the page and the README all use these words.
 * Vision, values and the big goal follow Jim Collins and Jerry Porras, and mission follows Peter Drucker.
 * The rest is Tropis's own way to make a strategy checkable. No sentence here is a quote.
 */
export interface Term {
  name: string;
  /** Shown to people, so it stays one short sentence. */
  meaning: string;
  /** For the agent and the judges: how to tell whether a line is one. */
  test: string;
}

export const TERMS = {
  vision: {
    name: "Vision",
    meaning: "What lasts: your core values, your mission and one big goal.",
    test: "It is these three parts together, never a sentence of its own.",
  },
  values: {
    name: "Core values",
    meaning: "The three to five things you would hold to even if they cost you business.",
    test: "Each line is one belief about how to act that would still hold in another market. A feature, a way of working that may change, a business aim or something the company only hopes to become is not a core value.",
  },
  mission: {
    name: "Mission",
    meaning: "Why you exist: the lasting difference you make for the people you serve.",
    test: "It says why the work matters and to whom, and would still be true if the product were replaced. A product, feature, method, speed, target or deadline is a means, not a mission. To get from a means to a mission, ask why it matters until the answer is no longer about the product.",
  },
  goal: {
    name: "Big goal",
    meaning: "One bold goal that takes 10 to 30 years, clear enough to know when you reach it.",
    test: "It is a single outcome with a finish line, too big for the next few years. Something that can never be finished belongs in the mission, and something due within a few years belongs in the strategy.",
  },
  strategy: {
    name: "Strategy",
    meaning: "What changes: how you get closer to your vision from where you are now.",
    test: "It is the main challenge, the choices, what the company won't do and the main number together.",
  },
  challenge: {
    name: "Main challenge",
    meaning: "What stands between you and your mission right now.",
    test: "It names an obstacle that exists today. A task, a missing feature or a goal is not an obstacle.",
  },
  choice: {
    name: "Choices",
    meaning: "Where you put your effort now to get past the challenge, and so not somewhere else.",
    test: "Each line is a direction that some work serves and other sensible work does not. A single feature, a core value, or a wish nobody would argue with, such as being the best, is not a choice.",
  },
  wontDo: {
    name: "Won’t do",
    meaning: "What you turn down, even when it is a good idea.",
    test: "Each line is something a customer or colleague could sensibly ask for. Something nobody would want, such as poor quality, rules nothing out.",
  },
  number: {
    name: "Main number",
    meaning: "The one number that shows whether the strategy works.",
    test: "It can be counted again and again, and it moves when the choices help the people served. A target or a wish is not a number to count.",
  },
} satisfies Record<string, Term>;

export type TermId = keyof typeof TERMS;

/** The definitions as the agent and the judges read them. */
export const define = (...ids: TermId[]) => ids.map((id) => `- ${TERMS[id].name}: ${TERMS[id].meaning} ${TERMS[id].test}`).join("\n");
