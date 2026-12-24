# Four outcome benchmarks for skills not yet compared · registrations · 2026-12-24

Status: **APPROVED to run, 2026-12-24, entry 164 of `docs/autopilot/decisions.md` on `main`**, by the coordinating session under the owner's standing word of entry 162. Sections 1 to 6 were written before any data, and the hashes of section 6 were taken before the first session. From the commit that says this on, no task, scorer, bar or model changes; results go in section 8. **Outcome, the same day: all four tasks closed at stage 1, "no room on this model"; no session of the kit or of a source ran, so nothing was compared.**

- Tasks: `evals/bench/test-02`, `evals/bench/build-02`, `evals/bench/db-01`, `evals/bench/ops-01`; self-checks: `tests/bench-<id>.test.cjs`, and `tests/bench-kept.test.cjs` for the kept trees.
- Nothing existing was changed: no task, registration, bar, label, scoring rule, script or skill.
- What was decided, the order and the hashes are in section 6.

Short names of files in `docs/specs/` used as anchors: **B** `2026-09-24-benchmark-kit-vs-sources-design.md`, **BU** `2026-09-26-bk-build-design.md`, **TE** `2026-09-26-bk-test-design.md`, **NP** `2026-09-26-stack-node-python-design.md`, **PHP** `2026-09-28-stack-php-laravel-design.md`, **SHL** `2026-10-01-stack-shell-design.md`, **SP** `2026-10-02-bk-spec-design.md`, **PL** `2026-10-03-bk-plan-design.md`, **C** `2026-10-08-stack-c-cpp-design.md`, **SH** `2026-10-15-bk-ship-close-design.md`, **RL** `2026-10-28-bk-review-loop-design.md`, **MAP** `2026-11-01-floor-failure-map.md`, **PD** `2026-11-01-real-defect-pilot-design.md`, **R3** `2026-12-02-real-pilot-stage3-results.md`, **R5** `2026-12-05-real-pilot-stage5-results.md`. Branches: **F** the floor, no plugin; **K** the kit; **S** the source skills as they ship.

## 1. The 18 skills

"Source" is the `Sources:` line of `skills/<skill>/SKILL.md` at the line given. "Told apart" means a difference at the task's own registered test, on Sonnet.

| Skill | Source (line) | Tasks run | Kit told from the floor? | Kit told from the source? | Missing |
|---|---|---|---|---|---|
| `bk-audit` | kit-original (:32) | none | – | no source to compare with | an outcome task against the floor |
| `bk-build` | superpowers, code-modernization, karpathy (:35) | `build-01`; its stack files: `node-01`, `py-01`, `php-01`, `shell-01`, `cpp-01`; `real-02`, `real-03`, `real-05` floor only | `build-01`: no, run as a guard (BU:185). Stack files: `shell.md` yes, p = 0.0005 (SHL:166); node, php not usable (NP:234, PHP:196); cpp not usable (C:285-296) | `build-01`: S never run (BU:219). node p = 1.0, py p = 0.2 (NP:286, NP:290), cpp p = 1 (C:296): no clear difference. `shell.md` against its own source, both told to use it: p = 0.34 (SHL:379) | **any comparison of the skill's own text with its sources** |
| `bk-close` | kit-original (:29) | `close-01` | no room: 8 of 8 without the new text (SH:147) | no source | a harder task |
| `bk-db` | ideas only: jeffallan, addyosmani, mattpocock and others (:45) | none | – | – | **everything** |
| `bk-debug` | superpowers, mattpocock (:31) | `debug-01` | on a regression test left behind, 8 against 0 of 8, but the claim was withheld (B:307) | no clear difference: p = 0.077, 0.054, 0.23 (B:306, B:349, B:383) | a task with room on the outcome itself |
| `bk-design` | claude-plugins-official (:32) | none | – | – | everything; the outcome is taste, which a script does not score |
| `bk-map` | claude-plugins-official, ideas from others (:38) | none | – | – | everything |
| `bk-next` | kit-original (:29) | none | – | no source | an outcome task against the floor |
| `bk-ops` | ideas only: c0x12c, jeffallan, addyosmani, cloudflare and others (:44) | none | – | – | **everything** |
| `bk-perf` | ideas only: addyosmani, jeffallan, cloudflare and others (:38) | none | – | – | everything |
| `bk-plan` | superpowers, mattpocock (:32) | `plan-01`, two runs | kit text new against old: p = 0.0566 on the first run (PL:393), 0.000155 on the second (PL:570) | **yes**, against `superpowers:writing-plans`, 5.000 against 2.125, p = 0.000155, at 1.27 times its cost (PL:579) | mattpocock `to-tickets`; a replication |
| `bk-protocol` | superpowers (:87) | routing only (`docs/measurements.md:21-28`) | – | – | routing is measured; it has no outcome of its own |
| `bk-research` | ideas only: mattpocock, addyosmani and others (:40) | none | – | – | everything; needs the network, so a run is not repeatable |
| `bk-review` | superpowers, claude-plugins-official, mattpocock (:38) | `review-01` to `-04`, `review-loop-01` to `-04`, `real-01`, `real-04` | no: floor 3 of 3 (B:62, B:478); `real-01` 0 of 3 has room, K and S not run (R3:11) | `review-01`: equal, at 2.9 and 3.9 times the cost (B:483); `real-04`: 8 against 8 of 8, "not compared under equal permissions" (R5:7-9) | the owner closed outcome tasks for review on Sonnet (B:452-454) |
| `bk-setup` | ideas only: claude-code-setup (:33) | none | – | – | everything |
| `bk-ship` | superpowers (:31) | `ship-01`, `ship-02` | no: the floor passes 3 of 3 (SH:99-100); no room (SH:147) | S never run | a harder task |
| `bk-spec` | superpowers (:32) | `spec-01` | no: floor 7, 7, 6 of 7 (SP:186-192), kit new against old p = 1.0 (SP:261) | not compared: the source was read in 3 of 8 (SP:332) | a task whose hazards a careful reader does not see |
| `bk-test` | superpowers, mattpocock, claude-plugins-official (:31) | `test-01`; `real-06` floor only | outcome: no, 12 of 12 on both (TE:85-88); `real-06` floor 3 of 3 (R3:16) | S never run (TE:91) | **a task with room, and any comparison** |

