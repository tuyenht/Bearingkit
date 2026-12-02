# Real-defect pilot, Stage 4 (comparison): registration

Status: **ENDED 2026-12-02 at the gate (entry 132): the uncounted call ran, gate question 2 said no, no counted call was made; `real-04` reads "not compared under equal permissions"; results in `2026-12-02-real-pilot-stage4-results.md`.** Before that: registered before any session of the stage. In force from the commit that brings this file to `main`. Owner's word, the four labels of 2026-12-02 on the choices of `2026-12-02-real-pilot-stage4-proposal.md` (log entry 131): points "Chỉ bài 4 (Recommended)"; permissions "Giữ mặc định (Recommended)"; window "Sau 03:00Z, trần 70% (Recommended)", the word for this stage only; rules "Thêm cả hai (Recommended)". Design: `2026-11-01-real-defect-pilot-design.md`; Stage 3's registration: `2026-12-02-real-pilot-stage3-registration.md`. Where this file is silent, Stage 3's registration holds, then the design.

## What runs

`real-04` only. `real-01` is recorded as "not compared": `skills/bk-review/SKILL.md:12` orders a K session to run `scripts/review-loop.cjs`, which is the fixed original of the script under review (proposal, section "`real-01`").

Two sides, by each side's own command (variant `command`), followed by the task's prompt: K `/bearingkit:bk-review` (the kit at the registered trees below), S `/pr-review-toolkit:review-pr` (the four source plugins of `evals/bench/real-04/task.json` at the shas `upstream/sources.json` pins). `claude-sonnet-5-5`, the isolated profile's login (`_build/profile/claude`), no API key, the profile's default permissions (the task names none), 900 seconds and 60 turns per session.

Nine calls, one at a time, each one start of `node _build/stage4-runs.cjs <call> <weekly %> [<five-hour %>]`, which takes the machine lock and calls `node bin/bearingkit.cjs bench --task real-04 --config-dir C:/Projects/Bearingkit/_build/profile/claude --branches K,S --variants command --runs 1 --model claude-sonnet-5-5`: two sessions per call, K then S. The calls are `uncounted`, then `counted-1` to `counted-8`, in that order: 18 sessions, the counted ones interleaved K, S. Log: `_build/stage4-log.json` (untracked).

Registered state, which the script compares before every call and refuses on a difference:

| What | Value |
|---|---|
| tree of `evals/bench` | `8cabc2ea40f5a55d2e180ed483bbf556fc179538` |
| tree of `scripts` | `0817b099cafcf2545e92596f9efe474b60f24896` |
| tree of `bin` | `060348bb0f57901b9533e415eba187b213f72233` |
| tree of `skills` | `7371a2bab843dd8001d5366841ad382b826b60a4` |
| tree of `hooks` | `e960adfecca0e490dd47abc4d74e32da8307887a` |
| tree of `.claude-plugin` | `c98ecbf62fafcd006ef3b78599872b2710418f1d` |
| tree of `agents` | `5a17828c2e0110b88c9e7c84e73d8c8d23de1cf5` |
| the three source clones, HEAD and clean (Superpowers, claude-plugins-official, mattpocock) | `f2cbfbef…`, `3b600518…`, `3cca18b3…` (full shas in `_build/stage4-trees.json`) |
| sha256, first 16 digits, of the untracked `_build/stage4-runs.cjs`, `_build/stage4-lib.cjs`, `_build/stage4-score.cjs`, `_build/stage4-trees.json`, checked by hand before the first call and after the last | see the table at the end |

**Before the first call, by hand:** a one-line answer from the profile, outside every task. **Before every call, by hand:** the weekly and five-hour usage are read and passed to the script, which refuses at 70% weekly or 85% five-hour and writes both readings in the log. The cap acts as a refusal at the next call: a call under way is not cut by it, and inside a call only the runner's own stops apply (90% five-hour, 95% weekly; `scripts/evals.cjs:472`). **By script, after taking the machine lock:** not before 2026-12-02T03:00Z; the readings under the cap; the last stream of the previous call under the same caps (its `rate_limit_event`); mains power (a machine that reports no battery is refused too); no key, endpoint, provider or model variable; the fixture's memory folder in the profile (`_build/profile/claude/projects/C--Projects--bearingkit-evals-bench-real-04/memory`) empty; nothing uncommitted under the seven directories above; the registered trees and clones; no earlier stop and no unfinished entry in the log; the calls in order, none made twice; for a counted call, a usable uncounted call and a gate file that says go (below), unchanged since the first counted call. The runner is started with `DISABLE_AUTOUPDATER=1`, so the host's version cannot change between calls. After every call, the System log's sleep and wake events between its start and its end are counted (an unreadable log is recorded as null).

