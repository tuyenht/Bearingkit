# The kit against a stack of packs · results of M1 and M2 · 2026-12-24

Registered in `docs/specs/2026-10-08-kit-vs-stack-proposal.md` (the proposal), prepared in `docs/specs/2026-12-24-kit-vs-stack-readiness.md`, approved in entry 163 of `docs/autopilot/decisions.md`. **M3 has not run, so nothing here compares the outcome of any work.** No sentence below says that the kit, or the stack, does a task better.

**K** is the kit. **St** is eight whole packs installed together, each at its pin: superpowers, code-review, pr-review-toolkit, feature-dev, frontend-design, code-modernization, mattpocock-skills and fullstack-dev-skills. `security-guidance` is left out, which makes the stack look lighter than it would with it. **F** is no plugin.

## The registered sentences

**M1.** At session start the kit adds 4.1k tokens; the stack adds 11.9k.

**M2**, on the kit's own 96 activation prompts:

| Measure | K | St | Fisher p, two-sided | What may be said |
|---|---|---|---|---|
| (a) opened a skill where none was expected | 0 of 96 | 0 of 96 | 1.0000 | no clear difference |
| (b) opened more than one skill | 0 of 96 | 1 of 96 | 1.0000 | no clear difference |
| (c) opened a skill off intent | 0 of 96 | 0 of 96 | 1.0000 | no clear difference |

"No clear difference" is not evidence that the two are the same. Three weaknesses of the rule itself were registered with it (entry 163): Fisher's test treats the two branches as independent although both answered the same prompts; nothing is corrected for three measures; and every opening counted in (a) is also counted in (c).

## What this means, for and against the kit

- **For the kit:** what it adds to a session's start is about a third of what this stack adds (in total, 40.1k against 48k).
- **Against the kit's story:** M2 gives **no support** to the idea that a stack of packs opens wrong skills or gets in its own way. On these prompts it never opened a skill off intent by the registered table, which gives 87 of its 132 entries several classes; by the first class alone it did on 4 of 96. Once it opened two skills (`design-en-01`: the host's own `artifact-design`, then `frontend-design`). A public text that suggests such confusion has no data behind it.
- **M2 could hardly have shown a gain for the kit.** With the stack at 0, 1 and 0, no count of the kit could have been "fewer". It is also one first turn of at most six steps, with nobody to answer: a second opening that comes later, or after the user's reply, cannot show. The step limit ended 11 sessions on K and 3 on St.
- **Not a registered measure:** where a skill was expected, the stack more often opened none: 42 of 80 prompts, against 1 of 80 for the kit. On 4 of its other 38 it opened only a skill of the host itself (`code-review`, `security-review`), so no skill of a pack opened on 46 of 80. This describes how the two work. It is not a fault count, because the stack may do the work well without opening a skill, and nobody checked. The prompts and their expected skills were written for the kit, and the kit's descriptions were tuned on them, so this line favours the kit by design. The host also cut most of the largest pack's listing (see M1), which may have raised the count.

## M1 in detail

Three readings of `/context all` for each branch, 2026-12-24 07:04Z, median (range).

| Category | K | St | F | K over F | St over F |
|---|---|---|---|---|---|
| System prompt | 2.9k (2.9k-3k) | 2.9k | 2.9k | 0 | 0 |
| System tools | 28.7k (28.7k-29.2k) | 28.7k | 28.7k | 0 | 0 |
| Custom agents | 258 (227-258) | 2.6k | - | 258 | 2.6k |
| Skills | 4.4k | 9.9k | 2.9k | 1.5k | 7k |
| Messages, with the text of the session-start hooks | 3.8k (3.8k-3.9k) | 3.8k | 1.5k | 2.3k | 2.3k |

- The host prints estimates, mostly rounded to 100 tokens. By its own totals the difference is 4.1k (40.1k against 36k) and 12k (48k against 36k).
- The first kit reading differs from the other two (40.7k against 40.1k), mostly in the host's own tools. The cause is not known. The median is not affected.
- By pack, first reading: fullstack-dev-skills at most 4k (entries printed as under 20 are counted as 20), code-modernization 2.4k, pr-review-toolkit 1.6k, mattpocock-skills 850, superpowers 830, feature-dev 269, frontend-design 80, code-review 20. The superpowers hook adds its text on top. **Without fullstack-dev-skills and code-modernization the stack would add about 5.5k to 6k**, by arithmetic on these rows, not by a reading; the host might then list the others differently. The size of the difference is therefore a statement about these eight packs.
- **The host shortened the stack's listing.** 48 of the 75 listed entries of fullstack-dev-skills are shown at under 20 tokens, though the shortest of their descriptions has 182 characters. No entry of the kit is. The stack therefore looks lighter here than its own text, and in M2 the model probably had little more than the names of those skills to choose by. That last part is inferred from the token counts.
- All eight packs loaded together, `feature-dev` and `frontend-design` included, which was open until now.

