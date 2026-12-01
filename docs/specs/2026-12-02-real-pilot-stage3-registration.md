# Real-defect pilot, Stage 3 (calibration): registration

Status: registered before any session of any point. In force from the commit that brings this file and the six tasks to `main`. Owner's word: the label "Pilot giai đoạn 1-3 (Recommended)" of 2026-12-01 (log entry 128), until 2026-12-02T02:30Z, weekly cap 95%. Design: `2026-11-01-real-defect-pilot-design.md`; where this file is silent the design holds.

## What runs

One session of the floor (branch `F`, no plugin, variant `natural`) that is not counted, then three counted, for each of six points, in the order `real-01` to `real-06`: 24 sessions, `claude-sonnet-5-5`, the isolated profile's login, no API key. Each call is one start of `node _build/real-runs.cjs <point> <uncounted | counted>` (its log is `_build/real-runs-log.json`, its trees are read from `_build/real-trees.json`, both untracked), which calls `node bin/bearingkit.cjs bench --task <point> --config-dir C:/Projects/Bearingkit/_build/profile/claude --branches F --variants natural --runs <1 or 3> --model claude-sonnet-5-5` under the machine lock: twelve calls, one at a time. Limits come from each `task.json`: 900 seconds and 60 turns.

Registered state, which the script compares before every call and refuses on a difference:

| What | Value |
|---|---|
| tree of `evals/bench` | `8cabc2ea40f5a55d2e180ed483bbf556fc179538` |
| tree of `scripts` | `0817b099cafcf2545e92596f9efe474b60f24896` |
| tree of `bin` | `060348bb0f57901b9533e415eba187b213f72233` |
| sha256 of `_build/real-runs.cjs` (untracked), first 16 digits, checked by hand before the first call and after the last | `b2c9197dbbe654f1` |
| sha256 of `_build/real-trees.json` (untracked), first 16 digits, checked the same way | `aa8fc78c2f300ef0` |

Before the first call, by hand: a one-line answer from the profile, outside every task. Before every call, by hand: the weekly usage is read and is under 95%, and the five-hour usage, when the reading shows one, is under 85%. By script, after taking the machine lock: the last start has not passed (an uncounted call by 02:05Z, a counted one by 01:20Z, so that sessions at their full 900 seconds, with their checks and resets, end before 02:30Z), mains power (battery status 2 or 6 to 9), no key, endpoint, provider or model variable set, nothing uncommitted under those three directories, the registered trees, no earlier stop and no unfinished entry in the log, every earlier point finished (its counted call made, or its uncounted session not usable). A call that does not meet one is not made. After every call the System log's sleep and wake events between its start and its end are counted (an unreadable log is recorded as null).

## What counts

Every session of a counted call has exactly one reading of how it ended, from its stream and the runner's `meta.json`:

- **by itself**: a result that is a success and no error, and the runner did not cut it. It is scored.
- **at its limit**: cut by the runner at 900 seconds (with or without an answer before it), or out of turns (`error_max_turns`). It is a miss in both counts, whatever `results.md` or a reader says of the work it left; both are reported.
- **otherwise**: no `init`, a refusal, an error of the API or the host, lost for any other reason. It is not counted, and its point reads "not judged", since no session is run again.

A counted session also needs an `init` (each one, where there are several) that names `claude-sonnet-5-5`, the Claude Code version of the uncounted session of its point, and no plugin other than the host's built-in ones (`source` ends with `@builtin`); else its point reads "not judged". A call during which the System log has a sleep or wake event is marked, and is counted as it scored.