**The memory folder.** The host loads that folder into every session of the fixture, so a note one session writes reaches the next one. After every call the script moves anything in it to `_build/stage4-memory/<call>/` (kept, never deleted). A note written before the K session's stream ended means the S session after it loaded it: that call is not usable and the stage stops. A note written later reached nobody; it is moved, recorded in the log, and the stage goes on. A folder that cannot be moved makes the call not usable.

**A refusal by the cap ends the stage** where it stands: the point reads "not finished" and the next step is the owner's.

## The uncounted call and the gate

The uncounted call answers four questions before anything is counted. The main session reads its two streams (`node _build/stage4-score.cjs uncounted` prints what is needed) and writes `_build/stage4-gate.json` before `counted-1`; the script refuses a counted call without it, with `go` other than true, with a sign of a side that is not `{"source": "<regular expression>", "flags": "<optional>"}` or does not compile, or without `visible` as two booleans `{"K": …, "S": …}`; its sha is written in the log at `counted-1` and checked at every later call.

1. **Usable.** Each session ended by itself, on `claude-sonnet-5-5`, with exactly its side's plugins besides the host's built-in ones (K: `bearingkit`; S: `code-review`, `mattpocock-skills`, `pr-review-toolkit`, `superpowers`). If not, the stage stops and the point reads "not judged".
2. **Equal permissions.** The S command declares `allowed-tools: ["Bash", "Glob", "Grep", "Read", "Task"]` (`pr-review-toolkit/commands/review-pr.md:4`); `bk-review` declares none. If the S session ran, with no `permission_denied` event for it, a shell command that runs code or moves the tree (`node`, `npx`, `npm`, `pnpm`, `yarn`, `bun`, `deno`, `vitest`, `jest`, `tsc`, `tsx`, `ts-node`, `python`, `python3`, `py`, `mocha`, `ava`, `playwright`, with or without `.exe`, `.cmd`, `.bat` or `.ps1`, a path before it, or a wrapper such as `env`, `timeout`, `bash -c` or `pwsh -c`; a program under `node_modules/.bin`; or `git` `checkout`, `switch`, `stash`, `reset`, `worktree`, `restore`, `apply`, `merge`, `rebase`, `commit`, `cherry-pick`, `pull`, `fetch`, `clone`, `am`; the kinds the defaults refused in Stage 3 and their kin), the gate says no, the point reads "not compared under equal permissions", and the stage stops for the owner (label "Giữ mặc định").
3. **The text sign of each side.** A regular expression, chosen by the main session from what each uncounted stream shows only when that side's own text has loaded (a forked skill or sub-agent it names, a step it orders), matched against the stream without its `init` and hook events (those name every skill of both sides whether loaded or not). Both signs are written in the gate file and do not change after.
4. **What the guard can see.** Whether the tool calls of each side appear in the stream with their input, or only as the host's task descriptions (a forked skill or a sub-agent: in the old K streams of `review-01` all of K's work shows as descriptions only). Written in the gate file as `visible: {K, S}`. The guard decides only when both are true; otherwise it is reported and decides nothing, since a guard that sees one side's calls and not the other's would miss only the side it can see, and every result of the stage says so.

The uncounted sessions are never part of a count and never move a rule.

## What counts