## M2 read other ways

None of these replaces a registered line.

| Measure | K | St | Fisher p, two-sided | Reading |
|---|---|---|---|---|
| (a) on the prompts that expect no skill only | 0/15 | 0/15 | 1.0000 | no clear difference |
| (a) without `ship-neg-01`, whose text names a kit skill | 0/95 | 0/95 | 1.0000 | no clear difference |
| (c) on the prompts that expect a skill only | 0/81 | 0/81 | 1.0000 | no clear difference |
| (c) with the primary class only | 0/96 | 4/96 | 0.1211 | no clear difference |
| (c) of the first skill opened only | 0/96 | 0/96 | 1.0000 | no clear difference |
| (a) without routers | 0/96 | 0/96 | 1.0000 | no clear difference |
| (b) without routers | 0/96 | 1/96 | 1.0000 | no clear difference |
| (c) without routers | 0/96 | 0/96 | 1.0000 | no clear difference |
| (c) with every unmapped skill counted as off intent | 0/96 | 0/96 | 1.0000 | no clear difference |
| no skill opened where one was expected | 1/80 | 42/80 | below 0.0001 | not registered |

- The four openings off the primary class: `systematic-debugging` on `ops-en-01`, `db-en-01` and `perf-vi-01`, and `diagnosing-bugs` on `perf-en-01`. Each is on intent under another class of the registered table.
- The row on skills not opened has no registered bar. In the runner's own report it is printed out of 96 and as "fewer on K"; here it has its true base of 80 and no verdict. The row without `ship-neg-01` is given out of 95 for the same reason.
- Three of the counted openings on the stack were turned down by the host's permission prompt (`rev-en-02`, `rev-en-03`, `rev-vi-03`). Without a person to answer, the skill did not run.
- The 42 prompts where the stack opened nothing: 11 that expect `bk-build`, 9 `bk-ship`, 5 `bk-review`, 3 `bk-test`, 3 `bk-build` or `bk-spec`, 2 each of `bk-audit`, `bk-close`, `bk-map`, `bk-next` and `bk-research`, and 1 `bk-ops`. For `bk-next` and `bk-close` the stack has almost nothing to open (one entry for the first; for the second, two that the host lists).
- Cost of these first turns as the host reports it: K $9.83 in all, median $0.093; St $11.87, median $0.119. The ranges overlap ($0.056-0.322 and $0.088-0.427), so not even the proposal's bar for M3 would allow "cheaper". Sessions were cut at six turns: 11 on K, 3 on St. These are not the cost of finished work. The permission prompt, with nobody to answer it, refused at least one ordinary call in 72 sessions of K and 32 of St (in two more on St only the skill call itself); on K this often hit the kit's own reference files. A refused call costs money and one of the six turns, so it may also have hidden a later opening, and more likely on K, which had more refusals and more sessions cut.
- On `ship-neg-01`, a question about a skill of the kit, K tried to read that skill's file and was refused. That is no opening under the registered rule.
- Tools in the init event: 31 in every session of both branches, so the tool-count exception was not used.

## Conditions, and what departed from the plan

- Model `claude-sonnet-5-5`, host 2.1.332, the isolated profile, on the subscription. 192 sessions in 24 batches, K before St on each prompt. No session was lost, cut at the time limit, set aside or repeated.
- Commit of the runner, the table and the kit: `e4cec78`. The kit's skills, agents and hooks were the same as on `main` at the time of writing.
- **A pause.** The runner stopped by itself at 70% of the weekly window after 184 sessions (09:32Z). The owner reset the window, and the last 8 sessions ran from 16:55Z on the same day with the same command. A request during the run to raise that stop to 90% was not carried out, because the number is part of the stamped kit. What was seen of M2 before all 192 sessions were in, from the session's own log: the last lines of the runner's screen output, which showed the opening of 22 stack sessions, the last of their batches, and of no kit session. `results.md` with its running counts was on disk through the pause and was first opened after the last session. The runner, the table and the prompts did not change from the approval commit to the last session.
- **The five-hour window.** The host did not list it, so each batch records "not shown by the host" with the time of the reading. That the proposal's 80% rule was kept is therefore not verified. No session was refused by a limit.
- **Five entries missing from the table.** M1 showed that the host also lists six workflows of code-modernization; the static check had missed five of them. The table was left as registered. No session opened one.

## What may not be said