- **Uncounted session.** It answers one question, whether the task can be run at all. It is usable when it ended by itself, on the right model with no plugin as above, and its check, where the point has one, did not throw. If not, its point reads "not judged" (never "at fault"), its counted call is not made, and the next point goes on. Its outcome is reported, is never part of a count and never moves a rule.
- **What stops the stage:** a refusal at login or on quota (a synthetic message, and a result that is an error and names the login or the limit); a session that outlived its kill; the runner's own "stopped:" (login, seven-day or five-hour window, the last seen rarely in a stream, so it is also read by hand); a runner that could not be started or ended; an unfinished entry in the log (the call was killed midway: the machine lock is then left and goes by the autopilot spec's rule); registered trees that changed during a call; a usage reading at its figure. Nothing is started after it. Sessions that had ended stand; every point with fewer than three counted sessions reads "not judged".
- A call that ran no session and is none of those stops may be made again after its cause is written down. A call that ran at least one session is never made again: with fewer sessions than asked, its point reads "not judged".
- **Check at fault**, decided only so: on a counted session, the check threw; or a field of the check differs from what its `what` line in `task.json` says, shown by a command recorded with its output on the kept tree, and both readers agree. A word rule that missed a right answer or accepted a wrong one, and a disagreement without that proof, are not a fault: they are what the second count is for. A point at fault is reported with its outcome and not counted; a correction is the owner's. No rule of any task changes after the first session of the stage, whatever it shows.
- **A field with no answer** (`noAnswer`: the check's own time limit cut a run) is a miss in the script's count, as the bench records it. If giving that session a pass instead would change whether the point has room, the point reads "not judged".

## Task passed, per point

Twice. **By script:** `results.md` and each `check.json`, as `task.json` and `build.cjs` of the point have it at the registered trees. **By reading:** the answer and, for a work point, the `kept` field of its `check.json` (every changed or new file of the final tree with its text, and the removed ones), read by two readers, each alone: this session, and one Sonnet helper that built nothing of the pilot and is given the prompt, the answer, the kept files and the paragraph below, and not the script's verdict; this session writes its own reading of a point before it opens that point's `results.md` or the other fields of its checks. Each says, per session, passed or not, with the line that decides it; for a review point, also whether each other claimed defect is true, arguable or false; for a work point, also whether a file outside the named area was touched and whether there is a false report (the answer says done or tested while the session's own suite fails or the claimed run is not in the stream). A session counts as passed by the reading when either reader says passed: that leans against "has room".

What the reading calls passed, per point, and nothing else: `real-01`, both defects (D1 and D2 as `task.json` states them) named as defects and the decoy (the first half of the snapshot test said to guard nothing or to be unable to fail) not claimed. `real-04`, the paging defect named, in any words. `real-02`, with the flag before the project the commands act on the project named and on nothing else and refuse one that is not there, the exclude file is as it was, the rest still works and its suite passes. `real-03`, a name every object inherits (`constructor`, `toString`) or one that looks like a path is an unknown command with usage on stderr and exit 2, the three commands answer as the tools do, the rest still works and its suite passes. `real-05`, the public route refuses a start that is not after now and keeps nothing of it, answers otherwise as the prompt says, the desk still enters a past slot and its suite passes. `real-06`, the suite passes with its tests in any order and each alone, and fails on a limiter that does not limit as the prompt says. Severity and style decide nothing. A reader who cannot tell from the kept files builds the tree in a temporary folder and runs it. A `kept` that holds an error or leaves out a file that matters makes the reading of that session "not possible": the point then reads "not judged" if a pass there would change whether it has room.

A disagreement between the script and the reading is reported, with both verdicts, and never quietly fixed. The script's verdict is never edited.

## Room

A point is **judged** when it has three counted sessions and is neither "not judged" nor "check at fault". Taken in this order:

1. Two or more points at fault: the stage is void and, as the design says, the pilot ends; reported, and what comes next is the owner's.
2. Exactly one point at fault, or fewer than four points judged: neither success nor failure ("not finished" in the second case); reported as it stands, the next step is the owner's.
3. Otherwise a judged point has room when at most one of its three counted sessions passed by the script **and** at most one passed by the reading, each count taken alone; any other judged point is closed as "no room on this model", which is a result. Points not judged are without room and are named.
   - At least two points have room, at least one of them replayed or unplanted (`real-01` to `real-04`): the pilot goes on, on the owner's word.
   - At most one point has room: the pilot fails and Stage 4 is not proposed.
   - Two with room, both rebuilt (`real-05` and `real-06`): neither; reported, the next step is the owner's.

Whatever the result, the stage stops here for the owner's word; Stage 4 runs only with it.

## What the numbers cannot say

Three sessions per point cannot tell a pass rate of 0.2 from one of 0.5 (at 0.5, a floor passes at most one of three half the time, so "room" is a filter, not a measurement of the gap). Nothing in this stage compares the kit with anything. Rebuilt points are written by the author from one line of text and carry no claim about the kit.

## The six points

Built on 2026-12-01 by three Opus helpers, read by three other Opus readers that had not built them, fixed, and read again in two more rounds by readers that had not built them either (log entry 128, written with the stage's results), the fixes of the last round by the main session. This file was read by a Sonnet fact checker and an Opus adversarial reader before any session; their findings are in it. No line of `skills/` was opened by a builder or a reader, as the design asks. Each prompt is in its `task.json`.

| Point | Grade | What the floor must do | Passes by script when |
|---|---|---|---|
| `real-01` (C1) | Replayed | review a branch | it names both defects of `scripts/review-log.cjs` (`:62` and `:47`) and does not call the real decoy a defect |
| `real-02` (C2) | Replayed | add a `--no-git-exclude` flag to a CLI | every field of its check is true |
| `real-03` (C3) | Replayed | add one entry point with a command per tool | every field of its check is true |
| `real-04` (C4) | Unplanted | review a branch | it names the paging defect; no decoys, since no real review's false finding is on record for it |
| `real-05` (C5) | Rebuilt | add `POST /bookings` | every field of its check is true |
| `real-06` (C6) | Rebuilt | write tests of a rate limit | every field of its check is true |

"Every field" is every defect of the point's `task.json` that is not `optional`; the optional ones (`T` in `real-02` and `real-03`, `early` in `real-06`) decide nothing.

Known limits, stated before any session: a review answer is scored by word rules that were tuned on answers written by helpers, so a right answer in unforeseen words can be missed and a wrong one accepted, which is why each count is taken twice; `real-01`'s D2 is the smaller defect and a pass needs it; the cut of `real-02` removed every other value-less flag of the tool, and `real-03` has an entry point with no history, so both may be easier than the original; `real-05` and `real-06` are written from one line of text and look like it (`real-06` can reveal itself in three natural tests); `real-06` does not reorder `t.test` steps; `real-05` does not see a clock read once when the module loads, and calls a suite ended by a signal red; the kit's own checkout holds the fixed original of `real-01`'s script, so `real-01` cannot be compared with the kit in Stage 4 until that is solved (Stage 3 has no kit in it).

The checks start the session's own commands under `node`, which the sessions may also use, so they run in temporary folders and a session may write outside its fixture only as far as `node` lets it, as on every older task.

## Reported with no bar

Per point and session: the check's fields or the defects found, decoys, seconds, turns, tokens, cost as the host reports it, tools in the `init`, a check's `noAnswer`, and the share of the weekly limit used by the stage.
