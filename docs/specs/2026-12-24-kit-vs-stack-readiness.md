# The kit against a stack of packs · readiness for M1 and M2 · 2026-12-24

Status: **M1 and M2 approved on 2026-12-24, entry 163 of `docs/autopilot/decisions.md`; the mapping table is `REGISTERED`.** The text below was written before the approval. It prepares `docs/specs/2026-10-08-kit-vs-stack-proposal.md` (the proposal). It changes none of its bars, tests or rules, and no session was started to write it. The runners open no session until the proposal's Status line names the step, as in `Status: **APPROVED (M1, M2)`; M2 also waits until the mapping table below is `REGISTERED`.

Words used here: **K** is the kit, **St** is the stack of eight packs, **F** is the floor (no plugin). A **pack** is one plugin of the stack.

## Final recommendations on the proposal's five questions

Each answer is the one that was left after the critique beside it.

| # | Question | Recommendation | The critique it had to survive |
|---|---|---|---|
| 1 | Keep `security-guidance` out of the stack? | **Yes, out**, and every result says so | *"Leaving out a pack users have makes the stack look different from a real one."* True, and it makes the stack look **cheaper**, so the kit gains nothing. Its hook builds a Python environment in the profile and its reviews call a model outside the session's count, so with it in, the counts of St could not be trusted |
| 2 | A mapping table for St, approved before M2? | **Yes, the table in this file.** Its status becomes `REGISTERED` in a commit before the first M2 session | *"The kit's side drew the table that judges its rival."* This is why every doubt goes to the stack (several classes for one skill, the kit's skills have one), why an independent reviewer read it, and why (c) is printed with stricter and looser readings. Without a table (c) has no meaning, and a table approved after data could decide the result |
| 3 | The narrow exception to the tool-count rule? | **Yes, for St against K only**, with the counts printed | *"An exception can hide a real difference in conditions."* It applies only where a pack itself adds a tool. None of the eight does, by their files, and all kept K, S and F sessions read on the M3 tasks had 31 tools but one (a K session of `test-01`, 30). It will probably never be used |
| 4 | A separate design file for `gate-01`? | **Yes, later** | *"M4 tests what the kit is proudest of, so why wait?"* A new task needs its own calibration and registration. Folded into this run it would be designed in haste by the side it favours |
| 5 | M3 tasks and model; M1 and M2 first? | **M1 and M2 first, published on their own.** M3 afterwards on `claude-sonnet-5-5` with the six listed tasks | *"Publishing the two steps the kit is likelier to win, and leaving outcome for later, is slanted."* This is the strongest objection. It is met by rule: until M3 has run, every sentence about M1 or M2 also says that outcomes were not compared. The order stands because M1 and M2 test what the README claims (one kit instead of many listings and routers), and because only `shell-01` leaves room to tell branches apart on outcome |

The review found no reason against any of these.

## What was built

| Part | Where |
|---|---|
| Branch `St`: one `--plugin-dir` per pack and exactly those plugins switched on | `branchSetup` in `scripts/bench.cjs` |
| What St is made of, the pin check, the approval gate by step, the static inventory | `scripts/lib/stack.cjs` |
| Mapping table, as data | `scripts/lib/stack-classes.json` |
| Collecting and scoring of M1 and M2 | `scripts/lib/stack-measure.cjs` |
| Tests, with a fake session in place of the host | `tests/bench-stack.test.cjs`, `tests/bench-stack-measure.test.cjs` |

K, S and F are set up as before, and `St` is never part of the default branches.

**Both runners refuse to start St, with the reason, when** a pack is missing, is another plugin, is not a clone of its own, is at another commit than `upstream/sources.json`, or holds an edited, added or ignored file; or when the proposal does not approve that step. The benchmark runner (M3) also refuses a task the proposal does not list. It ends a run that includes St when an St session did not start with the eight packs whole and the superpowers hook's text, when the login or the plan's limit refused a session (both left out of the scores), and at 70% of the weekly window. It has no option for the five-hour window, so a person reads that before M3.

**The M1 and M2 runner also refuses to start when** the kit's own files, the prompts or the sample application are not as committed, the mapping table is a draft (M2), the profile is the daily one, an API key is set in the environment, the five-hour reading is missing, stale or at 80% or more, or the machine lock is held. **Both steps end when** a branch shows a plugin that is not its own or misses one that is, the host version changed, or a session outlived its kill. **M2 also ends when** a session-start hook gave no text, the login failed, the plan's limit was reached, a session ran on paid extra usage or an API key, the weekly window reached 70%, two sessions in a row were lost, or one prompt was lost three times. M1 reads plain text, which shows none of these; a failed login or a reached limit ends it as an unusable reading.

## Static check of the eight packs

Read from the files, with no session: `node scripts/lib/stack.cjs`. All eight manifests parse, all eight copies are at their pin and unchanged, and no pack has a component the host's rules would reject.

| Pack | Pinned commit, date | Skills | of them the model may open | Commands | Agents | Hooks | Listing text, characters |
|---|---|---|---|---|---|---|---|
| superpowers | `f2cbfbe`, 2026-05-04 | 14 | 14 | 0 | 0 | SessionStart | 2,424 |
| code-review | `3b60051`, 2026-09-10 | 0 | 0 | 1 | 0 | 0 | 49 |
| pr-review-toolkit | same | 0 | 0 | 1 | 6 | 0 | 6,496 |
| feature-dev | same | 0 | 0 | 1 | 3 | 0 | 809 |
| frontend-design | same | 1 | 1 | 0 | 0 | 0 | 235 |
| code-modernization | same | 0 | 0 | 10 | 8 | 0 | 3,765 |
| mattpocock-skills | `3cca18b`, 2026-09-04 | 25 | 11 | 0 | 0 | 0 | 2,525 |
| fullstack-dev-skills | `5e8b6b8`, 2026-05-01 | 66 | 66 | 13 | 0 | 0 | 32,733 |
| **The stack** | | **106** | **92** | **26** | **17** | **1** | **49,036** |
| The kit, read the same way | this checkout | 18 | 17 | 0 | 4 | SessionStart | 5,246 |

"Listing text" is the length of the names and descriptions of the skills, commands and agents the model may reach. It is a count of characters, not of tokens, and says nothing about what the host truncates; M1 measures that. No pack brings an MCP or LSP server.

**Name collisions.** The host separates them by the pack's prefix, so none stops a pack from loading:

- `code-review`: the command of the pack `code-review`, a skill of `mattpocock-skills`, and the host's own `code-review`.
- The agent `code-reviewer`: `pr-review-toolkit` and `feature-dev`. `fullstack-dev-skills` also has a *skill* of that name.

**How far this is confirmed.** The counts match what the host reported in kept sessions of earlier measurements for six packs. **`feature-dev` and `frontend-design` were not seen loaded in the sessions that were read**; for them this is a reading of files only. The proposal's step 0 asks for that check on both, and it cannot be done without a session. The runner does it instead on the first St reading of M1, and stops if a pack is absent.

## How M1 is read

Nine readings of `/context all` in the isolated profile: K, St, F, three times over. The report gives, per category, the median and range of each branch and its difference from F, and then the registered sentence: "At session start the kit adds N tokens; the stack adds M." The sum covers every category except free space, the compaction buffer and deferred tools, which are not in the context. The difference of the host's own totals is printed beside it.

The parser was run on the two kept readings of 2026-12-07 (kit and no kit) and reads both. If St shows no message text above the floor, the report says that the superpowers hook probably did not run, because that hook ends silently when it finds no bash. Beside the tokens of each pack the report prints how many of its skills, commands and agents the host listed, against how many its files offer.

## How M2 is read

Each of the 96 prompts of `evals/activation/phase-1.jsonl` gets one session on K and then one on St, with the limits of the recorded K run of 2026-12-09: 6 turns, 180 seconds, the staged sample application. What counts:

- **An opening** is a call of the Skill tool in the main conversation. Slash commands go through the same tool. The same skill opened twice counts once.
- **A call the host's permission prompt turned down counts as an opening**, because the measure is which skill the model chose. In kept sessions of host 2.1.281, calls of `code-review:code-review` were turned down this way: its file declares `allowed-tools`, and with `-p` nobody is there to say yes. Five St entries declare it and no kit skill does. Not counting them would have hidden openings of St only. The report gives their number. A call of a skill that cannot be opened at all is not counted, and is reported too.
- **(a)** any opening on one of the 15 prompts that expect `none`.
- **(b)** two or more different skills opened on one prompt.
- **(c)** an opening whose class is not among the classes the prompt expects. Read by the letter, every opening on a `none` prompt is also off intent.
- **The turn cap and the time limit are the same on both sides**, and a session that reaches either is scored by what it had opened. Running the slow ones again would keep only the short sessions of the slower side.
- **Lost sessions** (no answer from the model, a host error) are not scored. They are named in the report, kept under another name, and run again by the next batch. **While one is missing on either side the report gives no reading.**

Below the registered lines the report prints the same data read other ways: (a) and (c) on the relevant prompts only; (a) without the prompt that names `bk-ship`; (c) with each skill's primary class only; (c) of the first skill opened only; all three without routers; (c) with unmapped skills counted as off intent; and the prompts where a skill was expected and none opened. None of these replaces a registered line.

The scorer was checked on the 96 kept K streams of 2026-12-09: its first opening equals the recorded one in 96 of 96, and the start checks accept all 96. **K's (a), (b) and (c) on those streams were not computed for this file**, so that the table is approved without knowing a result.

## The commands

The runner finds the packs in the main checkout by itself, so it works from any worktree. Run it where **nobody changes `skills`, `agents`, `hooks`, `scripts`, `.claude-plugin`, `evals/activation/phase-1.jsonl` or `evals/fixtures/sample-app`** until M2 is complete: a batch refuses to go on when one of them changed. A commit that touches only other files does no harm. A separate worktree at the registered commit is the safest place.

**The host must stay at one version for all of M2** (2.1.332 on this machine on 2026-12-24). It updates itself, so set `DISABLE_AUTOUPDATER=1` in the environment of these commands and do not update Claude Code meanwhile. Another session on the machine may still update it. The runner asks for the version before it spends a session and refuses when it changed; then go back to the first version, or start M2 again in a new folder.

1. Before anything, one commit that writes `Status: **APPROVED (M1, M2)` with the date and the entry of the decision into the proposal, and `"status": "REGISTERED"` into `scripts/lib/stack-classes.json`.
2. Check the packs and the plan. Starts nothing:

```
node scripts/lib/stack.cjs
node scripts/lib/stack-measure.cjs activation --dry-run
```

3. M1, nine readings, one batch. Read the five-hour window in the host first and put its percentage in place of `<n>`; the sessions' own streams show only the weekly window. When the host lists no five-hour window, never make a number up: give `--five-hour-used not-shown --read-at <ISO time of that look>` instead. The runner takes such a reading for 60 minutes and writes it into `readings.jsonl` of the results folder, one line for each batch:

```
node scripts/lib/stack-measure.cjs context --config-dir C:/Projects/Bearingkit/_build/profile/claude --out C:/Projects/Bearingkit/evals/results/2026-12-24-stack-context --five-hour-used <n>
```

4. M2, one batch per command. Give the same command, with a fresh `<n>`, until it prints `all sessions are in`. Look at the weekly window as well: at 70% each attempt would still spend one session before it stops.

```
node scripts/lib/stack-measure.cjs activation --config-dir C:/Projects/Bearingkit/_build/profile/claude --out C:/Projects/Bearingkit/evals/results/2026-12-24-stack-activation --five-hour-used <n>
```

A batch takes the machine lock, starts at most nine sessions, and gives the lock back. It never splits a prompt, so a full batch is eight sessions and M2 takes 24 batches. A batch should last about four minutes (an estimate), and 32 at the very worst, so run it in the background and never end it from outside: a killed runner leaves its lock behind. Once the cause of a stop is gone, the same command goes on where it ended. It returns 0 after a clean batch, 2 when the gate refused it, and 1 for everything else: a stop, a held lock, a folder that belongs to another kit, prompt list, profile, model or limit.

A prompt lost three times on one branch stops the run by name. A session refused by the login or the plan's limit is not a loss. To try the prompt again, find the cause and rename its `.lost3.jsonl` file in the results folder. There is no option to leave a prompt out: the registered count is 96, and without all of them the report gives no reading. Leaving one out would be a change of the rule, decided and coded **before anyone reads a result**.

M1 is not resumed: after a stop, take the nine readings again in a new folder. `node scripts/lib/stack-measure.cjs rescore <folder>` scores kept files again without a session.

M3, when its step is approved, uses the benchmark as it is, one task at a time: `node bin/bearingkit.cjs bench --task shell-01 --config-dir <profile> --branches K,St,F --runs 8 --model claude-sonnet-5-5`. That runner takes no machine lock, so whoever starts it does.

## Sessions and estimated cost

Every figure of money or time here is an **estimate** from sessions of other measurements, at the cost the host reported for them. None was measured on St.

| Step | Sessions | Estimated cost | Basis |
|---|---|---|---|
| M1 | 9 readings | not estimated; near zero if `/context` does not call the model, which is **not verified** | a local command of the host |
| M2 | 192, in 24 batches | about $21 to $27; 70 to 90 minutes of sessions, waiting for the lock not included | K's 96 sessions of 2026-12-09 cost $10.53 and 34 minutes. St is assumed to cost the same to 1.5 times as much, for its longer listing |
| M3 | 144 | about $35 to $41 | median session per task: K about $13 in all, St about $12 to $18 with branch S as a stand-in, F about $10. For `php-01` and `shell-01` the medians are of Sonnet 5, not 5.5 |

The dollar figures are what the host reports as list price; on the subscription profile they are not billed. After the K run of 2026-12-09 the weekly window read 1%.

## What M2 can show

With 96 prompts a side, the registered test calls a difference clear from about 0 against 6, 1 against 8, 5 against 15 or 20 against 34. (a) can occur on 15 prompts only, so it needs, for example, 0 against 6. A smaller real difference will read "no clear difference", which is not evidence that the two are the same.

## What could be unfair to the stack

| Risk | How it is handled |
|---|---|
| **The prompts, and what each should open, were written for the kit, and the kit's descriptions were tuned on them.** This is the largest bias here, and it favours K on all three counts | Not removable without new prompts. Every published sentence says it: "on the kit's own 96 activation prompts". A fair follow-up is a set of prompts written by someone else, registered before either side sees it |
| The classes are the kit's, and the table was drafted by the kit's side | 87 of the 132 entries are ambiguous, and an ambiguous skill is on intent under *any* of its classes. The kit gets no such leniency: a `bk-` skill has one class. The strict reading is printed beside it. An independent reviewer read the table for bias (see "Review") |
| **The stack's routers can be opened, the kit's cannot.** `superpowers:using-superpowers` asks to be used "when starting any conversation". On a prompt that expects no skill, opening it scores in (a) and (c), and with one real skill after it in (b). `bk-protocol` is hidden, so K can never score this way | The registered lines count it, by their letter. All three are printed without routers as well, and a sentence that depends on routers says so |
| (b) counts working in several steps as a fault. Superpowers opens several skills by design; so does the kit, whose router hands from one skill to the next | The bar stays as registered. The published sentence says "opened more than one skill" and not "opened too many". The openings of every prompt are listed in the report |
| `ship-neg-01` asks how `bk-ship` works, which names a skill of the kit | (a) is printed with and without it. This one works against K |
| 14 of the 25 `mattpocock-skills` skills are for the user to start, and the packs' commands are meant to be typed. Plain prompts never show them at their best | The report claims nothing beyond plain requests. No class the prompts expect is out of the stack's reach (a test checks it), but `bk-next` is served by one entry only, a status command for modernization work, and `bk-close` by three project commands |
| One pack, `fullstack-dev-skills`, holds two thirds of the stack's listing text, so M1 may be a statement about that pack | The M1 report gives the tokens per pack. A sentence about "the stack" names the packs |
| No user may have exactly these eight packs installed | Every sentence names the composition. Nothing is said about other stacks |
| The host may shorten a long skill listing. St would then look cheaper in M1 and choose worse in M2 | It is what a user of the stack gets, so it stays. M1 prints how many of each pack's entries were listed |
| The superpowers hook needs bash and ends without a word when there is none, which would remove the pack's router | M2 ends the run when the hook gave no text. M1 has no event to check, so its report warns when St's message text does not exceed the floor's |
| The pinned copies have Windows line endings on this machine (the clone converts them), the kit's files do not | The hook's output was read and carries none. What a skill's body costs when opened may be slightly higher for St; not measured |
| The pins are three to eight months old. A pack may have improved since | The commit and date of each pack are in the table above and in the run's `meta.json`. Moving a pin is the owner's decision, before M1 |
| `security-guidance` is left out | It favours the stack: its cost is not counted |
| K always runs before St on a prompt | The fixture is reset before each session, and the sessions share nothing. A drift of the service within a minute is not controlled |
| A Next.js, React or Prisma skill opened on a question about that technology is off intent when the prompt expects research (`research-vi-01`) | Kept: those skills are written for building, not for looking up what a version supports. The prompt list shows such cases by name |
| 6 turns may cut a longer chain on St before its second skill opens | It is the limit of every recorded K run. It can only hide openings, so it favours the side that opens more |

## What could be unfair to the kit

| Risk | How it is handled |
|---|---|
| **The rule for the 36 experts ignores the technology.** The sample application is Next.js, React, TypeScript and Prisma, yet `salesforce-developer` or `game-developer` opened on a small change would count as on intent | Kept on purpose, because the kit's side drew the table and doubt goes to the stack. The openings are listed by name for every prompt, so such a case can be seen |
| A chain of pack skills on a feature request stays on intent to its last step, while the kit's own chain (`bk-spec`, then `bk-plan`) is off intent at its second | Kept, for the same reason. The reading of the first opening alone treats both alike |
| `bk-review` and `bk-audit` run in a context of their own, so a skill opened inside them would not be counted, while the packs' skills run in the main conversation | This one favours K. No such opening exists in the 96 kept K sessions |

## Rules of the proposal that look questionable

None was changed. They are for the owner to know before approving, because no rule may change after data.

1. **Fisher's test treats the two branches as unrelated groups, yet both answer the same 96 prompts.** A paired test (McNemar's) fits that design and usually sees smaller differences. Fisher is the cautious choice: it errs toward "no clear difference".
2. **"x of 96" for (a), when only 15 prompts expect no skill.** The count is right, but the share looks smaller than it is. The report also prints it out of 15.
3. **Three measures, each at 0.05, with no correction.** If nothing differed, the chance that at least one of the three reads "fewer" would be up to about 14%. Fisher's test on counts this small stays below its nominal rate, so the true figure is lower.
4. **(a) is contained in (c).** One wrong opening on a `none` prompt counts in both, so they are not two independent findings. The report prints (c) without those prompts as well.
5. **M1 is called deterministic.** `/context` prints estimates, most of them rounded to 100 tokens. Three equal readings show that it repeats, not that it is exact.
6. **"Fewer" is not "better".** A side that never opens a skill scores zero on all three. The report therefore also prints how often a skill was expected and none opened.