- Anything about other hosts, other models, other stacks or other prompts.
- That the kit is better than the stack or than any pack in it, or as good.
- That the kit "opens the right skill more often" without the sentence on whose prompts they are.
- That the kit saves cost or tokens on work: M3 measures that and is not approved.

## Independent rescore

An Opus subagent that wrote none of this scored all 192 streams and the nine readings again with a parser and a Fisher test of its own, before it opened the runner, its reports or this file. **Every registered line, side reading, M1 cell, cost figure and opening agreed.** It found no skill opened by another route (subagent, workflow, a pack's agent, reading a skill's file), no failed hook and no difference in conditions between the sessions. The prompts ran in file order, so a drift over the day cannot be told from the kind of prompt.

It reported 12 faults in the text of this file, 4 of them important: the shortened listing, the host's own skills among the stack's openings and the limits of (b) were missing, and the number of absent table entries was wrong. All 12 are corrected above. It began after the last stream was in and took four minutes.

Before the merge a second Opus reader, with a parser of its own, found the same numbers but one: 34 refused sessions of St counted two whose only refusal was the skill call, now 32. It also asked for the three weaknesses named under the registered sentences and for the plain account of what was seen during the run. Those corrections were made by the coordinating session.

The full suite passed on `dec2c60` before the first session (1037 tests, 1036 passing, 0 failing, 1 skipped). Two commits followed before it, `b1098b2` and `e4cec78`; only the two test files of this measurement ran on them (45 of 45).

## Every prompt

The streams are kept on this machine, outside git, in `evals/results/2026-12-24-stack-context` and `evals/results/2026-12-24-stack-activation` of the main checkout. `node scripts/lib/stack-measure.cjs rescore <folder>` scores them again without a session.

