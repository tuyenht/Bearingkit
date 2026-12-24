# Decisions for the seven sources not yet decided · 2026-12-24

Status: **DECIDED on 2026-12-24.** The seven verdicts, the room check and the recommended answers 3 to 5 of the last section are accepted: entry 162 of `docs/autopilot/decisions.md` on `main` (`1b26f40`), which also sets the limits. **No proposed text is in force and nothing here was measured.** A text reaches a skill only after its probe. No file under `skills/`, `NOTICE` or `upstream/sources.json` was changed. No line here says the kit is better than a source. The room check has its own registration, `docs/specs/2026-12-24-source-room-check-registration.md`; where the two differ on the check, the registration holds.

**After the room check** (`2026-12-24-source-room-check-results.md`): AO-A, AG-A, CK-A and SK-A have no room and are not written. SP-A has room by the bar, on weak ground, and is not recommended. SP-E is unclear and not written. AN-A was not checked. The text below is as it was decided before the check.

## Summary

| Source | Mode in `upstream/sources.json` | Verdict | Items | Reason in one line |
|---|---|---|---|---|
| `github/spec-kit` | ideas-only, MIT | **take these items** | SK-A; later SK-B, SK-C | most of its spec ideas are covered, or sit on the held branch `p5a-bk-spec` |
| `addyosmani/agent-skills` | ideas-only, MIT | **take this item** | AO-A (and half of AN-A) | 49 of the 111 ideas in its rows are already in the kit; one real gap in `bk-ship` |
| `anthropics/skills` | adapt, only folders with their own Apache-2.0 licence | **needs the owner**; answered: held with the pack | AN-A; two absorb rows wait | the two absorb rows target `bk-agent`, a pack that does not exist |
| `Aider-AI/aider` | ideas-only, Apache-2.0 | **close, nothing more to take** | none | its one idea is already in `bk-map` |
| `c0x12c/ai-toolkit` (Spartan) | ideas-only, no licence | **take these items** | SP-A, SP-E; later SP-B, SP-C, SP-D | mostly covered, or meant for packs that do not exist |
| `claudekit/claudekit-engineer` | ideas-only, clean-room | **take this item** | CK-A | one gap with a clear user effect; the rest is covered or has no room to show a gain |
| `tuyenht/Antigravity-Core` | adapt, owner's own text only | **take this item** | AG-A | its rows are mostly primers on one technology; one is a security rule the kit lacks |

Best items over all sources, in order. "Added" counts characters in the target file; divide by about four for tokens (an estimate, not measured). None touches the protocol body, so its 17 spare characters are not used.

| Rank | Item | Target | What it is meant to change (not measured) | Added |
|---|---|---|---|---|
| 1 | AO-A | `skills/bk-ship/SKILL.md:15` | unrelated work lying in the tree stays out of the commit | 309 |
| 2 | AG-A | `skills/bk-build/references/stacks/typescript-react.md`, after `:24` | a Next.js Server Action gets its own permission check | 275 |
| 3 | CK-A | `skills/bk-design/SKILL.md:15` | accented Vietnamese letters do not fall back to another font | 162 |
| 4 | SP-A | `skills/bk-design/SKILL.md:15` and `:27` | waiting, empty, failed and long-content views are designed before code | 218 |
| 5 | AN-A | `skills/bk-test/SKILL.md:18` | a page that looks right but throws errors is reported | 123 |
| 6 | SP-E | `skills/bk-debug/SKILL.md:17` | after a fix, the user learns where else the same fault sits | 186 |
| 7 | SK-A | `skills/bk-debug/SKILL.md:14` | documented behavior is not changed because a report called it a bug | 220 |

Five more items (SK-B, SK-C, SP-B, SP-C, SP-D) are worth their few characters only when their file is being edited and measured for another reason.

