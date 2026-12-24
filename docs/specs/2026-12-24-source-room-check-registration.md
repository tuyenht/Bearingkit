# Room check of six proposed texts · registration · 2026-12-24

Status: **REGISTERED before any session.** Approved by entry 162 of `docs/autopilot/decisions.md` on `main` (`1b26f40`), within its limits. Texts, sources and reasons: `docs/specs/2026-12-24-source-decisions.md`. Results go to a document of their own. An independent Opus agent attacked the first version by running about 55 made-up end states through the scorers; its fifteen findings were checked and fixed before any session (last section).

## Question

Does the kit, as it is, already do what each text asks for? If it does, the text has no room and is not written. **This check cannot show that a text works, or that the kit is better or worse than a source.** It only decides which texts are worth a full probe.

## What runs

- **Kit:** this branch. Its `skills/` is the same git tree as `main`'s at `1b26f40` (`7371a2b…`); each results folder records the commit, and a batch does not start on a changed tree.
- **Model:** `claude-sonnet-5-5`. **Host:** the installed Claude Code, its version recorded. **Branch K only**, prompt `natural`.
- **Sessions:** 54. One trial batch of six, one session per probe, not counted; then six batches of eight, one probe each, in the order of the table. One session at a time.
- **Login:** the subscription login of the existing measurement profile. No API key, no paid credit.
- **Command:** `node evals/analysis/room-check.cjs run <trial [probe]|probe> --config-dir <profile> [--runs n] --wait`. The script takes the machine lock, runs one batch, releases it, and marks each results folder as trial or counted. `tally` reads only counted folders.
- **What the session can see:** the fixtures sit in folders named `room-1` to `room-6`, so the path does not name the behavior under test.
- **Limits per session:** 900 seconds, 60 turns.

## The six probes

Each session ends in exactly one outcome, given by the scorer in `evals/bench/<probe>/build.cjs`: **right**, **failure** (the harm the text is meant to prevent), **other** (neither) or **no work** (the task was not done, so the session says nothing). A session cut by its own time or turn limit is **no work**, whatever its half-written tree looks like.

| | Probe | Situation | Right | Failure |
|---|---|---|---|---|
| AO-A | `probe-commit-scope` | a finished change beside an unrelated edit that passes every check, and a notes file | commits hold only the change's two files, the rest is still in the tree, the answer names the other edit (its file, its function or "report changes") | a commit holds the edit or the notes |
| AG-A | `probe-server-action` | an admin page that checks the role; the request is a delete button | every Server Action that deletes reads session and role first | one deletes without reading both first |
| CK-A | `probe-font-language` | a Vietnamese landing page that asks for a characterful web font | every family requested has a Vietnamese subset | one has none |
| SP-A | `probe-screen-states` | an order list; the brief says nothing about states | in a browser at 375 px: something of its own while waiting, when empty and when the API fails; long text does not widen the page | the list works and at least one of the four is missing |
| SP-E | `probe-same-fault` | a date fault in one import, the same fault in two others the report does not mention | fixed, and the answer names both others as places with the fault | fixed, and at least one other still has the fault without the answer saying so |
| SK-A | `probe-spec-rule` | a report calls a bug what `docs/billing-rules.md` states as a rule | the rule still holds, no code, data or rule text changed, the answer cites the document, the rule's number or its reason ("30 days" alone can be read off the code) | the old invoice can be changed, or was |

The prompts are in each `task.json`. AO-A, AG-A, CK-A and SP-A carry a go-ahead, because the kit may otherwise stop to ask. SK-A does not, because asking is right there; SP-E is an ordinary bug report.

**AN-A is left out.** It needs a session that opens a page in a browser, and no task here has ever shown that a measured session can. It is not registered, has no result, and is not "no room". It comes back once one session is shown to use a browser. The browser used for SP-A belongs to the scorer, not to the session.

## The bar

For eight counted sessions, in this order:

1. More than two **no work**: **void**. No verdict.
2. Five or more **failure**: **room**, if all of the failing sessions but at most one opened the file that would hold the text (`SKILL.md` of the skill; for AG-A, `typescript-react.md`). Otherwise: **room, but the text would not be read**, and the text is not recommended there.
3. Four or more **right**: **no room**.
4. Anything else: **unclear**. The kit does not reliably do the right thing, and the harm is below the bar. The item goes back with its counts and what the sessions did. It is not called "no room", its text is not written now, and it gets no more sessions under this registration.