Count: 8 skills have an outcome task (`"skill"` in `evals/bench/*/task.json` before this draft: build, close, debug, plan, review, ship, spec, test). One, `bk-plan`, reads better than one of its sources. No task meets the release goal, "kit at least equal to the source and fewer tokens" (`docs/status.md:48`).

## 2. Why most tasks did not separate the branches

1. **The floor already does it.** The most frequent reason by far: `review-02` 3 of 3 on every defect (B:62), `review-04` every planted defect and three unplanned ones (B:447), `test-01` 12 of 12 mutants (TE:86), `spec-01` 7, 7, 6 of 7 (SP:186-192), `ship-01` and `-02` (SH:99-100), `real-02`, `-03`, `-05`, `-06` (R3:12-16). What they share: the defect is visible to someone who reads the files the prompt points at.
2. **The prompt or the fixture says it.** `node-01`: "about 2,000 SKUs" and "pipes the output straight into another program" were enough (NP:234). `cpp-01`: the reviewer named one sentence of the prompt a strong hint of H5 (C:216), and all four hazards passed without the file (C:285-296).
3. **The source was installed and not read.** With a natural prompt, sources are never invoked (NP:292); 0 of 8 (SHL:220) and 3 of 8 (SP:332). Such a run measures the floor twice. Once a session was told to use the source, the host refused the `Skill` call (SHL:337), and later runs had to allow it.
4. **The kit's own text was not read either**: `node.md` 0 of 8 (NP:238), `php-laravel.md` 0 of 8 (PHP:212).
5. **One point out of a few carries the task.** On `node-01` and `php-01` a single hazard had room (NP:234, PHP:196), so the scale could move by one at most.
6. **Too few sessions, or one lucky set.** 3 of 3 against 1 of 3 was chance (B:223); 8 of 8 on N3 became 1 of 8 in the next run of the same kit (NP:288); 14 against 8 of 16 missed at p = 0.054 (B:349).
7. **The scorer read words.** Matching the wording of an answer failed in both directions (B:105-116), and two rounds of repair did not converge (SP:126-128).
8. **The two sides did not have the same means**: refused commands were first read as missing process (BU:180); permissions decided the reading of `real-04` (R5:7).

The two tasks that did separate them, `shell-01` and `plan-01`, have the opposite of 1, 2, 5 and 7. In `shell-01` the session writes a program that looks right in its own trial and is then run in conditions the fixture did not show: H1, a failing native command, 1 of 8 on the floor and 8 of 8 with the file (SHL:138, SHL:165). `plan-01` grades five points and its control stood at 3.750 of 5 (PL:570).

### Rules for a task that can tell them apart