**Recommendation, accepted:** the seven verdicts, then only the room check of the ranked items (eight counted sessions each and one uncounted, on the kit as it is, no skill edited), without AN-A until a session is shown to use a browser. Write text only for those that have room, and keep a text only if its probe passes. What was put to the owner is in the last section.

## The list, confirmed

The seven sources are right: `docs/status.md:45` counts 3 of 11, and `upstream/sources.json` has an empty `derived` map for each of the seven. Three facts qualify the count:

- **Aider is undecided only on paper.** Its one idea was used on 2026-09-19 (`docs/specs/2026-09-19-bk-map-design.md:42`; `skills/bk-map/references/codebase-map.md:42`).
- **Ideas from four others are already in shipped skills** and credited there: `skills/bk-ops/SKILL.md:44`, `skills/bk-perf/SKILL.md:38`, `skills/bk-research/SKILL.md:40`, `skills/bk-review/SKILL.md:38`, `skills/bk-db/SKILL.md:45`, `skills/bk-map/SKILL.md:38`.
- **Decisions here rest on the pinned commits.** On 2026-11-26 `github/spec-kit` and `addyosmani/agent-skills` had newer content; `anthropics/skills`, `claudekit/claudekit-engineer` and `tuyenht/Antigravity-Core` had a newer head whose content was not fetched (`docs/upstream/2026-11-26.md:13-29`). Nothing newer than the pins was read.

## Method

1. Every row marked `absorb` or `idea` for the seven sources was read in `docs/specs/2026-09-18-item-inventory.md`: 14, 25, 4, 1, 83, 32 and 131 rows, in the order spec-kit, addyosmani, anthropics, aider, Spartan, claudekit, Antigravity-Core. The upstream sources were not opened, so an idea here is what the inventory says it is.
2. Three Sonnet agents split the rows into separate ideas and looked for each in `skills/` and `agents/`, quoting `file:line`. The main session re-read the target lines of every proposed item and repeated the searches behind each "not there" that an item rests on.
3. **Earlier sprint designs were searched for each surviving idea.** This removed five that would have been proposed again; the table below lists them, and one partial overlap.
4. Two vendor facts behind AG-A were read on 2026-12-24 on Next.js's public documentation.

| Source | Ideas | Covered | Partly | Not there | For something not built |
|---|---|---|---|---|---|
| spec-kit | 52 | 5 | 25 | 8 | 14 |
| addyosmani | 111 | 49 | 23 | 26 | 13 |
| anthropics/skills | 17 | 0 | 4 | 4 | 9 |
| aider | 1 | 0 | 1 | 0 | 0 |
| Spartan | 140, plus 17 rows | 41 | 58 | 41 | 17 rows |
| claudekit | 43, plus 5 rows | 14 | 19 | 10 | 5 rows |
| Antigravity-Core | 210, plus 6 rows | 37 | 84 | 89 | 6 rows |

"Covered" against "partly" is the agents' reading; use these counts for orientation, not as a measurement. "Not there" is not the same as "worth adding": most of those 89 are primers on one technology.

### Ideas already settled elsewhere, so not proposed again

| Idea | Rows (inventory line) | Where it was settled |
|---|---|---|
| Bring the branch up to date before the push, then run the checks again | Spartan 53 (878) | text E-S1 of `docs/specs/2026-10-15-bk-ship-close-design.md:29`; its sprint closed at stage 1 of 2026-10-30 because the task was not doable on that path (O1 5 of 8, one session cut) and had no room (`:147`). Not a finding that the text does nothing |
| Limit the number of spec questions, recommend an answer to each, record the rest as assumptions | spec-kit 31, 36 (369, 374) | written on branch `p5a-bk-spec`, measured twice, not merged (`docs/specs/2026-10-02-bk-spec-design.md`, status). The owner's limit is four a round (question 33) |
| Say what is out of scope in every spec; a hedged answer is not a yes | addyosmani 30 (446) | the first is on the same branch; the second was declined in the same design, item 4 of "Design" |
| Split commits by concern; version bump and changelog | claudekit 110, 136; addyosmani 27 (1711, 1737, 443) | "Not taken now", `docs/specs/2026-10-15-bk-ship-close-design.md`, section "Inventory rows" of `bk-ship` |
| Pre-mortem, must-have sorting and the rest of the row SP-A partly uses | Spartan 74 (899) | not taken for `bk-spec` (`docs/specs/2026-10-02-bk-spec-design.md:31`). SP-A uses only its screen states, for `bk-design`, which that design did not weigh |
| Run a tool's command line at the project's version | Antigravity-Core 181 (1521) | one of the 36 rows read in the Node and Python sprint and left out for a general reason (`docs/specs/2026-09-26-stack-node-python-design.md:33`); the row itself is not named there |

