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
| Fitting the mission alone is not enough, a choice has to be quoted | Almost anything fits a broad mission. |

## Known weak points

- Drift is documented in larger companies. No solid data was found for small teams. The launch tests this.
- The rule that decides whether a change had an effect is wrong too often: 8 to 10% on made-up drifting numbers with 90 to 180 days of history. The aim is under 5%.
- The judge reads commit messages and file names, not the code itself.
- The known-answers test is too easy: every answer matched.
- Finished work can be promised. Better numbers can't.