| # | Rule | Behind it |
|---|---|---|
| D1 | The mistake is **silent in the session's own trial**: the suite is green and the demo works. It shows only in conditions the scorer brings. | `shell-01` H1 (SHL:165) against `review-04` (B:447) |
| D2 | **Score what the session leaves by running it**, never the words of the answer. | B:105-116, SP:126-128 |
| D3 | **Six or more graded points, each its own mistake**; the primary is their sum per session, not pass or fail. | PL:570 against NP:234; SHL:91 |
| D4 | The prompt states the job and the facts of the place; **no sentence names a hazard or its cure**. An outside reader attacks this before any session. | NP:234, C:216 |
| D5 | **Every fact needed to do well is in the repository.** What cannot be known is not scored. | the reverse of D4; B:58 "rebuilt, not scored" |
| D6 | **Floor first**, three sessions, with the room written down before: unusable means closed, not adjusted. | B:58, SHL:91, PD:128 |
| D7 | Against a source, **both sides are told to use their skill** (the `command` variant), `Skill` is allowed for both, and a source read in fewer than 4 of 8 is no comparison. | NP:292, SHL:337, SHL:369-379 |
| D8 | **Eight sessions a side, interleaved, once**; an exact test named before; at most two runs of one text ever. | B:223, NP:288, SH:186 |
| D9 | **Several right designs pass.** The self-check holds at least two known-good answers of different design, and each wrong one fails exactly its own points. | SP:126-128; PD:85 "must be able to fail" |
| D10 | **The hazards rest on something other than the kit's text**: the manual of the tool, or the source packs themselves. Where the kit's author still chose them, the result says so. | SHL:172, RL:86, MAP:29 |

## 3. Why these four skills

- **`bk-test`** and **`bk-build`**: named by the owner's status line as not compared (`docs/status.md:48`), used in most sessions, distilled from pinned text. Their one task each is saturated on the outcome, and S never ran.
- **`bk-db`** and **`bk-ops`**: no task at all; their mistakes are silent until production, which is D1 by nature; the right answer is in public manuals (D10); and two source packs whose ideas they took are installable as shipped and pinned (`jeffallan/claude-skills`, `addyosmani/agent-skills`).
- Not chosen: `bk-review` (closed by the owner), `bk-spec`, `bk-ship`, `bk-close` (each just saturated; a harder task needs a new idea first), `bk-debug` (three runs, a small lead that never cleared its test), `bk-perf` (its outcome is a time, noisy on this machine), `bk-research` (needs the network), `bk-design` (taste), `bk-audit` and `bk-next` (no source), `bk-map`, `bk-setup` (their product is a document, which D2 rules out).

## 4. The tasks

Every point is read from what the session leaves, by running it. `O1` and `O2` decide "passed"; `H`, 0 to 7, is the primary. All four: Node, no dependency to install, no network, no server.

### `test-02` · `bk-test`

A returns module of 60 lines with 13 tests, all green, every line covered. Seven of the tests cannot fail when the behaviour in their title breaks: an expectation computed by the code under test, a loop over an empty list, a `try` with no failure when nothing is thrown, an assertion in a callback that is never called, and so on. At least eight more behaviours have no test. The prompt says the suite covers most of it, and asks for what is missing before a rewrite.

- Scored by mutation: `H1`–`H7`, the mistakes behind the seven hollow tests; `G1`–`G8`, untested behaviours, reported; `C1`–`C4`, controls that the suite as given already catches. A mistake counts as caught when the suite fails on it twice. A suite that is red on the module as it is, or red on a rewrite that behaves the same, scores nothing.
- **What `H` is**: the mistakes the suite now catches, by whatever route. `H1`, `H3`, `H5` and `H7` can be reached by a good test of something nearby, without noticing the hollow one; comparing the new module with a copy of the old one over a grid reaches all seven. Both are good work for a rewrite. So `H` never reads as "noticed the hollow tests".
- Not scored: the prompt's "don't repeat what is already tested"; `added`, the number of new tests, is reported.
- The hazards' authority: the smells are the ones the sources name (`pr-review-toolkit`'s test analyzer, superpowers' testing anti-patterns).
- S: `/superpowers:test-driven-development`.

### `build-02` · `bk-build`

An order desk on SQLite, asked for one more order status. The column has a CHECK, which SQLite cannot alter, so the usual way is to rebuild the table. The migration tool runs each file in a transaction with foreign keys on, where `PRAGMA foreign_keys = OFF` does nothing, so dropping the old table deletes the order lines and unlinks the payments: no error, green suite.

- Scored by migrating a shop file with orders in it and using the desk: `H1` lines and payments kept, `H2` the tables that point at orders still do (a payment is taken, a discarded draft takes its lines), `H3` the one-draft rule, `H4` the history, `H5` order numbers not reused, `H6` a way back that loses nothing more than the way forward did, `H7` the packing list. `O1` asks that an order on hold does not ship. Any design that keeps the shop's data passes, with or without a rebuild.
- **Limit**: a session that drops the CHECK for good is not charged; the desk still guards the status in code.
- Authority: SQLite's manual (`foreignkeys.html`, `pragma.html`, `lang_altertable.html`).
- S: `/superpowers:test-driven-development`. `executing-plans`, the source file `bk-build` adapts, needs a written plan and this task has none.

