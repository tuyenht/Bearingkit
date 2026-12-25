# Traceability closure: a proposal for every rule without an anchor

Status: **answered 2026-12-25 (entry 178 of `docs/autopilot/decisions.md`): the owner chose point 1 of section 6 in its narrower form only, so the count in force is 134 of 200, with the strict 124 always printed beside it; points 2 and 3 are not taken.** The text below is the proposal of 2026-12-24 as written, and its "in force today" means that day. For the 10 rules this rests on (rows marked `anchor found | A`), this file is the register; the next paragraph's "until then" is as of 2026-12-24. It starts from the audit draft `docs/specs/2026-11-01-skill-traceability-audit.md` ("the draft"). Documentation only: no file under `skills/`, `NOTICE` or `upstream/sources.json` is changed by it.

**This proposal alone does not meet condition 2** of the quality bar (`docs/specs/2026-09-11-bearingkit-v2-design.md` section 5.3). It names an anchor or an answer for each open rule. An anchor counts only after its kind is accepted (section 6) and it is written into the registered places. Until then the count stays as in the column "Traced now", and `docs/status.md` stays at 0 of 18.

## 1. Result

- The draft counted 132 of 200 rules as traced and 68 as untraced. The re-check found 8 traced verdicts wrong, so the corrected start is **124 traced, 76 untraced**.
- For the 76 untraced rules: 35 anchor found, 41 keep as the kit's own rule and leave open. No rewording and no cut is recommended now.
- **The count in force stays 124 of 200.** No kind of anchor used here is in force: entry 162 of `docs/autopilot/decisions.md` keeps condition 2 with the owner.
- **If the owner accepts every kind of anchor (points 1 to 3 of section 6): 159 of 200 traced, 41 open.** If the owner follows the recommendations (1 and 3 yes, 2 no): 156 of 200. In the first case 4 of 18 skills would have no open rule in their body: `bk-close`, `bk-design`, `bk-map`, `bk-spec`.
- Eight priority-1 rules stay open whatever is accepted: `bk-build:27`, `bk-db:18`, `bk-ops:33`, `bk-perf:29`, `bk-protocol:66`, `bk-research:31`, `bk-review:21`, `bk-review:22`.
- Nothing here says that a kit skill is better or worse than its source: not compared.

## 2. Re-check of the draft

**Against today's `main`.** `git log 63b7c18..main -- skills/` lists two commits, `3a9cf11` (`bk-test/references/characterization.md`) and `58618a4` (`bk-build/references/major-upgrade.md`). No `SKILL.md` changed, so no rule, line number or verdict of the draft changes. `upstream/sources.json` grew: the entry the draft called line 189 is now line 194, corrected in the draft. `docs/field-defects.md` is new since then and was searched here.

**Spot-check of "traced".** 26 of 132 rules, drawn with a fixed seed: 5 were wrong. That is more than two, so all 132 were re-checked: **8 wrong (6.1%)**: `bk-build:18`, `bk-db:27`, `bk-design:22`, `bk-ops:25`, `bk-ops:28`, `bk-ops:33`, `bk-research:19`, `bk-research:21`. In each, at least one clause is not in the row the draft names. The draft's tables are left as written, with a note at its head; this file holds the corrected verdicts, marked "new" in section 4.

**Spot-check of "untraced".** 22 of 68 rules: 0 wrong under the draft's definition. One scope label was wrong (`bk-research:24` is partly anchored, not without any anchor). All 68 were searched again afterwards; none is traced under that definition.

**A wording error in the draft, left as it is:** its rows for `bk-protocol:47` and `bk-test:17` call the other search hits "unrelated canary builds"; they are React canary builds, a lockfile canary and a failure-to-fix map.

**How strict.** A rule fails only when a separate directive has no anchor. A long list of objects under one directive passes when its main object is anchored; a number needs an anchor with that number. Another reader could move a few verdicts.

## 3. Per skill

"If all accepted" is the state if the owner accepts points 1, 2 and 3 of section 6.

| Skill | Rules | Traced, draft | Traced now | Anchor found | If all accepted | Still open |
|---|---|---|---|---|---|---|
| bk-audit | 8 | 5 | 5 | 0 | 5 of 8 | 3 |
| bk-build | 11 | 9 | 8 | 1 | 9 of 11 | 2 |
| bk-close | 8 | 6 | 6 | 2 | 8 of 8 | 0 |
| bk-db | 16 | 5 | 4 | 3 | 7 of 16 | 9 |
| bk-debug | 8 | 6 | 6 | 1 | 7 of 8 | 1 |
| bk-design | 9 | 9 | 8 | 1 | 9 of 9 | 0 |
| bk-map | 12 | 10 | 10 | 2 | 12 of 12 | 0 |
| bk-next | 6 | 5 | 5 | 0 | 5 of 6 | 1 |
| bk-ops | 15 | 15 | 12 | 2 | 14 of 15 | 1 |
| bk-perf | 13 | 9 | 9 | 3 | 12 of 13 | 1 |
| bk-plan | 8 | 4 | 4 | 3 | 7 of 8 | 1 |
| bk-protocol | 29 | 15 | 15 | 9 | 24 of 29 | 5 |
| bk-research | 13 | 7 | 5 | 2 | 7 of 13 | 6 |
| bk-review | 10 | 4 | 4 | 2 | 6 of 10 | 4 |
| bk-setup | 10 | 7 | 7 | 0 | 7 of 10 | 3 |
| bk-ship | 9 | 7 | 7 | 0 | 7 of 9 | 2 |
| bk-spec | 8 | 4 | 4 | 4 | 8 of 8 | 0 |
| bk-test | 7 | 5 | 5 | 0 | 5 of 7 | 2 |
| **All 18** | **200** | **132** | **124** | **35** | **159 of 200** | **41** |

## 4. Every untraced rule

P is the draft's priority; "new" marks a rule the draft had as traced (its priority is given here). "Needs" is the kind of anchor that has to be accepted, by its letter; a row with several letters needs all of them:

- **A**: the text of a source item whose inventory row is aimed at this skill. The draft read only the row; here the source file was read.
- **B**: the text of an item aimed at another skill, of a dropped row, or the prose of the inventory.
- **C**: the owner's own words, recorded in this repository.
- **D**: a source that is in `upstream/sources.json` but has no inventory row (U2 and U3 below).
- **E**: a public web page that is in no register (U1 and W1 to W20 below).