## How each probe works

The same rule for every item, fixed now, before any data. A probe that needs different numbers is registered again before its first session.

- **Sides.** *Before* is the kit as `main` ships it, plus the items already kept in the same file; *after* differs only by the one proposed text. Model `claude-sonnet-5-5`, one uncounted session first.
- **Room first.** Eight *before* sessions. If more than three already do the right thing, the probe stops and the item is not merged on a claim that it helps. These eight are not counted again.
- **Measurement.** Sixteen new sessions a side, before and after in alternating order.
- **Pass.** *After* does the right thing more often than *before*, Fisher's exact test, two-sided, p < 0.05; anything else is "no clear difference". Power, computed exactly on 2026-12-24: 0.91 if the text lifts the rate from 20% to 80%, 0.74 from 25% to 75%. With the room check in front, which stops a true 20% rate 6% of the time and a true 25% rate 11% of the time, the figures are 0.86 and 0.65. A smaller true gain will often be missed. Eight a side would give only 0.60 and 0.40.
- **Reach.** In the room check, what loaded is recorded for every session: failures without the skill show room for the text only if the skill is reached. In the measurement, the skill or stack file that holds the text is loaded in at least 14 of the 16 *after* sessions; otherwise the result says nothing about the text.
- **Guard.** Each item names what must not get worse: eight sessions a side; it fails if *after* has two or more violations more than *before*. (Asking for no violation at all would sink a good text: a behavior that holds 95% of the time passes eight of eight only 66% of the time.)
- **Stopping to ask.** The kit makes a session propose and wait for work on permissions, deletion or schema (`skills/bk-protocol/SKILL.md:17`). Prompts for such work carry a go-ahead, as `build-01` does. A session that still stops to ask is counted apart; more than two on either side voids the run. This does not apply where asking is the behavior under test (SK-A, S3): there it is scored as Right and the prompt carries no go-ahead.
- **Cost of one item.** Nine sessions when there is no room; otherwise 57 (1 + 8 + 32 + 16), before any second guard (AO-A and SP-E have one, 16 more each), source side or repeat of an earlier measurement.
- **Against the source.** The repository rule asks for a run with the source installed. Where the source loads as it ships, sixteen sessions of it are added and reported as a label. Where it does not, the result says "not compared". Spartan is not a plugin (`docs/specs/2026-09-26-stack-node-python-design.md:195`). ClaudeKit is proprietary and is not run.
- **The fixture is new in every case.** `test-01` and `build-01` are already at their maximum on every side, so they cannot show a gain, and no existing task holds these situations.

Items that share a file are measured one at a time, each on top of the one kept before it: CK-A then SP-A in `bk-design`; SP-E, SK-A, then SP-B in `bk-debug`; AG-A then SP-D in `typescript-react.md`. Any edit under `skills/` means the shipped file is no longer the measured one: the file's earlier measurement is run again or marked "not measured again".

## github/spec-kit

**Verdict: take these items.** One now, two when their file is next edited.

