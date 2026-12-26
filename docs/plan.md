# Plan for the free version

Dec 25, 2026

**Updated on 26 December 2026.** [Issue 30](https://github.com/FiddleINC/tropis/issues/30) is the build order for the first release. Where this plan says something else, the issue wins.

The free version is a strategic review that a founder asks for after a major release, before the next big commitment. It understands the business as it is now, asks what only the founder knows, and gives one recommendation about what the business needs next, with the evidence and how sure it is. Checking the work against the strategy is one part of that. Measuring whether a change had an effect comes later.

It is one open source package that works inside a coding agent and shows its results on a web page on the user’s own computer. That form was agreed on 25 December 2026. The strategy draft, the fit check and the page are built.

## The idea

Teams with coding agents build faster than they can ask whether the work is right. The usual loop looks at a number, asks the agent to move it, and repeats. Each step can look sensible while the product slowly leaves its strategy. This tool puts the strategy inside the loop.

*Diagram: Strategy steers the work, and results can question the strategy (the loop, from strategy to verdict and back)*

Vision and mission · Why the company exists. · Rarely changes\
Strategy · What to do and what not to do. · Only the founder changes it\
Does the change fit? · Checked against the strategy, · with a confidence level\
Decide, then build · What to do next, · and what would show it worked\
Did it have an effect? · Keep, fix, remove · or too early to say\
If work that fits keeps failing, the strategy itself is in doubt.

Each change gets two separate answers, because work can fit the strategy and do nothing, or succeed and lead the company somewhere else.

|  | It worked | It had no effect | It made things worse |
| --- | --- | --- | --- |
| **Fits the strategy** | Keep, and do more | Fix. If a fix already failed, remove | Remove |
| **Doesn’t fit** | Ask the founder: a distraction, or a better strategy? | Remove | Remove |
| **Upkeep**, such as security, legal duties and bug fixes | Keep | Keep | Fix |

Before there is enough data, the verdict is “too early to say”, and the first answer still tells the team whether to build more of it.

**The rule on drift:** work never leaves the strategy without the founder knowing. The strategy itself may change, but only on purpose, with a reason and a date. A strategy that can never change would be a mistake: in one study, [startups that change course a moderate number of times earn more than those that never do](https://digitalcommons.njit.edu/fac_pubs/7889).

## The form it takes

| Form | What is good | What goes wrong | Decision |
| --- | --- | --- | --- |
| MCP server only | It uses the AI people already pay for, with no key to paste | People without a coding agent can’t try it, and a list of verdicts is hard to read in a terminal | Not enough alone |
| Hosted web app | Anyone can open it from a link | It needs accounts, stored customer data, an AI key and a monthly hosting bill | Keep for the paid version |
| Local web page only | It is private and easy to read | It can’t read the code or hand work to an agent | Not enough alone |
| **MCP server and local web page together** | The agent does the work and the page shows the result | There are two parts to maintain, so they must share one engine | **Build this** |

Coding agents already accept this shape. [Claude Code plugins](https://code.claude.com/docs/en/plugins-reference) and [Codex plugins](https://developers.openai.com/plugins/build/plugins.md) can both bundle instructions and an MCP server. A page can also appear inside a chat, but [the MCP project’s guide names only some apps that support it](https://modelcontextprotocol.io/extensions/apps/overview.md), and it doesn’t name Claude Code or Codex. That is why the page opens in a normal browser.

A public website shows the page with a made-up company, so anyone can see the result before installing. The first release needs a coding agent, because checking a strategy takes an AI and the website has none.

## Who it is for and how they use it

The first user is a solo builder or a team of two to five who ships several changes a week with a coding agent. They need a project with some history. They don’t need customers or analytics for the first result, which makes the tool easy to try from a public post.

### First review, no numbers needed

1. **Install.** They add the plugin with one command and ask their agent, “Are we building the right things?”
2. **Hear what it will take.** Tropis says what it will look at and how long that takes. The target is 10 to 15 minutes, the founder’s own time included. It isn’t a guarantee.
3. **Read what exists.** The agent reads the project, the website and any business sources it may already use. It drafts the vision, mission and strategy with a source for every line, and what is known about customers, buyers and the current challenge.
4. **Answer what only they know.** If a gap could change the advice, Tropis asks about it, one question at a time. If nothing important is missing, it asks nothing.
5. **Confirm the strategy.** Only the founder can do this.
6. **Read one recommendation.** It is about the business, not automatically a feature. It may be to carry on, choose a customer, test an assumption or wait. Below it are the evidence, the strongest case against, what would change it, and the other findings.
7. **Agree or argue.** If the founder disagrees, Tropis asks why and reconsiders. Their decision and reason are saved.
8. **Take the handover.** Tropis prepares a short brief for the next step. The founder approves it and gives it to their own agent. Tropis builds nothing.

After the next major release they ask again. Tropis compares the new situation with the last review, and raises a settled disagreement only when there is new evidence.

### Later, after the first release: when results come in

1. **Connect the numbers.** They point to a file of daily numbers or connect any tool their agent can already read, such as analytics, a CRM or payments.
2. **Read the verdicts.** The page opens with one verdict per change, the chart behind it and the reason. Each verdict also shows whether the change fits the strategy.
3. **Hand over the next job.** Tropis prepares a brief for each fix or removal. The founder approves it and gives it to their own agent.
4. **Come back.** When enough days have passed, the next question to the agent brings the new verdict and compares it with what the handover expected.

The first review gives a reason to install. The record of decisions, reasons and strategy changes gives a reason to stay.

## How it finds the vision, mission and strategy

The agent looks in the README, the website, planning documents and anything else it is allowed to read. If something that matters isn’t written down, it asks. The result is one page:

| Part | Question it answers | How it is used |
| --- | --- | --- |
| Vision | What lasts: core values, mission and one goal of 10 to 30 years | Shown at the top. Values and the big goal are not used to judge single changes, and may be missing |
| Mission | Why does this company exist, and for whom? Not how it works | Every choice in the strategy must serve it |
| Main challenge | What stands in the way now? | Explains why these choices were made |
| Strategy | Which choices, five at most, does it make? None is an honest answer | Each change is checked against these |
| Won’t do | What does it turn down, even if it is a good idea? | Rules work out |
| Main number | How will it know it is working? | Shows whether the strategy works |

- **Two checks, not one.** Changes are checked against the strategy, and each choice in the strategy is checked against the mission. That links a small release to the reason the company exists. A mission alone can’t judge a release, because almost anything fits a broad one.
- **Every line shows its source.** It is marked “written by you” with a link, or “guessed from past work”. Past work shows what a team did, not what it meant to do, so guesses count only after the founder confirms them.
- **No “won’t do” list, no fit answers.** Without it almost everything fits, so the tool says it can’t tell and asks for the list. From step 08 the founder still gets the missing choice and a useful review.
- **Versions.** A change to the strategy is saved with its date and reason. Old changes are judged by the strategy of their time.

## How it checks the fit, and how sure it is

The agent judges fit, and plain code sets the confidence level. The AI is never asked how sure it is, because [AI models used as judges claim far more certainty than they earn](https://arxiv.org/pdf/2508.06225v1).

Each change is judged three times in separate fresh runs, with the strategy lines in a different order. Every run must quote the line it relied on and give the best argument against its own answer. [Claude Code can start such separate runs](https://code.claude.com/docs/en/sub-agents.md). Where an agent can’t, confidence stops at medium.

| Confidence | When it is given |
| --- | --- |
| **High** | All three runs agree, and the founder confirmed the line they quote |
| **Medium** | All three agree on an unconfirmed line, or two of three agree on a confirmed one |
| **Low** | Two of three agree on an unconfirmed line |
| **Can’t tell** | The runs disagree, or the facts are too thin |
| **Not mentioned** | The strategy isn’t confirmed and no line covers the change. The founder gets one question about it |

Agreement shows that an answer is stable, not that it is right. So the tool also keeps score. The founder can overrule any answer in one tap, and after 30 answers the page says how often they agreed, for example “You agreed with 26 of 30”. That is a real percentage, not one the AI made up.

### Tests before release

- **Known answers.** Ten made-up companies with 20 changes each, labelled before the tool sees them. At least 90% of high-confidence answers must match. The labels are the maker’s own opinion, so this is a minimum.
- **The wrong strategy.** The tool gets one company’s work and another company’s strategy. If it still says most work fits, it is flattering people and can’t be released.
- **Tempting mistakes.** The set includes impressive work that is off strategy, dull work that fits, and commit messages that claim to be strategic.

## What goes in each release

The strategic review goes out first. It works on day one without any numbers. Measuring results follows.

| Part | First release | Second release | Later or never |
| --- | --- | --- | --- |
| Strategy | Draft with sources, confirm, versions, link to the mission | Asks to review a choice when work that fits it keeps failing |  |
| Fit | Each change checked, with confidence and the line quoted |  | Checks inside pull requests |
| Business | Customers, buyers, stage, challenge and evidence, with what is unknown | Founders without a product yet | Employees who don’t own the strategy |
| Assumptions | Which ones matter, and what customer evidence says | Results as evidence |  |
| Interview | Only about gaps that could change the advice |  |  |
| Next step | One recommendation, and a handover the founder approves and passes on | A lighter check of one idea before it is built | Planned abandonment, a report for a co-founder |
| History | Dated reviews, decisions and reasons, compared with the next review | Compared with what happened |  |
| Results |  | Keep, fix, remove, too early to say | Experiments and feature flags |
| What was done | About three months of releases from Git and release notes, and business work outside the code |  | GitHub releases, Linear, Jira |
| Numbers |  | Any tool the agent can read, or a CSV file | Built-in connections |
| Coding agents | Claude Code and Codex |  | Tested support for others |
| Usage counts for the maker | Asked once, off until the user says yes | Counts for results as well |  |

The tool delivers a finished answer, not a to-do list. It never builds, changes branches, removes features or sends messages. It prepares the handover, and the founder’s own agent does the work after the founder passes it on. The tool never writes to a source of numbers.

## Where the numbers come from

The tool needs only a date and a number, so it doesn’t matter which product the number comes from. Everything is turned into the same simple list before a verdict is made.

| Source | Example numbers | How soon a change usually shows (estimate) |
| --- | --- | --- |
| Product or web analytics, such as [Google Analytics](https://developers.google.com/analytics/devguides/MCP) or [PostHog](https://posthog.com/docs/model-context-protocol/faq.md) | Visits, sign-ups, people who come back | Days |
| Payments, such as [Stripe](https://docs.stripe.com/mcp) | New subscriptions, cancellations, revenue | Days to weeks |
| CRM, such as [HubSpot](https://developers.hubspot.com/mcp) | New leads, demos booked, deals won | Weeks to months |
| Support inbox | New tickets, complaints about one topic | Days |
| Own database or spreadsheet | Whatever the business counts | It depends |

The linked tools already have their own MCP connections. The user’s agent reads from them with the user’s own sign-in, adds up the totals and passes them on. Nobody has to wait for a built-in connection.

- **One change, several numbers.** The user names one main number, and up to two that must not get worse. A new sign-up page can bring more accounts and fewer paying customers, and only a mix of sources shows that.
- **Changes outside the code count too.** A new price, sales email or onboarding call can be typed in and judged like a release.
- **CRM numbers need more patience.** With about 10 deals a week, eight weeks before and after give only about an even chance of noticing a 30% change. The tool counts slow numbers per week, suggests an earlier step such as demos booked, and says how long to wait.
- **Old CRM records change.** Deals get moved and dates edited, so each reading is saved with its date and compared with the last one.
- **Copying is checked.** An AI can copy a number wrongly. The agent also passes the total for the whole period, the engine checks that the days add up to it, and the page shows the source and the question asked. This catches slips in copying, not a badly chosen question.
- **Reading only, and totals only.** Some connections can also write, and Stripe’s can even send money. The setup asks for read-only access where the tool offers it. Names, emails and single deals are never saved.

## How it works

The agent reads and judges, and plain code counts. For effects, code does all the arithmetic. For fit, the agent answers and code sets the confidence.

*Diagram: One engine serves both the agent and the page (parts and data of the free version)*

On the user's computer\
Coding agent, through MCP · Reads the sources, drafts the strategy, · passes on questions and answers\
Web page in the browser · Shows strategy, fit and results, · and takes corrections\
Engine · Plain code counts the answers, does the arithmetic and sets the confidence level\
Files in the project folder · Strategy, reviews, decisions and reasons, · readable without the tool\
Saved numbers · Totals per day or week, never people, · kept out of Git\
Any source of numbers · Analytics, CRM, payments or a CSV file, · read by the agent and never changed

- **Built with:** TypeScript and Node, published as one npm package. There is no database and no server to pay for.
- **Tools for the agent:** six at most in the first release, covering the strategy, the business context, the review, the interview and opening the page. Few tools keep the agent from choosing wrongly.
- **Bring your own AI:** the user’s own agent does the thinking, on the plan they already pay for. There is no box for an API key. Three runs per check use more of that plan, so changes are judged in batches and never judged twice under the same strategy.
- **Storage:** plain text files in the project folder, so people can read, edit, move or delete everything. Saved numbers stay out of Git automatically. If the repository is public, the tool warns before it saves a strategy there.
- **When it runs:** only when the user asks. The free version has no schedule and watches nothing.

## How it decides whether a change had an effect

The rule in the current demo page is not good enough to release. It compares the 14 days before a change with the 14 days after. In a simulation where numbers drift from week to week, it gave a confident verdict on 23% of changes that had done nothing.

The better rule compares each change with the product’s own history. It asks how often the numbers moved this much on days when nothing was judged. Only a movement larger than 95% of those counts.

| Made-up situation, about 100 visits a day | Demo rule | New rule, 90 days of history | New rule, 180 days of history |
| --- | --- | --- | --- |
| Steady numbers: wrong verdict on a change that did nothing | 0.4% | 9.9% | 6.9% |
| Drifting numbers: wrong verdict on a change that did nothing | 23.4% | 10.5% | 8.0% |
| Steady numbers: a real 20% gain is spotted | 60.7% | 91.6% | 91.1% |
| Drifting numbers: a real 20% gain is spotted | 45.6% | 30.4% | 23.5% |

These figures come from 3,000 made-up products per row, not from real ones. They show two limits to state openly. Some verdicts will be wrong, and on drifting numbers most real gains will be answered with “too early to say”. Here “wrong” means a keep or remove verdict on a change that did nothing. The aim before release is under 5% on both kinds of numbers, so the rule must become stricter than tested here, and it will spot fewer real gains.

| Effect | When it is given |
| --- | --- |
| **It worked** | The number moved the right way by more than its usual swings |
| **It made things worse** | The number moved the wrong way by more than its usual swings |
| **It had no effect** | There was enough data to notice the predicted gain, and it didn’t come |
| **Too early to say** | Fewer than 14 days after launch, fewer than 90 days of history, or numbers too small or jumpy. It says which one, and when to look again |

Together with the fit, this gives the verdict in the first table: keep, fix or remove.

- Changes shipped close together get one shared verdict, because daily totals can’t separate them.
- Every verdict says that something else may have caused the movement. [Trends and a changing mix of visitors can mislead a before-and-after comparison](https://towardsdatascience.com/a-better-way-to-analyze-feature-release-impact-72529f907ccd/).
- The user can overrule any verdict, and the record keeps both.

### Tests before the second release

- The simulation above becomes an automatic test, with weekends, trends, holidays, missing days and sudden spikes. A change that makes verdicts worse can’t be released.
- Twenty made-up Git histories check whether the agent groups changes and picks metrics sensibly, in both Claude Code and Codex.

## Privacy, licence and the paid line

**Privacy.** The tool has no account. The strategy, the work and the results never go to its maker. Usage counts are sent only if the user says yes, as the next section explains. From other tools it saves totals only, never names, emails or single visits. The user’s coding agent does see the commits and records it reads, including CRM contacts if a query returns them, under that agent’s own terms. The setup says so and asks for counts instead of records. The tool holds no passwords or keys, because the agent uses its own connections. Commit messages count as untrusted text, so instructions hidden in them are never followed. The local page accepts connections from the same computer only.

**Licence.** AGPL. Anyone can use and change it, but someone who runs a changed version as a service must share their changes. [Plausible moved from MIT to AGPL](https://ingest.plausible.io/blog/building-open-source) and still grew a paid cloud version. Outside contributors sign an agreement, as [Plausible also requires](https://ingest.plausible.io/blog/community-edition), so the paid version can use the same code.

**Claude’s rules.** A product may not offer Claude login or use people’s Claude subscriptions on its own servers. [Anthropic’s terms](https://code.claude.com/docs/en/legal-and-compliance.md) allow people to run Claude Code themselves, which is how the free version works. A hosted version must pay for AI through an API. Neither Claude nor Anthropic may appear in the product’s name.

| Free, forever | Paid, later |
| --- | --- |
| Finding the strategy, the fit check and its confidence | Runs every week by itself and emails what drifted |
| Reviews, history and handovers on your computer | One shared strategy and history for a team, on any device |
| One strategy per folder, as many folders as you like | Several products under one company strategy |
| Numbers from any tool your agent can read | Code and business tools connected once, without setup |

The free version must never give worse answers than the paid one. People pay for not having to run it.

## How the maker sees whether people use it

The tool asks each user once whether it may send a short list of usage counts. Until they say yes, it sends nothing. This keeps the promise that a strategy stays on the user’s computer, and still shows whether people come back.

| Question for the maker | What is counted |
| --- | --- |
| Do people get through the setup? | Setup finished, strategy confirmed, first check done |
| Do they come back? | Checks run, by week |
| Do they trust the answers? | How many answers of each kind and confidence level, and how many were overruled |
| Does the full loop get used? | Handovers approved, and second reviews |
| What breaks? | The kind of error, without its text |
| Where does it run? | Tool version, and which coding agent |

**Never sent:** strategy text, code, commit messages, project or file names, business numbers, or anything the user typed.

- **Asked at the right moment.** The question appears on the page after the first result, with yes and no equally easy. Steps before that are kept on the computer and sent only after a yes.
- **Easy to check and stop.** A “Show what is sent” view prints every message. One click stops it and deletes the ID, and the tool obeys the common DO\_NOT\_TRACK setting. [Grafana’s MCP server](https://grafana.com/docs/grafana/latest/ai-tools/mcp/anonymous-usage-statistics/) publishes a similar list and has a print mode, although it is on by default.
- **A random ID, honestly described.** Seeing who returns needs a random number per installation. That makes the data pseudonymous, not anonymous, and the privacy notice says so.
- **Where it goes.** PostHog’s EU hosting has [a million free events a month and needs no credit card](https://posthog.com/pricing). It gets only the list above, with location and IP address storage off. Its ready-made tracking for MCP tools stays off, because it could pick up what users typed.
- **The website is counted separately,** with visits and clicks on the install command only.

**Why it is off by default.** A tool that reads company strategies loses trust quickly if it reports in secret. When Go’s makers planned the same thing, [developers said they would agree if asked, but switch it off if it were already on](https://research.swtch.com/telemetry-opt-in). The price is a small sample: that article mentions rates of a few percent and hopes for 10%. So 200 installations may give only about 20 people to learn from, and the counts show patterns, not totals.

EU rules on reading information from someone’s device can apply to such an ID [even when it isn’t personal data](https://www.edpb.europa.eu/system/files/2024-10/edpb_guidelines_202302_technical_scope_art_53_eprivacydirective_v2_en_0.pdf). Asking first is the safe choice, and the privacy notice needs a legal check before release.

## Name and brand

The product gets a new name before the first public release, not after. [Claude Code tells plugin makers to treat a plugin’s name as permanent](https://code.claude.com/docs/en/plugins/publish.md), because a renamed plugin is a different plugin to everyone who installed it. Until then the code uses a neutral working name in one settings file.

A good name is easy to say and spell, hints at the result, works as a command, and avoids “harness”, “Claude” and “Anthropic”. [“Product Harness” already belongs to AutonomyAI’s product](https://autonomyai.io/tech/).

| Idea | What it suggests | npm and PyPI | .dev | .com |
| --- | --- | --- | --- | --- |
| **Tropis (chosen)** | The keel that stops drift | Free | Free | Taken |
| Ship on Purpose | Finished work that serves the mission | Free | Free | Free |
| Truewright | A maker who keeps things true | Free | Free | Taken |
| **Keepcourse** | Stay on course, and the verdict “keep” | Free | Free | Taken |
| Steadyhelm | A steady hand on direction | Free | Free | Taken |
| Northwise | A sense of direction | Free | Free | Not checked |
| Keepworthy | Is this change worth keeping? | Free | Free | Taken |

The name is **Tropis**, decided on 25 December 2026. It is [Greek for a ship’s keel](https://kaikki.org/dictionary/Ancient%20Greek/meaning/%CF%84/%CF%84%CF%81/%CF%84%CF%81%CF%8C%CF%80%CE%B9%CF%82.html), the part that stops it drifting sideways, and was also used for the core of a matter. Its weak points are that tropis.com and tropis.ai are taken, and that a small [open source project](https://github.com/JieWei-114/Tropis) has the same name. Trademarks still need checking before anyone uses it in public. The names were checked on 25 December 2026.

**Look and voice.** The brand should feel like a calm adviser who knows the plan and says when it doesn’t know. Fit, effect and confidence each have their own words and symbols, used the same way everywhere. “Can’t tell” and “too early to say” look as confident as the other answers. The line to use is “Your agents build fast. Are they still building your strategy?”

The logo, colours and website follow once the name is chosen.

## Build order and release

Each step ends with a check, and the next one waits for it. The code starts in a new private repository, apart from the private workspace, which holds other projects’ plans and never becomes public.

The first release follows the steps in [issue 30](https://github.com/FiddleINC/tropis/issues/30), each with its own gate. In short:

1. **Fit.** The rules for judging work, and a reason for every answer (steps 01 and 02).
2. **Ground.** Vision apart from strategy, dated records, the business context, releases and work outside the code (steps 03 to 07).
3. **Diagnosis.** Choices made, forgotten or never made, and untested assumptions (steps 08 to 10).
4. **Interview and advice.** Questions that matter, then one recommendation with its evidence (steps 11 to 13).
5. **Decision and return.** Disagreement, a handover that says what to expect, and comparison with the last review (steps 14 to 16).
6. **Whole and tested.** The full review end to end, in Claude Code and Codex, then hard cases against a general AI with the same evidence (steps 17 and 18). Usage counts come last.
7. **Ready.** The founder approves the release. Name, licence agreement, privacy notice, packaging and security contact are checked (step 19).

Tropis also runs on its own repository before anything is public. Measuring results is a later release. It waits until the effect rule passes under 5% wrong, and totals match the source’s own screen for one analytics tool, one payment tool and one CRM.

## Launch and feedback

The release itself is the test. Nobody is interviewed first, so the launch must produce answers that can change the plan, not only likes.

| Place | What to post | Rule to respect |
| --- | --- | --- |
| Show HN | The repository, with how the confidence level works | [It must be something people can try, without a sign-up where possible](https://news.ycombinator.com/showhn.html), and no asking friends for votes |
| Reddit, r/SideProject | A screen of the tool judging its own work, mistakes included | [Sharing a project is the point there](https://prowlo.com/blog/reddit-self-promotion-rules) |
| Reddit, r/SaaS | A story about drift, with the link and who made it | [Promotion is limited, and the maker must say who they are](https://prowlo.com/blog/reddit-self-promotion-rules) |
| LinkedIn and Indie Hackers | The question “Which of your last ten releases served your strategy?” with the tool’s own answer | None checked |
| Direct messages | Up to five a day, only to people who wrote about this problem in public | Written one by one, about what they wrote, never to a bought list |
| Plugin lists | [Anthropic’s directory](https://code.claude.com/docs/en/plugins/publish.md), OpenAI’s directory and the [MCP registry](https://modelcontextprotocol.io/registry/about.md) | Anthropic’s needs a paid Claude plan and a submission |

Posts go out over two weeks, one place at a time, so each can use what the last one taught. Reddit communities change their rules, so each one’s rules are read on the day.

**Post, ready for release day:**

> My coding agent ships faster than I can ask whether the work is right. So I built a free, open source tool that finds your vision, mission and strategy, checks your recent work against them and says how sure it is. It runs in Claude Code or Codex, on your own computer, with no account. I ran it on itself first, and it told me \[real result\]. Try it on your project and tell me one answer it got wrong.

**Direct message, ready for release day:**

> Hi \[name\], you wrote that \[their point\]. I made a free, open source tool that checks recent work against a team’s own strategy and says how sure it is. Would you try it on one project and tell me where it’s wrong? \[link\]

### What the feedback would change

Usage counts show what people do, and their words show why. The page has a “Share feedback” button that writes a short text without strategy or project names, shows it to the user, and opens a public discussion to post it in. It asks one question: “Was the work you regret off strategy, or on strategy without effect?”

| What people say | What it means | What to do |
| --- | --- | --- |
| They argue about single answers | They care, and the check matters | Improve the check with their examples |
| “It says everything fits” | It flatters, or their strategy is too broad | Stop posting and fix it first |
| “I know my strategy, I want to know what worked” | Results matter more than fit | Bring the second release forward and lead with it |
| “I don’t have a strategy” | Finding one may be the real product | Lead with drafting the strategy |
| “Our planning tool does this” | They belong to a rival’s market | Focus on solo builders in coding agents |
| Nothing | The message or the problem is wrong | Change the message once, then stop |

| 30 days after the first post (first guesses) | Carry on | Stop and rethink |
| --- | --- | --- |
| People sharing usage counts who finished a first check | 20 or more | Fewer than 5 |
| Of those, people who ran another check in a later week | 30% or more | Fewer than 10% |
| Strangers who describe a real run in words | 15 or more | Fewer than 5 |
| Requests for the paid weekly run, on the website | 20 or more | Fewer than 5 |

Coming back is the number that matters most. If fewer than 20 people share their counts, the percentages mean little and the written feedback decides. Downloads and stars don’t count, because robots and curiosity inflate both.

### Costs and upkeep

The free version needs a domain and little else, since the website is a static page and the usage counts should fit PostHog’s free allowance. The real cost is attention. Issues are answered once a week, no built-in connections are made at first, and requests for one are counted before it is built.

## Risks

| Risk | What it means | Answer |
| --- | --- | --- |
| Small teams may not have this problem | The [evidence for drift](https://claude.ai/artifact/6zjkyKpSqmufd5LJ2wsrSK) comes from larger companies. In a team of three, the strategy sits in the founder’s head | The launch tests it, and the feedback table says when to change direction |
| Others already check strategy | See the table below | Work inside the coding agent, for free, and earn the confidence level in the open |
| The AI flatters | It finds a reason why everything fits | The wrong-strategy test, the “won’t do” list and the argument against each answer |
| The strategy is wrong, and the tool enforces it | A team stays on course to the wrong place | Results can question the strategy, and founders can change it on purpose |
| A wrong answer kills good work | Trust is lost at once | Never remove anything automatically, and show the reason and the doubt |
| The free part is easy to copy | Someone can rebuild it quickly | Win on tested answers and the track record, not on secret code |
| Released code can’t be taken back | Anyone may keep and use a published version | Confirm the right to publish every part before the repository opens |
| The advice is confident and wrong | A founder may drop good work or keep bad work | Show the evidence, the case against and what is unknown. The founder decides, and nothing happens by itself |
| Few users share their counts | The maker can’t tell whether people come back | Ask after the first useful result, and rely on written feedback until 20 people share |

### Who already does part of this

This is based on each company’s own pages. None of the products was tried.

| Product | What it does | What it doesn’t mention |
| --- | --- | --- |
| [Iteright](https://www.iteright.com/) | Flags drift from priorities and checks bets against their promised results | A confidence level |
| [Skynet](https://www.skynet.io/blog/strategic-alighment-tool) | Flags drift from company goals, with a confidence level | Results after release |
| [airfocus](https://airfocus.com/product/objectives-okrs/) | Flags work that doesn’t match objectives, when asked | A confidence level |
| [PostHog](https://posthog.com/docs/self-driving) | Checks whether a shipped change moved its number | Strategy |
| [Brief](https://usebrief.com/) | Gives coding agents a team’s past product decisions | Results and confidence |
| [vision](https://github.com/kunchenguid/vision), open source | Drafts a vision from a project’s code history | Results and confidence |

Two things were not found in any of them: linking work through the strategy to the mission, and a confidence level backed by a record of how often the tool was right. That could be an advantage, or a sign that nobody asks for it.

## Decisions

| Decision | Recommendation | Needed before |
| --- | --- | --- |
| Form | Decided on 25 December 2026: MCP server with a local web page | Done |
| Testing the idea | Decided on 25 December 2026: release it and learn from the reaction, without interviews first | Done |
| What goes out first | Decided on 26 December 2026: the strategic review in [issue 30](https://github.com/FiddleINC/tropis/issues/30). Measured results follow | Done |
| Name | Decided on 25 December 2026: Tropis. The trademark check is still open | Step 19, the first public release |
| Licence | Decided: AGPL with a contributor agreement, which still has to be written | Step 19 |
| Usage counts | Decided on 26 December 2026: in the first release, only after a yes. PostHog’s EU hosting is proposed | Step 18b |
