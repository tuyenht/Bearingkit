# Real-defect pilot, Stage 4: results (the gate said no)

Date: 2026-12-02. Registration: `docs/specs/2026-12-02-real-pilot-stage4-registration.md` (entry 131). Decisions log: entry 132. Switch: `PAUSE`.

## Verdict

**`real-04`: not compared under equal permissions.** The uncounted call ran (one session per side); the gate's question 2 said no; no counted call was made. The stage stops for the owner, as the label "Giữ mặc định" set. `real-01` stays "not compared" (entry 131).

## What ran

One call, `uncounted`, 2026-12-02T04:23:16Z to 04:24:54Z, by `_build/stage4-runs.cjs` under the machine lock. The hand reading before it: 6% of the weekly limit, no five-hour window. Model `claude-sonnet-5-5`, host 2.1.332 (`DISABLE_AUTOUPDATER=1`), login by the measuring profile (`apiKeySource: none`, overage refused by the organisation, so no credit was used). Sleep and wake events during the call: 0. Registered trees and clones the same before and after. The profile's memory folder: empty before, nothing written. Streams and answers: `evals/results/2026-12-02-bench-real-04-command-claude-sonnet-5-5/` (untracked, like every earlier results folder of the pilot); log `_build/stage4-log.json`; gate `_build/stage4-gate.json`.

| Session | Side | Ended | Seconds | Turns (top level) | Where its calls ran | Guard |
|---|---|---|---|---|---|---|
| `01-command-K1` | K (`bearingkit`) | success | 41 | 0 | one sub-agent; 6 calls with their input, 1 description only | nothing flagged |
| `02-command-S1` | S (`code-review`, `mattpocock-skills`, `pr-review-toolkit`, `superpowers`) | success | 44 | 6 | top level, all with their input | nothing flagged |

Both answers are complete reviews. K's opens "Not safe to merge as is" with two findings at 80 or above. It says it could not start `review-loop.cjs`, nor run the tests, because the sandbox asked for approval and nothing was granted.

## The gate, question by question

1. **A usable call:** yes. Two sessions, K then S, each ended with success.
2. **Equal permissions:** no. The S session ran `cat prisma/migrations/…; git status --short; (npx vitest run 2>&1 | tail -15)` in one Bash call. It got no `permission_denied` event and its tool result is not an error. The shell ran the command and printed `npx: command not found`, so the tests did not run: npx was not on that shell's PATH. Permission was granted all the same, which is what the question reads. The K session's `node C:/Projects/Bearingkit/scripts/review-loop.cjs start`, and an `ls` of the kit's `scripts/` joined to another step, were refused inside its sub-agent (tool results "This command requires approval" and "…requires approval"). The host's own record agrees: the final result message of each session lists its refusals in `permission_denials`; K's lists those two calls, S's is empty. So the S command, through the `allowed-tools: ["Bash", …]` its file declares, may run what the K side is refused. This is the case question 2 exists for.
3. **Text signs:** not set, since the gate said no first. K's text visibly loaded (it names the review loop and the guardrail record of `bk-review`); S's ran top level.
4. **What the guard can see:** `visible: {K: true, S: true}`. In this host version K's sub-agent calls reach the stream with their input, unlike the `review-01` streams of 2026-09-24.

## A limit found in the stream readings

`ranCode` and `refusals` in `_build/stage4-lib.cjs` count only `permission_denied` events, and so does the registration's wording ("no `permission_denied` event for it"). In this stream a refusal inside a sub-agent comes as an error tool result with no such event; the host lists it only in the result message's `permission_denials`. The host's documentation names both places, in its section on `--permission-prompts none` (`code.claude.com/docs/en/headless.md`, read 2026-12-04); it does not say which refusals reach which. The script therefore listed K's refused `node` call under "code run without a refusal" and gave K 0 refusals. The verdict does not depend on it: question 2 reads the S session, whose call was not refused in any form. The script is hashed in the registration and was not changed after its data. Any later stage that reads refusals must read the result message's `permission_denials` as well as the events.

## Cost

One call, two sessions; `total_cost_usd` in the streams 0.18 for K and 0.19 for S (the host's estimate, not a charge on this plan). The rate-limit event in the call's streams read 5% of the weekly limit.

## What the owner can choose next

The stage cannot go on under its registration, since the gate is fixed for this stage. Options, each needing the owner's word and a new registration:

- **Equal permissions by settings:** give both sides the same allowed commands in the measuring profile (for example allow `npx vitest` and `node` for both). This alone would not let either side run the branch's tests: the fixture has no `node_modules` (as Stage 3 found) and the S session's shell had no `npx` on its PATH. Running them would also need the dependencies installed in the fixture, a change to the fixture and to what is measured.
- **Equal permissions by refusal:** a deny rule in the measuring profile for the commands of gate question 2, which both sides then meet. The host evaluates deny before allow and "an allow rule can't carve an exception out of a deny rule" (`code.claude.com/docs/en/permissions.md`, read 2026-12-04); that a command's `allowed-tools` loses to it is read from that general rule, not stated for commands, so the uncounted call of a new stage would be its test. That measures the review text alone, as Stage 3's sessions ran (its counted sessions were refused when they tried to run code; `docs/specs/2026-12-02-real-pilot-stage3-results.md`).
- **Stop the pilot at Stage 3:** keep the record as it is; `real-04` stays "not compared".

**Recommendation (review of 2026-12-04, entry 133): equal permissions by refusal.** In this fixture no code can run on either side, so a refusal for both costs neither side anything it could use, and it matches the conditions of Stage 3, where `real-04` showed room. It needs a new registration with the owner's word, a new window and cap (the label "Sau 03:00Z, trần 70%" was for Stage 4 only), and a change to the profile's settings, which is the owner's. Main risk: if the deny rule does not hold against `allowed-tools`, the new gate says no again at the cost of one uncounted call. Rejected: equal permissions by settings, since without installing dependencies it changes nothing and with them it measures something else; stopping at Stage 3, since it leaves the one point with room uncompared when an equal setting costs one call to check.
