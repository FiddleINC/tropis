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

## The open choice and the assumptions, 29 December 2026

`npm run eval:advice` gives ten made-up companies a strategy, some work and a few findings about the business. It asks which choice is open and what the plan rests on. Sonnet judged each company three times, on a signed-in computer.

A review of the tool on four real projects came first. There, 6 of 12 assumptions had a wrong label: missing data counted as evidence, or a finding about one thing counted as proof of another. So every finding is now weighed again, by three runs that don't know which side it was named for.

| | Before | First try | Second try |
|---|---|---|---|
| Right about whether a choice is open | 30 of 30 | 30 of 30 | 30 of 30 |
| Named the assumption that matters | 30 of 30 | 30 of 30 | 30 of 30 |
| Gave it a label we allow | 29 of 30 | 18 of 30 | 25 of 30 |
| Called something backed that nothing backs | 2 of 30 | 0 of 30 | 2 of 30 |

**What came after the second try.** Both wrong "backed" answers were one company where people pay, but most had left. The tool showed the finding against it and still said "backed". Now it says "Evidence on both sides". That is a rule in plain code, so applied to the same saved answers it gives 0 of 30, with the same 25 labels. It wasn't run again.

**The five misses are all too careful.** They say "Not tested yet" where we expected "Backed by evidence". Most are about why people do something or what they will do later, such as "schools will keep renewing", which past payments only point to.

**Read this with care.** The maker wrote the companies and the labels. The instructions for weighing evidence were changed after seeing the first try on this same set, so the second try flatters them. A difference of one or two runs can be chance. A run counts as right when one assumption on the expected subject has an allowed label, so a wrong label next to it can go unseen.

**The same four real projects again.** With these changes, 1 of 12 assumptions had a wrong label, against 6 of 12 before. A note that "nothing shows small teams have the problem" had counted as evidence against it. Since then, words alone never count as evidence against something, just as they never backed it. Each project was reviewed once, the maker judged the labels, and in one project the first review had been started in a slightly different way.

### With the critics, 29 December 2026

The same ten companies, run once more after two changes: what people only say no longer counts on either side, and three critics now argue against every open choice and assumption.

| | Result |
|---|---|
| Right about whether a choice is open | 29 of 30 |
| Named the assumption that matters | 30 of 30 |
| Gave it a label we allow | 27 of 30 |
| Called something backed that nothing backs | 1 of 30 |

- **The one false "backed" was caught.** All three critics rejected it, so the page says so next to the label and doesn't ask about it.
- **They rejected three assumptions in all, and no open choice.** The other two were "will keep renewing year after year" after one round of renewals, and "cities will pay" when two do. Both go further than the evidence, so we agree.
- **Nothing was called strong.** Almost every finding in this set is about few people, too early or alone. So this shows that weak evidence isn't oversold. It doesn't show that strong evidence is recognised.
- **The critics nearly always agree with the rest.** Some of their cases are thin, such as "this tells the founder nothing new". Read "three of three" as stable, not as proof.
- **The three misses** say "Not tested yet" where we expected "Backed by evidence", as before. The missed choice was one company where the other two tries found it.

## The one recommendation, 29 December 2026

`node eval/advice.ts 3` now also asks whether the recommendation is one a careful adviser may put first. Sonnet ran it on the same ten made-up companies, three rounds each, on a signed-in computer. The labels were written before the first run and not changed.

| What | First run (a628064) | Second (b71b049) | Third (4243bb0) |
|---|---|---|---|
| Recommended something a careful adviser may put first | 27 of 30 | 23 of 30 | **29 of 30** |
| Right about whether a choice is open | 30 of 30 | 29 of 30 | 30 of 30 |
| The assumption that matters has a label we allow | 29 of 30 | 27 of 30 | 26 of 30 |
| Called something backed that nothing backs | 0 of 30 | 0 of 30 | 0 of 30 |

**First to second.** The first run sometimes sent the founder to look something up that Tropis had already read, and some reasons were cut off in the middle of a sentence. We fixed both and had it say what the recommendation depends on. That made it worse: two companies whose customers pay and stay were told to test something first in five of six rounds.

**Second to third.** The advisers and critics now hear that every plan rests on something untested, and that this alone is no reason to test it. All six of those rounds then said to carry on.

**The one miss in the third run.** A company with an open choice was told to find out first why sign-ups had halved. That is defensible, but the label says to make the choice.

**The four labels on assumptions in the third run** all say "Not tested yet" where we expected "Backed by evidence". That is the safer mistake.

**Read this with care.** The rules were changed after seeing these same ten companies, so 29 of 30 says less than it would on companies nobody has tuned for. The results move by a few from run to run. The maker wrote the cases and the labels, and no founder has said whether the advice helped.

## Three companies nobody tuned for, 29 December 2026

Three public open source companies that Tropis had never been tried on. A good and a bad answer were written down for each before the first run. One run each at d0cb59c with Sonnet, and nothing was changed in between.