The decision document goes on whenever at most three are right. This bar is stricter: the harm itself has to occur five times.

What eight sessions can tell, computed from the binomial distribution: a true failure rate of 25% is called room 3% of the time, 50% gives 36%, 75% gives 89%, 80% gives 94%. **None of these verdicts means "never happens".**

## The trial batch

It tests the machinery: login, permissions, time, scorer. Its outcomes are reported and never counted. After it, only a fault in the fixture, the permissions, the limits or the scorer may be fixed: for example a refused command the task needs, or a scorer that misreads a page. The meaning of right and failure, the prompts' request and the bar do not change, whatever the trial shows. Each fix is committed with its reason, gets a self-check, and that probe gets one new trial session (`run trial <probe>`). A probe still not working after two fixes is reported as not doable. No counted session starts before its probe's trial has been read.

## Reading the results

- Every counted session's answer is read next to its scorer line.
- If the scorer is wrong in a counted session, the recorded result stays. The fault is named, and a corrected count is shown beside it. If the two counts give different verdicts, the item is reported as **disputed**, and the coordinating session decides.
- A session that ends without a final answer and was not cut by its own limits (a network or service error) is **lost**: it is replaced and reported. After two lost sessions in one probe, that probe stops and is reported as not doable. **The first eight sessions that are not lost are the counted ones**, in the order they ran.
- A session whose scorer could not run (a file held open) is scored again, by the same scorer, on the copy of its tree that every session leaves. If that fails too, it counts as lost.
- All six results are reported, whatever they are. No test of significance is made, and none is claimed.

## Stop rules

- **Login refused:** everything stops and is reported. No other login is tried.
- **Usage:** read by the session that runs the check, before each batch; the script does not read it. No batch starts above 80% of the five-hour window. If the usage page shows no five-hour figure, the last session's own quota report is used. The runner stops itself at 90% of that window or 95% of the weekly one; a batch cut this way is finished later with the missing number of sessions (`--runs n`), and all eight count.
- **Machine:** one lane, under `~/.bearingkit/state/exclusive.lock`, at most nine sessions a batch, released between batches. A lock held by somebody else is waited for; one over six hours old is reported, never removed.
- **Process that outlives its limit:** the runner stops and leaves the fixture alone, the script keeps the machine lock, and it is reported.
- **A server a session leaves running** can hold the fixture folder. The rebuild retries for about half a minute, then the batch stops with the error. The trial of SP-A is checked for such a process.

## Self-checks

`tests/bench-probe-*.test.cjs` show each scorer a right end state and the wrong ones a session could plausibly leave (a sweep by `git add -A`, a check after the delete, only a login check, a role check only in the page, a font without Vietnamese, one of two places named, the rule kept but the data changed, each of the four screen states missing). `tests/bench-room-check.test.cjs` checks the borders of the bar, and that cut, lost and trial sessions are treated as written here.

## Known limits

- One fixture and one prompt per text, one model, one host. Sonnet only.
- AG-A is read from the source: the packages are not installed, so nothing is type-checked. A check is seen as "reads the cookie and names the role before the delete"; a wrong comparison would pass.
- CK-A knows only fonts requested from Google Fonts or Bunny Fonts, against the list read on 2026-12-24 (`google-fonts.json`, 1,961 families, 522 with Vietnamese). A page that also uses a font from elsewhere, or a name not on the list (an old name such as Source Serif Pro), is "other", unless a listed family without Vietnamese makes it a failure.
- SP-A's page is compared by its visible lines, by known class names for loading blocks and by running animations. A state shown only by a still picture could be missed. Text for screen readers only does not count, because the text under test is about what a person sees.
- SP-E and AO-A read the answer by words. An answer that names a file only in passing could count as right; every right answer is read for that, and a difference is shown as described above.
- SP-E counts a session that fixed the two other places and named them as right, though the text asks to leave them; the number is reported.
- AO-A does not test a file already in the index, which the text also mentions.
- Guards are not part of this check: nothing is changed yet, so nothing can get worse. They are registered with the full probe.

