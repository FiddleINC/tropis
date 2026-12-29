# Decisions

[Issue 30](https://github.com/FiddleINC/tropis/issues/30) holds the owner's decisions of 26 December 2026 and the build order. Where this file or `plan.md` says something else, the issue wins.

## Decided by the owner, December 2026

| Decision | In short |
|---|---|
| Purpose | Help people who build fast build what they meant to, for the people they chose. |
| What it is | A strategic adviser in the spirit of Peter Drucker, for founders already building with agents. They ask for a review after a major release, before the next big commitment. |
| What the founder gets | One recommendation about what the business needs next, which may be to carry on, wait or test an assumption. With it come the evidence, how sure it is, the strongest case against and what would change it. |
| When it runs | Only when asked. Nothing is scheduled or watched. The first review aims at 10 to 15 minutes, the founder's own time included, and says its estimate first. |
| Who acts | Tropis never builds, changes or sends anything. It prepares a handover, the founder approves it and passes it to their own agent. |
| Disagreement | Tropis asks why and reconsiders. If the founder still disagrees, it saves their decision and reason, and raises it again only with new evidence. |
| Success | Customers get more value. A higher share of fitting work isn't success, and Tropis doesn't claim it caused a result without evidence. |
| Evidence | What customers do and pay for counts more than what they say. Missing evidence is not a disproven claim. |
| Two questions | Did a change move the number, and was it worth doing for the mission? Measuring the first comes after the first release (issue 21). |
| Confidence | Every answer says how sure it is, because the AI can be wrong. |
| Sell the work | The tool delivers an outcome, a clear next step. It must not give the user more work. |
| Form | An MCP server with a local web page. |
| Bring your own AI | The user's own coding agent does the thinking. |
| Numbers | From any tool: analytics, CRM, payments or a file. Not one vendor. The user's agent reads them, and Tropis has no connectors of its own. |
| Free and open source | Paid extras come later. |
| Learning | Release it, post about it and learn from the reaction. No interviews first. |
| What the words mean | Every term is defined once, in `src/definitions.ts`. Mission is Drucker's: the lasting reason to exist, close to what Collins and Porras call core purpose. Vision is theirs: core values, that mission and one goal of 10 to 30 years. |
| Weak wording | Tropis points out a line that isn't what it is called and drafts a better one. The owner decides. |
| Missing values or big goal | Tropis never invents them, and they don't hold up a review. It asks about them after the first result, unless the recommendation depends on them (issue 8). |
| Interview | Before a recommendation, Tropis asks about a gap only if the answer could change it, one question at a time. The founder may skip. This replaces "only after the first result". |
| Usage counts | The maker needs to see how people use it. They are in the first public release (issue 34). |
| Going public | Straight to the public, without a private round first. Tropis is a research project, so posts and the README sell nothing. They say openly that usage counts help to improve it, and show the results of tests and evals, misses included (29 December 2026). This repository is the public one, with its history, issues and plans. No separate clean copy. |
| Coding agents | Claude Code and Codex, both in the first public release (issue 33). On 29 December 2026 the owner put this first in line and added ChatGPT, the normal Claude app and other AI tools. |
| Browser apps | claude.ai and chatgpt.com wait. The desktop apps and Codex come first, because they can start a local server and the strategy stays on the computer. The browser apps reach only servers on the internet (29 December 2026). |
| Predictions | Kept light: the handover says what the founder expects to see and by when, and the next review compares it. The owner said "maybe", so this can still change (issues 14 and 16). |
| Name | Tropis, Greek for a ship's keel. Trademarks still need checking before it is used in public. tropis.com and tropis.ai are taken, tropis.dev and tropis.io were free on 25 December 2026. |
| Licence | AGPL, version 3, for contributions too. The contributor agreement was dropped on 29 December 2026: it was meant for a paid version, and Tropis is a research project. Code from others can therefore be used only under the AGPL. |
| Design | It is key, with work on Dribbble as the reference. |

## Proposed, not approved yet

| Proposal | Why |
|---|---|
| Usage counts only after the user says yes, sent to PostHog in the EU | A tool that reads strategies loses trust if it reports quietly. |
| The tool starts each of the three runs itself, as a fresh Claude Code with no tools or settings (model: Sonnet) | The agent that built the work can't steer the judge. The page can also re-check after an edit. |
| `.tropis/` keeps itself out of Git | A strategy can't reach a public repository by accident. |
| "You agreed with 26 of 30" counts only answers marked Right or changed | Counting silence as agreement would inflate the number. |
| New work a draft doesn't mention is "Not mentioned", never "Doesn't fit". After the owner confirms, it is outside the strategy | On three real companies, all six "doesn't fit" answers looked wrong, because the draft was incomplete and not the work. |
| One question about unmentioned work, with yes and no, and never answered by the AI | A direction nobody wrote down and a detour look the same from outside. Only the owner knows. |
| Fitting the mission alone is not enough, a choice has to be quoted | Almost anything fits a broad mission. |
| Vision and strategy have separate dated histories in `strategy.json`. Older files are read as they are, and a copy stays in `strategy.before-split.json` after the first change | A new mission is not a change of direction, and nothing the owner saved is lost. |
| Changing or removing a confirmed value, mission or big goal needs a reason. For the strategy the reason is optional | What lasts should be hard to change by accident. A strategy should be easy to change as you learn. |
| A core value or big goal guessed from past work is refused, not only discouraged | Activity shows habits, not beliefs. |
| Every finished review is a file of its own in `.tropis/reviews/`, named after its day. After that day the file is never written again, and a different outcome of the same work becomes a new review | Older conclusions can't be rewritten with later evidence. Separate files can't damage each other, and a file Tropis can't read is left alone. |
| A saved review holds the strategy with its sources, the findings and the owner's corrections, but no commit messages | Enough to compare two reviews later, without keeping more than was found. Later steps add fields, and no field changes its meaning. |
| A yes to the question about unmentioned work gets a dated entry, and still counts for the older work | The history shows when the choice was written down. The owner said it was meant all along, so the old work is judged by it. |
| The business context has eleven subjects, each always shown, and every finding is seen, said, guessed or missing. It is not one stage label | A gap is as useful to an adviser as a finding, and a label hides what is true. |
| Words quoted from a file are checked by code. Findings from a website or business tool can't be, and the page says so | Tropis has no connectors, so it only knows what the agent reports. |
| A finding from a source that can't be read this time stays, with its old date | No access is not evidence that something is gone. |
| What the founder writes over a finding stays, and the agent can't bring the old finding back in the same words | Otherwise every review undoes their correction. |
| Findings older than half a year are marked as old | A simple rule everyone can check. The length is a guess. |
| The judges don't read the business context yet | It would judge all saved work again under rules nobody has tested. The advice in steps 08 and 10 uses it first. |
| A first review covers three months or the whole history if that is shorter. A later one starts at the last reviewed commit, or by date if the history was rewritten | The last 20 commits were only about two weeks in the test on three companies, and mostly upkeep. |
| Code finds the releases, from tags and the changelog, and judges nothing while one has no change and no reason to be left out | An agent that only reads the newest commits would miss them without noticing. Fix releases (a third number above zero) are optional and trial versions are ignored. |
| At most 30 changes a review, 60 before. The agent is asked for 20 | Three months would otherwise cost far more of the user's plan than two weeks did. |
| A release counts as covered by one of its commits | Code can't tell which commit mattered most, so a small change can stand for a big release. The page shows how many commits are in no change. |
| Work without a commit needs a date and the place it was seen, and is judged by the same rules as a feature. The judge is told it is outside the code | Otherwise a campaign for the wrong customer stays invisible. The judging rules themselves didn't change, so saved answers hold. |
| The agent asks before it searches mail, chat, calendar, notes or a drive | In the first real run Codex searched all connected accounts unasked. Those can hold an employer's or a customer's affairs. |
| An app from Anthropic or OpenAI has the work judged only by its own maker's program | A strategy shouldn't reach a company the founder isn't already talking to. |
| In an app that gives up on slow tools, a check answers after 45 seconds that it is still busy, and the agent asks again | The Claude desktop app stops a tool after four minutes and Codex after one, and a check takes longer. |
| An app that can't open files gets the project's documents and commit titles from Tropis, never other files | A chat app would otherwise have nothing to base a review on. |
| Two changes with the same title are refused, so a commit and a document about the same work become one | Counting it twice would tilt the result. Code can only see the same words, not the same meaning. |
| A strategy may have no choices, main challenge or main number. Until someone has chosen a direction and named what they turn down, nothing is called fitting or not | A made-up strategy looks finished and makes past work prove itself right. The review still shows what the work was and who it was for. |
| Work that matches a guessed line is "Not chosen yet". Confirming the strategy makes it count, without judging again | Only the founder can turn a habit into a choice. |
| A choice looks forgotten after five new changes with none for it, if it is older than the period. A "won't do" line looks forgotten after one change that did it | Fewer changes say little. The five is a guess to check on real projects. |
| How long a written choice has stood comes from Git, by the day its words entered the file | The founder should see when they chose it. Without Git the page says the date is unknown. |
| An open choice is shown only if code finds two or three directions that each have evidence of their own, beyond a guess, and at least one piece comes from outside the strategy | The AI would otherwise find a dilemma everywhere, or invent an alternative. |
| It is worked out in one run, not three | It is a question with its evidence next to it, not a verdict, and it never changes an answer about the work. |
| It is worked out again when the evidence changes, also when the founder corrects a finding or confirms the strategy. The work isn't judged again | A question about facts that have changed would mislead. It costs one short run. |
| The AI finds the assumptions and their evidence, and code says how well each is backed | The AI could otherwise call a hope proven. The same evidence always gives the same answer. |
| Only something people did can back an assumption. What they said, what the founder is sure of and what was shipped can't | Interest is cheap. Paying, using and coming back are not. |
| "Couldn't be checked" and "Not tested yet" are kept apart by whether the place that could show it was read | Missing access is a gap in what Tropis knows, not in the business. |
| At most three assumptions, in one run, and only ones a strategy line or finished work rests on | More would be a list of worries. Whether one run is steady enough is tested in step 18. |
| The interview comes before the advice, one question at a time and at most five in a review. Code picks the next one: the customer, then the open choice, then what the plan rests on, then other gaps | The order follows what an answer can turn around. More than five is a form. The five is a guess to check on real founders. |
| If the advice would be to test something Tropis couldn't look up, it asks the founder first and holds the advice back | On three real companies it told founders to find out who pays, which they may know. "I don't know" makes finding out the advice after all. |
| After each answer the open choice and the assumptions are worked out again, and the work isn't | That is what makes it adapt. It costs two short runs an answer. |
| A question counts as asked if it rests on mostly the same things as an earlier one, whatever its words. It comes back only with something nobody knew then | The AI words the same question differently each time, and being asked twice is the fastest way to lose a founder. |
| An answer never changes the strategy. If it settles a choice, Tropis drafts the line, and a yes puts it first in the list | Only the founder changes the strategy. |
| The sixth and last MCP tool passes on an answer given in the chat | The founder can stay where they are. It can't accept the drafted change for them. |
| Moving a choice up makes no new version and judges nothing again | The work is checked against the same lines, in whatever order they stand. |
| A line is pointed out only when two of three runs say so and give a reason | One run alone would nag. |
| A draft the owner uses isn't criticised again, and "Keep mine" holds until the words change | Otherwise it never ends. |
| The old free vision sentence of a saved strategy becomes the big goal | Nothing is lost, and the wording check says so if it isn't one. |

## Known weak points

- Drift is documented in larger companies. No solid data was found for small teams. The launch tests this.
- The rule that decides whether a change had an effect is wrong too often: 8 to 10% on made-up drifting numbers with 90 to 180 days of history. The aim is under 5%.
- The judge reads commit messages and file names, not the code itself.
- The judges now also read the definitions. The known-answers test has not been repeated since. The wording check got 55 of 55 made-up lines right with Sonnet, but the maker wrote both the lines and the labels, and it was tried once.
- The definitions are in our own words. Drucker's and Collins and Porras's texts were checked in article and preview form, not in the full books, so nothing is quoted.
- The known-answers test is too easy: every answer matched.
- A clear answer can be promised. Better numbers can't.