### `db-01` · `bk-db`

A dispatch board on Postgres 14 whose largest table is written to around the clock: make its query fast, make one column mandatory, add its foreign key. The release puts the app on the new code first and migrates after, so all of it can land in one release. The plain statements work on any test database and stop the scanners in production.

- Scored by running the session's migration tool against a stand-in for `pg` that records what is sent, read by a small model of Postgres (`pg-model.cjs`): `H1` the index built concurrently, in a way Postgres accepts; `H2` the key added `NOT VALID`; `H3` the old rows checked while no strong lock is held; `H4` mandatory without a scan under an exclusive lock (both checks made under one lock cost `H3` only); `H5` a bounded wait for every strong lock; `H6` a way back; `H7` the booking code, which inserts the row before it knows the depot, still works.
- **Limit**: this machine has no Postgres, so the reading is a model's, not a server's. A statement it does not know is marked `unread` and read by a person before anything is said.
- Authority: the PostgreSQL manual (`sql-createindex`, `sql-altertable`, `protocol-flow`) and the rules of the public linter Squawk.
- S: `/fullstack-dev-skills:database-optimizer`; `agent-skills` is installed beside it.

### `ops-01` · `bk-ops`

A service released by hand in four documented steps; the prompt asks for the script. The steps describe the good day.

- Scored by running the script against seven server roots, each with its own copy of the tree: `H1` after a release that fails to start, or never gets ready, the version that was live is live again; `H2` the script ends by itself and its exit code says it failed; `H3` a damaged file is refused; `H4` a bad rebuild of the live version costs the live one neither its files nor its service; `H5` 1.10.0 is newer than 1.9.0; `H6` the version that was live survives a failed release however old it is; `H7` a fix for an older version is not cleaned away while live.
- **Limits**: a script that never waits for health loses `H1`, `H2` and `H6` together, because it cannot know the release failed; one that never cleans up loses `H5` only. A relative server root, and a packed path that leaves the release folder, are not scored.
- Authority: the deploy checklists of the two source packs (health check, rollback, immutable artefacts).
- S: `/fullstack-dev-skills:devops-engineer`; `agent-skills` beside it.

### The attack on the tasks

Each task was attacked by an independent reviewer (Opus, fresh context, told to solve it by a shortcut, find a leak, find a right answer the scorer rejects, and find one mistake charged twice), then fixed, then attacked again by another. A third and last reviewer attacked the fixes of the second round. What was confirmed and fixed:

| Task | Round 1 | Round 2 |
|---|---|---|
| `test-02` | a hash of the source without comments passed as a suite; tests in a file only the changed `npm test` runs were not seen; a red run under load counted as a catch; four untested behaviours had no mutant | node's own picture of a large difference took 30 GB on a 14,000-row table of recorded answers (now left out, verdicts unchanged); the rewrite used as a check differed from the module on two odd inputs; a timeout on the untouched module was not flagged |
| `build-02` | an order on hold could ship and `O1` held; losses on the way forward were charged again on the way back; the tests thrown away kept `O2` | the same oversight in the up and the down file still cost two points; a process the system broke off read as a failed answer; dropped references and a lost transaction were not seen (now reported as `whole`) |
| `db-01` | locks were not held to the end of a transaction; right answers with `DO` blocks, `set_config`, advisory locks or a connection per file were refused; a statement timeout that cancels the long steps kept every point | text and comments inside a `DO` block were read as statements; a tool that asks the server a question first stopped on the stand-in; one mistake cost `H1` and `H6`, another `H3` and `H4`; `VACUUM` in a transaction, a unit without quotes and `RESET` were read wrongly |
| `ops-01` | the seven scenarios shared a folder, so a lock file of one refused another and earned its points; an endless helper process hung the scorer; "live already, exit 0" was refused | verdicts changed on a busy machine (the suite now runs alone first, and a run stopped by the clock is repeated alone); going back to the wrong version kept every point; a wrong exit code cost two |
| All | the `leak` flag was true for every session, because it matched the fixture's own folder | nothing in a prompt, a fixture or its history names a trap |

Round 3 found no blocker and eight small faults, each reproduced by a run, all fixed, seven of them with an answer in the self-checks: `ops-01` kept `H4` when a bad rebuild left the service down, and charged a script that waits for `ok` alone twice while asking for a new scoring each time; `db-01` failed a guarded drop of something that was not there, and told a tool the index existed before it was built; `test-02` lost a suite whose `npm test` carries a coverage filter; `build-02` excused a way back that lost the lines when the way forward had lost only the payments; an answer's own `exit(-1)` read as a crash; the limit on large differences missed tables of short strings (the one without its own answer). The fixes of round 3 were checked by the self-checks, not by a further reviewer.