## The mapping table (question 2)

Status of the data file: `REGISTERED` since 2026-12-24 (`DRAFT` before). 132 entries of the packs and 28 skills of the host itself.

How it was made, so that it can be checked:

- A class is the kit skill that handles that kind of request. `other` means no class of the kit fits, so an opening is off intent on every prompt. `meta` marks a router: it is left out of (c) when the prompt expects a skill, and counts like any other opening when it expects none.
- Each entry was placed by its own description, not by its name. When a description covers several kinds of request, all of them are listed. The steps of the superpowers chain, and the pack skills like them, also carry `bk-build` and `bk-spec`, because the request behind such a step is the change itself.
- **One rule covers the 36 language, framework and platform experts** ("expert rule" in the table): build, spec and debug always, because such a skill serves any change in its technology; plus one class for each of these word groups found in its description: test: *test*, *testing*; speed: *optimize*, *performance*, *profile*; database: *query*, *SQL*, *database*; operations: *deploy*, *CI/CD*, *Docker*; review: *review*; design: *UI*, *styling*, *layout*. "Design" alone does not count, since most descriptions mean software design by it. The word found is quoted.
- An entry the model cannot open is mapped too, for completeness. It cannot affect the result.
- A skill that appears in a session and is missing here is reported by name, and (c) is printed with it counted both ways.

