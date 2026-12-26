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

## The strategy's own wording, 26 December 2026

`npm run eval:words` asks whether each line is what it is called. Sonnet judged it the way the tool really runs, in three fresh runs per company, on a signed-in computer.

| Set | Judged as labelled | Weak lines that got a better draft |
|---|---|---|
| Only good or only absurdly weak lines, and the demo company | 34 of 34 | 0 of 11 |
| Good and weak lines mixed, as in a real strategy | 21 of 21 | 3 of 8 |

**Read this with care.** The maker wrote the lines and the labels, most weak lines are clearly weak, and each set was tried once. It doesn't show how often Tropis criticises a good line in a real strategy.

**About the drafts.** Both weak missions in the mixed sets got a usable draft. The third draft only repeated another line of the same strategy, so the tool now drops such drafts and the judges are told not to write them. That change came after this run. The other weak lines got a reason and no draft, because the strategy didn't hold the answer.