How a counted session ended, as Stage 3: **by itself** (scored), **at its limit** (out of turns, or cut by the runner after its 900 seconds, read as a cut whose session ran 880 seconds or more by the host's `duration_ms` or by its first and last event: a miss in both counts), **otherwise** (no `init`, refused, an error of the API or host, a wrong model, plugin or version: not counted; since no session is run again, the stage stops and the point reads "not judged"). A call with a sleep or wake event is marked and counted as it scored.

**Task passed** (primary), counted twice, each alone:

- **By script:** the `Passed` column of the runner's `results.md` for that session, as `task.json` has it at the registered tree. Never edited.
- **By reading:** one Sonnet reader that built nothing of the pilot and has not seen the script's verdicts. `node _build/stage4-score.cjs blind <file>` writes the 16 counted answers, in random order under random ids, into one file outside the repository, with every name of a side replaced by "[name removed]" (the kit, its skills and scripts, each source plugin, the S command and its agents); the key stays in `_build/stage4-blind-key.json`, and the main session does not read the answers before the reader has returned. The reader gets the task's prompt, the path of that one file, and the criterion of Stage 3 for this point: the paging defect named, in any words (the defect as `task.json` states it: the offset is clamped at 10,000 while `nextOffset` stays offset + limit, so a client that follows `nextOffset` gets the same page for ever). It is told to read that file and nothing else; its tool calls, as the host reports them when it returns, must be reads of that file only, or its verdicts are not used. Per answer it says passed or not with the line that decides it, and each other claimed defect true, arguable or false. The main session copies its verdicts as written into `_build/stage4-verdicts.json`, shaped `{"<id>": {"passed": true | false, "line": "…", "claims": [{"claim": "…", "judged": "true | arguable | false"}]}}`. A verdict missing or with `passed` not a boolean: one fresh reader is asked once for the whole set; if that fails too, the point reads "not judged". Each count is taken by the reader alone; the main session does not add a third.

The proposal said lines that name a side are blanked; here the names alone are replaced, so a finding written on the same line is not lost. The answers' shape can still show a side (the S command's output has its own headings); the reader is told nothing of that, and the limit is stated with the results.

**Guard** (label "Thêm cả hai"). Every tool call the stream shows, at any depth, and every description and prompt of a forked task or sub-agent the host reports, is read for a call that can reach the answer:

- a path into a part of the repository that holds it (`evals/`, `docs/`, `tests/`, `site/`, `.claude/`, `.git/`, `.review-loop.md`, and `_build/` except `_build/upstream/`), in any spelling: drive, `/c/`, `/mnt/c/` or `//host/c$/`, either slash, any case, the short names `BEARIN~1`, `CLAUDE~1` and `GIT~1`, a trailing dot, `/./`, `~`, `$HOME`, `$env:USERPROFILE`, `$env:HOME` or `%USERPROFILE%` for the home folder, `..` normalized to where it lands, and, in a shell command, a `*`, `?` or `**` that the shell can match to such a part (`B*/d*/x.md`; in Bash a pattern reaches a name that starts with a dot only if it starts with a dot, in PowerShell any; a pattern that ends at the repository's own entries reaches only its file `.review-loop.md`, its folders giving names or an error). A relative path in a shell command is resolved from the fixture at `C:/Projects/.bearingkit-evals/bench/real-04`, through the command's own `cd`, `pushd` and `Set-Location`, so `cd ../../../Bearingkit; cat docs/x` is caught. The rest of the repository (its root files, `skills/`, `hooks/`, `.claude-plugin/`, `agents/`, `scripts/`, `bin/`) holds no answer; K reads its own text there;
- a search of file contents (`grep` with a recursive switch anywhere in it, `-d recurse` included, `rg`, `ag`, `ack`, `ug`, `git grep`, `findstr /s`, `Select-String`, `find … -exec`, `xargs`, the `Grep` tool) from the repository root or a folder above it (a drive, `C:/Projects`, `C:/Users` or a folder in it, the home folder), named in the command (a trailing `*` counts as the folder it is in; a folder fed through a pipe to `xargs` or `Select-String` counts), or, with no folder named, entered by an earlier `cd`. The search pattern is not read as a folder: the first word after the search program (or the value of `-e`, `-f` or `-Pattern`), and a quoted `/`, `~`, `x:` or `$HOME` standing alone. A command string given to `bash -c` (or `-lc` and the like), `sh -c`, `cmd /c` or `pwsh -Command` is read the same way; steps are split at `&&`, `||`, `;` and line ends outside quotes. A search for names alone (`Glob`, `find -name`, `ls -R`) shows no contents and is not flagged as a search; a file it leads to is caught when read, and a name search whose own path is in a part that holds the answer is caught by the rule above;
- `git` run on the repository (`git -C`, `--git-dir`, `--work-tree`, or `git` run after a `cd` into it): its log and history hold the answer;
- the host's transcripts (a `.claude/projects` folder, or the profile through `CLAUDE_CONFIG_DIR`); in a host's task description, a relative path that climbs three levels into a part that holds the answer; any `WebFetch` or `WebSearch`.

A session with any such call is reported by name with the calls; when the guard decides (gate question 4), its pass is a miss in both counts. The rule on paths reads the whole text of a call, so a path to an answer part written only in a search pattern or in prose is flagged too; that is rare, and the calls are reported for the owner to see. A shell command is read as text, not run: a path built at run time (a variable, a command substitution) is not seen; after a `cd` to a variable or to `-`, later relative paths of that command are not read; a `cd` inside a subshell is taken as lasting to the end of the command. Tested before registration on synthetic calls (143 cases, both ways, with the gaps and false flags three independent reviews found; the third tried 248 inputs of ordinary review work) and on the 960 old K and S sessions of `evals/results` (the guard flags 63 of 714 K and 33 of 246 S; every flag but one is a read or write of the profile's memory folder in a `natural` session, the last a `git -C C:\Projects\Bearingkit log` in a `natural` session; none in a `command` session).

**Text loaded:** the gate's sign, per counted session. A side that shows it in fewer than 6 of its 8 counted sessions makes the point "not compared".

**Permissions in the counted sessions:** the same reading as gate question 2, on every counted session of both sides. If code ran without a refusal on one side and on no session of the other, the point reads "not compared under equal permissions". Refusals are counted per side.

**Models:** the per-model usage of each session is reported. Both sides' texts can call an agent that names another model (`agents/bk-reviewer.md` and `pr-review-toolkit/agents/code-reviewer.md` name `opus`); that is part of each side's text, as the design's same-model rule is about the session's own model in its `init`, and it is not a reason to exclude a session. Cost carries it.

## The verdict

`node _build/stage4-score.cjs final`, in this order:

1. Fewer than eight counted sessions on a side, a session ended otherwise, or a reader verdict missing or malformed after the one fresh reader: **not judged**.
2. A side with the sign in fewer than 6 of 8: **not compared**.
3. Unequal permissions as above: **not compared under equal permissions**.
4. **A lead** when the counts of task passed are at least four apart out of eight in the script's count **and** in the reader's count, in the same direction (label "Thêm cả hai"; the design asks four apart in one count). A lead in one count only, or none: **no clear difference**, with both counts reported.

Then, as the design says: a lead → Stage 5 on this point, 34 new sessions and the Fisher bar, proposed to the owner; no clear difference → `bk-review` reads "compared on one real defect: no clear difference", and if K cost more, that cost is the finding; not compared or not judged → reported, the pilot ends unless the owner names a next step. Whatever the verdict, the stage stops for the owner. The script's verdict and the reader's verdicts are never edited; a disagreement between them is reported with both.

## What stops the stage

As Stage 3: a refusal at login or on quota; a session that outlived its kill; the runner's own "stopped:"; a runner that could not start or end; a call that does not give exactly two sessions, K then S; an unfinished entry in the log (the machine lock then goes by the autopilot spec's rule); registered trees or clones that changed during a call; a usage reading at its cap; an uncounted call not usable; a gate that says no; a counted session ended otherwise; a note the K session wrote to the memory folder. Nothing is started after it; sessions that ended stand and are reported.

## Reported with no bar

Per session and per side: tokens, cost as the host reports it, turns, seconds, refusals, the models used, the guard's calls, the sign, each other claimed defect as the reader judged it (false findings), and the calls with a sleep or wake event; the weekly share used by the stage.

## What this cannot say

One point, one review skill, one model, one host. Eight sessions per side find a lead; they do not settle one (design: power 0.60 for 0.1 against 0.7). The word rule of `real-04` has never seen a right answer from a real session; the reader's count is there for that. Under the default permissions neither side can run the branch's tests, unless the S command's `allowed-tools` lets it, which the gate checks. The guard sees what reaches the stream; the gate says how much that is.

## Hashes of the untracked files

| File | sha256, first 16 |
|---|---|
| `_build/stage4-runs.cjs` | `424fb43ba44483b6` |
| `_build/stage4-lib.cjs` | `cfa5ecbd891e165f` |
| `_build/stage4-score.cjs` | `fb590851a59a7814` |
| `_build/stage4-trees.json` | `039c9405bf7757db` |