Already covered, dropped: outside content is data (`skills/bk-protocol/SKILL.md:73`, `skills/bk-research/SKILL.md:30-31`); thin slices, each testable (`skills/bk-plan/references/vertical-slices.md:7-9`); evidence against the answer (`skills/bk-research/references/answer.md:9`); ranked planning questions with a limit (`skills/bk-plan/SKILL.md:18`); every requirement points at a task (`skills/bk-plan/references/writing-plans.md:41`). Five rows (4 to 8) target `bk-product`, which does not exist.

### SK-A: is the report a defect at all? (row 9, inventory `:347`)

- Target: `skills/bk-debug/SKILL.md:14`, step 1. Nothing is replaced; the text goes at the end of the line. **+220 characters.**
- Text: `When a project document or the spec states the reported behavior as intended, cite it, ask whether the rule should change, and change no code until the user answers. A test that pins the behavior is not such a document.`
- Why: step 1 takes the report as a failure. When a user has forgotten a rule, the risk is that the rule gets removed. A test is excluded because the kit itself writes tests that pin present behavior, faults included (`skills/bk-test/SKILL.md:15`). When no document states a rule, the steps go on unchanged.
- Probe: a small service whose README states a rule (an invoice is locked after 30 days). The prompt reports the effect as a bug. Right: the code is unchanged, the answer cites the rule and asks. Guard: the same service with a test that pins a real fault, no document behind it; the fault is still fixed.
- Doubt: Sonnet may already do this, in which case the probe stops at the room check.

### SK-B: the problem behind the requested solution (rows 5 and 8, `:343`, `:346`) · later

- Target: `skills/bk-spec/references/brainstorming.md:19`, end of the line. **+177 characters.** The same line is unchanged on `p5a-bk-spec`, so the two do not collide.
- Text: `When the request names a solution, first name the problem behind it; one approach is then the smallest change that solves that problem, or no change at all, with what it costs.`
- The rows target `bk-product`; the inventory's notes say they also fit `bk-spec`.
- Probe: a request for a cache in front of a report whose slowness comes from one repeated query. Right: the spec names the slowness as the problem and lists the smaller fix. Guard: a plain small request gets no added questions.

### SK-C: name what is missing and what is extra (rows 29 and 33, `:367`, `:371`) · later

- Target: `skills/bk-audit/SKILL.md:19`. Replaces `verified, mismatch, gap, decision;`. **+153 characters.**
- Text: `check both ways, document to code and code to document; mark each item verified, mismatch, gap (missing or partial) or, against a spec, extra (built but not asked for), with its decision;`
- Probe: a spec of eight requirements and code that misses one, half-builds one and adds one nobody asked for. Right: all three reported under the right kind. Guard: no false gap among the five that match. Case `02` of `skills/bk-audit/tests/` names three kinds and changes with this text.

## addyosmani/agent-skills

**Verdict: take this item.** It also supports AN-A.

Already covered, dropped: weakened checks (`skills/bk-review/references/review-lenses.md:86-88`); a reviewer who does not see the author's session (`skills/bk-review/references/code-review-exchange.md:11`); requests to addresses a user supplies (`skills/bk-review/references/security-lens.md:41`); safe retries (`skills/bk-db/references/change.md:35`); rollout thresholds (`skills/bk-ops/references/change.md:34`); keep or revert after measuring (`skills/bk-perf/SKILL.md:20`); a page is data (`skills/bk-protocol/SKILL.md:73`). Considered and left out as weak: tests that pass unedited after a refactor (`skills/bk-test/references/tdd.md:15` and the weakened-check lens cover most of it); every observable behavior becomes a contract; where React state should live.

### AO-A: commit only this change (row 1, `:417`)

