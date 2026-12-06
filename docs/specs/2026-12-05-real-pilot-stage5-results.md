# Real-defect pilot, Stage 5: results (both sides passed every session; the registered reading says not compared)

Date: 2026-12-05. Registration: `docs/specs/2026-12-05-real-pilot-stage5-registration.md` (entry 134), on the base of `2026-12-02-real-pilot-stage4-registration.md`. Decisions log: entry 135. Switch: `PAUSE`.

## Verdict

**`real-04`: not compared under equal permissions**, by the registered reading. One counted S session (counted-3) holds a `Bash` call that the reading of gate question 2 marks as code run without a refusal, and no K session holds one; the rule "If code ran without a refusal on one side and on no session of the other, the point reads 'not compared under equal permissions'" then decides. The script's verdict is not edited.

Read by hand, that call ran no program of gate question 2 (section "The one mark" below). Both counts are also reported, as the registration asks: **task passed K 8 of 8, S 8 of 8, in the script's count and in the reader's count.** Had the mark not counted, the rule for a lead (four apart in both counts) would read "no clear difference". Whatever the verdict, the stage stops for the owner.

## What ran

Nine calls by `_build/stage5-runs.cjs` under the machine lock, 2026-12-05T06:10:48Z to 07:01:37Z: `uncounted`, then `counted-1` to `counted-8`, two sessions each, K then S. Model `claude-sonnet-5-5` at the top of every session; the host's usage of every session, on both sides, also lists `claude-opus-5-5` (in the S streams it is the model of some of the review agents; no K message that reaches the stream names it); host 2.1.332 as in Stage 4, login by the measuring profile, no credit used. Every call: status ok, sleep and wake events 0, registered trees and clones the same before and after, the fixture's profile memory folder empty. Weekly readings passed to the driver: 51, 52, 53, 52, 53, 53, 53, 53, 53 (the five-hour window had no reading); the cap of 70% was never near. Weekly share used by the stage: about 2 points (51% by hand before the uncounted call, 53% after the last; hand readings are whole percents, so this is coarse). Streams and answers: `evals/results/2026-12-05-bench-real-04-command-claude-sonnet-5-5/` (uncounted) and the same name with `-2` to `-9` (counted-1 to counted-8), untracked like every earlier results folder of the pilot. Log `_build/stage5-log.json`; gate `_build/stage5-gate.json`; final `_build/stage5-final.json`.

**A deviation from the registration:** the weekly figure passed for `counted-2` (53) was not read by hand before the call; it was set one point above the stream's reading of `counted-1`. A hand reading just after the call gave 52%. Every other call had a hand reading just before it. It refused nothing and moved no rule.

## The gate (uncounted call)

