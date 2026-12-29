# Privacy

Tropis runs on your computer. It has no account, and its maker never sees your strategy, your code or your results.

## Your AI

Tropis has your own Claude Code or Codex judge the work. What they read goes to Anthropic or OpenAI through your account and under your terms with them, not through us.

## Usage counts, only if you say yes

Tropis is a research project. The counts show whether its answers hold up and whether people come back. After your first result the page asks once. Until you say yes, nothing is sent.

| When | What is sent |
|---|---|
| A review finishes | Which review this is on your computer and in this project (1, 2, 3), whether you confirmed the strategy, how many answers there are of each kind and confidence, and whether Claude or Codex judged |
| You confirm a strategy | Only that it happened |
| You mark an answer | What Tropis said, how sure it was, and what you chose instead |
| Something fails | One of five kinds: program not found, signed out, limit reached, no answer, other |

Each message also holds the version of Tropis, the app you use (Claude Code, Claude, Codex, ChatGPT or other) and a random number made when you said yes. The number lets us see that someone came back. It isn't linked to your name.

**Never sent:** your strategy, code, commit messages, project or file names, business numbers, error texts, or anything you typed. A [fixed list in the code](src/usage.ts) decides what can be sent, and [a test](test/usage.test.ts) checks it.

**See it.** "Show what is sent" on the page lists the messages, newest first, up to the last 200.

**Stop it.** "Stop it" on the page deletes the random number and the list from your computer. If you set `DO_NOT_TRACK=1`, Tropis never asks and never sends.

**Where it goes.** To [PostHog](https://posthog.com/privacy), on its servers in the EU. Like any server, it sees your internet address when a message arrives. We ask it not to store the address and not to look up your location.

**What we do with it.** We use it to improve Tropis and may publish totals, such as "people agreed with 7 of 10 answers". We never publish the messages of one person.

**Delete what was sent.** Before you stop it, copy the number called `id` from `~/.tropis/usage.json`. Send it with [Report a vulnerability](https://github.com/FiddleINC/tropis/security/advisories/new), which only the maintainer can read, and we delete everything stored under it. Without the number we can't tell which messages are yours.

The maintainer is the owner of the GitHub account [FiddleINC](https://github.com/FiddleINC).