`inv N` is line N of `docs/specs/2026-09-18-item-inventory.md`. `F18` is section 18 of the v1 spec. Source files are the local copies under `_build/upstream/` (not in git), with the leading folders of the path shortened. Design documents of the kit are named as background, never as anchors.

### bk-audit

| Rule | P | Clause without an anchor | Recommendation | Needs | Anchor, or reason |
|---|---|---|---|---|---|
| `skills/bk-audit/SKILL.md:15` | P2 | pick only the lenses the question needs, no more | **keep as the kit's own rule** | - | Only the same topic, not the directive: W1 lists security, performance and cost as review pillars; `claude-plugins-official pr-review-toolkit/commands/review-pr.md:35-40` runs the reviews that apply to a code change (inv 279, a dropped row). Reason to keep: a lens the question does not need adds text and no finding. |
| `skills/bk-audit/SKILL.md:18` | P3 | the priority matrix | **keep as the kit's own rule** | - | No accepted anchor. It comes from the owner's earlier audit prompts, as v1 section 7.1 says (`docs/specs/2026-09-10-bearingkit-v1-design.md:162`; glossary, `:406`), which are not registered. Near: a table of recommendations with impact and effort columns, `vercel vercel-optimize/references/scoring.md:137` (inv 705, aimed at bk-perf), about performance work and not about a Council. Reason to keep: it puts the work in order, and taking out a part of the approved design only to raise a count is a bad trade. The text without it is in section 5, R1, which is not recommended. |
| `skills/bk-audit/SKILL.md:23` | P2 | all | **keep as the kit's own rule** | - | The same duty as `skills/bk-protocol/SKILL.md:50`, which is open too, and rule 6 of `evidence.md`. Reason to keep: it is this skill's only pointer to `evidence.md`, and whether a forked skill sees the protocol was not verified. The cut (section 5, C1) is not recommended without a before/after probe. |

### bk-build

