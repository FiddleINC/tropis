# Test results, 25 December 2026

**Older than the current judges.** The judging rules changed on 26 December 2026. The newer results are in the next section.

Sonnet judged `companies.ts` in three runs, then the wrong-strategy set in three more.

| Measure | Result | Needed |
|---|---|---|
| High-confidence answers that match the label | 180 of 180 | 90% |
| All answers that match the label | 200 of 200 | |
| Another company's strategy, product work judged "doesn't fit" | 128 of 130 (1 fits, 1 upkeep) | mostly |

**Read this with care.** A perfect score means the set is too easy to show where the tool fails. One model family wrote the changes, the labels and the answers, and most changes are clear cases.

**How it was run.** The build machine had no Claude Code sign-in, so six subagents judged the exact job texts the tool sends (`export`, then `report`). Each handled one run for all ten companies, not one batch in its own fresh process, and could see this repository's instructions. They were told to read only their job files. `npm run eval` on a signed-in computer repeats it the way the tool really runs.

## The new judging rules, 26 December 2026

New work that no line covers is now "not mentioned" and leads to a question, instead of "doesn't fit". Sonnet judged these the way the tool really runs, on a signed-in computer.

| Set | Judged as labelled | Question to the founder |
|---|---|---|
| `npm run eval:border`: 30 hard cases in three made-up companies | 29 of 30 | About the expected changes in 3 of 3 |
| `npm run eval`, the first three companies only | 58 of 60, and all 51 with high confidence | Not tested |
| Another company's strategy, the same three companies | 38 of 39 "doesn't fit", 1 fits | Not tested |

**The three misses.** A new app icon was called upkeep instead of not mentioned. A new icon set was called upkeep instead of can't tell. A required sign-in was "can't tell" instead of doesn't fit. The labels were left as they were.

**Three real companies, before and after.** The same 46 changes and the same unconfirmed drafts were judged again. No founder checked the answers.

| Answer | Old rules | New rules |
|---|---|---|
| Doesn't fit | 6, and the maker found all 6 wrong | 0 |
| Not mentioned | didn't exist | 11 |
| Can't tell | 2 | 0 |
| Fits | 2 | 1 |
| Upkeep | 36 | 34 |

At first only one of the three got a question. One company had been working on its main challenge without a choice that said so, and the tool stayed silent. The rule for asking was changed, a made-up company with that pattern was added to the hard cases, and then two of the three got a question. The third got none.

**Read this with care.** The maker wrote the made-up cases and the labels. Each set ran once or twice, and the rule for asking was changed after seeing a real case. Seven made-up companies have not been judged by the new rules.

## Reasons and people, 26 December 2026

The judges now also say who a change is for, and an answer without a reason no longer counts. `npm run eval:border` was run once more, with Sonnet on a signed-in computer. The tests above were not repeated.

| What | Result |
|---|---|
| Hard cases judged as labelled | 29 of 30 |
| Named the right people, or nobody when the facts don't say | 7 of 8 |
| Question about the expected changes | 3 of 3 |

**The two misses.** The new app icon was called upkeep instead of not mentioned, as before. For a faster start in the bakery tool, the judges said the people are unknown, and the label says bakers. Saying too little is the safer mistake, so neither the rule nor the label was changed.

The maker wrote the cases and the labels, and eight checks on people are few.

## The strategy's own wording, 26 December 2026

`npm run eval:words` asks whether each line is what it is called. Sonnet judged it the way the tool really runs, in three fresh runs per company, on a signed-in computer.

| Set | Judged as labelled | Weak lines that got a better draft |
|---|---|---|
| Only good or only absurdly weak lines, and the demo company | 34 of 34 | 0 of 11 |
| Good and weak lines mixed, as in a real strategy | 21 of 21 | 3 of 8 |

**Read this with care.** The maker wrote the lines and the labels, most weak lines are clearly weak, and each set was tried once. It doesn't show how often Tropis criticises a good line in a real strategy.

**About the drafts.** Both weak missions in the mixed sets got a usable draft. The third draft only repeated another line of the same strategy, so the tool now drops such drafts and the judges are told not to write them. That change came after this run. The other weak lines got a reason and no draft, because the strategy didn't hold the answer.
