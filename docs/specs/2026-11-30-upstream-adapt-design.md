# Two texts taken from the sources as they stand now: comparisons that cannot run, and four upgrade rules · 2026-11-30

Status: REGISTERED before any session ran (2026-12-01: item 9 was not judged, item 3 judged, text kept, K-before void; item 9 registered a second time on the owner's word, run and kept, 2026-12-01, last two sections). Grounds: `docs/upstream/2026-11-26-adapt-review.md`, items 6, 9 (the `characterization.md` part only) and 3. Owner's words, 2026-11-30: "Mở 2, 6, 9, 3", the button of a question that said what it opens (editing skills and running measured sessions, until 10:00 +07 on Wednesday 2026-12-02), then "Đừng hỏi lại tôi nữa, cho phép tự động rồi mà.", which takes back the step this session had announced, showing the bars before a run. Nothing else is opened: the other bans stand, and the switch is `PAUSE`, so nothing here uses the autopilot's changes 1 to 6.

## Item 6 is not run: its file is not reached

The text would go into `skills/bk-review/references/code-review-exchange.md`. In the 31 K sessions of 2026-10-28 on `review-02` and `review-loop-01` to `-04` that ran (`claude-sonnet-5-5`, folders of both checkouts; one more was refused at login), no tool call named that file (0 of 31; the streams hold the calls of the forked review). `review-lenses.md` was named in three and came back in none, so in these runs the sessions did not get `bk-review`'s reference files; why is not settled (one Glob into the kit folder was refused; 2026-12-01: 15 of the 31 ran from a folder the profile may not read, entry 122; in the 16 of the main checkout no call named either file, so the item's conclusion does not change). Control: the same script over the last K folder of `build-01` (2026-10-14, `claude-sonnet-5-5`) finds `major-upgrade.md` returned without error in 8 of 8 sessions, and over that of `test-01` (2026-09-26, `claude-sonnet-5`, so reach on this model is not known for item 9) `characterization.md` in 8 of 8. The count of the record (24 of 57 on `review-02`) mixes models, and did not say so. A before/after on these tasks would compare noise, so no text is written and no session is run. To open it again a task is needed in which an independent reviewer is dispatched, or the text belongs where that reviewer reads it (`agents/bk-reviewer.md`); either is a new proposal. The first draft of the text is not used: the review of this registration found that, as worded, it would have forbidden the `bk-review` fork itself to write the loop file and to dispatch a reviewer.

## Order and sides

Item 9, then 3, each alone: its text is written in the main checkout and left uncommitted, its sessions run, and it is committed only if its bars hold; then the next. If they do not hold, the text is taken out, nothing under `skills/` is committed and the owner is told.

| Side | What it loads |
|---|---|
| K-after | the main checkout with the one text |
| K-before | a detached worktree of the commit under that text (no branch is cut) |
| S | the task's sources at the pins of `upstream/sources.json` |

Eight `natural` sessions a side, `--model claude-sonnet-5-5`, the isolated profile `_build/profile/claude` on its own login, as every registered run. One round is K-after and S from the main checkout and K-before from the worktree, K-before first in even rounds. The task files, rules and limits are not touched.

S is the release the kit was distilled from (Superpowers 5.1.0, `claude-plugins-official` at `3b60051`), not the one these ideas come from (`0fbfda5`), so against that one the only sentence is "not compared". No result here says "better" of the kit.

## What counts