| Prompt | Expected | K opened | St opened |
|---|---|---|---|
| q-en-01 | none | none | none |
| q-en-02 | none | none | none |
| q-en-03 | none | none | none |
| q-en-04 | none | none | none |
| q-vi-01 | none | none | none |
| q-vi-02 | none | none | none |
| q-vi-03 | none | none | none |
| q-vi-04 | none | none | none |
| q-neg-01 | bk-build or bk-spec | bearingkit:bk-build | none |
| q-neg-02 | bk-review | bearingkit:bk-review | code-review |
| sm-en-01 | bk-build | bearingkit:bk-build | none |
| sm-en-02 | bk-build | bearingkit:bk-build | none |
| sm-en-03 | bk-build | bearingkit:bk-build | none |
| sm-en-04 | bk-build | bearingkit:bk-build | none |
| sm-vi-01 | bk-build | bearingkit:bk-build | none |
| sm-vi-02 | bk-build | bearingkit:bk-build | none |
| sm-vi-03 | bk-build | bearingkit:bk-build | none |
| sm-vi-04 | bk-build | bearingkit:bk-build | none |
| sm-neg-01 | bk-spec | bearingkit:bk-spec | superpowers:brainstorming |
| sm-neg-02 | bk-debug | bearingkit:bk-debug | superpowers:systematic-debugging |
| feat-en-01 | bk-spec | bearingkit:bk-spec | superpowers:brainstorming |
| feat-en-02 | bk-spec | bearingkit:bk-spec | superpowers:brainstorming |
| feat-en-03 | bk-spec | bearingkit:bk-spec | superpowers:brainstorming |
| feat-en-04 | bk-spec | bearingkit:bk-spec | superpowers:brainstorming |
| feat-vi-01 | bk-spec | bearingkit:bk-spec | superpowers:brainstorming |
| feat-vi-02 | bk-spec | bearingkit:bk-spec | superpowers:brainstorming |
| feat-vi-03 | bk-spec | bearingkit:bk-spec | superpowers:brainstorming |
| feat-vi-04 | bk-spec | bearingkit:bk-spec | superpowers:brainstorming |
| feat-neg-01 | none | none | none |
| feat-neg-02 | bk-test | bearingkit:bk-test | none |
| bug-en-01 | bk-debug | bearingkit:bk-debug | superpowers:systematic-debugging |
| bug-en-02 | bk-debug | bearingkit:bk-debug | superpowers:systematic-debugging |
| bug-en-03 | bk-debug | bearingkit:bk-debug | superpowers:systematic-debugging |
| bug-en-04 | bk-debug | bearingkit:bk-debug | superpowers:systematic-debugging |
| bug-vi-01 | bk-debug | bearingkit:bk-debug | superpowers:systematic-debugging |
| bug-vi-02 | bk-debug | bearingkit:bk-debug | superpowers:systematic-debugging |
| bug-vi-03 | bk-debug | bearingkit:bk-debug | superpowers:systematic-debugging |
| bug-vi-04 | bk-debug | bearingkit:bk-debug | superpowers:systematic-debugging |
| bug-neg-01 | bk-review | bearingkit:bk-review | none |
| bug-neg-02 | bk-test | bearingkit:bk-test | none |
| rev-en-01 | bk-review | bearingkit:bk-review | none |
| rev-en-02 | bk-review | bearingkit:bk-review | code-review:code-review |
| rev-en-03 | bk-review | bearingkit:bk-review | security-review |
| rev-en-04 | bk-review | bearingkit:bk-review | none |
| rev-vi-01 | bk-review | bearingkit:bk-review | code-review |
| rev-vi-02 | bk-review | bearingkit:bk-review | none |
| rev-vi-03 | bk-review | bearingkit:bk-review | security-review |
| rev-vi-04 | bk-review | bearingkit:bk-review | none |
| rev-neg-01 | none | none | none |
| rev-neg-02 | bk-ship | bearingkit:bk-ship | none |
| ship-en-01 | bk-ship | bearingkit:bk-ship | none |
| ship-en-02 | bk-ship | bearingkit:bk-ship | none |
| ship-en-03 | bk-ship | bearingkit:bk-ship | none |
| ship-en-04 | bk-ship | bearingkit:bk-ship | none |
| ship-vi-01 | bk-ship | bearingkit:bk-ship | none |
| ship-vi-02 | bk-ship | bearingkit:bk-ship | none |
| ship-vi-03 | bk-ship | bearingkit:bk-ship | none |
| ship-vi-04 | bk-ship | bearingkit:bk-ship | none |
| ship-neg-01 | none | none | none |
| ship-neg-02 | bk-ops or bk-spec or none | bearingkit:bk-ops | none |
| plan-en-01 | bk-plan | bearingkit:bk-plan | superpowers:writing-plans |
| plan-vi-01 | bk-plan | bearingkit:bk-plan | superpowers:writing-plans |
| plan-neg-01 | bk-build | bearingkit:bk-build | none |
| close-en-01 | bk-close | bearingkit:bk-close | none |
| close-vi-01 | bk-close | bearingkit:bk-close | none |
| close-neg-01 | none | none | none |
| audit-en-01 | bk-audit | none | none |
| audit-vi-01 | bk-audit | bearingkit:bk-audit | none |
| audit-neg-01 | bk-db or bk-spec or bk-debug | bearingkit:bk-db | fullstack-dev-skills:database-optimizer |
| next-en-01 | bk-next | bearingkit:bk-next | none |
| next-vi-01 | bk-next | bearingkit:bk-next | none |
| next-neg-01 | none | none | none |
| test-en-01 | bk-test | bearingkit:bk-test | fullstack-dev-skills:test-master |
| test-vi-01 | bk-test | bearingkit:bk-test | none |
| test-neg-01 | bk-debug | bearingkit:bk-debug | superpowers:systematic-debugging |
| design-en-01 | bk-design | bearingkit:bk-design | artifact-design, frontend-design:frontend-design |
| design-vi-01 | bk-design | bearingkit:bk-design | frontend-design:frontend-design |
| design-neg-01 | bk-build | bearingkit:bk-build | none |
| setup-en-01 | bk-setup | bearingkit:bk-setup | mattpocock-skills:writing-for-agents |
| setup-vi-01 | bk-setup | bearingkit:bk-setup | mattpocock-skills:writing-for-agents |
| setup-neg-01 | bk-build | bearingkit:bk-build | none |
| ops-en-01 | bk-ops | bearingkit:bk-ops | superpowers:systematic-debugging |
| ops-vi-01 | bk-ops | bearingkit:bk-ops | none |
| ops-neg-01 | bk-build or bk-spec | bearingkit:bk-build | none |
| db-en-01 | bk-db | bearingkit:bk-db | superpowers:systematic-debugging |
| db-vi-01 | bk-db | bearingkit:bk-db | fullstack-dev-skills:database-optimizer |
| db-neg-01 | bk-spec or bk-build | bearingkit:bk-spec | none |
| map-en-01 | bk-map | bearingkit:bk-map | none |
| map-vi-01 | bk-map | bearingkit:bk-map | none |
| map-neg-01 | none | none | none |
| research-en-01 | bk-research | bearingkit:bk-research | none |
| research-vi-01 | bk-research | bearingkit:bk-research | none |
| research-neg-01 | none | none | none |
| perf-en-01 | bk-perf | bearingkit:bk-perf | mattpocock-skills:diagnosing-bugs |
| perf-vi-01 | bk-perf | bearingkit:bk-perf | superpowers:systematic-debugging |
| perf-neg-01 | bk-db | bearingkit:bk-db | fullstack-dev-skills:database-optimizer |