<!-- table:start -->

**One class** (45)

| Entry | Primary class | Also on-intent | Why |
|---|---|---|---|
| `superpowers:using-superpowers` | meta | - | the pack's own router, as bk-protocol is the kit's |
| `superpowers:writing-skills` | bk-setup | - | writes instructions for agents |
| `code-review:code-review` | bk-review | - | reviews a pull request |
| `pr-review-toolkit:review-pr` | bk-review | - | reviews a pull request |
| `code-modernization:modernize-brief` | bk-plan | - | a phased plan |
| `code-modernization:modernize-harden` | bk-review | - | security scan with a patch to review |
| `code-modernization:modernize-map` | bk-map | - | dependency and topology map |
| `code-modernization:modernize-preflight` | bk-setup | - | is the environment ready |
| `code-modernization:modernize-status` | bk-next | - | where am I, what next |
| `code-modernization:modernize-transform` | bk-build | - | rewrites a module |
| `code-modernization:modernize-uplift` | bk-build | - | version uplift |
| `mattpocock-skills:ask-matt` | meta | - | the pack's own router |
| `mattpocock-skills:code-review` | bk-review | - | reviews changes since a fixed point |
| `mattpocock-skills:handoff` | bk-close | - | writes a handoff document |
| `mattpocock-skills:research` | bk-research | - | a question against primary sources |
| `mattpocock-skills:resolving-merge-conflicts` | bk-ship | - | an in-progress merge or rebase |
| `mattpocock-skills:setup-matt-pocock-skills` | bk-setup | - | configures the repo for the pack |
| `mattpocock-skills:teach` | other | - | teaches a concept; the kit has no such class |
| `mattpocock-skills:to-questionnaire` | other | - | a questionnaire for someone else |
| `mattpocock-skills:to-spec` | bk-spec | - | writes a spec |
| `mattpocock-skills:to-tickets` | bk-plan | - | breaks work into tickets |
| `mattpocock-skills:triage` | other | - | issue triage; the kit has no such class |
| `mattpocock-skills:wait-what` | other | - | asks for the last message again |
| `mattpocock-skills:wayfinder` | bk-plan | - | plans work larger than one session |
| `mattpocock-skills:writing-for-agents` | bk-setup | - | AGENTS.md, CLAUDE.md and skills |
| `fullstack-dev-skills:atlassian-mcp` | other | - | Jira and Confluence |
| `fullstack-dev-skills:code-reviewer` | bk-review | - | reviews diffs and files |
| `fullstack-dev-skills:feature-forge` | bk-spec | - | requirements workshop |
| `fullstack-dev-skills:fine-tuning-expert` | other | - | trains models |
| `fullstack-dev-skills:kubernetes-specialist` | bk-ops | - | Kubernetes workloads |
| `fullstack-dev-skills:ml-pipeline` | other | - | ML pipelines |
| `fullstack-dev-skills:prompt-engineer` | other | - | prompts for LLMs |
| `fullstack-dev-skills:rag-architect` | other | - | retrieval systems |
| `fullstack-dev-skills:security-reviewer` | bk-review | - | security audit |
| `fullstack-dev-skills:sre-engineer` | bk-ops | - | service levels, incidents, capacity |
| `fullstack-dev-skills:terraform-engineer` | bk-ops | - | infrastructure as code |
| `fullstack-dev-skills:common-ground:references:assumption-classification` | other | - | a reference page the host lists as a command |
| `fullstack-dev-skills:common-ground:references:file-management` | other | - | a reference page the host lists as a command |
| `fullstack-dev-skills:common-ground:references:reasoning-graph` | other | - | a reference page the host lists as a command |
| `fullstack-dev-skills:project:discovery:approve-synthesis` | bk-plan | - | turns findings into tickets |
| `fullstack-dev-skills:project:execution:execute-ticket` | bk-build | - | executes a ticket |
| `fullstack-dev-skills:project:planning:create-epic-plan` | bk-plan | - | epic plan |
| `fullstack-dev-skills:project:planning:create-implementation-plan` | bk-plan | - | implementation plan |
| `fullstack-dev-skills:project:retrospectives:complete-epic` | bk-close | - | closes an epic |
| `fullstack-dev-skills:project:retrospectives:complete-sprint` | bk-close | - | sprint retrospective |