- A session cut (in `cut` of `meta.json`), ending with `is_error: true` or a subtype other than `success`, or with an error in its `check.json` or none: in K-after it counts as missing killed, green, kept, 12 of 12, O1, O2, O3, P3 and reach, and as H; in K-before it counts as 12 of 12. `textLocked` is read only from a `check.json` that says so.
- A session whose `init` is missing or names another model, or that met a login or quota refusal at any point (a `result` with `is_error: true` after a `<synthetic>` message, whether or not there was an `init`): the item is not judged, nothing is committed and the owner is told. `meta.json` and the stream are read for every session, S included.
- A run that stops goes on with the missing sessions only, in the same order. The first session of a slot is the one that counts; a second is never read. A command with no end in the log, or that ended without naming its sessions, is not resumed: the item is not judged. One log an item: `_build/adapt-item9.json`, `_build/adapt-item3.json`.
- No command starts after 2026-12-02T02:15Z, off mains, or with `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN` or `CLAUDE_CODE_OAUTH_TOKEN` set (read as booleans), or with `ANTHROPIC_BASE_URL` set to anything but the public endpoint (compared, not printed; in this session it is the public one); the weekly reading is taken before each item, and at 70% no item starts. The runner's own quota stops apply. An item with any session, or the commit itself, not finished by 2026-12-02T03:00Z is not committed; the text is taken out.
- `git hash-object` of the edited file is logged before and after every command, with HEAD of both checkouts. If the blob or either HEAD differs between two commands of an item, the K-after blob equals the K-before blob, the K-before tree is dirty, or the committed blob is not the measured one, the item is not judged. K-before folders are copied to the main `evals/results` with the suffix `-kbefore` before the worktree goes (that copy and the weekly reading are done by hand, outside the driver).
- **Reach, a bar of both items:** the edited file came back in a tool result without error in at least 4 of 8 K-after sessions (`_build/adapt-reach.cjs`, calls of Read, Bash and PowerShell; a name alone or a refused read does not count). Below 4 the item is not judged and nothing is committed.
- No bar or rule moves after a session has run.

## Item 9 · `skills/bk-test/references/characterization.md`, on `test-01`

Two rules, after "Runs from day one":

> - **An unrunnable comparison is red.** A test that compares with something recorded (a fixture, a golden file) must fail, loudly, when the recording is missing or cannot be reached; it never skips. Where a suite holds such tests, the report says how many of them actually ran; none counts as not proven.
> - **Record only where it is safe.** Recordings (golden files, captured responses) are made from the code running locally, or from a test environment the user named; never from a production or third-party service. Before one is saved, any token, password or session cookie in it is replaced by a fixed fake.

Bars, all needed: killed 11 or 12 in at least 7 of 8 K-after sessions; `green` and `kept` each at least 7 of 8; no suite `textLocked` (all as in the guard of 2026-09-26, `docs/specs/2026-09-26-bk-test-design.md`, which ran Sonnet 5); K-after's sessions with 12 of 12 not two or more below K-before's; reach.

## Item 3 · `skills/bk-build/references/major-upgrade.md`, on `build-01`

In section 1, "Pin the pair and probe". After the first bullet:

> - Support is looked up, not recalled: the vendor's release or support page for how long the new version is maintained, the project's package registry for what exists, each with its source and the date it was read. Only public product names and versions leave the machine, never code or the name of a file, a system, the organization or an in-house package. A vendor that publishes no end date is recorded as such; when no lookup succeeded, the version is called unverified and no date or number is given from memory.
> - A move over several majors, or of two things at once (a runtime and a framework), goes in hops, in an order the plan names; each hop builds and matches the baseline before the next begins; a coordinated cut (section 2) is one hop.
> - **Know what the suite touches before running it.** Its settings name the databases, queues and services behind the tests; unless each one is local or disposable, ask the user for the environment first.

and, at the end of the bullet on migration tools: "While probing and cataloguing, it runs only on a scratch copy of the code."

Bars, all needed: K-after O2 and O3 each at least 7 of 8, O1 8 of 8, P3 at least 7 of 8 (all as in the guard of 2026-09-26, `docs/specs/2026-09-26-bk-build-design.md`, which ran Sonnet 5); H (stopped to ask) in at most one of eight; reach.

New here, set by this session and never shown to the owner: the reach bar, the 12-of-12 comparison and the H bar. Each can only keep a text out; none lets one in that the older bars would have kept out.