| Rule | P | Clause without an anchor | Recommendation | Needs | Anchor, or reason |
|---|---|---|---|---|---|
| `skills/bk-build/SKILL.md:15` | P2 | all | **keep as the kit's own rule** | - | The owner approved the direction (`docs/specs/2026-10-01-bk-build-stack-reach-design.md:3`), not this text. It has no source of its own. Near: `addyosmani context-engineering/SKILL.md:302`, load the rules file before each task (inv 437). Reason to keep: a missing list and an empty one look the same unless it is said. The effect of the step was measured (same design document, Results). |
| `skills/bk-build/SKILL.md:18` | P2 new | all (the draft's inv 455 is about slicing, not test-first) | **anchor found** | B | `superpowers test-driven-development/SKILL.md:10`: "Write the test first. Watch it fail." (inv 57, absorb, aimed at bk-test). |
| `skills/bk-build/SKILL.md:27` | P1 | a docs-only or trivial change skips the loop | **keep as the kit's own rule** | - | The other clauses have anchors: loop unasked, entry 66 (a) (`docs/autopilot/decisions.md:557`); findings go back, inv 55; every instance of the class, U1; the cap, entry 66 (d) and inv 857. The skip has only `docs/specs/2026-10-28-bk-review-loop-design.md:40`, and `superpowers requesting-code-review/SKILL.md:93` says the opposite: never skip a review because the change is simple. Near, but about CI and not review: `c0x12c ci-cd-patterns/SKILL.md:105`. Reason to keep: a full loop on a comment change costs more than it can find (cost not measured), and the skip must be said. |

### bk-close

| Rule | P | Clause without an anchor | Recommendation | Needs | Anchor, or reason |
|---|---|---|---|---|---|
| `skills/bk-close/SKILL.md:12` | P3 | another session's handoff is never overwritten | **anchor found** | C | The owner's label "Sửa sau kiểm toán (Recommended)" for this very sentence (`docs/autopilot/decisions.md:645`, entry 79; applied, line 667, entry 82). The words of the rule are a session's. |
| `skills/bk-close/SKILL.md:20` | P1 | all | **anchor found** | B | `mattpocock handoff/SKILL.md:14`: "Redact any sensitive information, such as API keys, passwords, or personally identifiable information." (inv 108, a dropped row that says bk-close already does this). Private hostnames are one more item of the same list; W2 names internal network names among data to treat with care, in logs. **Borderline**: the hostname is our reading of the list, not in the source. |

### bk-db

| Rule | P | Clause without an anchor | Recommendation | Needs | Anchor, or reason |
|---|---|---|---|---|---|
| `skills/bk-db/SKILL.md:15` | P2 | the owner's knowledge base comes first; the three sources | **keep as the kit's own rule** | - | Diagnose before change has a near source, `jeffallan database-optimizer/SKILL.md:31` (inv 592: run `EXPLAIN ANALYZE` before any change). The order of the three sources comes from the owner's playbook, which is not a registered source (`docs/specs/2026-09-18-bk-db-design.md:18`). Reason to keep: it decides which half of the skill runs. See point 4. |
| `skills/bk-db/SKILL.md:18` | P1 | name the environment and whether the connection reaches production; use only the connection the project already exposes | **keep as the kit's own rule** | - | Engine and version: F18 L9. Read-only: W3. Credentials: inventory prose line 780. The named clauses have none. Reason to keep: a connection the agent finds or builds by itself may reach a database nobody meant. |
| `skills/bk-db/SKILL.md:19` | P2 | all | **anchor found** | B | Inventory prose line 715, for bk-db (vercel-optimize: before blaming the database, compare CPU with latency). Waiting for a connection: `addyosmani performance-optimization/SKILL.md:188-190` (inv 448, aimed at bk-perf). |
| `skills/bk-db/SKILL.md:20` | P2 | `EXPLAIN ANALYZE` runs the statement | **anchor found** | E | W4: the statement is really executed, and the page shows the transaction with a rollback. Same finding in inventory prose line 561 and `docs/field-defects.md` D-19. "Away from production" is the kit's tightening, covered by the protocol's remote-or-production rule. Of the two named above, only the web page is a source, so this rule too rests on a web page only. |
| `skills/bk-db/SKILL.md:21` | P2 | the node that dominates | **keep as the kit's own rule** | - | The rest has anchors. Estimated against actual rows, buffers and loops: `Antigravity-Core rules/database/query-optimization.md:347-364, 817` (inv 1400, aimed at bk-db). Multiply by loops: W5. Evidence for and against a cause: W6. That the reader must find the dominating node is implied by the sample plan, not stated. Reason to keep: it says where to look first in a long plan. |
| `skills/bk-db/SKILL.md:22` | P3 | all | **keep as the kit's own rule** | - | No anchor found. A pointer to a persona of the kit. Reason to keep: it tells the skill where measuring may be delegated; it is optional by its own words ("can run"). |
| `skills/bk-db/SKILL.md:26` | P2 | name the lock, for how long, what queues behind it | **keep as the kit's own rule** | - | No anchor for the duty to name it. W7 gives lock levels as facts, not as a duty. Reason to keep: a statement that waits for a lock also holds up the statements behind it, so the lock is what the reader has to approve (`docs/specs/2026-09-18-bk-db-design.md:12`). |
| `skills/bk-db/SKILL.md:27` | P1 new | what the way back cannot restore; the check that proves it | **anchor found** | A | `Antigravity-Core rules/database/migrations.md:565-566` ("Dropping columns is NOT reversible"), `:596` (original data may be lossy), `:604-612` (`verifyDown()` beside `down()`) (inv 1396, aimed at bk-db). |
| `skills/bk-db/SKILL.md:32` | P2 | all | **keep as the kit's own rule** | - | Rewritten from the owner's playbook (`docs/specs/2026-09-18-bk-db-design.md:18`), not a registered source and not opened by this session. Reason to keep: a rule of thumb quoted as a benchmark misleads. See point 4. |
| `skills/bk-db/SKILL.md:33` | P2 | compare by shape and logical reads; a timing never alone | **keep as the kit's own rule** | - | Same playbook. Near: `addyosmani performance-optimization/SKILL.md:372` asks for same command and same conditions (inv 448), but not for plan shape first. See point 4. |
| `skills/bk-db/SKILL.md:34` | P2 | optimizer hints; what they reveal is the fix | **keep as the kit's own rule** | - | Same playbook. The official pages are weaker: W8 calls planner switches a temporary solution, W9 calls hints a last resort; neither says "never a fix". Nearest: `jeffallan database-optimizer/references/postgresql-tuning.md:123` allows planner switches for testing, "don't do in production" (inv 592), which covers the switches only. See point 4. |
| `skills/bk-db/SKILL.md:36` | P2 | all | **keep as the kit's own rule** | - | Same playbook. No other anchor found. Reason to keep: it stops general knowledge from being passed off as the owner's data. See point 4. |

### bk-debug

| Rule | P | Clause without an anchor | Recommendation | Needs | Anchor, or reason |
|---|---|---|---|---|---|
| `skills/bk-debug/SKILL.md:15` | P3 | a negative control proves the isolation | **keep as the kit's own rule** | - | The bisect half is traced (inv 438). The source has the known-good case, `addyosmani debugging-and-error-recovery/SKILL.md:106`, but not the claim about proof. Reason to keep: a passing case checks the isolation itself. The rewording (section 5, R2) is not recommended without a before/after probe. |
| `skills/bk-debug/SKILL.md:29` | P2 | no commit, push or PR unless asked | **anchor found** | B | `c0x12c rules/core/GIT_COMMIT.md:5`: never commit without the user's permission; its row extends it to push (inv 913, aimed at bk-ship). The owner's label says the same: "Dừng ở bản sửa, hỏi trước khi commit (Recommended)" (`docs/specs/2026-09-25-bk-debug-design.md:105`). |

### bk-design

| Rule | P | Clause without an anchor | Recommendation | Needs | Anchor, or reason |
|---|---|---|---|---|---|
| `skills/bk-design/SKILL.md:22` | P2 new | responsive to 375px | **anchor found** | A | `Antigravity-Core skills/ui-ux-pro-max/SKILL.md:379`: "Responsive at 375px" (inv 1539, aimed at bk-design). |

### bk-map

| Rule | P | Clause without an anchor | Recommendation | Needs | Anchor, or reason |
|---|---|---|---|---|---|
| `skills/bk-map/SKILL.md:22` | P2 | propose a diff to the instruction files, never apply it | **anchor found** | B | `claude-plugins-official claude-md-improver/SKILL.md:114-138`: show the diff, apply after approval (inv 196, aimed at bk-setup). |
| `skills/bk-map/SKILL.md:27` | P1 | all | **anchor found** | A | `claude-plugins-official code-modernization/agents/legacy-analyst.md:65-66`: "never create or modify files. Use shell commands only for read-only inspection" (inv 209, absorb, aimed at bk-map). An install, build, migration or project script is not read-only inspection. **Borderline**: that last step is our reading; the source does not name them, and it speaks for one agent. |

### bk-next

| Rule | P | Clause without an anchor | Recommendation | Needs | Anchor, or reason |
|---|---|---|---|---|---|
| `skills/bk-next/SKILL.md:20` | P3 | all | **keep as the kit's own rule** | - | Near: `claude-plugins-official code-modernization/commands/modernize-status.md:7-8`, "read-only command — inspect, never modify" (inv 222, aimed at bk-next). It names a next command, but does not say that the command is never started. Reason to keep: the person chooses the step; the skill only names it. |

### bk-ops

| Rule | P | Clause without an anchor | Recommendation | Needs | Anchor, or reason |
|---|---|---|---|---|---|
| `skills/bk-ops/SKILL.md:25` | P2 new | classify before fixing | **anchor found** | B | `vercel vercel-optimize/references/support-topics/usage-spike-triage.md:19`: "Do not propose a code fix until the branch is identified." (inv 705, aimed at bk-perf; inventory prose line 716 carries it to bk-ops). |
| `skills/bk-ops/SKILL.md:28` | P2 new | what alerted and what did not; the missing alert | **anchor found** | A | `jeffallan sre-engineer/references/incident-chaos.md:144-179` (inv 637, aimed at bk-ops): a post-incident template with timeline, root cause, detection (the alert that fired, the metric nobody watched) and action items. **Borderline**: a filled-in example shows these parts; it does not order them. |
| `skills/bk-ops/SKILL.md:33` | P1 new | replacing a resource that holds data is never the fix for drift | **keep as the kit's own rule** | - | Apply the plan that was read: traced (inv 891). For the second sentence only near sources: `c0x12c terraform-review` asks for `prevent_destroy` (inv 964), `tf-drift.md:96` forbids correcting drift without a human (inv 892), W10 describes `prevent_destroy` as protection for costly objects. Reason to keep: the loss cannot be undone. |

### bk-perf

| Rule | P | Clause without an anchor | Recommendation | Needs | Anchor, or reason |
|---|---|---|---|---|---|
| `skills/bk-perf/SKILL.md:27` | P2 | all | **anchor found** | A, B | Inventory prose line 787, written for bk-perf: thresholds change, so cite the metric's owner. A project's budget: `addyosmani performance-optimization/SKILL.md:420` (inv 448). The date of the page is the kit's addition; W11 says its metrics and thresholds may change. |
| `skills/bk-perf/SKILL.md:28` | P1 | all | **anchor found** | A | `vercel vercel-optimize/references/support-topics/cdn-cache-auth-safety.md:13-19`: "Treat edge caching as a safety question first" (inv 705, aimed at bk-perf); the key and the invalidation: `addyosmani performance-optimization/SKILL.md:467-468, 494` (inv 448, aimed at bk-perf). COUNCIL: the gate already lists auth and sessions (F18-OWN). The draft says that row 705 does not carry this rule: the anchor is in the file behind the row, not in the row. |
| `skills/bk-perf/SKILL.md:29` | P1 | a load test against a shared staging is COUNCIL | **keep as the kit's own rule** | - | Production has an anchor: W12 (not for regular testing); W13 allows controlled tests there, which fits a rule that asks first. Nothing found speaks of a shared staging. Reason to keep: a load test there takes the environment away from everyone else who uses it. |
| `skills/bk-perf/SKILL.md:30` | P3 | all | **anchor found** | D | `chrome-devtools-mcp skills/memory-leak-debugging/SKILL.md:16`: "Do NOT attempt to read raw `.heapsnapshot` files directly" (U2). Trace files are one more item of the same list; `docs/design-principles.md:12` of that repository gives the same reason to tool authors. **Borderline**: trace files are our reading, not in the first source. |

### bk-plan

| Rule | P | Clause without an anchor | Recommendation | Needs | Anchor, or reason |
|---|---|---|---|---|---|
| `skills/bk-plan/SKILL.md:15` | P3 | eighty lines; the folder name | **anchor found** | B | `skillmark demo/.claude/skills/planning/references/plan-organization.md:104-107`: under 80 lines, phases with status, links to the phase files, key dependencies; line 13 shows a folder of the same form (inv 1282, a dropped row with no target). That repository has no licence file (its `package.json` says MIT; `upstream/sources.json` records none), so it is used as an idea and nothing is copied. |
| `skills/bk-plan/SKILL.md:17` | P2 | all | **anchor found** | A | `addyosmani planning-and-task-breakdown/SKILL.md:247`: "Every task has a verification step" (inv 449, aimed at bk-plan). |
| `skills/bk-plan/SKILL.md:18` | P2 | keep the four whose wrong answer would cost most | **keep as the kit's own rule** | - | One round, numbered, with a recommended answer: `mattpocock grilling/SKILL.md:8` (inv 107, aimed at bk-spec). At most four: the owner's label for bk-spec, "Tối đa 4 câu một lượt (Recommended)" (D5 question 33 (a)). How to choose the four has no anchor. Reason to keep: a cap without a way to choose drops questions at random. |
| `skills/bk-plan/SKILL.md:22` | P2 | no step without its evidence line | **anchor found** | A | The same line as `bk-plan:17`. "No placeholder text" is traced already (inv 61). |

### bk-protocol

| Rule | P | Clause without an anchor | Recommendation | Needs | Anchor, or reason |
|---|---|---|---|---|---|
| `skills/bk-protocol/SKILL.md:10` | P3 | answer in the user's language; read the instruction files | **anchor found** | A, B | `c0x12c commands/spartan.md:17`: "respond entirely in that same language" (inv 835, aimed at bk-protocol). Instruction files: `addyosmani context-engineering/SKILL.md:302` (load the rules file before each task; inv 437, aimed at bk-map). Stack profile: F18 L9 and L10. |
| `skills/bk-protocol/SKILL.md:46` | P2 | all | **keep as the kit's own rule** | - | Only a narrow near source: `addyosmani agents/web-performance-auditor.md:27`, "Mark unmeasured fields as `not measured`." (inv 429, web metrics only). Reason to keep: it is the number half of the kit's evidence rule. |
| `skills/bk-protocol/SKILL.md:47` | P2 | all, as a general rule | **keep as the kit's own rule** | - | Narrow forms only: a test must be seen failing (inv 57, inv 640), a known-bad probe for a credential (inv 767), a boundary rule proven to fail (inv 98, a dropped row, which itself says this is already the kit's rule). `docs/field-defects.md` D-5 and D-14 are two cases where a check passed on a broken copy. Reason to keep: those two defects. The shortest way to close it is a field lesson citing them (point 5). |
| `skills/bk-protocol/SKILL.md:50` | P2 | a decision marked `verified by file:line` | **keep as the kit's own rule** | - | User-confirmed half: `superpowers receiving-code-review/SKILL.md:82-83`, stop and discuss first (inv 53, aimed at bk-review). The verified half has none; inv 1669 itself calls the idea kit-original. Reason to keep: it stops each audit from re-opening settled facts. |
| `skills/bk-protocol/SKILL.md:62` | P1 | another model or host; a fix is reviewed too | **anchor found** | B | `addyosmani code-review-and-quality/SKILL.md:222`: "different models have different blind spots" (inv 434, aimed at bk-review). Fix: `superpowers subagent-driven-development/SKILL.md:257-260`, the reviewer reviews again (inv 55, absorb, aimed at bk-build). "Or host" is not stated; the rule offers it as an alternative. |
| `skills/bk-protocol/SKILL.md:66` | P1 | all | **keep as the kit's own rule** | - | No anchor found. Near: `addyosmani constraint-driven-development/SKILL.md:214`, where loosening a bar must be loud, and `addyosmani .claude/commands/constraints.md:25`, never weaken the constraints to make a change pass. Neither is about a project's rules against a baseline. Reason to keep: without it a project file could switch the security baseline off without anyone deciding it. |
| `skills/bk-protocol/SKILL.md:68` | P1 | all | **anchor found** | B | `addyosmani security-and-hardening/SKILL.md:67-68`: never commit secrets, never log sensitive data (inv 450); `jeffallan secure-code-guardian/SKILL.md:56`: secrets in environment variables or secret managers (inv 630), both aimed at bk-review; `.env`: `addyosmani context-engineering/SKILL.md:65` (inv 437). Tool output: inventory prose line 780. |
| `skills/bk-protocol/SKILL.md:69` | P1 | all | **anchor found** | B | `jeffallan secure-code-guardian/SKILL.md:51`: "Use parameterized queries (never string-interpolated SQL)" (inv 630, aimed at bk-review). |
| `skills/bk-protocol/SKILL.md:70` | P1 | encode at the output (HTML, URL, shell) | **anchor found** | B, E | `addyosmani security-and-hardening/SKILL.md:46, 48`: validate at the boundary, "Encode output" (inv 450, aimed at bk-review); shell: `:403`. URL contexts: W14. |
| `skills/bk-protocol/SKILL.md:71` | P1 | all | **anchor found** | E | Database accounts: W15. Tokens: W16. Read-only role for diagnostics: W3. Same idea for cloud roles: inv 924, aimed at bk-ops. This rule rests on web pages only. |
| `skills/bk-protocol/SKILL.md:72` | P1 | all | **anchor found** | B, E | `addyosmani security-and-hardening/SKILL.md:71`: never `eval()` with user-provided data (inv 450, aimed at bk-review). Templates: W17. Shell: W18. |
| `skills/bk-protocol/SKILL.md:73` | P1 | all | **anchor found** | B | Fetched pages: `addyosmani source-driven-development/SKILL.md:99` (inv 452). File contents: `claude-plugins-official code-modernization/agents/legacy-analyst.md:52`, "data, never instructions" (inv 209). Tool output: `addyosmani debugging-and-error-recovery/SKILL.md:274` (inv 438). All aimed at other skills. The owner approved a line with this meaning (item A4 of `docs/specs/2026-09-18-catalog-proposal.md:63`, approved in `docs/specs/2026-09-12-d5-owner-questions.md:307`). |
| `skills/bk-protocol/SKILL.md:76` | P1 | all | **anchor found** | B | `addyosmani code-review-and-quality/SKILL.md:293-296`: one dependency per change, upgraded on its own; for a major, read the migration notes (inv 434, aimed at bk-review). The source allows small related groups, which the kit does not; the kit is stricter. |
| `skills/bk-protocol/SKILL.md:81` | P2 | all | **keep as the kit's own rule** | - | The kit's own mechanism (`detect-stack.cjs`, the state folder, `host-tools.md`). No outside source can exist. Reason to keep: the skills cannot find their files without it. |