| Company | Advice | As expected |
|---|---|---|
| A settled one with public income | Carry on | Yes |
| One that closed soon after the date it was read | See how many people use it, then whether the free version can be paid for | Yes |
| One that had written down who comes first, on a page Claude didn't read | Test whether people pay for the largest plan | **No** |

**What went wrong.** Tropis said that nobody had chosen a direction, when it only hadn't found one. Quotes were real but about something else, so true numbers looked badly supported. Claude called left-out work routine when most of it wasn't, and added questions of its own.

**What changed since.** Tropis now says where it looked and asks. A number has to be in the words quoted for it. Claude gets only the one question to ask. A wrong quote without a number can still get through.

**Second try, at f35e8dc.** The company that missed, and two that Tropis had never seen.

| Company | Result |
|---|---|
| The one that missed | Fixed: it found the written choice for larger organisations and no longer says that nobody chose |
| A new one without a written direction | As expected: it says where it looked and asks what was decided |
| A new one with no public work since August | **No answer**, because the last three months were empty |

It showed two more faults, both fixed since: a first review now goes back from the last commit after a pause, and a missing number no longer turns something on the page into a guess. The ten made-up companies gave 27 of 30 sensible recommendations, against 29 before. What the advisers are told is the same for those companies, so we read that as the spread between runs.

**Third try, at 8dcda48.** The one that missed and the one without an answer. Both fixes held: the paused company got a review of the three months before its last commit, and nothing on a page became a guess. One finding lost its numbers, because Claude dropped them instead of quoting them.

**Still open.** Payments and usage couldn't be read for any of the three companies, and each time the recommendation was to find out who pays or switches. A founder may know that by heart, and one of these companies says in public that thousands of customers pay. The critics said so themselves and still let it stand. In the third try the open question asked for the same thing as the first step.

**Asking first, tried at 6b88be9.** Tropis now asks the founder before it advises them to test something it couldn't look up.

- Made-up companies: 30 of 30 recommendations were sensible. One expected answer changed for this, from "test" to "ask first", for the company whose payments couldn't be read. It asked first in 3 of 3 rounds and used the answer in all of them.
- One real company: it asked, and after "I don't know" finding out became the advice.
- Another real company: **it still advised to count who pays,** because its website holds words that speak for the plan. And Claude saved the founder's answer as a finding instead of passing it on, so no new advice came. Both are fixed since.

**Read this with care.** Single runs are a small test, Claude may have known how these companies did, and no founder was there to answer.

## Drafts of a big goal, 29 December 2026

`node eval/advice.ts goals`, one run each on the ten made-up companies, read by Claude and scored by nobody. No founder has seen them.

- **First rules:** 19 drafts. Many were the mission with "every" in front, and a few named the product or worked in something the company won't do.
- **Rules as they are now:** 24 drafts. Most name something a stranger could check, such as "No one who drives for a living pays tax on money they spent earning it".
- **Still weak:** a few describe the product, two pairs say nearly the same, and one adds a detail nobody gave ("in our country"). The rules weren't tuned further, because the founder picks or changes a draft.

## Codex as the judge, 2 January 2027

Until now only Claude had been measured as the judge. Here Codex judged the same sets with the same rules, the way the tool really runs, on a signed-in computer. Codex answered with gpt-6.3-astra, reasoning off. Claude's two runs of the hard cases are from 29 December 2026.

| Set | Claude | Codex |
|---|---|---|
| Hard cases judged as labelled, two runs each | 29 of 30, both times | 29 of 30, both times |
| Named the right people, or nobody when the facts don't say | 7 of 8, both times | 5 of 8, both times |
| Question about the expected changes | 3 of 3, both times | 3 of 3, both times |
| `npm run eval`, the first three companies, once | 58 of 60 (26 December) | 58 of 60, and 52 of 53 with high confidence |
| Another company's strategy, the same three companies | 38 of 39 "doesn't fit", 1 fits (26 December) | 38 of 39 "doesn't fit", 1 fits |

**Codex's misses.** The new app icon was called upkeep instead of not mentioned, as with Claude. Codex twice named people where the facts don't say who a change is for. For the faster start in the bakery tool it said unknown, as Claude does. In the ordinary cases a required sign-in was "can't tell" instead of doesn't fit, and a new icon set was called upkeep, with high confidence, instead of can't tell.

**On real work the two disagree.** Both judged the same 21 changes from this project's own history against the same draft strategy.

| Answer | Claude | Codex |
|---|---|---|
| Fits | 10 | 19 |
| Not mentioned | 8 | 0 |
| Upkeep | 3 | 2 |

They agree on 12 of 21. Everything Claude called "not mentioned" became "fits" with Codex, each time by all three runs. Codex put those changes under two broad lines of the strategy. So with Codex the question about work that the strategy doesn't mention had nothing to ask about.

**Read this with care.** Nobody has labelled these 21 changes, so this shows that the judges differ, not which one is right. Claude's own runs were split on 4 of the 8. The made-up cases don't show the difference, because their unmentioned work is clearly unrelated to the strategy. A set with new work close to a broad line is missing. It was one project and one try.
