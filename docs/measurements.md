# Bearingkit measurements: an English index

This page lists every number quoted on [bearingkit.dev](https://bearingkit.dev) and in the README, with where it is recorded and how to check it. It holds no number of its own. The project's dashboard is [`docs/status.md`](status.md), written in Vietnamese and rewritten each session; where the two differ, `docs/status.md` is right and this page is stale.

Last checked on 2026-12-08, at `d643eb7`: every row of "Counts", the routing section and the cost section, each against the record or command it names, and the site's wording against them. In the per-skill table, the `bk-review` cost and the pointer of the `node.md` row were checked; the other rows are carried from 2026-10-09 unchecked. On 2026-12-24 the Antigravity result, the four prompts shown and the cost against no skill were checked again, with the site's wording on them. On 2026-12-31 the `bk-review` cost was measured again and checked against the streams, with the wording of the site and the README on it.

## Counts

| Number | Value | How to check |
|---|---|---|
| Skills | 17, plus the protocol (`bk-protocol`) | `ls skills/` |
| Agents that passed the acceptance test | 2: Claude Code, Antigravity 2.0 app | [`docs/hosts.md`](hosts.md) |
| Routing test prompts | 96, of which 44 Vietnamese and 52 English | `evals/activation/phase-1.jsonl`, field `lang` |
| Automated tests | 1,207: 1,206 passing, 0 failing, 1 skipped, on Windows with Node 25.3.0, 2026-12-24, at `4ea903f` (the figure on the site, with its date). Before that 993 on 2026-12-13 at `ad1c8cb` and 974 on 2026-12-08 at `d643eb7`. The earlier figure, 248 on 2026-10-09, was counted the same way: every test file sat directly in `tests/` then and now (32 files then, 48 now), so `tests/*.test.cjs` and `"tests/**/*.test.cjs"` select the same files; the rise is new test files and more tests per file | `node --test "tests/**/*.test.cjs"`, last line block (`tests`, `pass`, `fail`, `skipped`) |
| Sources studied | 23 | `upstream/sources.json` |
| Work began | September 2026: first commit `a9fc335` on 2026-09-10, GitHub repository created 2026-09-09T17:40Z (2026-09-10 in Vietnam). The repository was still private on 2026-09-24 (`docs/compat/2026-09-24-claude-plugin-install-local-path.md:35`); the date it became public is not recorded, so the site does not say "in the open since September"; `gh repo view --json visibility` read `PUBLIC` on 2026-12-09 | `git log --reverse`, `gh repo view --json createdAt` |
| Source items inventoried | 1,295 from 22 sources: 46 to adapt, 610 kept as ideas, 639 dropped | `node scripts/inventory-items.cjs totals docs/specs/2026-09-18-item-inventory.md` (the inventory itself is in Vietnamese) |
| Stack rule files in `bk-build` | 8 | `ls skills/bk-build/references/stacks/` |
| Fixed context on Claude Code | about 4,100 tokens against a budget of 5,000, 17 skills, read again on 2026-12-07 with `/context` in the isolated profile (Claude Code 2.1.332; `docs/autopilot/decisions.md` entry 138) | `docs/status.md`, section 2, row 5 |

## Routing: does a request open the right skill

- Measured on the 60-prompt core set (six intents: question, small change, feature, bug, review, ship).
- Claude Code, 2026-09-16: recall 0.958, precision 1.000. Antigravity 2.0, 2026-09-17, rescored 2026-09-20: recall and precision 0.979.
- That run predates `bk-db`, `bk-ops`, `bk-map`, `bk-research` and `bk-perf` (their design files in `docs/specs/` are dated 2026-09-18 to 2026-09-23). Each was checked when it was added, on Claude Code, on the prompts around it (for example `bk-db` 15 of 15 and `bk-map` 22 of 23 routed as labelled; line 3 of each design file). The whole 96-prompt set ran on Claude Code on 2026-12-09 (host 2.1.332, Sonnet): 95 of 96 as labelled, 0 false activations; the 60-prompt core 59 of 60 against 58 of 60 in September, the 36 newer prompts 36 of 36 (`docs/autopilot/decisions.md` entry 146). Antigravity 2.39.0 ran the set on 2026-12-12 with Gemini 4 Neon Medium, because the September model is no longer offered, so the two runs are not under the same conditions: core 58 of 60, counting two prompts run again after harness faults (56 as first run), 2 false activations against 1 in September, the 36 newer prompts 36 of 36 (entry 155). The limit set beforehand was September's 1, so this check was not met by one wrong opening. Whether v0.3 goes ahead with it not met is the owner's open decision.
- The four prompts the site shows (`feat-en-01`, `bug-en-01`, `rev-en-04`, `ship-en-02`, and `feat-vi-01`, `bug-vi-01`, `rev-vi-04`, `ship-vi-02` on the Vietnamese page) are in the core 60 and none is among the misses of the 2026-09-16/17 run on either agent. In the earlier run of 2026-09-10, `feat-en-01` and `rev-vi-04` were misses, fixed by changes to the skills' cues before that run (`docs/compat/phase-1-gate.md`, lines 38 and 92). Until 2026-12-24 the pages showed `ship-en-03` ("Ship the invoice export.") and `ship-vi-03`. `ship-en-03` was replaced after it missed: on 2026-12-09 it opened `bk-spec` instead of `bk-ship`, the one miss of that run (entry 146), and it still counts in the 95 of 96. `ship-vi-03` passed that run and was replaced so that both pages show the same request; it was a miss on 2026-09-10, with other wording (same file, line 39).
- Record: [`docs/compat/2026-09-16-daily-driver-gate.md`](compat/2026-09-16-daily-driver-gate.md).
- Routing says nothing about the quality of the code that follows.

## Each skill against the skills it was adapted from

Same task, starting code, model and agent on both sides; small samples. A skill with no row here has not been compared, and nothing says it is better than its source.

| Skill or file | Result | Record |
|---|---|---|
| `bk-review` | equal outcome on one task (`review-01`). Cost of the present text, 2026-12-31: no clear difference from the source's command, 1.53 times the host's own `/code-review`. An earlier text, 2026-09-24: 2.9 and 3.9 times (natural and command prompt), 2.1 and 3.3 times the tokens | [`2026-12-31-bk-review-cost-results.md`](specs/2026-12-31-bk-review-cost-results.md); [`2026-09-24-benchmark-kit-vs-sources-design.md`](specs/2026-09-24-benchmark-kit-vs-sources-design.md) |
| `bk-debug` | equal outcome | `docs/status.md`, section 2, row 7; design: [`2026-09-25-bk-debug-design.md`](specs/2026-09-25-bk-debug-design.md) |
| `bk-plan` | met its registered bars on task `plan-01` with `claude-sonnet-5-5`, on the text's second run, under handling B with F, which the owner chose; better than `superpowers:writing-plans` as read on that task and that model only; against `to-tickets`, the source of the new reference, not compared; median cost 1.27 times the source's. Not to be said: that the second run replicates the first, or that the two runs pool; that the second freeze's edits caused the pass; anything about "Sonnet" in general; that the guard shows the text works (no session of the guard loaded `bk-plan`); that the two runs used the same model | [`2026-10-03-bk-plan-design.md`](specs/2026-10-03-bk-plan-design.md) |
| `node.md`, `python.md`, `php-laravel.md` | no clear difference (`node-01` p = 1.0, `py-01` p = 0.2, `php-01` p = 1.0; eight sessions a side) | `docs/status-history.md`, appendix of 2026-10-29 (moved there from `docs/status.md`); designs: [`2026-09-26-stack-node-python-design.md`](specs/2026-09-26-stack-node-python-design.md), [`2026-09-28-stack-php-laravel-design.md`](specs/2026-09-28-stack-php-laravel-design.md) |
| `shell.md` | above using no skill and above a pack with no shell skill, on a PowerShell 5.1 task, repeated on a second day; against its own source, no clear difference | [`2026-10-01-stack-shell-design.md`](specs/2026-10-01-stack-shell-design.md) |
| `c-cpp.md` | no clear difference from one of its two sources; the other was not compared | [`2026-10-08-stack-c-cpp-design.md`](specs/2026-10-08-stack-c-cpp-design.md) |

## Cost

Every ratio below is of median cost per session (USD, as the host estimates it) unless it says tokens. They are per task and do not form one range.

- Against its sources, Sonnet:
  - `debug-01`: level, 0.259 against 0.258 USD, sixteen sessions a side, with the `bk-debug` text of `77de975`, which is still the current text (`git log 77de975..HEAD -- skills/bk-debug` prints nothing); its confirmation run, sixteen more a side, gave 0.255 against 0.277 (lines 380 and 381); with the earlier step 4, 1.4 times. [`2026-09-24-benchmark-kit-vs-sources-design.md`](specs/2026-09-24-benchmark-kit-vs-sources-design.md), lines 314 and 351.
  - `plan-01` (`claude-sonnet-5-5`): 1.27 times. [`2026-10-03-bk-plan-design.md`](specs/2026-10-03-bk-plan-design.md), line 579.
  - `review-01`, the present text, 2026-12-31, three sessions a cell: by command, no clear difference from `pr-review-toolkit` (0.167 against 0.575 USD, ranges overlapping); on the natural prompt, 1.53 times the host's own `/code-review` (0.258 against 0.169), which is what the other side opened. [`2026-12-31-bk-review-cost-results.md`](specs/2026-12-31-bk-review-cost-results.md).
  - `review-01`, an earlier text, 2026-09-24: 2.9 times (natural prompt) and 3.9 times (command prompt); in tokens 2.1 and 3.3 times. Other model and host than 2026-12-31: not a trend. Benchmark design, line 483.
  - On Haiku, the early tasks: 1.1 to 3.3 times. Benchmark design, line 202.
  - Not counted: the real-defect pilot's Stage 5 (`real-04`, 2026-12-05) recorded the kit at 5.67 against 6.63 USD, but its registered reading is "not compared under equal permissions" (`docs/autopilot/decisions.md` entry 135), so it is no comparison.
- Against using no skill at all, Sonnet:
  - `build-01`: 1.9 times; the floor ran with narrower permissions than the kit (`docs/handoff/2026-09-26-p2-bk-build-guard.md`, line 45). [`2026-09-26-bk-build-design.md`](specs/2026-09-26-bk-build-design.md), line 218.
  - `test-01`: 2.1 times. [`2026-09-26-bk-test-design.md`](specs/2026-09-26-bk-test-design.md), line 90.
  - `debug-01`: 2.5 times (0.330 against 0.131 USD), with the `bk-debug` text before `77de975`; no floor ran beside the `77de975` text. An earlier, unregistered observation on another text gave 0.335 against 0.124 to 0.129 ([`2026-09-25-bk-debug-design.md`](specs/2026-09-25-bk-debug-design.md), line 150). Benchmark design, lines 302 and 304.
  - `review-01`, an earlier text that always called an Opus reviewer there, 2026-09-24: 7 times (4.4 times in tokens). Benchmark design, line 483.
  - `plan-01` (`claude-sonnet-5-5`): 2.65 times, eight sessions a side, every session with the same 31 tools (bk-plan design, lines 543 and 579). The first run, of an earlier text on `claude-sonnet-5`, gave 1.99 (line 410); the two runs are not pooled.
  - The site's "four tasks" are `build-01`, `test-01`, `debug-01` and `plan-01`.
- The site's 1.9 to 2.65 mixes models and texts: the 2.65 is on `claude-sonnet-5-5`, and the 2.5 is `debug-01` on its earlier text, while its "about the same" against the sources is on the current one. The site says so beside the range (both languages).

## Not shown

- No task yet meets the v1.0 bar: at least the sources' pass rate and fewer tokens.
- The outcome and cost of work with Bearingkit have not been measured against a hand-assembled stack of packs; that step is not approved. The first two steps ran on 2026-12-24 ([results](specs/2026-12-24-kit-vs-stack-results.md)): at session start the kit adds 4.1k tokens and a stack of eight packs 11.9k; on 96 prompts written for the kit there is no clear difference in wrong, extra or off-intent activations.
- Antigravity IDE has not passed the acceptance test. Gemini CLI, Cursor, Codex, Copilot CLI and Factory Droid are untested.
