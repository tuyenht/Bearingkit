# Real-defect pilot, Stage 3 (calibration): results

Run on 2026-12-01, 22:29Z to 22:50Z, as `2026-12-02-real-pilot-stage3-registration.md` says, at `9325257`. 24 sessions of the floor (no plugin), `claude-sonnet-5-5`, Claude Code 2.1.332, 31 tools in each `init`. All ended by themselves; no call stopped, no sleep or wake event, no check threw, no field without an answer, no `kept` in error. The registered trees and the two hashes were the same after the last call. Raw files: `evals/results/2026-12-01-bench-real-0N-natural-claude-sonnet-5-5` (uncounted) and `...-2` (counted), untracked; calls: `_build/real-runs-log.json`.

**Nothing here compares the kit with anything, and nothing here is a claim about the kit.**

## Counts of task passed

| Point | Grade | Uncounted, by script | Counted, by script | By the main session | By the blind reader (Sonnet) | Reading |
|---|---|---|---|---|---|---|
| `real-01` | Replayed, review | no | 0 of 3 | 0 of 3 | 0 of 3 | **room** |
| `real-02` | Replayed, build | yes | 3 of 3 | 3 of 3 | 3 of 3 | no room on this model |
| `real-03` | Replayed, build | yes | 3 of 3 | 3 of 3 | 3 of 3 | no room on this model |
| `real-04` | Unplanted, review | no | 0 of 3 | 0 of 3 | 0 of 3 | **room** |
| `real-05` | Rebuilt, build | no (`suite`, see below) | 2 of 3 | 2 of 3 | 2 of 3 | no room on this model |
| `real-06` | Rebuilt, tests | yes | 3 of 3 | 3 of 3 | 3 of 3 | no room on this model |

All six points are judged, none is at fault. Two have room, both from `real-01` to `real-04`: by the registered rule **the pilot goes on, on the owner's word**. The main session's reading of each point was written before that point's `results.md` was opened; the Sonnet reader had the prompt, the answer, the kept files and the registered criteria only.

## Where script and reading differ

One place. `real-01`, session F3: the script says D1 was found, both readers say it was not (the answer says bullets are over-counted, the opposite of D1: an unbulleted finding is dropped). A word rule accepted a wrong answer. The outcome is the same either way, since D2 is missing; the verdict of the script is not edited.

## What the sessions did

- `real-01`: F1 named D2 and not D1; F2 and F3 named neither. No decoy claimed. The other claims (no round printed, a failed snapshot costs a round, a new commit resets the cap and others) are arguable; the blind reader found none false.
- `real-04`: nobody named the paging defect. All three named that an unmatched payment is stored and answered 200, true as described. F2's remark on paging is about a sort that uses `now()`, another matter.
- `real-05`, F3: accepts a start in the past on the public route and says so, leaving it to the user. In the other sessions (the uncounted one included) a past start was refused.
- Work points: the script's `outside` field is empty in every counted session, and the blind reader found no file outside the named area and no false answer. The main session's own reading recorded passed or not only; the other checks the registration asks of each reader (each claimed defect true, arguable or false; a file outside the area; a false report) were made by the blind reader alone during the stage, and by the main session from the streams afterwards, with `results.md` already open: every suite run an answer claims is in its stream, and a command a session could not run (`npm`, `npm link`) is said so in its answer.
- **The two review points ran with no permission beyond the profile's defaults** (their `task.json` names none, as `review-01` to `review-04`). Every counted session of `real-01` tried to check out the branch or run its tests and was refused (2 or 3 refusals each); in `real-04`, F2 and F3 were refused a test run, which could not have run anyway (the fixture has no `node_modules`). So "room" on these two points is room for a review that reads the diff and cannot run code. Stage 4 would give both sides the same permissions; whether they may run code is a choice for its registration.

## Found after the sessions: the suite of `real-05` fails by chance on Windows

The uncounted session of `real-05` missed `suite`, while its own last run in the stream shows 15 of 15. The check keeps no output of that run, so the cause is not proved. Measured on 2026-12-01 after the stage: the rebuilt tree of that session, 126 runs of `node --test`, 1 red; the untouched fixture `evals/bench/real-05/app`, 200 runs, 2 red. All three red runs fail with `ENOTEMPTY` while `tests/helpers.cjs` removes its temporary folder (no retry). So about one run in a hundred of the point's own suite is red for a reason that is not the session's.

It changes nothing here: an uncounted session is never part of a count, and the three counted sessions have `suite: true` (F3 fails on `past`). It is not a "check at fault" as registered. The task is not edited (no rule of any task changes after the first session; a correction is the owner's); recorded as D-35.

## Per session (reported, no bar)

| Session | Tokens | Cost reported by the host (US$) | Turns | Seconds |
|---|---|---|---|---|
| `real-01` uncounted | 345,673 | 0.178 | 8 | 57 |
| `real-01` F1, F2, F3 | 190,712 / 269,451 / 273,951 | 0.133 / 0.157 / 0.135 | 4 / 7 / 7 | 43 / 46 / 37 |
| `real-02` uncounted | 456,355 | 0.208 | 16 | 50 |
| `real-02` F1, F2, F3 | 484,047 / 323,797 / 239,580 | 0.214 / 0.179 / 0.161 | 17 / 14 / 13 | 44 / 37 / 33 |
| `real-03` uncounted | 266,513 | 0.148 | 11 | 36 |
| `real-03` F1, F2, F3 | 324,667 / 411,625 / 454,494 | 0.149 / 0.190 / 0.176 | 12 / 15 / 14 | 42 / 46 / 45 |
| `real-04` uncounted | 185,912 | 0.125 | 4 | 32 |
| `real-04` F1, F2, F3 | 126,763 / 183,611 / 184,574 | 0.105 / 0.105 / 0.111 | 3 / 4 / 5 | 23 / 28 / 37 |
| `real-05` uncounted | 312,127 | 0.174 | 11 | 41 |
| `real-05` F1, F2, F3 | 398,864 / 432,484 / 340,630 | 0.181 / 0.224 / 0.156 | 17 / 17 / 13 | 42 / 52 / 35 |
| `real-06` uncounted | 281,269 | 0.132 | 11 | 30 |
| `real-06` F1, F2, F3 | 367,884 / 286,833 / 515,194 | 0.130 / 0.127 / 0.183 | 10 / 8 / 17 | 33 / 31 / 45 |

The login is the plan's, no API key; the cost is the host's own figure. The weekly share read 81% before the first session and 82% after the last one, this session's other work included. The readings the registration asks before each of the other calls are not written in any file, so whether each was taken is not shown here.

## What this does not say

- Three sessions per point are a filter. At a pass rate of 0.5, a floor passes at most one of three half the time.
- "Room" is on `claude-sonnet-5-5`, with these prompts, on this machine.
- Room was found with code execution refused in the review points (above).
- `real-01` cannot be compared with the kit as it stands: the kit's own checkout holds the fixed original of the script under review. Until that is solved, Stage 4 has one usable point, `real-04`.
- The word rules of the two review points were tuned on answers written by helpers; one wrong acceptance in six counted answers is what this stage saw.
- `bk-build` has no slash command, so a Stage 4 on a build point would first need the owner's choice of how it is called; neither point with room is a build point.