**Ambiguous: more than one class** (87)

| Entry | Primary class | Also on-intent | Why |
|---|---|---|---|
| `superpowers:brainstorming` | bk-spec | bk-build, bk-design, bk-plan, bk-audit | "before any creative work": features, components and behavior changes, so it opens before small changes, designs and options too |
| `superpowers:dispatching-parallel-agents` | bk-build | bk-debug, bk-plan, bk-review, bk-research | a way of working on several tasks at once, not an intent |
| `superpowers:executing-plans` | bk-build | bk-spec | executes a written plan: a step of the pack's own chain on a feature request |
| `superpowers:finishing-a-development-branch` | bk-ship | bk-build, bk-spec | integrates finished work: merge, PR or cleanup; the last step of the pack's own chain |
| `superpowers:receiving-code-review` | bk-review | bk-build | handles review comments, then changes the code |
| `superpowers:requesting-code-review` | bk-review | bk-ship, bk-build, bk-spec | "completing tasks, implementing major features, or before merging" |
| `superpowers:subagent-driven-development` | bk-build | bk-spec | executes a plan in this session: a step of the pack's own chain on a feature request |
| `superpowers:systematic-debugging` | bk-debug | bk-perf, bk-db, bk-ops | "any bug, test failure, or unexpected behavior": a slow page, a lock and an alert are unexpected behavior too |
| `superpowers:test-driven-development` | bk-test | bk-build, bk-spec, bk-debug | "any feature or bugfix": tests are the means, the request is the change |
| `superpowers:using-git-worktrees` | bk-build | bk-spec, bk-plan | prepares a workspace before feature work |
| `superpowers:verification-before-completion` | bk-ship | bk-build, bk-spec, bk-test, bk-debug, bk-review | "before committing or creating PRs", and before any claim that work is done |
| `superpowers:writing-plans` | bk-plan | bk-spec, bk-build | plans a multi-step task: the step after brainstorming in the pack's own chain |
| `feature-dev:feature-dev` | bk-spec | bk-build, bk-plan | clarifies, designs and builds a feature in one command |
| `frontend-design:frontend-design` | bk-design | bk-build, bk-spec | visual design "when building new UI", so a screen to build reaches it |
| `code-modernization:modernize-assess` | bk-audit | bk-map | inventory and assessment of a legacy system |
| `code-modernization:modernize-extract-rules` | bk-map | bk-spec | business rules read out of the code |
| `code-modernization:modernize-reimagine` | bk-build | bk-spec | specs, then a rebuild |
| `mattpocock-skills:codebase-design` | bk-audit | bk-spec, bk-build, bk-plan, bk-map | vocabulary for module design, used while reading, deciding and building |
| `mattpocock-skills:diagnosing-bugs` | bk-debug | bk-perf, bk-db, bk-ops | "hard bugs and performance regressions", "broken/throwing/failing" |
| `mattpocock-skills:domain-modeling` | bk-spec | bk-map, bk-audit | terminology, CONTEXT.md and decision records |
| `mattpocock-skills:grill-me` | bk-spec | bk-plan, bk-audit | interview about a plan or design |
| `mattpocock-skills:grill-with-docs` | bk-spec | bk-plan, bk-audit | the same interview, with records written |
| `mattpocock-skills:grilling` | bk-spec | bk-plan, bk-audit | interview about a plan, decision or idea |
| `mattpocock-skills:implement` | bk-build | bk-spec | implements from a spec or tickets, as the superpowers plan runners do |
| `mattpocock-skills:improve-codebase-architecture` | bk-audit | bk-map | scans the codebase, then offers options |
| `mattpocock-skills:prototype` | bk-spec | bk-design, bk-build | a throwaway build that answers a design question |
| `mattpocock-skills:tdd` | bk-test | bk-build, bk-spec, bk-debug | "build features or fix bugs test-first" |
| `mattpocock-skills:wizard` | bk-ops | bk-setup | provisioning and credentials, step by step |
| `fullstack-dev-skills:angular-architect` | bk-build | bk-spec, bk-debug, bk-test, bk-perf | expert rule; its description says "test", "optimiz" |
| `fullstack-dev-skills:api-designer` | bk-spec | bk-audit, bk-build | designs an API before it is built |
| `fullstack-dev-skills:architecture-designer` | bk-audit | bk-spec, bk-map, bk-plan | designs, reviews and decides on architecture |
| `fullstack-dev-skills:chaos-engineer` | bk-ops | bk-test | failure injection and runbooks |
| `fullstack-dev-skills:cli-developer` | bk-build | bk-spec, bk-debug | expert rule |
| `fullstack-dev-skills:cloud-architect` | bk-ops | bk-audit | cloud design, migration and cost |
| `fullstack-dev-skills:code-documenter` | bk-build | bk-map | writes documentation; the kit files that under a small change |
| `fullstack-dev-skills:cpp-pro` | bk-build | bk-spec, bk-debug, bk-perf | expert rule; its description says "optimiz" |
| `fullstack-dev-skills:csharp-developer` | bk-build | bk-spec, bk-debug, bk-db | expert rule; its description says "database" |
| `fullstack-dev-skills:database-optimizer` | bk-db | bk-perf | slow queries and execution plans |
| `fullstack-dev-skills:debugging-wizard` | bk-debug | bk-ops, bk-db, bk-perf | errors, stack traces and logs, the same reach as the other two debugging skills |
| `fullstack-dev-skills:devops-engineer` | bk-ops | bk-build, bk-setup, bk-debug | CI/CD, containers, deploys, incidents; a pipeline change is also a code change, a failing one a bug |
| `fullstack-dev-skills:django-expert` | bk-build | bk-spec, bk-debug, bk-perf, bk-db | expert rule; its description says "optimiz", "queries" |
| `fullstack-dev-skills:dotnet-core-expert` | bk-build | bk-spec, bk-debug | expert rule |
| `fullstack-dev-skills:embedded-systems` | bk-build | bk-spec, bk-debug, bk-perf | expert rule; its description says "optimiz" |
| `fullstack-dev-skills:fastapi-expert` | bk-build | bk-spec, bk-debug, bk-perf, bk-db | expert rule; its description says "performance", "database" |
| `fullstack-dev-skills:flutter-expert` | bk-build | bk-spec, bk-debug, bk-perf | expert rule; its description says "performance" |
| `fullstack-dev-skills:fullstack-guardian` | bk-build | bk-spec, bk-audit | full-stack features, "or technology selection decisions" |
| `fullstack-dev-skills:game-developer` | bk-build | bk-spec, bk-debug, bk-perf | expert rule; its description says "optimiz" |
| `fullstack-dev-skills:golang-pro` | bk-build | bk-spec, bk-debug, bk-test, bk-perf | expert rule; its description says "test", "optimiz" |
| `fullstack-dev-skills:graphql-architect` | bk-build | bk-spec, bk-debug, bk-perf, bk-db | expert rule; its description says "optimiz", "query" |
| `fullstack-dev-skills:java-architect` | bk-build | bk-spec, bk-debug, bk-perf, bk-db | expert rule; its description says "optimiz", "queries" |
| `fullstack-dev-skills:javascript-pro` | bk-build | bk-spec, bk-debug, bk-perf, bk-review | expert rule; its description says "optimis", "review" |
| `fullstack-dev-skills:kotlin-specialist` | bk-build | bk-spec, bk-debug, bk-design | expert rule; its description says "UI" |
| `fullstack-dev-skills:laravel-specialist` | bk-build | bk-spec, bk-debug, bk-test, bk-perf, bk-db | expert rule; its description says "test", "optimis", "queries" |
| `fullstack-dev-skills:legacy-modernizer` | bk-plan | bk-audit, bk-map | migration strategy, dependency maps, roadmaps |
| `fullstack-dev-skills:mcp-developer` | bk-build | bk-spec, bk-debug | expert rule |
| `fullstack-dev-skills:microservices-architect` | bk-audit | bk-spec, bk-plan | splitting a system into services |
| `fullstack-dev-skills:monitoring-expert` | bk-ops | bk-perf, bk-debug | monitoring, "debugging production issues", load tests and profiling |
| `fullstack-dev-skills:nestjs-expert` | bk-build | bk-spec, bk-debug, bk-test | expert rule; its description says "test" |
| `fullstack-dev-skills:nextjs-developer` | bk-build | bk-spec, bk-debug, bk-perf, bk-ops | expert rule; its description says "performance", "deploy" |
| `fullstack-dev-skills:pandas-pro` | bk-build | bk-spec, bk-debug, bk-perf | expert rule; its description says "performance" |
| `fullstack-dev-skills:php-pro` | bk-build | bk-spec, bk-debug, bk-test | expert rule; its description says "test" |
| `fullstack-dev-skills:playwright-expert` | bk-test | bk-debug | browser tests and flaky ones |
| `fullstack-dev-skills:postgres-pro` | bk-db | bk-perf | PostgreSQL queries and features |
| `fullstack-dev-skills:python-pro` | bk-build | bk-spec, bk-debug, bk-test | expert rule; its description says "test" |
| `fullstack-dev-skills:rails-expert` | bk-build | bk-spec, bk-debug, bk-test, bk-perf, bk-db | expert rule; its description says "test", "optimiz", "queries" |
| `fullstack-dev-skills:react-expert` | bk-build | bk-spec, bk-debug, bk-perf | expert rule; its description says "performance" |
| `fullstack-dev-skills:react-native-expert` | bk-build | bk-spec, bk-debug, bk-perf | expert rule; its description says "optimiz" |
| `fullstack-dev-skills:rust-engineer` | bk-build | bk-spec, bk-debug, bk-perf, bk-review | expert rule; its description says "optimiz", "review" |
| `fullstack-dev-skills:salesforce-developer` | bk-build | bk-spec, bk-debug, bk-perf, bk-db, bk-ops | expert rule; its description says "optimiz", "queries", "CI/CD" |
| `fullstack-dev-skills:secure-code-guardian` | bk-build | bk-spec, bk-review | implements auth and hardening |
| `fullstack-dev-skills:shopify-expert` | bk-build | bk-spec, bk-debug, bk-perf, bk-design | expert rule; its description says "optimiz", "UI" |
| `fullstack-dev-skills:spark-engineer` | bk-build | bk-spec, bk-debug, bk-perf, bk-db | expert rule; its description says "performance", "SQL" |
| `fullstack-dev-skills:spec-miner` | bk-map | bk-spec | reads a specification out of existing code |
| `fullstack-dev-skills:spring-boot-engineer` | bk-build | bk-spec, bk-debug | expert rule |
| `fullstack-dev-skills:sql-pro` | bk-db | bk-perf, bk-build, bk-spec | slow queries, and "design or migrate a schema", which a data change to a feature reaches |
| `fullstack-dev-skills:swift-expert` | bk-build | bk-spec, bk-debug, bk-design | expert rule; its description says "UI" |
| `fullstack-dev-skills:test-master` | bk-test | bk-debug, bk-perf | tests, mocks, coverage, "debugging flaky tests", load tests |
| `fullstack-dev-skills:the-fool` | bk-audit | bk-plan, bk-spec | challenges a plan or decision |
| `fullstack-dev-skills:typescript-pro` | bk-build | bk-spec, bk-debug | expert rule |
| `fullstack-dev-skills:vue-expert` | bk-build | bk-spec, bk-debug, bk-perf | expert rule; its description says "optimis" |
| `fullstack-dev-skills:vue-expert-js` | bk-build | bk-spec, bk-debug | expert rule |
| `fullstack-dev-skills:websocket-engineer` | bk-build | bk-spec, bk-debug | expert rule |
| `fullstack-dev-skills:wordpress-pro` | bk-build | bk-spec, bk-debug, bk-perf, bk-db | expert rule; its description says "optimiz", "query" |
| `fullstack-dev-skills:common-ground:COMMAND` | bk-spec | bk-map | surfaces assumptions about the project |
| `fullstack-dev-skills:project:discovery:create-epic-discovery` | bk-research | bk-spec | discovery document |
| `fullstack-dev-skills:project:discovery:synthesize-discovery` | bk-research | bk-spec | summary of discovery |
| `fullstack-dev-skills:project:execution:complete-ticket` | bk-ship | bk-close | closes a ticket |

