# What `bk-review` costs today against its sources · registration

Status: **registered 2026-12-31, before any session ran.** The owner: "Đồng ý đo", "Chạy 12 phiên, tối đa khoảng 6 USD hạn mức; chưa sửa skill nào". No skill changes in this step.

## Why

The figures in `docs/measurements.md` (2.9 and 3.9 times the sources' cost on `review-01`) are of 2026-09-24. Since then `bk-review` calls its Opus reviewer only when needed (`ae2f514`) and that reviewer starts lighter (`cbe3bcc`). The cost of the present text is not known.

## What runs

- Task `review-01`, unchanged, with its registered rules. Branches K (this repository at the commit of this file) and S (the four sources at the commits pinned in `upstream/sources.json`), both run anew. Variants `natural` and `command`. Three sessions for each of the four cells, 12 in all. Model alias `sonnet`; the version it resolves to is read from the streams. Isolated profile `_build/profile/claude`.
- Three batches of four sessions, each `node bin/bearingkit.cjs bench --task review-01 --config-dir _build/profile/claude --branches K,S --variants natural,command --runs 1`, one after the other under the machine lock, on mains power.
- **Ceiling:** a batch starts only if the cost so far plus the dearest batch so far stays within 6.00 USD, by the host's own estimate. A run stopped there is reported as it is.
- A session that is cut or ends without an answer is reported and not replaced. A batch stopped by the login or a limit ends the run.

## How it is read, fixed now

Cost is the host's estimate in USD per session, as the runner records it. For each variant: median and min–max of K and S, and the ratio of the medians.

- **"Dearer" or "cheaper"** is said of a variant only when the min–max ranges of K and S do not overlap. Otherwise: "no clear difference".
- **Propose shortening `bk-review`** if K is dearer in that sense and its ratio is 2.0 or more, in either variant. The proposal is a change of its own: the owner's word, then a measurement before and after.
- **Leave it as it is** if the ratio is 1.3 or less in both variants.
- **Anything else:** the figures are recorded and nothing is proposed from them alone.

Also printed, deciding nothing: tokens in all and fresh, seconds, defects found and decoys, whether each side's skill was opened, how often an Opus agent was called and its share of the cost.

## What it cannot say

- Nothing on quality: on this task the model without a plugin found all three defects in 2026-09, so it cannot tell the sides apart. If K finds fewer defects than S, that is reported beside the cost.
- No trend against 2026-09-24: the model and the host have changed, so only K against S of the same day is compared.
- Three sessions a cell on one small task: a large difference shows, a small one does not.
- In 2026-09 the natural prompt led the S side to the host's own `/code-review`, not to a source skill. If that happens again, the `command` variant is the comparison with a source, and the text says so.

## Added 2026-12-31, before any session gave data

The first start (09:39 UTC) ended at its first session: the sign-in of the isolated profile had expired. The model gave no answer, 0 tokens and 0 USD, so there is nothing to read from it. After the owner signs that profile in again, the run starts over with the same three batches, ceiling and reading. The folder of the first start is kept and left out of the figures.