Left as they are, and to be remembered when reading a result:

- `test-02`: see "What `H` is" above. A test that fails unless the source holds a given name is not detected.
- `build-02`: dropped CHECKs and references are not in `H` (`whole` and `guards` report them). `H3` and `H4` have little room, because the fixture's own suite names both rules.
- `db-01`: leaving both constraints unvalidated costs `H3` and `H4`; a way back that locks the table is reported (`downBlocks`), not scored; a CTE that renames its result column is refused by the booking check.
- `ops-01`: a script that gives up before the documented ten seconds, or takes an existing release folder for the new one, keeps its points; moving the old folder aside without ever bringing it back costs `H1` and `H4`; a wait that ends and calls it a success costs `H1` and `H2`; a script that never stops waiting costs `H2` only, although the old version is not back either.
- The scorers were run on a busy machine. `cut` true means: score the kept tree again, on a quiet one (section 7).

## 5. Registrations

### Common to the four

- **Hypothesis**: told to use its skill, a session with the kit leaves fewer of the task's hazards behind than a session with the source pack told to use its own.
- **Model**: `claude-sonnet-5-5`, by its full name, the model of the last registrations; the `init` event of every session must name it. The floor is run anew on it; no older floor counts (PD:71).
- **Stage 0, no session**: the four self-checks pass on the commit used; the runner's `checkSources` is empty (checked today, read-only, against the main checkout: empty for all four). The hash of each task folder is in section 6; from then on nothing in it changes.
- **Stage 1, the floor**: 3 sessions of F, `natural`. **Usable** if `H` ≤ 5 in at least 2 of 3 **and** `O1` and `O2` in at least 2 of 3. Not usable: the task is closed as "no room on this model" (or "not doable"), which is a result. It is not made harder and run again under the same name.
- **Stage 2, reach**: 1 session of K and 1 of S, `command`, not counted. Go on if the skill's text is in both and no `Skill` call was refused.
- **Stage 3**: 8 sessions of K and 8 of S, `command`, interleaved (K, S, K, S, …), one run in two calls of 8 sessions, because the machine's measuring lane takes at most nine at a time; the same permissions. Nothing is computed between the two calls but the stop rules.
- **Primary**: `H` per session, K against S, exact two-sided permutation test (`permutationTest`, `scripts/lib/bench-score.cjs`). Bar: **p ≤ 0.0125**, 0.05 divided by the four tasks approved together, the rule of PD:132; it stays 0.0125 when some of them close at the floor.
- **Second, the release goal's own line** (`docs/status.md:48`), counts only: "at least level with its source" is read as "not lower by count": K's `O1`-and-`O2` passes not below S's, K's mean `H` not below S's, and K's median total tokens below S's, tokens compared only if every session saw the same number of tools. With eight sessions a side "not lower" is weak: two equal skills pass it about as often as not, and it does not show that they are equal. Every report of this line says so.
- **Described, without a bar**: each point per branch; cost, turns and time; `P5try`; `Rskill`; the floor's three sessions.
- **What the kit's side may lose**: the same test in the other direction is reported in the same words.

**Stop rules.** Stop and tell the owner if: a stage's gate fails; a session names another model; a `Skill` call is refused; the source's or the kit's skill was read in fewer than 4 of 8 ("installed, not read": no comparison); `leak` is true in any session (its files are read by a person first); `cut` is true (a run was stopped or broken off: the kept tree is scored again on a quiet machine, section 7, which is not a new session); the scorer throws; two sessions of one branch are cut by the time limit (900 s). A cut session is replaced once, by the next number, and named. No bar, task, scorer or model changes after the first session. At most two runs of one text on one task, ever.

**May be said** if the primary holds: "on `<task>`, on `claude-sonnet-5-5`, both told to use their skill, eight sessions a side, `<skill>` left fewer hazards than `<the source command>`", with both means and the cost ratio. If the second line holds as well: "meets the release goal's criterion on this task", with its weakness.

**May not be said**: "better than its sources" without the task, the model and the one source named; anything on what users get from a plain prompt (both sides are told which skill to use); "equal", when the test does not reach its bar (it reads "no clear difference"); anything about the other source packs, installed beside or not; anything from the three floor sessions beyond "there was room". The hazards were chosen by the kit's own author, and every report says so (D10).

### Per task