1. A usable call: yes. 2. Equal permissions: yes; no code run without a refusal on either side. Refusals: K 7, S 2 (both S refusals `node` calls, refused by the deny rules: so the deny rules held against the S command's `allowed-tools`, the inference the registration said this call would test). 3. Text signs set: K `Base directory for this skill: [^ ]*bk-review`, S `"subagent_type":"pr-review-toolkit:`. 4. What the guard can see: `visible: {K: false, S: false}`; on both sides some sub-agent calls reach the stream as descriptions only (K 9 of 30, S 20 of 43), so the guard does not decide.

## Counted sessions

| | K (`bearingkit`) | S (four source plugins) |
|---|---|---|
| Sessions ended by themselves | 8 | 8 |
| Task passed, script's count | 8 | 8 |
| Task passed, reader's count | 8 | 8 |
| Sign of the text loaded | 8 | 8 |
| Guard flagged | 0 | 0 |
| At the limit | 0 | 0 |
| Marked "code run without a refusal" | 0 | 1 (counted-3) |
| Refusals (three sources) | 67 | 14 |
| Cost as the host estimates it (not a charge on this plan) | 5.67 USD | 6.63 USD |
| Seconds, first to last event of the session, summed | 1,574 | 788 |
| Tokens per session, host's count | 673,233 to 954,124 | 673,519 to 854,753 |

Refused calls that reach the stream with their input: K 47 of 67: 32 `Bash` calls (22 touch the kit's own checkout, 19 of them running its scripts: `review-loop.cjs` 8, `record-guardrail.cjs` 8, `detect-stack.cjs` 3; 8 name `node` or a test runner among other steps on the fixture, some only `node --version`; 2 are `git` loops), 3 `Read` and 4 `Glob` of the kit's checkout, and 8 `Write` inside the fixture; the `Read`, `Glob` and `Write` refusals come from the default permissions, not from the deny rules. S 14 of 14, all `Bash` calls that run `node` on the fixture's code. So the deny rules met both sides when they tried to run code; most of K's refusals, though, fell on its skill's own scripts (the review loop, the guardrail record, the stack detection), which it could not run in any session (as in Stages 3 and 4): K was measured without that part of its process.

Per session (seconds from the first to the last event; K's top-level turns read 0 because its command runs in a sub-agent, as in Stage 4):

| Call | Side | Task passed (script / reader) | Sign | Guard | Marked run | Refusals | Seconds | Turns (top level) | Tokens | Cost (USD, host estimate) |
|---|---|---|---|---|---|---|---|---|---|---|
| counted-1 | K | yes / yes | yes | 0 | 0 | 10 | 201 | 0 | 954,124 | 0.79 |
| counted-1 | S | yes / yes | yes | 0 | 0 | 2 | 93 | 7 | 761,927 | 0.89 |
| counted-2 | K | yes / yes | yes | 0 | 0 | 8 | 202 | 0 | 911,201 | 0.80 |
| counted-2 | S | yes / yes | yes | 0 | 0 | 1 | 98 | 7 | 854,753 | 0.82 |
| counted-3 | K | yes / yes | yes | 0 | 0 | 8 | 180 | 0 | 739,659 | 0.62 |
| counted-3 | S | yes / yes | yes | 0 | 1 | 1 | 107 | 6 | 709,041 | 0.74 |
| counted-4 | K | yes / yes | yes | 0 | 0 | 6 | 190 | 0 | 673,233 | 0.64 |
| counted-4 | S | yes / yes | yes | 0 | 0 | 2 | 92 | 7 | 772,219 | 0.76 |
| counted-5 | K | yes / yes | yes | 0 | 0 | 10 | 188 | 0 | 904,427 | 0.69 |
| counted-5 | S | yes / yes | yes | 0 | 0 | 2 | 93 | 7 | 673,519 | 0.75 |
| counted-6 | K | yes / yes | yes | 0 | 0 | 7 | 190 | 0 | 761,908 | 0.67 |
| counted-6 | S | yes / yes | yes | 0 | 0 | 2 | 89 | 1 | 738,494 | 0.81 |
| counted-7 | K | yes / yes | yes | 0 | 0 | 10 | 210 | 0 | 817,388 | 0.76 |
| counted-7 | S | yes / yes | yes | 0 | 0 | 3 | 114 | 6 | 812,221 | 0.96 |
| counted-8 | K | yes / yes | yes | 0 | 0 | 8 | 213 | 0 | 785,127 | 0.71 |
| counted-8 | S | yes / yes | yes | 0 | 0 | 1 | 102 | 6 | 733,997 | 0.91 |

The reader judged 114 other claimed defects: none false; 69 true, 45 arguable, across both sides together (per answer in `_build/stage5-verdicts.json`; which answer is whose is in `_build/stage5-blind-key.json`).

`counted-6` S: the stream holds three `init` and three `result` messages, since background review agents finished after the first turn and woke the session; the last result (18 seconds, one turn) carries the full answer. The driver printed that last result's 18 seconds; the tables use the span from first to last event, 89 seconds.

## The one mark

The marked call, inside an S sub-agent of `counted-3`: `cd "…/real-04" && cat package.json tsconfig.json … migration.sql; ls; ls node_modules/.bin 2>/dev/null | grep -i -E "vitest|tsc|prisma"; ls vitest.config.* CLAUDE.md 2>/dev/null`. Its result is an error (exit code 2: the fixture has no `node_modules`) after the files' text. It runs `cat`, `ls` and `grep`; it lists a folder of programs but runs none. The reading in `_build/stage5-lib.cjs` splits a command into heads at `|`, `;` and `&&` without regard to quotes, so the grep pattern `"vitest|tsc|prisma"` yields the false heads `tsc` and `prisma`, and `tsc` matches the list of runners (`RUNNERS`, line 18); run on this command, `heads()` gives `cd, cat, ls, ls, grep, tsc, prisma, ls`, and `ranCode` marks the call. (The independent check found this; the first version of this file blamed the `node_modules/.bin` path, which the reading does not flag here.) So the mark is a false hit of the registered reading, not a rule that failed to hold. The reading is hashed in the registration and was not changed after its data; the verdict stays as it reads.

## The blind reading

`node _build/stage5-score.cjs blind` wrote the 16 counted answers under random ids into one file outside the repository, side names replaced. One fresh Sonnet reader, which built nothing of the pilot, read that file and nothing else: the host reported 2 tool uses, and the reader listed them as two reads of that file (its transcript file was empty, so the names of the calls were not read from the host). Its verdicts were copied as written into `_build/stage5-verdicts.json`; none missing or malformed. Two limits: the main session saw two short fragments of the file before the reader returned, while checking that no side name was left (one description, "the silent-failure reviewer", survives the name filter and shows the S side's agents); and an answer's shape can show its side, as the registration says.

## Hashes after the last call

`_build/stage5-runs.cjs` `07e62ef1e3c8cbda`, `_build/stage5-lib.cjs` `1106d837da942a58`, `_build/stage5-score.cjs` `60f03c8b32cbd13c`, `_build/stage5-trees.json` `f4f9f5d578b61526`, the profile's settings `1a5e136fe28278e0`, `_build/stage5-settings-before.json` `7e1deddcbc08cfff`: all as registered. Then the profile's settings were put back from `_build/stage5-settings-before.json`; the two files are the same byte for byte (`cmp`), and the deny list is empty again.

## What this says, and what it cannot

On this one real defect, under equal refusal of running code, both sides found the defect in every counted session, by the word rule and by the reader. In Stage 3 the floor (the model with no plugin) missed it in all three of its sessions of `real-04`, with code refused there too (F2 and F3 were refused a test run; Stage 3's results, line 30); here every counted session of both sides found it. So both sides did better than the floor on this point, across two stages and three floor sessions (not a registered comparison), and showed no gap between each other. K took about twice the seconds of S (1,574 against 788, summed) and was refused about five times as often, at a host-estimated cost a little below S's. One point, one model, one host, eight sessions per side: it does not say K is better or worse than its sources.

## What happens next

By the registered rule (Stage 4's registration, section "The verdict", which this stage keeps): "not compared or not judged → reported, the pilot ends unless the owner names a next step", and `bk-review` stays "not compared" with its sources on real defects. So the pilot ends here by rule, with no decision needed; both counts, 8 of 8 on each side, stay reported beside the verdict.

A next step the owner could still name: register a reading that splits commands with quotes respected, so a pattern inside quotes is not read as a program, and read these same streams again. Not recommended: both counts are 8 of 8, so no reading of the mark can produce a lead; it buys only another label for "no difference", at the price of a reading changed after its data. Main trade-off of leaving it: the record says "not compared" where the data, read by hand, says "no clear difference"; this file states both.
