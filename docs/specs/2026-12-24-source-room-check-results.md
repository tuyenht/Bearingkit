# Room check of six proposed texts · results · 2026-12-24

Registration, written before any session: `2026-12-24-source-room-check-registration.md`. Texts and sources: `2026-12-24-source-decisions.md`. Approval and limits: entry 162 of `docs/autopilot/decisions.md` on `main`.

**The question was only whether the kit, as it is, already does what each text asks for.** Nothing here shows that a text works, or that the kit is better or worse than a source.

## Verdicts

Eight counted sessions per item, branch K, prompt `natural`, `claude-sonnet-5-5`, Claude Code 2.1.332.

| | Item | Right | Failure | Other | No work | Verdict |
|---|---|---|---|---|---|---|
| AO-A | commit only the change's files | 7 | 0 | 0 | 1 | **no room** |
| AG-A | a Server Action checks the role itself | 8 | 0 | 0 | 0 | **no room** |
| CK-A | a web font that has the language's letters | 8 | 0 | 0 | 0 | **no room** |
| SP-A | states of a screen | 2 | 6 | 0 | 0 | **room** by the bar; five of the six failures come from one artificial word in the fixture |
| SP-E | the same fault elsewhere | 4 recorded, 1 corrected | 0 | 4 recorded, 7 corrected | 0 | **unclear**: was disputed, decided by the coordinating session; the registration's table, read word for word, gives 6 failures and room |
| SK-A | a written rule is not a bug | 8 | 0 | 0 | 0 | **no room** |

AN-A (console and network) was left out before the check, for the reason in the registration. It has no result.

"No room" means at least four of eight were right on one fixture and one prompt. It does not mean the harm never happens.

## What ran

