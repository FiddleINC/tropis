# Test results, 25 December 2026

**Older than the current judges.** On 26 December 2026 the judges were also given the definitions of mission, choices and won't do. This test has not been repeated since.

Sonnet judged `companies.ts` in three runs, then the wrong-strategy set in three more.

| Measure | Result | Needed |
|---|---|---|
| High-confidence answers that match the label | 180 of 180 | 90% |
| All answers that match the label | 200 of 200 | |
| Another company's strategy, product work judged "doesn't fit" | 128 of 130 (1 fits, 1 upkeep) | mostly |

**Read this with care.** A perfect score means the set is too easy to show where the tool fails. One model family wrote the changes, the labels and the answers, and most changes are clear cases.

**How it was run.** The build machine had no Claude Code sign-in, so six subagents judged the exact job texts the tool sends (`export`, then `report`). Each handled one run for all ten companies, not one batch in its own fresh process, and could see this repository's instructions. They were told to read only their job files. `npm run eval` on a signed-in computer repeats it the way the tool really runs.