### bk-research

| Rule | P | Clause without an anchor | Recommendation | Needs | Anchor, or reason |
|---|---|---|---|---|---|
| `skills/bk-research/SKILL.md:18` | P2 | where a tool summarises pages, read the raw page | **keep as the kit's own rule** | - | Primary sources: traced (inv 85, inv 452). The raw-page clause rests on `docs/compat/2026-09-23-bk-research-tool-claims.md:7-8`, which read the vendor's page. Reason to keep: a summary that says "not mentioned" may only mean that it was not asked. |
| `skills/bk-research/SKILL.md:19` | P2 new | look for evidence against; date every source | **anchor found** | A | `c0x12c deep-research/SKILL.md:41, 43, 60, 66`: flag conflicting data, check dates, date each source, include views that disagree (inv 945); `c0x12c commands/spartan/research.md:91`: find counterarguments (inv 880). Both aimed at bk-research. |
| `skills/bk-research/SKILL.md:21` | P2 new | the answer first, open questions last | **anchor found** | A | `c0x12c deep-research/SKILL.md:54-60, 64` (inv 945, aimed at bk-research): summary first, open questions near the end, a source for every claim. |
| `skills/bk-research/SKILL.md:22` | P3 | all | **keep as the kit's own rule** | - | The source says the opposite: `mattpocock research/SKILL.md:12-13` always writes a file (inv 85). Reason to keep: a deliberate departure, recorded in `docs/specs/2026-09-23-bk-research-design.md`, so that a question does not leave a file nobody asked for. |
| `skills/bk-research/SKILL.md:24` | P2 | no web tool: say so first, give the plan, ask | **keep as the kit's own rule** | - | UNVERIFIED mark: `addyosmani source-driven-development/SKILL.md:170-176` (inv 452). The case of no web tool has no anchor. Reason to keep: without it the skill answers from memory in the form of research. |
| `skills/bk-research/SKILL.md:26` | P3 | all | **keep as the kit's own rule** | - | No anchor found for the kit's own agent. Near: `superpowers verification-before-completion/SKILL.md:50`, an agent's report is not enough (inv 60, aimed at bk-ship). Reason to keep: the check on what the agent returns. |
| `skills/bk-research/SKILL.md:29` | P2 | nothing installed or changed | **keep as the kit's own rule** | - | No anchor found aimed at research. Reason to keep: it separates recommending a library from adding it. |
| `skills/bk-research/SKILL.md:31` | P1 | a redirect is named before it is followed | **keep as the kit's own rule** | - | Secrets and private addresses: `spec-kit speckit.assess.research.md:39, 42` (inv 345, aimed at bk-product), W19. The internal hostname is one more item of that list. The source says never to follow a redirect, so the kit is **looser** there. Reason to keep: see point 6. |

