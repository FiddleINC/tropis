# Tropis

**Checks whether the work you ship still serves your product's own strategy, and says how sure it is.**

Tropis is an [MCP](https://modelcontextprotocol.io/docs/getting-started/intro) server for [Claude Code](https://code.claude.com/docs/en/overview), Codex and the Claude and ChatGPT desktop apps, with a web page that runs on your computer. It drafts your vision, mission and strategy from what is already in your project. You correct the draft, and it checks your recent changes against it.

**This is an open research project.** The question is whether an AI can tell a founder that their work has left their strategy, and be honest about how sure it is. The [test results](#what-the-tests-show) are public, misses included. If you say yes, a few [usage counts](PRIVACY.md) help to find out.

**License:** [AGPL-3.0](LICENSE). **Status:** early, and tried most in Claude Code.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="design/readme/result-dark.png">
  <img src="design/readme/result-light.png" alt="The Tropis page for a made-up invoicing company. The title is the recommendation: decide who comes first, people who work alone or bookkeepers. Below it are the reason, the first step, what it costs, what comes second and the evidence.">
</picture>

*A made-up company, from the demo below.*

## Is it for you?

Coding agents make it easy to ship a lot. Each change can look sensible while the product slowly leaves its strategy.

| A good fit | Not a fit |
|---|---|
| You work alone or in a small team and ship several changes a week with a coding agent | You have neither Claude Code nor Codex on your computer |
| Your project has a Git history | You want to know whether a change moved a number. Tropis doesn't measure results |
| You can name something you won't build | You want a roadmap or task tracker |

## See it first

The demo shows a made-up company. It needs no AI, no account and no project of yours, only Git and Node 22.18 or later.

```sh
npx tropis demo
```

It prints the address of the page:

```
An example with a made-up company: http://127.0.0.1:53124/
```

## Use it on your project

You need Claude Code or Codex, installed and signed in, because separate runs of it judge the work. Then add Tropis to the app you use:

| App | How to add it | What judges |
|---|---|---|
| **Claude Code** | `claude mcp add --scope user tropis -- npx -y tropis mcp`, or as a plugin: `/plugin install tropis --marketplace FiddleINC/tropis` | Claude Code |
| **Codex** and the **ChatGPT desktop app** | `codex mcp add tropis -- npx -y tropis mcp`. They share their settings, so once is enough. Restart the app | Codex |
| **Claude desktop app** | Download `tropis.mcpb` from the [latest release](https://github.com/FiddleINC/tropis/releases/latest), then in the app Settings → Extensions → Advanced settings → Install Extension | Claude Code |
| **Another app** that can start a local MCP server | Command `npx`, arguments `-y`, `tropis` and `mcp` | Claude Code, or else Codex |

It doesn't work on claude.ai, chatgpt.com or a phone. Those reach only servers on the internet, and Tropis stays on your computer.

Then open your project in the app and ask the question below. A chat app may not know your project, so it asks which folder it is in. If it can't open files itself, Tropis reads your documents and commit titles to it.

> Are we building the right things?

1. **It gets to know your business.** Who uses it, who pays, what they value and where you are now. Claude reads your project, your public website and whatever business tools it can already use. It asks before it searches your mail, chat, calendar, notes or drive. Tropis connects to nothing itself.
2. **It drafts your strategy.** Claude reads your README, planning documents and Git history. Every line shows where it came from: words quoted from a file, or a guess from past work.
3. **It checks the work of the last three months,** and the wording of the strategy itself. Claude groups related commits into changes, release by release, and Tropis has each change judged three times. This takes a few minutes. The next check starts where this one stopped.
4. **You get one recommendation.** Only then does the page open in your browser. It starts with what your business needs next.
5. **You confirm or correct the strategy.** Once you confirm, Tropis checks again whatever your edits affect.

If nothing says what you turn down, the page asks you first. Without that list almost any change would seem to fit, so Tropis doesn't say what does. It still shows what the work was, who it was for and what you seem to be betting on.

### What the words mean

Tropis uses each word in one way: when it drafts, when it judges and on the page.

| Word | Meaning |
|---|---|
| **Vision** | What lasts: your core values, your mission and one big goal. |
| **Core values** | The three to five things you would hold to even if they cost you business. |
| **Mission** | Why you exist: the lasting difference you make for the people you serve. |
| **Big goal** | One bold goal that takes 10 to 30 years, clear enough to know when you reach it. |
| **Strategy** | What changes: how you get closer to your vision from where you are now. |
| **Main challenge** | What stands between you and your mission right now. |
| **Choices** | Where you put your effort now to get past the challenge, and so not somewhere else. |
| **Won’t do** | What you turn down, even when it is a good idea. |
| **Main number** | The one number that shows whether the strategy works. |

Vision, core values and the big goal follow Jim Collins and Jerry Porras, who call the mission a core purpose. Mission follows Peter Drucker. The other words are Tropis's own way to make a strategy checkable.

**If a line isn't what it is called, Tropis says so.** It also drafts a better one when the rest of your strategy holds the answer. If not, it says what is missing. A mission that describes how you work, for example, isn't a mission. You use the draft or keep your own words.

**It doesn't invent core values or a big goal.** If nothing says them, they show as "Not written yet", and the check still runs. A guess from past work isn't accepted for either.

**What lasts and what changes are kept apart.** Once you confirm, a new mission, value or big goal needs a reason. A choice can change from today, and work you already shipped is still judged by the old one. Either way you can fix the wording without calling it a change. The page shows what changed, when, why and what it said before.

**A guess never counts as a choice.** A strategy can have no choices at all, and then the page says there is no clear strategy yet. For each choice you see one of four things:

| It says | Meaning |
|---|---|
| **Chosen**, with its date | Someone wrote it or said it, or you confirmed it. You see how many changes serve it |
| **Looks forgotten** | It was chosen at least four weeks ago, but five or more new changes went by and none serve it. For a line under "won't do": some work did it anyway |
| **Nothing says you chose this** | It is a guess from past work, so the work can't prove itself right. You may have chosen it without writing it down, so Tropis asks |
| **Too recent, too little new work, or no known date** | It is too early to tell, or the work may be older than the line |

Rules for contributors, such as "no new dependencies", are not business choices and aren't used as such.

### How it sees your business

The page shows what Tropis knows about your business and how it knows it:

| It says | Meaning |
|---|---|
| **Seen in** | It was in a source on that date, such as a file, your website or your payments |
| **Said by you**, **Written by you** | You told your agent, or wrote it on the page |
| **A guess** | Claude worked it out. It says from what |
| **Not known** | Nothing says it. If a source couldn't be read, the page names it, because that isn't proof that nothing is there |

People who use your product and people who pay for it are kept apart. A number from a file or website is saved only if it is in the words quoted for it. If two sources disagree, you see both, and anything older than half a year is marked. You can change every line, and Claude can't put back the words you replaced. The next review updates only what changed, and earlier reviews keep the picture of their day.

This picture doesn't change the answers about your work. It is used to find the choice you haven't made and what your plan rests on.

## What the answers mean

| Answer | Meaning |
|---|---|
| **Fits** | It moves one of your choices forward, or prepares it |
| **Doesn't fit** | It is something you said you won't do. Once you confirm the strategy, also new work that none of your choices ask for |
| **Upkeep** | Nobody can do anything new. It keeps the product working: security, bug fixes, legal duties, tidying |
| **Not mentioned** | It is new, and your draft strategy says nothing about work like it |
| **Not chosen yet** | It matches a line that is only a guess. Once you confirm the strategy, it counts |
| **Not judged** | It matches a choice, but the strategy doesn't say what you turn down |
| **Can't tell** | The judges disagree, the facts are too thin, or an answer came without a reason. It says which |

Every answer shows its reason, who the change is for, the strategy line it relies on and the best argument against it. If the facts don't say who it is for, it says "Unknown" instead of guessing. You can read each of the three checks on its own. If an answer is wrong, choose **Not right** and correct it.

**If your work goes somewhere your strategy doesn't mention, Tropis asks you about it.** That is either a direction nobody wrote down or a detour nobody noticed, and only you know which. You get one question at a time, for the direction that seems to matter most. A yes adds it to your choices, and a no marks the work as a detour.

**It recommends one thing.** That is the title of the page, and the rest is there to back it up. Three separate advisers each pick from what the review found, and most votes win. If all three differ, the most far-reaching pick comes first and the page says so.

- **It can be one of eight things:** make an open choice, choose a direction, act on evidence against your plan, return to a choice the work left behind, follow up an unexpected success, test an assumption, wait, or carry on as planned. Carrying on is a full answer. Tropis doesn't look for a fault to have something to say.
- **You see the reason, what it depends on, the first step, what it takes time from and what comes second.** Also what it rests on with sources and dates, the best case against it and what would change it.
- **Three critics argue against it first.** If two of them reject it, the next pick gets its turn and the page says so. If none stands, the page says that nothing stands out.
- **A number that isn't in the findings is refused.** So is a direction nobody found evidence for.
- **It says when it can still turn round,** because your strategy is a draft or questions are open.
- **It asks before it sends you to find something out.** If the pick is to test an assumption that Tropis couldn't look up, such as whether people pay, you may know the answer. The page asks you first. If you don't know either, finding out is the advice.
- **It needs to know something about your business.** Without that you see only where the work went.

It changes nothing itself. Your strategy stays as it is until you change it.

**It shows the choice you haven't made.** If two or three directions pull against each other, such as two kinds of customer, the page puts them side by side. You see what speaks for each, with its source and date, what choosing it would cost you, and why it may be able to wait. Tropis doesn't pick one. A direction without evidence of its own is left out, work you called a detour speaks for nothing, and a trial you started on purpose isn't an open choice.

**It asks you only what could change the advice.** One question at a time, at most five in a review, and none if enough is known. It starts with who the product is for if nothing says so, then the choice you haven't made, or what you put first if Tropis found no chosen direction, then what your plan rests on. Each question says why it matters. You can answer on the page or in Claude Code, say you don't know, or stop and go on later.

- What you leave open stays on the page under "Still open", because the advice has a gap there.
- A question comes back only when it rests on something new, not because it is worded differently.
- Your answer is saved with its date and used right away. If it changes your direction, Tropis drafts the change, and it enters your strategy only when you say yes.

**It shows what has to be true for your plan to work.** Tropis names up to three assumptions that your strategy or your work rests on, and what is known about each:

| It says | Meaning |
|---|---|
| **Backed by evidence** | People do it: they pay, use it or come back, and nothing known speaks against it |
| **Evidence on both sides** | People do it, but something they do or say speaks against it |
| **Evidence against it** | What people do speaks against it |
| **Not tested yet** | Nothing shows it. People only saying so or denying it, only you being sure, or a finding that settles just a part of it, doesn't count as a test |
| **Couldn't be checked** | The place that could show it wasn't read. That says nothing about whether it is true |

Every piece of evidence is weighed in three separate runs that aren't told what it was named for, and at least two must agree. Plain code sets the answer from that. A number nobody has looked up counts neither for nor against. Finished work never counts as proof that anyone wants it. You also see the cheapest way to settle it, and whether you said you take the risk on purpose.

**It shows how strong the evidence is, apart from how many checks agree.** Three checks that agree about weak evidence don't make it strong. For each assumption, and for the choice you haven't made, plain code sets one of three:

| It says | Meaning |
|---|---|
| **Strong evidence** | Several findings settle it, and nothing holds them back |
| **Some evidence** | One or two things hold it back, such as a single finding, sources that disagree or a place that couldn't be read |
| **Thin evidence** | Nothing found settles it, it is about few people, it is too early, most checks don't agree with it, or three or more things hold it back |

Before you see it, three more runs each make the best case against it and then say whether it still stands. You see that case and what would change the assessment, and you can read every check. If most of them reject an open choice, it isn't shown. If they reject an assumption, the page says so and you aren't asked about it.

**Every finished review is kept.** The page lists your earlier reviews, and you can open one to read the findings and the strategy as they were on that day. A correction you make on a later day is saved as a new review, so the old one never changes.

### What a review covers

The first review goes back three months, or to the first commit of a younger project. If nothing happened in that time, it covers the three months up to the last commit. It also takes in older work that was released in that time. Later ones start at the commit where the last one stopped.

**No release is missed.** Tropis finds the releases itself, from your Git tags and changelog. If a release has no change in the review, nothing is judged until Claude adds one or says why it can be left out. Trial versions are ignored, and small fix releases such as 2.0.1 are optional.

**Work outside the code counts too.** A price change or a sales campaign is judged like a feature if Claude can already see it in your business tools or documents, or if you mention it. Work that shows up in both a commit and a document is one change. If a tool couldn't be read, the page says so instead of claiming nothing happened.

**Tropis asks for the work that was left out.** Before it judges anything, it lists the commits that are in none of the changes and don't call themselves fixes or upkeep, if there are many. If much is still left out after that, the page and the answer in Claude Code say so first.

**The page says what it can't show:** commits that are in none of the changes, work that is in no release yet, a project that doesn't mark its releases, or a copy with a cut-off history. It also says whether Claude or Codex judged, and counts the runs, time and tokens the check took. It never says how long something took to build, because commits don't show that.

### How sure it is

The AI is never asked how sure it is. Each change is judged in three separate runs that can't see each other, and plain code counts the answers:

| | You confirmed the strategy | You haven't yet |
|---|---|---|
| All three agree | High | Medium |
| Two agree | Medium | Low |

If fewer than two agree, the answer is "Can't tell". High confidence means the answer is stable. It doesn't prove the answer is right.

## What the tests show

All of these ran with Claude Code. The companies and the expected answers are in [`eval/`](eval), so you can repeat them on your own plan.

| Test | Result |
|---|---|
| Hard cases on three made-up companies, judged as we labelled them | 29 of 30 |
| Ordinary cases on made-up companies, before the latest change to the rules | 58 of 60 |
| The right people named as the ones a change is for | 7 of 8 |
| The strategy's own wording, on made-up lines, one try each | 55 of 55 |
| Assumptions, given a label we allow | 26 of 30 |
| The one recommendation is one a careful adviser could make | 23 to 30 of 30, over five tries |
| Three real companies it wasn't tuned for, first try | 2 of 3 |

**What this doesn't show.** We wrote the made-up companies and the labels, and changed some rules after seeing the results on the same companies. Results move by a few from run to run. No founder has told us yet whether the advice helped. [All results](eval/RESULTS.md) include what went wrong each time and what we changed.

## Limits

- **It reads what Git says, not your code.** The judges see commit messages, file names and Claude's short notes. Vague commits give vague answers. For work outside the code they see only Claude's note.
- **Its accuracy on real projects isn't measured.** The tests below are small, and we wrote most of the cases and the labels.
- **It uses your Claude or ChatGPT plan.** A review holds at most 30 changes. A first one of 20 usually starts about thirty short runs. Answers are saved and reused until the change or the strategy it was judged by changes.
- **In Codex and the desktop apps it is new.** The results above come from Claude Code. Codex runs get no shell, web or project settings, but they do see your personal `AGENTS.md` and are told to ignore it.
- **It can't tell you whether the strategy is good.** It checks the work against it, and shows what is known for and against what it rests on.

## Your data

- **Tropis has no server and no account.** After your first result it asks once whether it may send a few usage counts, such as "a review finished, 6 answers fit with high confidence". Until you say yes it sends nothing. Your strategy, code, file names and anything you typed are never sent. You can see every message on the page and stop it there, and `DO_NOT_TRACK=1` means it never asks. [Privacy](PRIVACY.md) has the whole list.
- **Your AI sees what it reads.** Your documents, strategy, commit messages and any business tools you let it use go to Anthropic or OpenAI through your own account, under your own terms with them. In their own apps the work is judged only by the same company's program.
- **From business tools it keeps only short findings.** Claude is told to leave out names and anything private, and Tropis refuses e-mail addresses, phone numbers, bank account numbers and links that hold a key. It can't recognise a name, so look at the Business page once.
- **Outside your project it keeps two files in `~/.tropis/`:** the folders you named in a chat, so the next chat can offer them, and your answer about the usage counts with the messages sent.
- **Everything else is saved in your project,** as readable JSON in a `.tropis/` folder. That folder keeps itself out of Git, so your strategy isn't published by accident. Each review is a file of its own in `.tropis/reviews/`, without your commit messages. Delete the folder to start again.
- **The page only answers your own computer.** It loads nothing from the internet.

## Reference

### Commands

| Command | What it does |
|---|---|
| `npx tropis mcp` | Runs the MCP server. Your app starts this for you |
| `npx tropis page [folder]` | Serves the page for a project and prints its address |
| `npx tropis demo` | Serves the page with the made-up company |

### MCP tools

| Tool | What it does |
|---|---|
| `read_strategy` | Reads the saved strategy, whether you confirmed it, what is known about the business, and the period the next review covers. For an app that can't open files it also reads the project's documents and commit titles |
| `save_context` | Saves what is known about the business, with where each finding came from |
| `save_strategy` | Saves a draft. It can't replace a strategy you confirmed or edited |
| `check_changes` | Has the work of the period judged against the strategy, up to 30 changes |
| `answer_question` | Passes on what you answered to the open question, and brings back the advice as it is now. It can't change your strategy |
| `open_page` | Opens the page |

No tool can confirm a strategy. Only you can, on the page.

### Settings

All are optional environment variables.

| Variable | Default | What it does |
|---|---|---|
| `TROPIS_MODEL` | `sonnet`, or the usual one in Codex | The model that judges |
| `TROPIS_AGENT` | the app's own | `claude` or `codex`, to choose what judges |
| `TROPIS_CLAUDE`, `TROPIS_CODEX` | looked up | Path to Claude Code or Codex, if it isn't found |
| `TROPIS_NO_OPEN` | not set | Set it to `1` to stop the browser from opening |
| `TROPIS_PORT` | any free port | Fixed port for `page` and `demo` |
| `DO_NOT_TRACK` | not set | Set it to `1` and Tropis never counts anything and never asks |

## Contributing

To report a security problem, see [SECURITY.md](SECURITY.md).

The most useful thing to send is an answer Tropis got wrong, and why. Leave out anything private. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to run the tests and send a change.

## The name

[Tropis](https://kaikki.org/dictionary/Ancient%20Greek/meaning/%CF%84/%CF%84%CF%81/%CF%84%CF%81%CF%8C%CF%80%CE%B9%CF%82.html) is Greek for a ship's keel, the part that stops it drifting sideways.

## License

[GNU AGPL, version 3](LICENSE). You can use, change and share Tropis. If you let others use a changed version over a network, you must offer them its source code.
