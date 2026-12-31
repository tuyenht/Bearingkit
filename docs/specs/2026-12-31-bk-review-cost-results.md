# What `bk-review` costs today against its sources · results

Registration: `docs/specs/2026-12-31-bk-review-cost-registration.md` (`16b7695`, before any data). Run 2026-12-31, 09:51 to 10:02 UTC, twelve sessions, 3.56 USD by the host's estimate, mains power, no sleep. Claude Code 2.1.358, `claude-sonnet-5-6`, 31 tools in every session. Streams and answers are in `evals/results/2026-12-31-bench-review-01-natural+command-2` to `-4` (untracked).

| Variant | Side | Cost USD, median (min–max) | Tokens, median (min–max) | Seconds, median (min–max) | An Opus agent called |
|---|---|---|---|---|---|
| natural | kit | 0.258 (0.235–0.658) | 473,823 (453,336–582,887) | 63 (53–115) | 1 of 3 |
| natural | the host's own `/code-review` | 0.169 (0.167–0.222) | 299,744 (270,347–346,201) | 31 (28–43) | 0 of 3 |
| command | kit, `/bearingkit:bk-review` | 0.167 (0.165–0.194) | 388,623 (337,700–393,346) | 46 (45–56) | 0 of 3 |
| command | source, `/pr-review-toolkit:review-pr` | 0.575 (0.151–0.600) | 518,872 (201,120–558,618) | 64 (28–64) | 2 of 3 |

Fresh tokens, median (min–max): natural, kit 51,498 (47,954–127,329); natural, host 29,316 (28,213–40,905); command, kit 34,965 (32,938–39,625); command, source 101,844 (27,959–107,638). Decoys flagged: 0 of 12. Skill opened: natural, kit `bk-review` 3 of 3; natural, other side the host's `code-review` 3 of 3 and no source skill; command sessions were started by the command itself.

## By the registered reading

- **Natural prompt: the kit is dearer**, 1.53 times, ranges apart. As in 2026-09, the other side opened the host's built-in review and no source skill, so this row is against the host, not a source.
- **Command, the comparison with a source: no clear difference.** The ratio of the medians is 0.29, but the ranges overlap, so "cheaper" is not said.
- **Nothing is proposed.** Shortening needed 2.0 times or more with the ranges apart, and no variant reaches it. "Leave it" needed 1.3 or less in both, and the natural one is above. The figures are recorded, and `bk-review` stays as it is.

## What drives the cost

An Opus agent. The three dearest sessions, 0.658 on the kit's side and 0.600 and 0.575 on the source's, are the three that called one; it took 0.295 to 0.311 USD of each. The other nine cost 0.151 to 0.258.

## Defects, deciding nothing

The registered rules credit all three defects in 9 of 12 sessions. Read by eye, all twelve name the three. One kit answer describes the logo fetch in words the rule does not hold ("make the server fetch other addresses"). The host's `/code-review` hands its findings to the `ReportFindings` tool and ends with a short note, and the runner scores the answer text only, not the tool's input. The rules and the scores stay as they are; whoever measures against that command again has to read the tool's input too.

**Checked on earlier runs, 2027-01-01.** Every kept stream of the review tasks in which a session used that tool was scored again in memory with the tool's findings added; nothing was written over. Outside this run one session changed, a kit session (`2026-09-25-bench-review-02-natural-haiku`, K6), and its answer already named the defect in words the rule does not hold. No conclusion moves; the count it corrects is noted in `docs/specs/2026-09-24-benchmark-kit-vs-sources-design.md`, under "Control".

## Limits

Three sessions a cell, one small task on which the sides find the same defects: nothing here is about quality. Model and host have changed since 2026-09-24, so the old figures (2.9 and 3.9 times) and these are not a trend; they are of an earlier text of the skill and no longer describe it.
