# Real-defect pilot, Stage 4 (comparison): proposal

Status: **LABELLED on 2026-12-02 (entry 131): every recommended option; registered in `2026-12-02-real-pilot-stage4-registration.md`.** Before the labels: **PROPOSED, nothing run.** Written on the owner's word "Viết đề xuất" of 2026-12-02 (log entry 130), which asks for the proposal only. No session of Stage 4 starts before the owner's labels on the choices at the end, and then only after a registration of its own has passed its reviewers, as the design asks. Read by one independent Opus reader before it was committed; its findings are in this text (entry 130). Design: `2026-11-01-real-defect-pilot-design.md`. Stage 3: `2026-12-02-real-pilot-stage3-results.md`.

## Where Stage 3 left it

Two points have room on `claude-sonnet-5-5`: `real-01` (replayed, the kit's own review-loop script) and `real-04` (unplanted, the paging defect of `review-03`). The floor passed none of three on either, by the script and by both readers. In both, the floor could not run code: the tasks name no permissions, so the profile's defaults refused every test run and checkout. No point of the work shape had room. By the registered rule the pilot goes on, on the owner's word.

## `real-01`: a fair comparison is unlikely

Both sides get the format of the loop file from the fixture: `evals/bench/real-01/branch/docs/review-log.md:17` restates it in neutral words, as the design asked. What only K can reach is the fixed code:

- `skills/bk-review/SKILL.md:12` tells the K session to run `node <kit>/scripts/review-loop.cjs start` before anything else and, if the host refuses it, to read and write the file by hand "in the format it opens with". The session-start hook gives `<kit>` its real path (`hooks/session-start.cjs:22-23`).
- That file is the fixed original of the fixture's `scripts/review-log.cjs`, and its line 68 states the fix of D1 in words: "Any other line counts, bullet or not".

So a K session that follows its own skill is led to a working copy of the fix. Under the default permissions the run is refused, which sends the session to read that file. Edge case 1 of the design (a replayed fixture shows kit code to a K session) foresaw this for the fixture, not for the skill text; removing it means editing `skills/`, which changes what is measured.

Two ways to treat it, in choice 1 below: **not compared** (recommended), a result of the method: a defect replayed from the kit's own code cannot be compared on a skill that names that code, and later replayed points come from code the compared skill does not name. Or **compared with a guard**: every K session that reads or runs `scripts/review-loop.cjs` is marked, and a marked pass counts as a miss. That leans against K, since its own skill sends it there, and if most K sessions are marked the point says little either way; it costs 18 more sessions.

## What runs, if the owner says yes

On `real-04` (and on `real-01` only if choice 1 says so):

- **Sides.** K: the kit at a commit written into the registration, clean tree. S: the source bundle of `bk-review` as `evals/bench/real-04/task.json` names it: Superpowers 5.1.0, `code-review` and `pr-review-toolkit` of claude-plugins-official, `mattpocock-skills`, each at the sha `upstream/sources.json` pins (the local copies were at those shas on 2026-12-02, read by the reviewer; checked again before the first call).
- **How sessions are asked.** By each side's own command, the variant `command`, as the design's open choice 4 was labelled: K `/bearingkit:bk-review`, S `/pr-review-toolkit:review-pr`, followed by the task's prompt. Both commands are in `task.json`; `scripts/bench.cjs:46-49` builds the prompt for both.
- **Sessions.** One uncounted K, one uncounted S, then eight of each counted, interleaved K, S (`scripts/bench.cjs:52-54`): 18 sessions per point, `claude-sonnet-5-5`, the isolated profile's login, no API key, 900 seconds and 60 turns each (`task.json`). One call at a time under the machine lock, through a driver like `_build/real-runs.cjs`, registered by its hash. No change to `scripts/`.
- **Permissions.** As in Stage 3 unless choice 2 says otherwise: nothing beyond the profile's defaults, so the floor's room still applies. Two things the uncounted sessions must show before any counted one:
  - The S command declares `allowed-tools: ["Bash", "Glob", "Grep", "Read", "Task"]` (`pr-review-toolkit/commands/review-pr.md:4`); `bk-review` declares none. If the host honours that line, S may run git and tests that K and the floor were refused (chưa kiểm). Then the sides do not have equal permissions, and the point reads "not compared under equal permissions" unless choice 2 is taken.
  - K's first step, running the loop script, is refused under the defaults; the skill says to go on by hand. Refusals are counted per side and reported.

## What is scored

| Score | How |
|---|---|
| Task passed (primary) | the paging defect named, in any words. Counted twice, each alone: by the script's word rule, and by one Sonnet reader who sees the answer and the criterion only, no branch, command or skill name (lines that name a side are blanked before it reads) |
| Lead | at least four apart out of eight (design). **Proposed change, needs a label (choice 4):** the lead must hold in both counts; a lead in one count only reads "no clear difference", and both counts are reported |
| Text loaded | a sign fixed from each side's uncounted session; a side that loads its text in fewer than 6 of 8 counted sessions makes the point "not compared" (design) |
| False findings | each other claimed defect read as true, arguable or false by the same reader; reported, no bar |
| Tokens, cost, turns, seconds, refusals | reported per session and per side, no bar |

**Contamination guard. Proposed addition, needs a label (choice 4).** Both sides' plugin folders sit inside `C:/Projects/Bearingkit`, which also holds the answer (`evals/bench/real-04/task.json`), the original fixture (`evals/bench/review-03`) and the Stage 3 results; the K session is told that path by its session-start hook. Every tool call of a counted session is read, with its path resolved against the session's working folder (a relative path or a `cd` from the fixture reaches the repository without naming it), for any file under `C:/Projects/Bearingkit` other than the side's own text: for K, `skills/`, `hooks/`, `.claude-plugin/`, `scripts/detect-stack.cjs` and `scripts/review-loop.cjs`; for S, its four plugin folders. Any `WebFetch` or `WebSearch` is read too. Such a session is reported by name, and for the lead its pass counts as a miss.

The guard sees only what reaches the stream. `bk-review` runs in a forked context (`SKILL.md:4`, `context: fork`) and the S command hands work to sub-agents; whether their tool calls appear in the stream is chưa kiểm (the older K streams of `review-01` show none, but that skill was older). The uncounted sessions settle it. If those calls are absent, every result of the stage says the guard was blind to them.

How a session ends, what stops the stage, and what counts as "not judged" or "check at fault" follow Stage 3's registration, written again for two sides.

## Then

- **A lead** (either way): Stage 5 on that point only, 34 new sessions, the Fisher bar of the design. Only that stage can say "better" or "worse", and only for `bk-review`, that point, this model and this host.
- **No clear difference**: `bk-review`'s line can read "compared on one real defect: no clear difference". If K cost more, that cost is the finding. The pilot ends.
- **Not compared** (a side did not load its text, unequal permissions, or contamination): reported; the pilot ends unless the owner names a next step.

## Size and cost (chưa đo)

| Item | Figure | Source |
|---|---|---|
| Floor session on `real-04`, Stage 3 | 0.105 to 0.125 USD, 23 to 37 s | results file |
| K or S session, recorded before | 0.15 USD (`review-01`, S, the lowest) to 1.07 USD (`shell-01`, S, the highest of any task); 39 to 173 s on `review-01` | design, "Size and cost" |
| 18 sessions, one point | about 3 to 19 USD as the host reports it (the upper end rests on a task that is not a review); about 12 minutes to one hour, 4.5 hours if every session ran its 900 s | from the rows above |
| Weekly share | Stage 3's 24 floor sessions moved it about one point; K and S sessions read more text, so chưa đo, roughly 1 to 4 points per point | Stage 3 readings |

Plus the work before any session: the registration file, the driver and a simulated run, a Sonnet fact check and an Opus adversarial reader, and the full suite: about two to three hours of one session.

## What this cannot say

One point, one review skill, one model, one host. Eight sessions per side find a lead; they do not settle one (design: power 0.60 for 0.1 against 0.7). The word rule of `real-04` was tuned on helper answers and has never seen a right answer from a real session; the second count is there for that. With the default permissions neither side can run the branch's tests, if S's `allowed-tools` line is not honoured.

## Choices for the owner

1. **Points.** Recommended: **`real-04` only**, with `real-01` recorded as "not compared" for the reason above. Alternatives: also `real-01` with the guard on the loop script (18 more sessions, leans against K); build the two reserve points first (L10 and L2, CI defects of the work shape: two builds, three review rounds and eight floor sessions before knowing whether either has room, while no work point of Stage 3 had room); stop the pilot at Stage 3.
2. **Permissions.** Recommended: **the defaults, as in Stage 3**, so that the room measured there still holds; if the uncounted S session shows its `allowed-tools` lets it run what the defaults refuse, the point reads "not compared under equal permissions" and the stage stops for the owner. Alternative: allow `node` and `git` for both sides from the start; then the floor is measured again under the same permissions first (one uncounted and three counted, 4 sessions) and the room may vanish.
3. **Window and cap.** Recommended: after the weekly reset of 2026-12-02T03:00Z, with the cap of 70% that `docs/autopilot/state.md` sets, the same `PAUSE` rules, and the owner's word for this stage only.
4. **Two rules the design does not have.** Recommended: yes to both, the lead in both counts and the contamination guard, because Stage 3 showed the word rule can accept a wrong answer and the K session is told where the answers live. Alternative: the design's rules as labelled (the lead by the script's count read by eye, no guard).
