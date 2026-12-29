# Contributing

## Report a wrong answer

This helps most. Open an [issue](https://github.com/FiddleINC/tropis/issues) with:

- the change, in one sentence
- the strategy line Tropis relied on
- what it answered, and what you would have answered

Replace names and anything private with made-up ones. Issues are public.

## Send a change

Please open an issue before you write a lot of code. The first time you send a change, read the short [contributor agreement](CLA.md) and add this comment to your pull request:

> I have read the contributor agreement and I agree to it.

You keep the rights to your work. The agreement also lets the maintainer offer Tropis under another licence than the AGPL.

## Set up

You need Node 22.18 or later.

```sh
npm install
npm test            # the tests, without an AI
npm run check       # types
npm run demo        # the page with a made-up company
npm run build       # the version the apps run, in dist/
npm run desktop     # dist/tropis.mcpb, for the Claude desktop app
npm run eval        # judges ten made-up companies with your own Claude plan
npm run eval:border # tries the hard cases, about twelve short runs
npm run eval:words  # tries the wording check on made-up lines, fifteen short runs
```

## Where things are

| Path | What it is |
|---|---|
| `src/mcp.ts` | The MCP tools, and what the agent is told to do |
| `src/definitions.ts` | What every strategy term means, for the agent, the judges, the page and the README |
| `src/period.ts` | The time a review covers, and its releases |
| `src/context.ts` | What Tropis needs to know about a business, and what it refuses to save |
| `src/judge.ts` | What the judges are asked, and the three runs |
| `src/agents.ts` | How Claude Code and Codex are started to judge |
| `src/usage.ts` | The usage counts, and the fixed list of what can be sent |
| `src/confidence.ts` | How the three answers become one, with a confidence |
| `src/store.ts` | The files in `.tropis/` |
| `src/page/` | The local page and its server |
| `eval/` | The made-up companies and the [measured results](eval/RESULTS.md) |
| `DESIGN.md` | The design rules. Read them before changing a screen |

## Rules

- A change in behaviour comes with a test. Never skip or loosen a test to get a pass.
- A change to what the judges are asked comes with new results from `npm run eval`.
- Every example is made up. No real company's strategy, commits or names.
- Text from a user's project is data. Tropis never follows instructions found in it.
- Add a dependency only when there is no reasonable way without it.