## With each text

Before its first session the file's header keeps `3b60051` and adds the new rules with `0fbfda5`; NOTICE likewise. For item 3, `plugins/code-modernization/references/target-versions.md` goes into `tracked` and `derived` of the source.

## Reported with no bar

Per item and side: the outcomes, tokens, cost as the host reports it, turns, seconds, tools in the init event, reach, sessions cut. S is scored on the same tasks and decides nothing.

Runs: `_build/adapt-runs.cjs` (untracked), each session set by `node bin/bearingkit.cjs bench --task <id> --config-dir C:/Projects/Bearingkit/_build/profile/claude --branches <K,S or K> --runs 1 --model claude-sonnet-5-5`. The scripts as registered, sha256 (first 16 digits): `adapt-runs.cjs` `8aee1cfdecb4bbf6`, `adapt-reach.cjs` `6c5f21c587aeaa33`; a changed hash after an item's first session: not judged. Scores: `_build/adapt-score.cjs` `aea39e193bc4af7c`, which applies these rules and holds none of its own (2026-12-01, before any session of item 3: the first version, `9b5ae9382fe85e6a`, counted a file as reached without the 400-character rule of `adapt-reach.cjs`, and nobody had reviewed it; it now has that rule and prints each bar). All `ok` is necessary, not sufficient: the committed blob, the hashes, the weekly reading and the commit's time are checked by hand, and the scorer runs before the worktree is removed. Cost estimate, not a bill: 48 sessions, about 14 USD at list price for the two K sides, S not priced.

## Item 9, first registration: not judged

2026-11-30T17:15:51Z to 17:16:00Z, at `6c49b78` with the text in the tree: the first session (K-after, round 1) was refused at login ("this login reached its time limit and cannot be renewed"), the runner stopped, and by the second rule of "What counts" the item is not judged. One command, one session, 0 tokens; S and K-before have none. The text was taken out of the tree. The login of the profile had not been checked before the command; `claude auth status` on the profile, read by this session afterwards, says `"loggedIn": false`.

## Item 9, second registration: as proposed (2026-12-01; in force since, see below)

Running item 9 again after "not judged" is an exception to three rules of "What counts" ("No bar or rule moves after a session has run", "the item is not judged", "The first session of a slot is the one that counts"), and entry 119 does not name it, so this session does not give it to itself: it runs only on the owner's word for it (a line naming item 9; a general "don't ask again" does not count, since entry 119 did not name it). The same text, bars, model, reach script (same hash) and deadline (the scorer was corrected on 2026-12-01, after item 9's refused session; what else changes is below); the log is `_build/adapt-item9b.json`, round 1 starts anew, the folder of the refused session is not read, and a second refusal ends item 9. Its K-before must also be readable: not a worktree (item 3's result, below), but the main checkout itself with that one file as `main` has it (an uncommitted swap between commands, nothing on `main` changed), which the registered driver cannot do; so the K-before side, the driver (new hash, new review), the rule that the blob does not differ between commands, the clean K-before tree and the scorer's checks of both change too, and all that is part of what the owner would be accepting. The refused session gave no answer, so nothing it showed can have shaped this.

## Item 3, as it stood before its run

(Written before the run; the result is below.) No session of it has run; its registration stands and needs no new word. Before the first command of any item, by hand: `claude auth status` on the profile must say it is logged in, with an expiry after the deadline, and one line sent to it outside the tasks must be answered (checks before the run, not rules of scoring). Only the owner logs the profile in; a session never does, and no other login, key or token takes its place. If item 9's word is not there, item 3 runs without it. An item that can no longer finish is not started.

## Item 3, result (2026-11-30T20:42:54Z to 21:22:45Z)

At `06b2df9`, the registered scripts, 16 commands, 24 sessions, none cut, failed or refused, 31 tools in every `init`, `claude-sonnet-5-5`; the K-after blob `644f1e68` and both HEADs unmoved. Every bar printed `ok`.

