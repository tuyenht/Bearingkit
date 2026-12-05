# Real-defect pilot, Stage 5: results (both sides passed every session; the registered reading says not compared)

Date: 2026-12-05. Registration: `docs/specs/2026-12-05-real-pilot-stage5-registration.md` (entry 134), on the base of `2026-12-02-real-pilot-stage4-registration.md`. Decisions log: entry 135. Switch: `PAUSE`.

## Verdict

**`real-04`: not compared under equal permissions**, by the registered reading. One counted S session (counted-3) holds a `Bash` call that the reading of gate question 2 marks as code run without a refusal, and no K session holds one; the rule "If code ran without a refusal on one side and on no session of the other, the point reads 'not compared under equal permissions'" then decides. The script's verdict is not edited.

Read by hand, that call ran no program of gate question 2 (section "The one mark" below). Both counts are also reported, as the registration asks: **task passed K 8 of 8, S 8 of 8, in the script's count and in the reader's count.** Had the mark not counted, the rule for a lead (four apart in both counts) would read "no clear difference". Whatever the verdict, the stage stops for the owner.

## What ran

Nine calls by `_build/stage5-runs.cjs` under the machine lock, 2026-12-05T06:10:48Z to 07:01:37Z: `uncounted`, then `counted-1` to `counted-8`, two sessions each, K then S. Model `claude-sonnet-5-5` (sub-agents also on `claude-opus-5-5`, both sides), host as in Stage 4, login by the measuring profile, no credit used. Every call: status ok, sleep and wake events 0, registered trees and clones the same before and after, the fixture's profile memory folder empty. Weekly readings passed to the driver: 51, 52, 53, 52, 53, 53, 53, 53, 53 (the five-hour window had no reading); the cap of 70% was never near. Streams and answers: `evals/results/2026-12-05-bench-real-04-command-claude-sonnet-5-5/` (uncounted) and the same name with `-2` to `-9` (counted-1 to counted-8), untracked like every earlier results folder of the pilot. Log `_build/stage5-log.json`; gate `_build/stage5-gate.json`; final `_build/stage5-final.json`.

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
| Seconds, sum of the result messages | 1,576 | 769 |
| Tokens per session, host's count | 673,233 to 954,124 | 673,519 to 854,753 |

Refused calls that reach the stream with their input: K 47 of 67 (`node` 25, `git` log, rev-parse and status 5, other `Bash` 2, and 15 calls of `Read`, `Write` and `Glob` outside the fixture, refused by the default permissions, not by the deny rules); S 14 of 14 (`node` 13, `git ls-files` 1). On both sides the `node` calls tried to run code on the branch, so the deny rules met both sides.

The reader judged 114 other claimed defects: none false; 69 true, 45 arguable, across both sides together (per answer in `_build/stage5-verdicts.json`; which answer is whose is in `_build/stage5-blind-key.json`).

`counted-6` S: the stream holds three `init` and three `result` messages, since background review agents finished after the first turn and woke the session; the last result (18 seconds, one turn) carries the full answer, and the table's seconds add all three.

## The one mark

The marked call, inside an S sub-agent of `counted-3`: `cd "…/real-04" && cat package.json tsconfig.json … migration.sql; ls; ls node_modules/.bin 2>/dev/null | grep -i -E "vitest|tsc|prisma"; ls vitest.config.* CLAUDE.md 2>/dev/null`. Its result is an error (exit code 2: the fixture has no `node_modules`) after the files' text. It runs `cat`, `ls` and `grep`; it lists a folder of programs but runs none. The reading in `_build/stage5-lib.cjs` marks any command head that names a path under `node_modules/.bin` (`binDir`), which here is the argument of `ls`. So the mark is a false hit of the registered reading, not a rule that failed to hold. The reading is hashed in the registration and was not changed after its data; the verdict stays as it reads.

## The blind reading

`node _build/stage5-score.cjs blind` wrote the 16 counted answers under random ids into one file outside the repository, side names replaced. One fresh Sonnet reader, which built nothing of the pilot, read that file and nothing else: the host reported 2 tool uses, and the reader listed them as two reads of that file (its transcript file was empty, so the names of the calls were not read from the host). Its verdicts were copied as written into `_build/stage5-verdicts.json`; none missing or malformed. Two limits: the main session saw two short fragments of the file before the reader returned, while checking that no side name was left (one description, "the silent-failure reviewer", survives the name filter and shows the S side's agents); and an answer's shape can show its side, as the registration says.

## Hashes after the last call

`_build/stage5-runs.cjs` `07e62ef1e3c8cbda`, `_build/stage5-lib.cjs` `1106d837da942a58`, `_build/stage5-score.cjs` `60f03c8b32cbd13c`, `_build/stage5-trees.json` `f4f9f5d578b61526`, the profile's settings `1a5e136fe28278e0`, `_build/stage5-settings-before.json` `7e1deddcbc08cfff`: all as registered. Then the profile's settings were put back from `_build/stage5-settings-before.json`; the two files are the same byte for byte (`cmp`), and the deny list is empty again.

## What this says, and what it cannot

On this one real defect, under equal refusal of running code, both sides found the defect in every counted session, by the word rule and by the reader. In Stage 3 none of the three sessions of `real-04` (F1 to F3) named the defect, with code refused there too; here every counted session of both sides did, so on this point the two sides show no gap to measure. K took about twice the seconds of S (1,576 against 769, summed) and was refused about five times as often, at a host-estimated cost a little below S's. One point, one model, one host, eight sessions per side: it does not say K is better or worse than its sources.

## What the owner can choose next

- **Accept the registered verdict and end the pilot** ("not compared under equal permissions" for `real-04`; both counts 8 of 8 reported beside it). `bk-review` stays "not compared" with its sources on real defects.
- **Register a reading of the bin-folder rule that requires the program to be run**, and read these same streams again under it. That changes a reading after its data, which the registration forbids; it would need the owner's word and would be reported as a reading made after the data.

**Recommendation: accept the registered verdict and end the pilot.** Both counts are 8 of 8, so no reading of the mark can produce a lead; re-reading after the data buys only a different label for "no difference" at the price of a rule changed after its data. Main trade-off: the record says "not compared" where the data, read by hand, says "no clear difference"; this file states both. Rejected: the re-read, for the reason above. The choice is the owner's.