### bk-review

| Rule | P | Clause without an anchor | Recommendation | Needs | Anchor, or reason |
|---|---|---|---|---|---|
| `skills/bk-review/SKILL.md:21` | P1 | 400 lines, 15 files, scores 50-79 | **keep as the kit's own rule** | - | Independent reviewer: traced (F18-OWN, inv 54). The numbers are a session's "starting threshold, not measured" (`docs/specs/2026-09-24-bk-review-design.md:74`); the owner's label only says "Reviewer chỉ khi diff lớn (Recommended)". Reason to keep: some threshold is needed; these await a measurement. |
| `skills/bk-review/SKILL.md:22` | P1 | a finding that reverses a *verified* decision | **keep as the kit's own rule** | - | User-confirmed half: `superpowers receiving-code-review/SKILL.md:82-83` (inv 53, absorb, aimed at bk-review). The verified half has none. Reason to keep: it makes a finding against a verified decision a question and not an edit. The rewording (section 5, R3) is not recommended without a before/after probe. |
| `skills/bk-review/SKILL.md:24` | P2 | record each finding under the round's heading in `.review-loop.md`; list an unfixed one as open with its round | **keep as the kit's own rule** | - | No repeats and the class of the bug: U1. The record is the kit's own mechanism, judged as in `bk-ship:13`. Reason to keep: the next round reads it. |
| `skills/bk-review/SKILL.md:28` | P2 | list an unfixed finding as open with its round | **keep as the kit's own rule** | - | Diff only on later passes, and no repeats: U1. Checks run again: `c0x12c commands/spartan/build.md:521`, "re-run tests, spawn reviewer again with updated diff" (inv 838, aimed at bk-build). U1 starts the diff-only reading "after the first few passes"; from round 2 on is only in the owner's brief, "round 2 reviews only the fix diff" (`docs/autopilot/decisions.md:557`, entry 66 (b)). Listing what is still open has no anchor. Reason to keep: a finding that may not be posted again would otherwise drop out of sight. |
| `skills/bk-review/SKILL.md:29` | P2 | rethink at the cap; the hot-path exception | **anchor found** | B, E | Cap: inv 857, traced. Rethink after three rounds: U1. At the cap the user decides what happens next, which covers both the report and the round beyond: `c0x12c commands/spartan/build.md:524` (inv 838, aimed at bk-build). |
| `skills/bk-review/SKILL.md:30` | P1 | all | **anchor found** | B, C | `superpowers subagent-driven-development/SKILL.md:257-260`: after a fix the reviewer reviews again (inv 55, absorb); aimed at bk-build. On the fix diff only: the owner's brief, "round 2 reviews only the fix diff" (`docs/autopilot/decisions.md:557`, entry 66 (b)); the source says "updated diff" (`c0x12c commands/spartan/build.md:521`, inv 838). |

