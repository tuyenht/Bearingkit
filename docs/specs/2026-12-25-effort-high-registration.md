# Medium against high effort in `bk-review`: registration

Written on 2026-12-25 before any session of this run. Decides point 2 of `2026-12-25-auto-routing-proposal.md`.

- **Task:** `real-01`, prompt and word rules as they stand; required defects D1 and D2, one decoy.
- **Known before the bar was set:** two sessions of the kit on Opus 5.5 at the default effort named neither defect (a third was running). They are not counted here: another model version, and the second opened the kit's own fixed copy of the script under review. The floor of 2026-12-02 on Sonnet 5.5 was 0 of 3.
- **Kit under test:** two copies of commit `90421c3`, without `evals/`, `docs/` and `tests/`, and with `scripts/review-loop.cjs` as of `9268d2e`, which still has both faults, so no copy holds the answer. The copies differ in the `effort: high` line of the two skills only. Prices of this: the loop script is older than the one users get.
- **Sessions:** six, one at a time, order medium, high, medium, high, medium, high; `claude-opus-5-6`; Claude Code 2.1.358 (the program inside the desktop app); isolated profile; limits of the task. A hook logs the effort level at every tool call.
- **Invalid, replaced once:** a session cut or never started, one whose `bk-review` fork did not run at its arm's level, or one that opened a file of this repository outside its copy.
- **Score:** defects named, over the three sessions of an arm (0 to 6), by the word rules, then confirmed or corrected by a reader who is not told the arm. The reader's word wins.
- **Bar:** `effort: high` stays on `bk-review` only if high names at least two more than medium, and flags the decoy no more often. Anything else, a tie included: the line is removed.
- **`bk-audit`** has no outcome task here. This run cannot justify its line, so the line is removed from the branch whatever the result, until a task of its own exists.
- **Limits:** one task, three sessions an arm; a pass is a reason to keep a setting, not a claim that high effort is better in general. Cost and tokens are reported, they decide nothing.