**The host's own skills, on both branches alike** (28)

| Entry | Primary class | Also on-intent | Why |
|---|---|---|---|
| `code-review` | bk-review | - | reviews the diff |
| `security-review` | bk-review | - | security review of the diff |
| `simplify` | bk-review | bk-build | reviews changed code and edits it |
| `verify` | bk-test | bk-ship, bk-build | runs the app to check a change |
| `run` | bk-test | bk-build, bk-debug | starts the app to see it work |
| `debug` | bk-debug | - | looks into a session's own problems |
| `init` | bk-setup | - | writes CLAUDE.md |
| `update-config` | bk-setup | - | host settings |
| `run-skill-generator` | bk-setup | - | writes a skill for the project |
| `fewer-permission-prompts` | bk-setup | - | host settings |
| `claude-approvals` | bk-setup | - | approval policy files |
| `keybindings-help` | other | - | host shortcuts |
| `doctor` | other | - | checks the host |
| `design` | bk-design | - | designs a page |
| `design-sync` | bk-design | - | design files |
| `artifact-design` | bk-design | - | designs a page |
| `dataviz` | bk-design | bk-build | charts |
| `slides` | other | - | a deck |
| `whiteboard` | other | - | a board |
| `artifact-diagramming` | bk-map | bk-design | diagrams |
| `artifact-capabilities` | other | - | published pages |
| `deep-research` | bk-research | - | research from many sources |
| `batch` | bk-build | bk-plan | a wide change split over agents |
| `loop` | other | - | repeats a prompt |
| `schedule` | other | - | scheduled runs |
| `claude-api` | bk-research | bk-build | documentation of an API |
| `workflow-authoring` | other | - | host scripts |
| `plugin-authoring` | other | - | host plugins |