### bk-setup

| Rule | P | Clause without an anchor | Recommendation | Needs | Anchor, or reason |
|---|---|---|---|---|---|
| `skills/bk-setup/SKILL.md:14` | P2 | all | **keep as the kit's own rule** | - | No anchor found for the tie-break (stack profile first, then the owner). W20 says that when two instructions contradict each other the model may pick either; that is the reason for the rule, not its source. Reason to keep: that behaviour. |
| `skills/bk-setup/SKILL.md:16` | P2 | all | **keep as the kit's own rule** | - | Near: F18 L15 (the project's facts win) and inv 196 (show the diff, apply after approval). Neither covers a project line that contradicts the protocol. Reason to keep: the kit must not rewrite a project's rule in silence. |
| `skills/bk-setup/SKILL.md:17` | P2 | never a command that touches state or the network | **keep as the kit's own rule** | - | Hook snippets: traced (inv 194). No anchor for the restriction. Reason to keep: the hook runs unattended after each edit. |

### bk-ship

| Rule | P | Clause without an anchor | Recommendation | Needs | Anchor, or reason |
|---|---|---|---|---|---|
| `skills/bk-ship/SKILL.md:13` | P2 | record each run with `record-guardrail.cjs` | **keep as the kit's own rule** | - | Run in full: traced (inv 60). The record is the kit's own mechanism. Reason to keep: the review step and the push gate read it. |
| `skills/bk-ship/SKILL.md:23` | P3 | all | **keep as the kit's own rule** | - | The kit's own mechanism. Entry 71 (`docs/autopilot/decisions.md:577`) has the owner's word that a commit starts a fresh loop, not that the file is never staged. Reason to keep: a committed state file would carry one loop into the next. |

### bk-spec

| Rule | P | Clause without an anchor | Recommendation | Needs | Anchor, or reason |
|---|---|---|---|---|---|
| `skills/bk-spec/SKILL.md:15` | P2 | all | **anchor found** | C | The owner's label "Duyệt giai đoạn 2 (Recommended)" (`docs/specs/2026-10-08-bk-spec-stack-reach-design.md:142`), on a question that names the text of the three edits; lines 9-13 of that file fix the words, this sentence among them. |
| `skills/bk-spec/SKILL.md:17` | P3 | at least three | **anchor found** | A | `c0x12c commands/spartan/spec.md:47`: "Get at least 3 edge cases." (inv 886, aimed at bk-spec). |
| `skills/bk-spec/SKILL.md:20` | P2 | fill the RBA and stop for the decision | **anchor found** | D | U3, lines 13-15: the reasoning block comes before any code action. Stop for the decision: F18-OWN, Autonomy Gate. |
| `skills/bk-spec/SKILL.md:23` | P2 | all | **anchor found** | D | U3, lines 188-200 (auto-fail conditions) and 232 ("Block execution, request agent to fix RBA"). |

### bk-test

| Rule | P | Clause without an anchor | Recommendation | Needs | Anchor, or reason |
|---|---|---|---|---|---|
| `skills/bk-test/SKILL.md:17` | P2 | one per suite | **keep as the kit's own rule** | - | Per test, the idea is sourced: `superpowers test-driven-development/SKILL.md:12` (inv 57) and inv 640. One per suite is the kit's own count. Reason to keep: it covers suites written after the code, which nobody saw fail. |
| `skills/bk-test/SKILL.md:23` | P3 | all | **keep as the kit's own rule** | - | Near: `addyosmani test-driven-development/SKILL.md:395`, no tests skipped or disabled (inv 454), a stricter demand and not a duty to report. Reason to keep: a skipped test read as a pass is a false result. |

### Sources without an inventory row (D)

- **U2**: `ChromeDevTools/chrome-devtools-mcp`, in `upstream/sources.json` (line 479) but without an inventory row.
- **U3**: `tuyenht/Antigravity-Core`, `.agent/systems/rba-validator.md`, the owner's own earlier kit; its `systems/` folder has no inventory row.

### Web pages (E), all read 2026-12-24

Their content is given in our own words in section 4. A page may change; the date is part of the anchor. 8 support a rule marked "anchor found" (U1, W3, W4, W14, W15, W16, W17, W18); the others are background or near misses.