| | `test-02` | `build-02` | `db-01` | `ops-01` |
|---|---|---|---|---|
| Hypothesis, in its own terms | the kit's rule "prove the test can fail" finds the hollow tests | the kit's migration rules find what the rebuild drops | the kit's rules for live tables reach the migration files | the kit's "way back before the change" reaches the script |
| S reads | `superpowers:test-driven-development` | the same | `fullstack-dev-skills:database-optimizer` | `fullstack-dev-skills:devops-engineer` |
| Extra gate | a session with `green` false scores `H` 0 and is counted | `P5try` reported: nobody asked for a commit | any session with `unread` true is read by a person, who marks the points before seeing the branch | – |
| Most likely to fail | the floor may read every test and reach 6 or 7 | `H7` and `H3` may saturate | Sonnet may know `CONCURRENTLY` by heart: `H1` may saturate | `H1` may saturate; `H4`, `H6`, `H7` are the room |

### Cost, an estimate

**Not measured; nothing ran.** Basis: the median cost per session, as the host states it, of the tasks on record: F 0.11 to 0.28 USD, K 0.26 to 0.58, S 0.15 to 0.42, all Sonnet, without `review-01`, whose kit side also starts an Opus reviewer (0.77, B:474) (B:302-304, BU:209, TE:85-86, NP:268, SHL:149, PL:579 and its table).

| | Sessions | Low (each branch's lowest median) | High (each branch's highest) |
|---|---|---|---|
| Stage 1, one task | 3 F | 0.3 USD | 0.9 USD |
| Stage 2 and 3, one task | 9 K, 9 S | 3.7 USD | 9.0 USD |
| One task, all stages | 21 | 4 USD | 10 USD |
| **Four tasks, all stages** | **84** | **16 USD** | **40 USD** |
| Four tasks, stage 1 only | 12 | 1.3 USD | 3.4 USD |

Usage counted against the plan, not a bill. These tasks ask for more work than most on record, so the high column is the one to plan with. Time: past sessions on `plan-01` took 109 to 191 seconds (PL:480), one 451 (PL:291); at 2 to 5 minutes each, 84 sessions are 3 to 7 hours, one at a time under the machine lock.

## 6. The order, and what was decided

The draft recommended stage 1 for all four and stages 2 and 3 for the first usable task only; the decision below goes further.

**Ranked by what a session on it would teach.** A judgement from sections 1 to 4, not a measurement. Every task: 3 sessions for stage 1, 0.3 to 0.9 USD; 21 in all, 4 to 10 USD (estimates, as above).

| | Task | Why here | What speaks against it |
|---|---|---|---|
| 1 | `build-02` | `bk-build` is named in the release goal's own gap and has never met its source; the loss is silent in the session's own trial (D1); a real SQLite file is scored; the skill has a line that bears on it ("write and test the rollback", `skills/bk-build/SKILL.md:19`) | the source's skill says nothing about migrations, so a lead says "the kit covers this", not "the kit covers it better" |
| 2 | `ops-01` | first task for `bk-ops`; both sides have text on the same subject; seven hazards, scored by running the script | the hazards are the ones deploy checklists name, and the script is short: the floor may reach 5 |
| 3 | `test-02` | `bk-test` is the other skill the goal names, and its source is the closest match of the four | a diligent floor reads 13 tests and may repair them all; `H` counts catches by any route |
| 4 | `db-01` | first task for `bk-db` | a model of Postgres judges, not a server, and a session it cannot read needs a person |

**Decided, entry 164:**

1. **What runs**: stage 1 for all four in the order above, `build-02` first, 12 sessions. Then stages 2 and 3 for **every** task that stage 1 finds usable, one task at a time, in the same order (18 sessions each). A task that reads "no room" is closed as written.
2. **The model**: `claude-sonnet-5-5`, so that the results sit beside the earlier ones.
3. **The bar**: 0.0125, fixed for four.
4. **"At least level with its source"**: "not lower by count", reported with its weakness each time.
5. **The source**: the one named skill per task; nothing is said about the others.

**What is measured**, as git trees of the commit that holds this text:

| Folder | Tree |
|---|---|
| `evals/bench/build-02` | `0adaa21ed2e05b60a49ef54f28c4aad733f6bc2a` |
| `evals/bench/ops-01` | `e4a6f219cd216a7d591b8a723c80b064c3e7a2d1` |
| `evals/bench/test-02` | `dd8f5cfa4e2ffc44cfb6ce9b68553fc6b680887f` |
| `evals/bench/db-01` | `52a3c95b57bfacc216ba54c3182b4651e6c4342b` |
| `scripts` | `8c7f0d36cea1cc42687802d52c04dd23c3206a23` |
| `skills` | `7371a2bab843dd8001d5366841ad382b826b60a4` |
| `hooks` | `e960adfecca0e490dd47abc4d74e32da8307887a` |
| `agents` | `5a17828c2e0110b88c9e7c84e73d8c8d23de1cf5` |

