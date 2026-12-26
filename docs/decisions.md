# Decisions

## Decided by the owner, December 2026

| Decision | In short |
|---|---|
| Purpose | Teams with coding agents ship a lot and chase numbers, and drift from their long-term vision, mission and strategy. The tool finds all three and uses them to steer the work. |
| Two questions | Did a change move the number, and was it worth doing for the mission? |
| Confidence | Every answer says how sure it is, because the AI can be wrong. |
| Sell the work | The tool delivers an outcome. It must not give the user more work. |
| Form | An MCP server with a local web page. |
| Bring your own AI | The user's own coding agent does the thinking. |
| Numbers | From any tool: analytics, CRM, payments or a file. Not one vendor. |
| Free and open source | Paid extras come later. |
| Learning | Release it, post about it and learn from the reaction. No interviews first. |
| What the words mean | Every term is defined once, in `src/definitions.ts`. Mission is Drucker's: the lasting reason to exist, close to what Collins and Porras call core purpose. Vision is theirs: core values, that mission and one goal of 10 to 30 years. |
| Weak wording | Tropis points out a line that isn't what it is called and drafts a better one. The owner decides. |
| Missing values or big goal | Tropis never invents them. It interviews the founder after the first result (issue 8). |
| Usage counts | The maker needs to see how people use it. |
| Name | Tropis, Greek for a ship's keel. Trademarks still need checking before it is used in public. tropis.com and tropis.ai are taken, tropis.dev and tropis.io were free on 25 December 2026. |
| Licence | AGPL, version 3, with a contributor agreement. The paid version can share the code. The agreement still has to be written. |
| Design | It is key, with work on Dribbble as the reference. |

## Proposed, not approved yet

| Proposal | Why |
|---|---|
| Strategy, fit and predictions in the first release, results in the second | Predictions take weeks to come due, so results can follow. The owner was asked whether they want both halves at once and said to start. |
| Small changes ship by themselves only after the user turns that on | Removals, prices and customer data always wait for a yes. |
| Usage counts only after the user says yes, sent to PostHog in the EU | A tool that reads strategies loses trust if it reports quietly. |
| The tool starts each of the three runs itself, as a fresh Claude Code with no tools or settings (model: Sonnet) | The agent that built the work can't steer the judge. The page can also re-check after an edit. |
| `.tropis/` keeps itself out of Git | A strategy can't reach a public repository by accident. |
| "You agreed with 26 of 30" counts only answers marked Right or changed | Counting silence as agreement would inflate the number. |
| New work a draft doesn't mention is "Not mentioned", never "Doesn't fit". After the owner confirms, it is outside the strategy | On three real companies, all six "doesn't fit" answers looked wrong, because the draft was incomplete and not the work. |
| One question about unmentioned work, with yes and no, and never answered by the AI | A direction nobody wrote down and a detour look the same from outside. Only the owner knows. |
| Fitting the mission alone is not enough, a choice has to be quoted | Almost anything fits a broad mission. |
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
- Finished work can be promised. Better numbers can't.