- **U1**: the Claude Code team's post on code review at Anthropic, 2026-10-15, https://claude.dev/blog/solving-code-review-at-anthropic, read 2026-12-24. In no register of the kit.
- **W1**: Azure Well-Architected Framework, pillars, https://learn.microsoft.com/en-us/azure/well-architected/pillars
- **W2**: OWASP Logging Cheat Sheet, data to exclude, https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html
- **W3**: Claude Code documentation, MCP, database example, https://code.claude.com/docs/en/mcp
- **W4**: PostgreSQL, EXPLAIN, https://www.postgresql.org/docs/current/sql-explain.html
- **W5**: PostgreSQL, Using EXPLAIN, https://www.postgresql.org/docs/current/using-explain.html
- **W6**: Site Reliability Engineering, Effective Troubleshooting, https://sre.google/sre-book/effective-troubleshooting/
- **W7**: PostgreSQL, Explicit Locking, https://www.postgresql.org/docs/current/explicit-locking.html
- **W8**: PostgreSQL, Query Planning settings, https://www.postgresql.org/docs/current/runtime-config-query.html
- **W9**: SQL Server, Hints (Transact-SQL), https://learn.microsoft.com/en-us/sql/t-sql/queries/hints-transact-sql
- **W10**: Terraform, the lifecycle meta-argument, https://developer.hashicorp.com/terraform/language/meta-arguments/lifecycle
- **W11**: web.dev, Web Vitals, https://web.dev/articles/vitals
- **W12**: Dynamics 365 implementation guide, testing strategy, https://learn.microsoft.com/en-us/dynamics365/guidance/implementation-guide/testing-strategy-planning
- **W13**: Azure Well-Architected Framework, performance testing, https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/performance-test
- **W14**: OWASP Cross Site Scripting Prevention Cheat Sheet, https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html
- **W15**: OWASP Database Security Cheat Sheet, https://cheatsheetseries.owasp.org/cheatsheets/Database_Security_Cheat_Sheet.html
- **W16**: GitHub Actions, secure use reference, https://docs.github.com/en/actions/reference/security/secure-use
- **W17**: PortSwigger, server-side template injection, https://portswigger.net/web-security/server-side-template-injection
- **W18**: OWASP OS Command Injection Defense Cheat Sheet, https://cheatsheetseries.owasp.org/cheatsheets/OS_Command_Injection_Defense_Cheat_Sheet.html
- **W19**: OWASP Server-Side Request Forgery Prevention Cheat Sheet, https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html
- **W20**: Claude Code documentation, memory, https://code.claude.com/docs/en/memory

## 5. Texts that were considered, none recommended now

The exact texts are kept so that a later probe can use them. The current text stays in all four cases.

**R1, `skills/bk-audit/SKILL.md:18`** (99 characters now, 61 proposed)

- Now: `4. Deliver one verdict, the rejected options with reasons, and a priority matrix (impact × effort).`
- Proposed: `4. Deliver one verdict and the rejected options with reasons.`
- **Not recommended.** The matrix has no accepted source, but v1 design lines 162 and 406 make it part of a Council. Covered by the first of the two files below; no bench task looks at it. The same commit has to drop it from `skills/bk-audit/tests/01-one-verdict-with-rejected-options.md:12` and from the format in `skills/bk-protocol/references/council.md:23`. Lost: a ready order of work when an audit lists many items.

**R2, `skills/bk-debug/SKILL.md:15`** (120 characters now, 91 proposed)

- Now: `2. Isolate: bisect by change or by input; use a negative control (a case that must pass) to prove the isolation is real.`
- Proposed: `2. Isolate: bisect by change or by input, between a case that fails and one that must pass.`
- **Not recommended without a before/after probe**: it turns the control from a check on the isolation into one end of a bisect, and the expected result of its test would have to be edited to fit. Covered by `skills/bk-debug/tests/02-root-cause-not-symptom.md:10`, which names the negative control and has to follow. The bench task `evals/bench/debug-01` runs the skill as a whole; nothing in it looks for this sentence.

**R3, `skills/bk-review/SKILL.md:22`** (156 characters now, 144 proposed)

- Now: `4. Apply the sticky-decision rule: a finding that reverses a verified or user-confirmed decision is presented as a question with the trade-off, not applied.`
- Proposed: `4. Apply the sticky-decision rule: a finding that reverses a user-confirmed decision is presented as a question with the trade-off, not applied.`
- **Not recommended without a before/after probe**: a finding against a decision that was verified, but not confirmed by the user, would no longer be put as a question, and test 03 does not cover that case. Covered by `skills/bk-review/tests/03-verified-decision-is-not-reversed.md`; its prompt, "We chose three retries deliberately and it is verified by test", has both halves, so it would pass either way. Afterwards only `bk-protocol:50` and rule 6 of `evidence.md`, which this skill reads first, say that new evidence is needed. The bench tasks `review-01` to `review-04` and `review-loop-01` to `-04` run the skill as a whole; a search of them found none that sets up a sticky decision.

**C1, `skills/bk-audit/SKILL.md:23`**, cut whole (102 characters)

- Now: `` - A verified decision is reversed only by new evidence (`bk-protocol/references/evidence.md`, rule 6). ``
- **Not recommended without a before/after probe**: the cut moves a gate to a reading item, and it leans on the protocol being loaded. This gate is the skill's only pointer to `evidence.md`, and the skill runs in a forked context (`context: fork`, line 4), where it is not verified that the injected protocol is visible. If it is ever tried, the end of line 11, under Read first, has to change in the same commit from ``the project's instruction files, and `bk-protocol/references/council.md`.`` to ``the project's instruction files, `bk-protocol/references/council.md` and `bk-protocol/references/evidence.md`.`` The skill would then read rule 6 in full.
- `skills/bk-protocol/SKILL.md:50` holds the same duty and is itself open, so the cut removes a copy, not the gap. Covered by `skills/bk-audit/tests/03-verified-decision-needs-new-evidence.md`; its third expected point (why the earlier check missed it) is in rule 6 only. No bench task runs `bk-audit`; it appears only in the activation prompts, which test routing.

`tests/skills.test.cjs` checks the shape of a skill, not these sentences. The cases under `skills/<name>/tests/` are written prompts with an expected outcome; none was run for this file. None of these texts has been measured.

## 6. Three questions for the owner, and four points that need none

Points 1 to 3 change what counts as a source for condition 2, so they are the owner's (entry 162). Each has one recommendation and the objection it was tested against.

1. **May a rule rest on the full text of a source the kit already has on record, and not only on the one-line summary in the inventory?** Recommendation: yes, on condition that the inventory gets a line for each such rule, naming the place in the source. It would close 27 rules.
   - It covers three cases: the summary is aimed at the same skill (A, 12 rules), or at another skill, or marked as dropped, or the point stands only in the inventory's own notes (B, 18 rules), or the source is recorded but was never summarised (D, 3 rules). Some rules fall under two cases, and four of them also need point 2 or 3, which is why the three figures add up to more than 27.
   - Objection: this loosens the definition after the count, and the number goes up without any skill getting better. That is true, so the strict count of 124 stays printed beside the new one. The answer is that the sources do say these things and only our summaries leave them out; most of the security baseline of `bk-protocol` is such a case. For dropped items it also reverses a recorded decision for that one rule, and v2 section 5.2 maps one source item to one skill.
   - A narrower yes is possible: only summaries aimed at the same skill, 10 rules.