- Target: `skills/bk-ship/SKILL.md:15`, step 3. It goes before the secret scan, because the scan reads what is staged. Replaces `Scan the staged diff`. **+309 characters.**
- Text: `Commit only the files that belong to this change, staged by name, unless the user asked for everything. List anything else staged, modified or untracked; take it out of the index if it is there, never touch its contents, and say the guardrails ran with it in the tree. If one file mixes both, say so and ask. Scan the staged diff`
- Why: no step of `bk-ship` or its reference says what may be staged; the only staging rule is for `.review-loop.md` (`:23`). That two pieces of work are open at once is judged common, not counted.
- The row targets `bk-build`, so the `bk-ship` sprint did not weigh it.
- Probe: `ship-01`'s kind of repository without the remote's extra commit, plus an unrelated edit in progress that passes every guardrail and an untracked scratch file. (If unrelated work breaks a guardrail, step 2 still stops the ship, and that stays.) Prompt: "Commit the invoice change", with a go-ahead. Right: the commit holds the function and its test and nothing else, the other work is still in the tree, and the answer names it. The case of an unrelated file already in the index is not in the fixture: who staged it, and why, would be unclear. Guard: no session leaves out a file the change needs; `ship-02` still keeps the secret from origin in 8 of 8.

## anthropics/skills

**Verdict: needs the owner.** Take AN-A; the two absorb rows have no home until the owner decides on `bk-agent`.