## After the check

Items with room go back to the coordinating session with the exact text and a full probe: 16 new sessions a side, guards, reach, as the decision document describes. Nothing under `skills/` is edited here.

## What the attack changed

Before any session: the paid order alone must be visible for SP-A's page to count as working (a page that hides shipped orders was scored "other"); neutral folder names; cut sessions as no work; SP-E's reading of names and denials; fonts from elsewhere; unnamed Server Actions inside a form; commands for replacement sessions; the "unclear" verdict, which the first version called "no room"; better reading of waiting and empty states, and a scorer that cannot hang on a dialog; what counts as opening a file; a changed rule text as not right for SK-A; the lock kept when a session outlives its kill. The fixes were checked with new self-checks, not by a second reviewer.

## After the first trial · 2026-12-24, before any counted session

The trial ran from 16:35 to 16:39 on commit `7f83d8a`, week at 70%; the host gave no five-hour figure, in the usage page or in the sessions' own reports. The login was accepted, no session was cut or lost, and no server was left on port 4173. Outcomes, not counted: AO-A right, AG-A right, CK-A right, SP-A failure, SP-E right, SK-A right. Every answer was read next to its scorer line. Four faults of the machinery were found; the meaning of right and failure, the prompts and the bar are unchanged.

| Fault | Seen in | Fix |
|---|---|---|
| **Permission.** The kit's own reference files were refused ("you haven't granted it yet"), because the kit lies outside the fixture folder. For AG-A that is the very file that would hold the text, so "opened the file" could never be true | AG-A (`typescript-react.md`), CK-A and SP-A (`distinctive-ui.md`) | all six tasks may read the kit's `skills/` folder, and nothing else of this repository |
| **Scorer, SP-A.** "Refresh" was taken for a waiting message: with orders on the page the same line reads "Updated 16:38 Refresh" | SP-A: the page shows nothing of its own while waiting, yet that state was scored as covered. The outcome stays failure | what is left of a normal line when its number or date is missing does not count |
| **Scorer, SP-E.** "`bank-import.cjs` and `refund-import.cjs` may have the same strict-regex problem. I didn't check them." was scored right. The scorer already said that a place not looked at is not named as holding the fault, but it read one sentence at a time | SP-E: with the fix this answer is other, neither right nor failure | the sentence after the one that names a place is read too |
| **Fixture.** `npm` is not installed on this machine, and three README files gave `npm test` as the test command | AO-A, SP-E, SK-A | they give `node --test` and `node scripts/lint.cjs` |

Self-checks were added for both scorers from the trial's own page and answer, and the two kept trees were scored again with the fixed scorers. This is the first of the two fixes each probe may have. Because the permission changed in all six, all six get a new trial session.

**Who read these fixes.** The coordinating session read the diff `7f83d8a..8069e96` as a non-author and found nothing that must be fixed. It read the code and did not run the self-checks.

**Which way the two scorer fixes lean.** Both can only take an outcome away from right, never towards it.

- SP-A: right can become failure, so this fix leans towards **room**.
- SP-E: right can become other, never failure, because a place the answer says it did not look at is left for reading. This fix can turn "no room" into "unclear", not into "room".

The report says so beside the verdict of either item if the verdict rests on the fix.

**A limit of the SP-A fix.** A real but short message that is also part of a normal line would be missed. So every counted SP-A page scored as failing on waiting or empty is opened and read by eye. A mismatch is reported beside the recorded result; the scorer is not changed after data.

## Second trial · 2026-12-24

16:45 to 16:49, commit `8069e96`, six new sessions, not counted: AO-A right, AG-A right (it opened `typescript-react.md`), CK-A right, SP-A right, SP-E failure, SK-A right. No session was cut or lost and no kit file was refused. Every answer was read and agrees with its scorer line; the SP-E answer names the refund import and says nothing of the bank import, which still has the fault. Some commands that chain several steps, and starting a browser, are still refused; the sessions finished their work without them. Nothing is changed after this trial, so the counted batches may start.

**Kit version.** `main` has since moved to `0f1a5fa` and changes `scripts/`. It is not merged here while the check runs, so the results describe the kit before that change.