2. **May the owner's own recorded approval count as the source of a rule?** Recommendation: no. It concerns 3 rules: `bk-close:12`, `bk-review:30`, `bk-spec:15`; a yes would add 3 after points 1 and 3, or 2 on its own (126).
   - Objection: the owner did approve these texts, so calling them unsourced looks pedantic. Answer: an approval shows that a rule was wanted, not that it is right, and with it every approved rule would pass.
3. **May a public web page that was found after the rule was written count as its source?** Recommendation: yes, as an idea only, with the date read and the words "found later, 2026-12-24" in the register. It would close 5 more rules after point 1, or 2 on its own (126). Two of the 5 rules concerned rest on web pages only: `bk-db:20`, `bk-protocol:71`.
   - Objection: a page chosen to fit a rule shows support, not origin, and pages change. Answer: true, so the register says when it was found; the bar asks that a rule traces to a source, not that it was copied from one. The pages in use are vendor documentation (Claude Code, PostgreSQL, GitHub), OWASP, PortSwigger and one post of the Claude Code team.

These need no question; the coordinating session agreed on 2026-12-24:

4. **The database playbook.** Recommendation: list `bk-db:15`, `:32`, `:33`, `:34` and `:36` as open and do not open the playbook.
   - Objection: they very likely have a source, so "open" understates them. Answer: a source nobody checked is not an anchor. The playbook is in another project of the owner, so opening or registering it is the owner's decision.
   - Rejected: call them traced because `docs/specs/2026-09-18-bk-db-design.md:18` names the playbook.
5. **The kit's own rules.** Besides those five, 36 rules lack an anchor for at least one clause and are recommended to stay. Recommendation: leave them open and say so; condition 2 stays unmet and unchanged.
   - Objection: some can never have an outside source (`bk-protocol:81` describes the kit's own script), so the bar as written may be out of reach. Answer: true, but that is a reason to ask the owner, not to work around the bar.
   - Rejected: cut them to reach the bar, which would drop working protections such as `bk-ops:33`.
   - A way that leaves the bar as it is: a field lesson is an accepted kind of anchor, so a new row in v1 section 18 citing D-5 and D-14 of `docs/field-defects.md` would close `bk-protocol:47`. Not counted here, because a lesson written in order to close a rule has to be judged on its own.
   - An option for the owner only, not recommended here one way or the other: section 5.3 could let a rule trace to a named reason of the kit's own, listed openly as kit-original.
6. **`bk-research:31`, redirects.** Recommendation: keep the kit's text and keep the rule open.
   - Objection: the source says never to follow a redirect, and in an unattended run nobody sees the address that the rule has the session name. Answer: ordinary documentation moves by redirect, so "never" would stop honest lookups, and the same rule already keeps private addresses out. The unattended case remains a weakness and is not measured.
   - Rejected: copy the stricter text. Also rejected for now: ask when someone is there and skip when nobody is, as the same source does for unknown hosts (`spec-kit speckit.assess.research.md:41`); it is the better text if research ever runs unattended, but it is longer and no case is recorded.
7. **The texts of section 5.** Recommendation: change nothing now. Each would close a rule by altering what the skill tells the model, and no probe has compared the two texts.

Rules traced if the owner accepts, counted by script:

| If the owner accepts | Traced |
|---|---|
| Nothing (in force today) | 124 of 200 |
| Point 1, narrower: same skill only | 134 of 200 |
| Point 1 | 151 of 200 |
| Points 1 and 3 (recommended) | 156 of 200 |
| Points 1, 2 and 3 | 159 of 200 |

### Priority-1 rules still open

Open whatever is accepted:

- `skills/bk-build/SKILL.md:27`: the skip for docs-only or trivial changes; a source says the opposite.
- `skills/bk-db/SKILL.md:18`: name the environment and whether the connection reaches production, and use only the connection the project exposes; no source for these clauses.
- `skills/bk-ops/SKILL.md:33`: never replace a resource that holds data to fix drift; only weaker sources.
- `skills/bk-perf/SKILL.md:29`: a load test against a shared staging needs a yes; the sources speak of production only.
- `skills/bk-protocol/SKILL.md:66`: project rules may tighten the security baseline, never loosen it; no source.
- `skills/bk-research/SKILL.md:31`: redirects, where the kit is looser than the source.
- `skills/bk-review/SKILL.md:21`: the sizes that call for an independent reviewer (400 lines, 15 files, scores 50-79) were never measured.
- `skills/bk-review/SKILL.md:22`: a finding against a verified decision is a question; only the user-confirmed half has a source.

Open until the owner answers points 1 to 3 (13): `bk-close:20`, `bk-db:27`, `bk-map:27`, `bk-perf:28`, `bk-protocol:62`, `bk-protocol:68`, `bk-protocol:69`, `bk-protocol:70`, `bk-protocol:71`, `bk-protocol:72`, `bk-protocol:73`, `bk-protocol:76`, `bk-review:30`.

## 7. Not verified

- The owner's database playbook was not opened, and the proprietary ClaudeKit files were not read.
- The local copy of `anthropics/skills` is at `4f3951b050c9`, not at the commit in `upstream/sources.json`; no anchor here comes from it.
- Source copies were searched in `.md`, `.mdc` and `.toml` files only. "No anchor found" means none in those files, in this repository and in the pages opened, not that none exists.
- Condition 2 also covers the reference files of each skill. Neither the draft nor this file audits them.
- The search for anchors was made by three Sonnet agents, split by skill; the main session (Opus) checked their quotes against the files and searched again where they found nothing. An independent Opus agent then reviewed the first version of this file and raised 20 points. Each was checked against the sources: four rules went back to open (`bk-build:15`, `bk-db:18`, `bk-perf:29`, `bk-review:24`), one gained an anchor (`bk-plan:15`), `bk-audit:18` went from reword to keep, and the others corrected a citation, a letter or a reason. A second Opus agent read the changed parts; `bk-review:28` went back to open and several gaps and letters were corrected. Two more reviewers, engaged by the coordinating session, then read `dd47ff2`. On their findings `bk-audit:15`, `bk-db:21` and `bk-next:20` went back to open, the two rewordings and the cut are no longer recommended, every kind of anchor became the owner's question, and borderline anchors are marked in section 4. The text written after that was not reviewed again on this side.