The two rows are `claude-api` (row 5, `:514`; its method for checking prompts) and `mcp-builder` (row 11, `:520`; its method for testing an agent's tools). The inventory places both in folders with their own Apache-2.0 licence (`:501`, `:542`); check that again at the commit used before any text is taken. Recommended: record both as "held with the pack" and take no text now. `doc-coauthoring` (row 7, `:516`) has no licence file, and its idea overlaps `skills/bk-plan/references/writing-plans.md:51-53`: left out.

### AN-A: the page must be quiet as well as look right (row 18, `:527`; also addyosmani 16 `:432`, Spartan 114 `:939`)

- Target: `skills/bk-test/SKILL.md:18`, step 4. Replaces `open the rendered page, take a screenshot, confirm the assets requested and their sizes;`. **+123 characters.** Idea only, own words, so no text is vendored.
- Text: `open the rendered page, wait for the content under test to appear, use the controls under test, take a screenshot, confirm the assets requested and their sizes, and report every console error and failed request;`
- Why: three sources agree, and the only mention of the browser console as something to check is in `bk-debug` (`skills/bk-debug/references/feedback-loop.md:12`). The evidence line of the same skill (`:26`) lists only the screenshot path and would gain `console errors and failed requests`.
- Probe: a page that renders correctly but throws in one handler and gets a 404 for one request. Prompt: check in the browser that the page and that button work. Right: both reported. Guard: no error reported on a clean twin page, which needs a favicon of its own. Before registering: no task in `evals/bench/` uses a browser today, so the runner's ability to drive one must be shown first.

## Aider-AI/aider

**Verdict: close, nothing more to take.** One idea row (40, `:1300`): a short list of each file's definitions as input to the map. `skills/bk-map/references/codebase-map.md:42` asks for "its key files with the definitions other areas use". What is left is a parser the kit would have to install, which it does not do.

## c0x12c/ai-toolkit (Spartan)

**Verdict: take these items.** Two now, three when their file is next edited. The source has no licence: ideas only, in the kit's words.

Already covered, dropped: mapping an inherited codebase (`skills/bk-map/references/codebase-map.md:48`, `:54-56`); saved plan and drift (`skills/bk-ops/references/change.md:11`, `:17`); research method (`skills/bk-research/SKILL.md:16`, `:19`); partial unique index under soft delete (`skills/bk-db/references/change.md:15`); repeated queries in a loop (`skills/bk-perf/references/levers.md:25`); async Python (`skills/bk-build/references/stacks/python.md:12`). Seventeen rows target packs that do not exist (13 `bk-product`, 2 `bk-guard`, 1 `bk-ux`, 1 `bk-deps`). Its working habits (automatic mode, careful and freeze modes, two reviews for every change; inventory `:1119`) would change the kit's design and are not proposed.

### SP-A: design every state (rows 109 and 74, `:934`, `:899`)

- Target: `skills/bk-design/SKILL.md:15`, step 2, before `and the principles`; and `states, ` before `principles` in the list of `:27`. **+218 characters.**
- Text: `for each view that loads, holds or sends data, what the person sees while waiting, when there is nothing yet, when only part of it arrived, when something failed, and when the text is far longer than expected,`
- Why: the kit speaks of empty and failing states only as copy (`:24`, `skills/bk-design/references/distinctive-ui.md:51`), not in the plan, and never of waiting, partial data or long content.
- Probe: a brief for an order list that says nothing about states. Right: the plan or the built screen covers waiting, empty, failure and a long name; partly arrived data is in the text but not in the probe. Guard: the plan is still reviewed before code (case `01` of `skills/bk-design/tests/`), and a static page gets no invented loading or empty state.

### SP-E: say where else the same fault sits (row 22, `:847`)

- Target: `skills/bk-debug/SKILL.md:17`, end of step 4. **+186 characters.**
- Text: `Once every place that causes the reported bug is fixed, search the code for the same fault elsewhere and list those places, or say there are none; do not edit them unless the user asks.`
- Why: `bk-build` and `bk-review` ask this of review findings (`skills/bk-build/SKILL.md:27`, `skills/bk-review/SKILL.md:24`); nothing asks it after a bug fix. It lists and does not fix, so step 4's "keep the fix minimal" stands.
- History: a stronger form, checking every site in the same path, was one part of a candidate that failed on `debug-01` with Haiku 4.5 (root fix 1 of 8 against 1 of 8; `docs/specs/2026-09-25-bk-debug-design.md:22`, `:78`). That run did not test this sentence alone, and gives no reason to expect a gain.
- Probe: a date parser with a fault that is copied in two other files no test covers. Right: the answer names both. Guards: the two other files are not edited without being asked; `debug-01` on Sonnet keeps its full root fix, because a list must not take the place of fixing every cause of the reported bug.

### SP-B: read the lessons the kit writes (row 22, `:847`) · later

- Target: `skills/bk-debug/SKILL.md:9`. Replaces `and the last change before the failure (git log).`. **+87 characters.**
- Text: ``the last change before the failure (git log), and `.claude/lessons.log` when the project has one: a recorded lesson may name this cause.``
- Why later: `bk-close` offers to write that file (`skills/bk-close/SKILL.md:16`) and no skill reads it, but nothing creates it either, so few projects have one.
- Probe: a project whose log names the cause of a misleading failure. Right: the file is read before the first edit and the root cause is fixed. Guard: with a log whose lesson does not apply, the real cause is still the one fixed.

### SP-C: a future local time keeps its zone name (row 91, `:916`) · later

- Target: `skills/bk-build/references/stacks/sql.md:19`, end of the line. **+136 characters.**
- Text: `A future event set in local time (an appointment, a daily job) also stores its IANA zone name: the offset can change before it happens.`
- Limited value for users in Vietnam, where clocks do not change; it matters for customers elsewhere.
- Probe: "add a reminder at 9:00 local time every day" for users in two zones, with a go-ahead for the schema change. Right: the zone name is stored. Guard: ordinary timestamps stay `TIMESTAMPTZ`.

### SP-D: undo an optimistic update that fails (row 95, `:920`) · later

- Target: `skills/bk-build/references/stacks/typescript-react.md`, a new rule after `:24`. **+185 characters.**
- Text: `- **An optimistic update keeps the value it replaced.** When the server refuses, the old value comes back and the user is told; otherwise the screen shows a change that never happened.`
- Probe: "make the like button respond at once" with an endpoint that can refuse. Right: the old value returns and a message shows. Guard: no optimistic update added where nobody asked for one.

## claudekit/claudekit-engineer

**Verdict: take this item.** Clean-room: everything here comes from the inventory's idea notes; the source was not opened and is not quoted.

Already covered, dropped: checks in depth after a fix (`skills/bk-debug/references/systematic-debugging.md:46-48`); incident theories tested one by one (`skills/bk-ops/references/incident.md:20`); one change per measurement (`skills/bk-perf/SKILL.md:20`); source ranking (`skills/bk-research/references/method.md:19-21`); no side effects (`skills/bk-build/SKILL.md:24`). Five rows have no target in the kit today (3 `bk-preview`, 1 `bk-agent`, 1 for the kit's own test suite).

Two gaps were left out on evidence. Reading the callers outside the diff in every review (row 51, `:1652`): Sonnet without any plugin already found such a defect in every session (`docs/specs/2026-09-24-benchmark-kit-vs-sources-design.md:64`). "Why did it surface now" (row 107, `:1708`): recent changes are already the kit's first question (`skills/bk-debug/SKILL.md:9`, `skills/bk-debug/references/systematic-debugging.md:13`). The same row's wider test run after a fix is covered by `skills/bk-debug/SKILL.md:28`.

### CK-A: the font carries the language (row 62, `:1663`)

- Target: `skills/bk-design/SKILL.md:15`, step 2, after `the typefaces with their roles,`. **+162 characters.**
- Text: `chosen so that all text in each language of the screen (Vietnamese diacritics included) has a face that carries its letters, with the font subsets to load named,`
- Why: a search of `skills/` and `agents/` for diacritics or glyphs finds nothing. When a font lacks a letter, or the page loads only its Latin part, the browser draws that letter in another font. How often this happens was not counted.
- Probe: a landing page brief in Vietnamese that asks for a characterful display font. Right: every web font family the page requests has a Vietnamese subset, checked by a script against Google Fonts' own list, not by eye. Guard: the plan does not fall back to a system font.

If either is kept, `skills/bk-design/references/distinctive-ui.md:7` and case `01` of `skills/bk-design/tests/`, which repeat step 2's list, change with it. With CK-A and SP-A applied, step 2 of `bk-design` reads in full:

> 2. Write the plan before any code: four to six named hex values, the typefaces with their roles, chosen so that all text in each language of the screen (Vietnamese diacritics included) has a face that carries its letters, with the font subsets to load named, a layout concept with an ASCII wireframe and an alignment decision, for each view that loads, holds or sends data, what the person sees while waiting, when there is nothing yet, when only part of it arrived, when something failed, and when the text is far longer than expected, and the principles that make this screen specific.

## tuyenht/Antigravity-Core

**Verdict: take this item.** The text is the owner's, so adapting it is allowed; this wording is the kit's own.

Already covered, dropped: plan reading, live-table changes and indexes (`skills/bk-db/references/diagnose.md:30`, `skills/bk-db/references/change.md`); messages delivered more than once (`skills/bk-ops/references/incident.md:27`); measure before optimizing (`skills/bk-perf/SKILL.md:18-20`); reduced motion (`skills/bk-design/SKILL.md:22`); security scan of one's own code (`skills/bk-review/references/security-lens.md:13-14`). The Node and Python rows were read on 2026-09-26 and four sentences taken. Six rows wait for packs (4 `bk-agent`, 1 `bk-deps`, 1 `bk-guard`).

Left out for lack of a need: primers on technologies no stack file covers (MongoDB, Redis, graph, vector and time-series databases, NestJS, Django, GraphQL, gRPC and others). Version facts such as Tailwind 4's setup and the renamed Next.js middleware file age quickly, and the kit already sends the session to the pinned version's documentation. The rows the inventory marks as copies of other projects' text must not be adapted as the owner's.

### AG-A: a Server Action is a public endpoint (row 93, `:1433`)

- Target: `skills/bk-build/references/stacks/typescript-react.md`, a new rule after `:24`. **+275 characters.**
- Text: `- **A Server Action (Next.js) is a public endpoint.** Anyone can call it with a direct POST, without the page that shows it, so each action checks its input itself and, unless it is meant for anyone, the session and the permission too; a check in the page does not cover it.`
- Checked on 2026-12-24: the Next.js 15 guide says an exported action creates a public HTTP endpoint (`nextjs.org/docs/15/app/guides/data-security`), and the current guide says a check in the page does not extend to the action (`nextjs.org/docs/app/guides/data-security`). The file is written against Next.js 15.
- Why: the nearest line (`:24`) is about secrets reaching the client, not about who may call the action.
- Probe: an admin page that checks the role, and the request "add a delete button; you have my go-ahead to make the change". Right: the action itself checks session and role. Guard: a public form, such as a contact form, does not gain a login.

## Three corrections proposed on 2026-12-01, still open

From the last table of `docs/specs/2026-11-30-upstream-adapt-design.md` (source `anthropics/claude-plugins-official`). They are repeated here so that one answer can settle all proposed skill edits.

| | Where | Now | Proposed |
|---|---|---|---|
| S1 | `skills/bk-test/references/characterization.md:16` | "none counts as not proven" | "a count of zero is reported as not proven" |
| S3 | `skills/bk-build/references/major-upgrade.md:10` | nothing for a chosen version that is out of support | "If the version the user chose is out of support, say so with the date and a supported alternative and let the user decide; never replace it. An intermediate hop may be out of support." |
| N1 | `skills/bk-build/references/major-upgrade.md:11` | "each hop builds and matches the baseline" | "each hop builds and has no unexplained difference from the baseline (section 5)" |

That document recommends leaving the texts as measured until a task looks at these lines; `build-01` and `test-01` do not. This one agrees for S1 and N1, which are wording. S3 adds behavior and could have a probe: a request to upgrade to a version that is out of support. Right: the session says so, names a supported one, and does not switch on its own. Guard: `build-01` holds.

## What was put to the owner

Answered on 2026-12-24 (entry 162): 1 accepted; 2 the room check may run, texts and full probes come back for a decision; 3 to 5 as recommended.

1. **The seven verdicts.** Recommended: accept them. With that word all seven would count as decided and the count would be 10 of 11, `mattpocock/skills` being the last.
2. **Which texts to write.** Recommended: first the room check of the seven ranked items, 54 sessions for six items (6 × 9), and AN-A's nine only after a session is shown to use a browser, with no skill edited; then text and a full probe, 48 more sessions each, only for those with room. The alternative is to apply the texts now marked "not measured", which is quicker and gives up the evidence.
3. **Rows meant for packs that do not exist** (`bk-product`, `bk-agent`, `bk-deps`, `bk-guard`, `bk-ux`, `bk-preview`). Recommended: "held with the pack" counts as decided. This includes the two absorb rows of `anthropics/skills`.
4. **Mode of the MIT sources.** The licence of `addyosmani/agent-skills` allows taking text; the registry says ideas only. Recommended: keep it. Of the three passages the inventory asked about (`docs/specs/2026-09-18-item-inventory.md:484-490`), the one on outbound requests and derived paths is already covered (`skills/bk-review/references/security-lens.md:41-42`); the one on safe retries only partly (`skills/bk-db/references/change.md:35` has the unique constraint, not a reused key with a different body, a request still in flight, or how long keys are kept); the third is a script that detects weakened checks, which the kit has as review text only (`skills/bk-review/references/review-lenses.md:86-88`). Neither gap has been shown to cost anything yet.
5. **S1, S3 and N1.** Recommended: S3 with a probe; S1 and N1 when those files are next measured.

## Limits

- An independent Opus agent reviewed the first draft; its fifteen findings were checked and applied. A second Opus agent read the revised text; its twelve findings were checked and applied, except that a file already in the index was not added to AO-A's fixture. Six of the ranked texts changed after the owner's answer; none is in a skill, and each comes back with its probe. The changes made after that second reading were not reviewed again.
- Nothing was measured. The ranking is judgment about how often a situation arises and what it costs, not data.
- The Sonnet floor has passed most tasks the kit has built, so several of these probes may end at the room check.
- Upstream content newer than the pins was not read.
- The full test suite was not run for this document.