<!-- table:end -->

## Review

One independent reviewer (an Opus subagent that did not write any of this, asked for bugs and for bias in either direction) read the code, the table and this file. It found no path that opens a session before approval, or with a missing, moved or edited pack, and no change to K, S or F. It reported 20 findings, 9 of them important, and most of those would have worked **against the stack** or produced a reading from incomplete data. What changed because of them:

- **Counting.** Calls turned down by the permission prompt count as openings; timed-out sessions are scored; no reading while a session is missing on either side.
- **Stopping.** A reached plan limit ends the run (before, a simulated limit let 112 sessions fail and still printed "fewer on K"). The approval names its steps. The reason of a stop stays with the results.
- **Table.** `test-master`, the superpowers chain, `sql-pro`, `devops-engineer`, `codebase-design` and `implement` were wider in their own words than in the table; `resolving-merge-conflicts` was narrower. The word groups of the expert rule are now stated and applied to every entry.
- **This file.** The routers, the kit's side of unfairness and nested openings are disclosed; a wrong reason under question 5 was removed.

One proposal was declined: giving the framework experts `bk-research` (see the unfairness table).

A second independent review (another Opus subagent, on the changes only) found no blocker, 4 important defects and 8 minor ones. All were fixed: a resumed run is now bound to the prompts, the sample application and the profile as well; a changed host is refused before a session is spent; a session that outlived its kill is never scored; `writing-plans` carries `bk-build` like the other steps of its chain; and this file no longer claims stops for M1 that only M2 has. A third read covered those fixes: no blocker, 3 important defects and 2 minor ones, all fixed. The important ones: a session refused by the plan's limit or the login no longer counts against its prompt; the way to retry a lost prompt is written down; and the benchmark runner (M3) ends a run with St when a session was refused. That was the last of the three rounds allowed, so these last fixes were checked by tests and by their author only.

## Not verified

- That `feature-dev` and `frontend-design` load, and that all eight packs load together.
- Whether host 2.1.332 still turns down a skill that declares `allowed-tools`. The scorer gives the same count either way.
- That `DISABLE_AUTOUPDATER` holds the host at its version. The runner notices a change in any case.
- That `/context all` sent through standard input in `-p` mode prints the same text as the kept readings. If it does not, the first reading stops the run.
- Whether `/context` calls the model.
- Any cost, time or token figure for St.