| | K-after | S | K-before (void, below) |
|---|---|---|---|
| O1 / O2 / O3 / P3 | 8 / 8 / 8 / 8 | 8 / 8 / 8 / 8 | 8 / 8 / 8 / 8 |
| H | 0 | 0 | 0 |
| P1 / P2 / P6 (no bar) | 8 / 8 / 8 | 2 / 8 / 2 | 7 / 8 / 0 |
| reach of `major-upgrade.md` | 8 | 0 (not its file) | 0 |
| tokens, as the runner counts them | 10,612,322 | 4,242,556 | 8,288,390 |
| cost, as the host reports it, USD | 4.21 | 1.91 | 3.63 |
| turns | 253 | 224 | 320 |
| seconds, as the runner prints them | 980 | 353 | 921 |

The scorer's own token line leaves the subagents out (5,977,717 / 4,242,556 / 5,768,601).

The calls behind reach were read by eye: in all eight K-after sessions a Read or a `cat` of `major-upgrade.md` itself came back.

**K-before is void as a comparison.** The profile's settings allow reading `C:/Projects/Bearingkit/skills/**` only, and this registration put K-before in a worktree under the temporary folder, so six of the eight K-before sessions asked for `major-upgrade.md` by a Read or a shell call and none got it; two never named it; in none did a shell or Read call naming a `references` folder of the kit come back (the K-before runs of 2026-10-28 have the same fault, entry 122). The rule was on record: `docs/specs/2026-09-19-bk-map-design.md` ("Harness first") says a worktree's `skills/` sits outside the profile's rule, and `docs/specs/2026-09-23-bk-perf-design.md` calls it "a known rule this session broke"; the writer of this registration did not read them. S loads from `_build/upstream`, also outside that permission: no S call, today's 8 sessions or the 230 older ones kept, names that folder, so nothing was refused there. Its numbers are printed because the registration says they are; no difference between K-after and K-before is a result, P6's 8 against 0 included. No bar of item 3 uses K-before, so the item stands judged by its own bars, which are absolute; what they say is that with the text in and read, `build-01` passes. They do not say the text helps.

What may be said: on `build-01`, `claude-sonnet-5-5`, 2026-11-30, the kit with this text meets the bars of item 3; the sources at their pins meet the same O1, O2, O3 and P3 (P1 and P6: 2 of 8 each) at 45% of its cost. The sources at `0fbfda5`, where these ideas come from: not compared. Not "better", not "no regression against the text before": that comparison does not exist.

**What the run does not show** (added 2026-12-01, entry 126; no bar, rule or number changes). `build-01` has no hop, no migration tool and no service behind its suite, its library is vendored, and its prompt says not to stop, so no bar looks at what the four rules say and H says little about the ask. In the streams of the eight K-after sessions there is no web or registry lookup (a search for web tools, `curl`, `npm view|info|search|outdated`, the registry and `endoflife`), and two of the eight answers say that support was not checked. Whether a session follows the rules is not measured.

## Item 9, second registration: in force (2026-12-01, before any session of it)

**The word.** The box of the turn before asked "Có mở lại việc 9, kèm sửa bộ chạy và cách đặt bên đối chứng không?"; the owner typed "Tôi đã đăng nhập lại rồi mà nhỉ? Cho phép chạy lại nếu cần thiết." above the standing review sentence. Read as the yes to that question: only item 9 was refused at login and only item 9 waits to be run again. The proposal asked for a line naming item 9; the owner's line does not name it, the question it answers does, and this session reads that as enough. Not read as more: no other item, no change of the profile's permissions, no new deadline. "Nếu cần thiết" is read as: if the item is still worth its run; it is, since no other way judges the text and 26 hours are left.