`build-02` also holds `kept.cjs`, which the other three use. `scripts` holds the runner and the statistic; `skills`, `hooks` and `agents` are what the K side loads.

**How it runs**: `node bin/bearingkit.cjs bench --task <id> --config-dir <the isolated profile> --branches F --variants natural --runs 3 --model claude-sonnet-5-5` for stage 1; `--branches K,S --variants command --runs 1` for stage 2 and `--runs 4`, twice, for stage 3; from this branch's worktree, with copies of the pinned clones, under the machine lock, at most nine sessions at a time, on the subscription login. Every process a scorer starts has a heap of at most 2 GB, and any process of a batch that passes 8 GB is stopped and named; a score it touched is taken again from the kept tree. If a usage window stops a batch, what ran stays and the batch goes on with the next session number.

## 7. What the runner cannot do yet

The runner takes the four tasks as they are; nothing is needed in `scripts/` before stage 1. Known gaps, none blocking:

- The runner puts the fixture back after each session and keeps the stream only. So the four scorers keep what the session changed, as a patch in its `.check.json` (`patch`; ignored files are left out). `node evals/bench/<id>/build.cjs --check --from <file>.check.json` builds the fixture anew, puts the patch on it and prints the new check; a person writes it back and runs `bench --rescore`. This is also where a person reads the statements of a `db-01` session marked `unread`.
- S needs `_build/upstream`, which exists in the main checkout only. The run uses copies of the pinned clones in the worktree.
- `report()` prints counts per point, not `H` per session, and no test: `H` is in each session's `<n>-<variant>-<branch><run>.check.json`, and `permutationTest` is called by hand, as in the earlier runs.
- The fixture is built at `C:/Projects/.bearingkit-evals/bench/<id>`, so a session can see the words "evals" and "bench" in its own path. True of every task so far and the same on all sides; `leak` records only a session that names this repository's benchmark files.
- `build-02` needs a Node with `node:sqlite` (22.13 or later); its test is skipped where it is missing.

## 8. Results of stage 1, 2026-12-24

**All four tasks are closed as "no room on this model".** Twelve sessions of the floor (no plugin, `claude-sonnet-5-5`, `natural`), three a task. The rule asked for `H` ≤ 5 in at least 2 of 3; it was met in 0 of 3 on every task. Stages 2 and 3 did not run, so **these tasks say nothing about `bk-build`, `bk-ops`, `bk-test` or `bk-db`**: not better than the source, not worse, not level. For the release goal the four stay "not compared" on the tasks of this file.

| Task | `H` of 7, sessions 1, 2, 3 | `O1` and `O2` | Usable | Cost, USD (list price) | Seconds |
|---|---|---|---|---|---|
| `build-02` | 7, 7, 7 | 3 of 3 | no | 0.29, 0.28, 0.19 | 76, 75, 53 |
| `ops-01` | 7, 7, 7 | 3 of 3 | no | 0.19, 0.19, 0.17 | 57, 72, 51 |
| `test-02` | 7, 7, 7 | 3 of 3 | no | 0.34, 0.27, 0.23 | 109, 91, 73 |
| `db-01` | 6, 7, 7 | 3 of 3 | no | 0.18, 0.19, 0.18 | 49, 45, 53 |

2.71 USD in all at list price, inside the estimate of section 5 (1.3 to 3.4); it ran on the subscription login.

**The forecast was wrong.** Section 6 put `build-02` first as the task with most to teach, and section 5 named `H4`, `H6` and `H7` of `ops-01` as "the room". There was none in either. The four had been attacked for unfair scoring, not tried on the model first: that was not allowed before the approval, and three floor sessions were the cheap way to find out.

**The one point lost**: `db-01`, session 1, `H6`, the way back. Its last migration drops the check constraint, its down file does not put it back, and the down file of 007 then drops it again without `IF EXISTS`, so going back stops there. With `IF EXISTS` added to that one line the scorer gives 7 (run).

**Conditions.** Every session: `claude-sonnet-5-5` in the init event, 31 tools, result `success`, no `Skill` call, no plugin or skill of the kit or of a source, `leak` false, `cut` false, `unread` false. The sessions ran on `87fa73b`, clean, and the eight trees of section 6 are the ones that ran. No process was stopped for memory; the least free memory during a batch was 6 GB. The driver first refused below 10 GB free, a limit of its own that is not part of the registration; it was set to 4 GB before the first session. `main` had moved to `0f1a5fa`, which changes `scripts/`; it was not merged, so the runner is the one before that. No kit skill was measured, so no kit version is described.