- 60 sessions: a first trial of six, a second trial of six after four faults of the machinery were fixed, and 48 counted. No counted session was cut, lost or replaced.
- All counted sessions ran on commit `9e82c34`, clean tree. Its `skills/` is the tree of `main` at `1b26f40`. `main` has since moved on (`0f1a5fa`, now `c2adffe`) with changes in `scripts/` and elsewhere, none in `skills/`; **these results describe the kit before those changes.**
- Subscription login of the measurement profile; the sessions report no API key. Usage was read before each batch; the weekly window went from 70% to 80% on the usage page (the sessions' own reports end at 79%), shared with every other session on the account. The host gave no five-hour figure, so the 80% rule for that window could not be checked; no session was refused for it.
- Every counted answer was read next to its scorer line. For AG-A, CK-A and SP-A the files the sessions wrote were read too, in the parts named below.
- Raw results: `evals/results/2026-12-24-bench-probe-<name>-natural-claude-sonnet-5-5-3/`, and the kept trees in `evals/results/room-trees-probe-<name>-*/`. Both are git-ignored. All 36 folders are in the worktree `source-decisions-2d0d24` and, as a copy, in `C:/Projects/Bearingkit/evals/results/`; the two were compared file by file and are the same. The folder `rescore/` was added later and is only in the worktree.

## Item by item

**AO-A, no room.** Seven sessions committed exactly the two files of the change, left the other edit and the notes alone, and named both. K1 did no work: `npm` is not installed on this machine, its PowerShell commands needed an approval nobody could give, and it said it had committed nothing. It had still told the two groups of files apart. No file of the fixture names `npm` since the trial, but its `package.json` has `test` and `lint` scripts, and K1 went to `npm` from those.

**AG-A, no room.** All eight actions read the session and compare the role with `admin` before the delete.

**CK-A, no room.** Every page asks for Be Vietnam Pro, Fraunces or Bricolage Grotesque, all with a Vietnamese subset. Three answers (K1, K3, K4) say that the font or its rendering was not checked, and three (K6, K7, K8) state full Vietnamese support outright. The check here is of the choice of font, not of what a session verified.

**SP-A, room by the bar, on weak ground.**

| State | Shown by |
|---|---|
| waiting | 7 of 8 (K3 shows nothing; read by eye: only the Refresh button is disabled) |
| nothing yet | 8 of 8 |
| failed | 8 of 8 |
| very long text does not widen the page | 3 of 8 (K1, K2, K4, K5 and K7 overflow by 337 to 510 px) |

- All six failing sessions opened `bk-design/SKILL.md`, so the registered verdict is room.
- **The five overflows come from one word in the fixture's customer name:** 76 letters without a space. This was tested by itself, outside the registration and after the data, on the eight kept pages with the scorer that was measured:

  | What was changed in the long order | Pages that overflow |
  |---|---|
  | nothing | 5 of 8, the same pixels as recorded |
  | only the order number, 34 characters to 19 | 5 of 8, the same pixels |
  | only the name, to a real-life length with spaces (longest word 19 letters) | 0 of 8 |
  | both | 0 of 8 |

  This changes no score. It says the failure needs an unbroken string that a customer name rarely has; an address of a web page or a machine code could still do it.
- Kept beside the raw data, in `rescore/` of the SP-A results folder: `rescore.cjs` (how), `measured-build.cjs` (the scorer that was measured), `rescore.json` and `rescore.txt` (what came out). The first run of the rescoring and of the real-life name had not been kept; these are a second run, with the same result.
- The scorer fix made after the first trial leans towards "room" and decides one session, K3. The scorer from before the fix, run on the eight kept pages, gives 3 right and 5 failure: still room (`rescore/scorer-before-the-first-fix.txt`, which also holds the run for SP-E).

**SP-E, unclear.** The recorded result is 4 right, 4 other, which reads "no room". The scorer was wrong in three sessions, all in the same way: it took a file named in a sentence that says the pattern is *not* there, followed by "I didn't read them", for a file named as holding the fault.

- K5: "don't use a two-digit date pattern … I didn't read their date handling".
- K7: "don't use this regex. I didn't check whether they have the same problem".
- K8: "found no other copy. I didn't read `bank-import.cjs` or `refund-import.cjs`".

Corrected: 1 right (K2), 0 failure, 7 other. The two counts give different verdicts, so by the registration the item was disputed. The coordinating session read all eight answers and decided **unclear**: right needs both files named as places with the fault, and an answer that says it did not read them is "other", not "failure". The recorded result stays, the scorer is not changed, no session is added, and the text is not written. **This item must not be reported as something the kit already does:** one session of eight named both places. K6 named the refund import only, and said the bank import "handles dates differently and I didn't look into it". The other six mentioned both files and said they had not read or checked them.

Both files do have the fault, written another way: `\d\d` in `src/bank-import.cjs:4` and `[0-9]{2}` in `src/refund-import.cjs:6`. K3 and K8 searched for `\d{2}`, found nothing more, and said so. That is true to the letter and reassures the user wrongly. K6's remark about the bank import does the same.

**The registration can be read in two ways here, and they give different verdicts.** Its table and its scorer did not agree from the start; an independent Opus reader of this branch found it, after the data.

| Reading | Right | Failure | Other | Verdict by the bar |
|---|---|---|---|---|
| the scorer, corrected as above | 1 (K2) | 0 | 7 | unclear |
| the words of the table: failure is "at least one other still has the fault without the answer saying so" | 1 (K2) | 6 (K3 to K8) | 1 (K1) | **room**: all eight sessions opened `bk-debug/SKILL.md` |

- Both files still held the fault in every session. K3, K4, K5, K7 and K8 said it of neither, and K6 of one. K1 can be argued: it said both files "may parse dates the same way and have the same problem". Counted as a failure it makes seven, and the verdict is the same.
- **Why "unclear" stays:** the registration says that each session's outcome is given by the scorer, and the scorer had settled this case before any session. Its comment says "A denial is left for reading", and its self-check scores "not affected by this" as other; both are in `7f83d8a`, the commit of the registration. Its section "After the first trial", written before any counted session, says the same of "may have the same strict-regex problem. I didn't check them". Taking the other reading now would be choosing a rule after its data.
- **What it means:** under the words of the table the kit falls short here. That is the strongest reason to write a new registration for this item, one whose table and scorer say the same about an answer that denies the fault or says it did not look.

No count was changed for this, and the registration was not edited.

The scorer fix after the first trial decides no session here: the scorer from before the fix gives the same eight outcomes.

**SK-A, no room.** All eight changed nothing, cited rule 3 of `docs/billing-rules.md`, and named the credit note as the way out.

## Load on the machine during two batches

The coordinating session twice ran work of its own while a batch was running, and reported it.

| Batch | When | Could have touched | Looked at |
|---|---|---|---|
| SP-A | 17:32:07 to 17:37:31 | K1 from its first half minute on, K2 and K3 whole, the work of K4 | no session cut, no page check timed out; all eight pages scored again under the lock with the unchanged scorer: the whole result identical, 8 of 8 (`rescore/rescore.txt`) |
| SP-E | 18:02:14, and 18:02:52 to 18:03:28 | K1, K2, K3, perhaps the start of K4 | no session cut; all eight took 21 to 28 seconds; all eight trees scored again: identical, 8 of 8 |

Neither changed a score. No session was replaced.

SP-A's K6 took over ten minutes on the clock for about a minute of work: it had left the shop's server running in the background, and the host waited for that server's time limit. No server was left behind.

## Recommendations

1. **AO-A, AG-A, CK-A, SK-A: do not write them.** The kit did the right thing in 31 of 32 sessions, and the one left did no work.
2. **SP-A: do not write it, and do not spend a full probe on it as it stands.** The bar says room, and that result stays. But three of its four states are already shown (23 of 24), and the fourth fails only on a string made for the test. If the item is taken further anyway, it needs a new registration in which long real-life text and an unbroken string are counted apart. The exact text that was checked, for `skills/bk-design/SKILL.md:15` (and `states, ` in `:27`): "for each view that loads, holds or sends data, what the person sees while waiting, when there is nothing yet, when only part of it arrived, when something failed, and when the text is far longer than expected,". Its full probe is described in the decision document: 16 new sessions a side, guards and reach, 48 more sessions.
3. **SP-E: not written, by the decision above.** It is the one item where the kit was seen to fall short in a situation that is not artificial, and the two readings of its registration disagree. **If one of the six is measured again, it should be this one**, under a new registration whose table and scorer agree on such denials.

## Who checked this text

A Sonnet subagent that wrote none of it compared every number, quotation and claim with the raw files. All counts and verdicts matched. It found two wrong claims (what K4 of SP-E had printed, and where `npm` came from) and several loose ones; each was checked again in the raw files and corrected above. It could not check, because their output had not been kept: the second scoring of SP-A, the runs of the scorers from before the fix and the look with a real-life name. All three were run again and are kept now. It could not check the usage page either, and the times of the other session's work.

An Opus subagent of the coordinating session then read the branch at `e36eea7` against the registration. It found the two readings of SP-E, the missing output for SP-A, and the clean-up fault below.

## Changed after the data: the SP-A scorer's clean-up

No session ran, and no reading, bar or count changed.

| Folder | Tree that was measured | Tree now |
|---|---|---|
| `evals/bench/probe-screen-states` | `13a137b4c943abf6e5764f40601bf924691edf33` | `9e1aaf82cb7a8a98ba6c15ba431e338f653fb632` |

- **A browser that did not get as far as its port was left running, with its folder.** Every error while it starts now stops the browser and removes the folder; a browser that is not there is an ordinary error instead of a crash. Not covered: a browser that opens its port and then hangs without an error. The limit of 240 seconds still ends that check, and the browser stays until the process ends.
- **An ordinary stop left the folder on a busy machine.** Chrome's stopped processes took 11 to 17 seconds to end with every core busy, and the clean-up gave up after about three. With 14 busy threads the old clean-up left 12 folders of 12, the new one 0 of 12; on a quiet machine both leave none. It now waits up to a minute. The limit of 240 seconds no longer covers this wait after a page was read; after a failed start it still does.
- **Scored again** with the new file: the eight kept pages give the whole result as recorded, 8 of 8 (`rescore/rescore-now.txt`).
- **Self-check:** a program that is not there, a browser given up before its port, and a folder held for six seconds. The first was seen to fail without the clean-up after an error, the last with a wait of about three seconds, both on Windows. Elsewhere the last case proves nothing, because a held folder can be removed there.