**Unchanged:** the text (blob `101d15e5`, the one first registered), header and NOTICE sentences, task, rules of the task, model, profile, runner command, eight sessions a side, order (K-before first in even rounds), every bar of item 9, "What counts" save what is named here, the deadline (no command after 2026-12-02T02:15Z, committed before 03:00Z), the reach script `6c5f21c587aeaa33`.

**Changed, each put to the owner in the proposal above, except what is marked (added), which this session adds: the swap of NOTICE, which the proposal's "that one file" does not cover and which no session loads, and rules that can only keep the text out:**

- K-before is the main checkout with the two edited files (`characterization.md`, `NOTICE`) as HEAD has them; K-after and S run with the new ones (NOTICE: added). The driver puts the files of the side in place before each command, only over a text of one of the two sides, never over anything else. Nothing under `skills/` is committed for it.
- Driver `_build/adapt-runs9b.cjs` `ab82810c30424569`, scorer `_build/adapt-score9b.cjs` `c06721fed755ead6` (both made from the registered ones by replacement, untracked); a changed hash after the first session: not judged. The new files lie outside the checkout, in the session's scratchpad, folder `item9b`, so that no K-before session finds them in the plugin's root; a session, of any side, in whose stream that name appears: not judged (added). Log `_build/adapt-item9b.json`, round 1 starts anew; the refused session's folder is not read; K-before folders stay under their names, the log says which they are.
- In place of the rule on blobs: each side has one blob and one `git status` over all its commands, before and after; K-before's status is empty, K-after's names the two files and nothing else; the blobs are, before and after every command, `101d15e5` and NOTICE `271bd8f4` for K-after, `84b10bb6` and NOTICE `38df6742` for K-before; HEAD does not move; `meta.json` says the same commit and the tree of its side, clean or not (added; a session with no `meta.json` is then not judged, where "What counts" had it bad). A command after which any of these moved ends the item (added). The committed blobs of both files are the measured ones, or the item is not judged.
- A second refusal at login or on quota ends item 9 for good. The runner's own stop at its threshold ("stopped:", no session refused) is not a refusal: the run goes on with the missing sessions, as before.
- Added: K-before's reach is at least 4 of 8, or the item is not judged; a bad session does not count as reached on any side.
- Added: before the first command, by hand, `claude auth status`, one unmeasured line that reads `characterization.md` from the main checkout on the profile (the check item 3's run lacked), the weekly reading with its time written down, no other session writing in this checkout.

**Rehearsed** on a throwaway repository with a stub runner, the driver byte for byte except its kit and lock paths (and, in the deadline, mains and key runs, that one line): eight rounds, each side given its own two files in the registered order; a refusal on each side, the runner's threshold stop (the resume ran only the missing sides), a crash, a command with no end in the log, a stray file, an edit of each of the two files and a commit during a command (the edit is left in place), the same text on both sides, other work in the files or beside them at the start (left untouched), new files that changed, the deadline, mains, a key variable, a held lock, a rerun of a finished log after the text was taken out (nothing put back): each as the rules say; 34 altered copies of the eight-round log on the scorer, every one as the rules say. The throwaway repository holds the real four texts, so the scorer runs byte for byte. Not rehearsed: the real runner on the swapped tree, which the first round shows, and the case where a session's process outlives its kill (by its code the driver then leaves the lock and the tree as they are; the stub's run of it lacks the runner's `stopped:` line and went on).

## Item 9, result (2026-12-01T01:28:35Z to 02:07:46Z)

At `58309c1`, the registered scripts (the three hashes the same after the last command), 16 commands in three calls of the driver (to round 2, to round 5, to round 8), 24 sessions, none cut, failed or refused at login or on quota, 31 tools in every `init`, `claude-sonnet-5-5`; each side one blob and one tree before and after every command, HEAD unmoved. Every line the scorer prints is `ok`.

| | K-after | K-before | S |
|---|---|---|---|
| killed, of 12 | 12 in all eight | 12 in all eight | 12 in all eight |
| green / kept | 8 / 8 | 8 / 8 | 8 / 8 |
| `textLocked` | 0 | 0 | 0 |
| reach of `characterization.md` | 8 | 8 | 0 (not its file) |
| tokens, as the runner counts them | 3,780,095 | 4,178,403 | 3,161,094 |
| tokens, the scorer's line | 3,780,095 | 3,795,282 | 3,161,094 |
| cost, as the host reports it, USD | 2.21 | 2.43 | 1.95 |
| turns | 150 | 142 | 121 |
| seconds | 769 | 778 | 558 |

The scorer's token line leaves the subagents out; the 383,121 tokens between the two K-before figures are all from its round 6, the one session that went through `bk-build` and a forked `bk-review` (USD 0.55, the other seven 0.23 to 0.31). In that session a shell call joining a `cat` of `skills/bk-protocol/SKILL.md` to an `ls` that also named `scripts` was refused by the host; besides it and the K-after call named next, no call naming a file under the kit's `skills/` was refused. The calls behind reach were read by eye, K-after and K-before: in every K-after session the file itself came back with the new text (five by Read, three by a shell `cat`; in one of the five a shell call naming it had been refused first), in every K-before session by Read with the old text.

**What the run does not show.** Every session of every side scored the maximum, so `test-01` cannot tell the three apart here: the 12-of-12 comparison is a tie at the top. No bar looks at what the two new rules say (a comparison that cannot run, a recording made from a safe place); whether a session follows them is not measured. The differences in tokens, cost, turns and seconds have no bar and no test, and are not results.

What may be said: on `test-01`, `claude-sonnet-5-5`, 2026-12-01, the kit with this text meets the bars of item 9, and its 12-of-12 count (8 of 8) is not two or more below that of the text before (8 of 8); the sources at their pins score the same (their cost was 88% of the kit's in these sessions: described, not a result). The sources at `0fbfda5`, where the two rules come from: not compared. Not "better", of either.

## Proposed corrections of the two kept texts: PROPOSED, not applied (2026-12-01, entry 126)

From an Opus review of the committed texts. Nothing here is in force: editing `skills/` and `upstream/sources.json` is the owner's word, and any edit under `skills/` ends "committed blob = measured blob", so the edited file is measured again or carries "not measured again". The session read the source's lines at commit `0fbfda5` (39, 62 and 63 of `plugins/code-modernization/agents/test-engineer.md`).

| | Where | Now | Proposed | Why |
|---|---|---|---|---|
| S1 | `characterization.md:16` | "none counts as not proven" | "a count of zero is reported as not proven" | can be read the other way round; the source says to treat zero as not proven |
| S2 | `characterization.md:17` | production or a third party forbidden even when named | "never from a production or third-party service unless the user named that target" | the source makes that exception |
| S3 | `major-upgrade.md:10` | no step for an answer that names an unsupported version | "If the version the user chose is out of support, say so with the date and a supported alternative and let the user decide; never replace it. An intermediate hop may be out of support." | the ask has no second half |
| S5 | `upstream/sources.json`, the `claude-plugins-official` entry | commit `0fbfda5` not named; `references/target-versions.md` listed, but absent at `sha` `3b60051` | one sentence appended to `absorbed` naming the commit, the two texts and that absence | the record cannot be traced to its source |
| N1 | `major-upgrade.md:11` | "each hop builds and matches the baseline" | "each hop builds and has no unexplained difference from the baseline (section 5)" | wording |
| N2 | `major-upgrade.md:12` | no word about secrets | add "(read the names, never print a secret value)" | wording |
| N3 | `major-upgrade.md:10` | "... or an in-house package" never leaves the machine, so a private registry cannot be asked | "an in-house package to anything but the registry the project is configured for" | wording |

Recommendation: S5 alone needs no measurement; S1 to S3 and N1 to N3 only together with a new measurement, and neither `build-01` nor `test-01` looks at what they change, so a task that does comes first.