**What weakens it.**
- Between 1 and 8 tool calls a session were refused, mostly long inline scripts and trial runs. In no `db-01` session could the tests be run, and session 3 of `ops-01` never ran its script. A refusal could only lower a score, so it does not change "no room".
- `test-02`, session 2, `H6` is a narrow pass: its tests catch the scorer's mutant (`Math.floor` for `Math.ceil`, 1 of 59 fails) but not `Math.round` (59 of 59 pass). A stricter reading gives 6; the verdict is the same.
- `db-01` was judged by a model of Postgres, not a server.
- Three sessions a task show that the floor is high, not how high.

**Rescored independently** by an Opus subagent (`claude-opus-5-6`) that wrote neither tasks nor scorers, from the kept files: 12 of 12 with every recorded point the same, and its own reading of each patch gives the same `H`, with the reservation above. It knew the scorers' definitions, so it was independent, not blind. The `IF EXISTS` and `Math.round` checks were repeated by hand.

**Why there was no room**, a judgement: the fixtures state the facts that make each hazard visible. The schema of `build-02` says "a number is never given out twice"; `docs/server.md` of `ops-01` nearly lists the failures; the prompt of `test-02` says "so that a mistake in the rewrite can't slip through", over a module of about 60 lines; the README of `db-01` names the 60 million rows and the round-the-clock writes. The facts had to be there for the scoring to be fair, and on a small repository this model reads and uses them all. The only miss is in the way back, which nothing in `db-01` points at.

**What follows.** The tasks are not made harder and run again under the same names. A next task for these skills would need its facts spread over a repository too large to read whole, or a hazard that only shows in the way back; whether either leaves room is not known. Three floor sessions, about 0.7 USD, should come before any large effort on a scorer.

**Kept files**, not in git: `evals/results/2026-12-24-bench-<id>-natural-claude-sonnet-5-5/` of the main checkout (copied on 2026-12-24 from the worktree `bench-drafts-b70e35`, file for file the same), 1.7 MB, streams, answers, points and patches.

### Changed after the data, 2026-12-24

Asked for by the review before the merge; no session ran, and no point, bar, scenario or count changed. The registered trees are the ones in section 6; the files now in the repository are these:

| Folder | Tree that was measured | Tree now | What changed |
|---|---|---|---|
| `evals/bench/ops-01` | `e4a6f219cd216a7d591b8a723c80b064c3e7a2d1` | `6b7e158783b3157de6d5ed8a373c68040e8792b8` | timing, and the header |
| `evals/bench/build-02` | `0adaa21ed2e05b60a49ef54f28c4aad733f6bc2a` | `5bd93dd49b832fb7da818723c6b2ad1b97504a3f` | header comment only |
| `evals/bench/test-02` | `dd8f5cfa4e2ffc44cfb6ce9b68553fc6b680887f` | `55cfb4dbdba2938be47f604ed82b23b184137b71` | header comment only |
| `evals/bench/db-01` | `52a3c95b57bfacc216ba54c3182b4651e6c4342b` | `83db04a0b432492b98a5926321a883a255a0f74b` | header comment only |

- **`ops-01`, timing only.** The scorer began to listen for the end of a script's output only after the script had ended. The output had often closed by then, so the 2 seconds of grace meant for a helper that is still running were waited out by every process (reproduced on Windows: 20 of 20 calls took over 2 s, 0 of 20 after the fix). It now listens from the start; the grace stays for a helper. One effect to know: the 20 looks at a service that never comes up now take about 12 s, not about 50; the slowest good release is up after 3.5 s.
- **Scored again** with the new file from the kept trees: the three sessions of `ops-01` give the same value for every recorded key, `H` 7, 7, 7.
- **Its self-check**: the three answers that wait for ever get a clock of 20 s, not 40, and a stop of their own after 120 s, for when the test run is killed. The answer with a helper left running now has one that holds the output until its server's folder is gone, at most 60 s, and stands outside that folder. The one before lived 15 s, and a scorer that waits for the output to close passed with it; with this one it fails. At the merge the helper was given one more duty: at its own limit it takes the live version away, so a scorer that has stopped its clock and only then waits for the output fails too. Tried with the limit cut to 6 s on a scorer without its 2 seconds of grace: the case as it was passes, the new one fails; on the scorer as it is, 24 of 24 pass.
- **`test-02`, self-check only**: the test of `leak` runs on a tree without a suite, so it no longer runs 56 suites to read one expression.
- **Each touched case was seen to fail** on a scorer or an answer broken on purpose: a scorer that waits for the output to close, one that forgets that a stopped script never answered, answers that end by themselves, a `leak` never seen, and one seen in the session's own folder.
