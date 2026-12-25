# Automatic choice of model and effort: proposal

Status: settled on 2026-12-25. Points 1, 3, 7, 8 and 9 describe what already runs or how to choose, and need no change in the kit. Point 2 was tried and removed by its registered bar (`2026-12-25-effort-high-registration.md`). Point 4 was done on 2026-12-25 (`docs/autopilot/decisions.md` entry 177). Nothing under `skills/` changed.

## Goal

The owner's words (2026-12-25): the system should choose and coordinate model and effort by itself, sensibly, and avoid wasting tokens, "chứ không phải bóp vô lý". Quality comes first; nothing is set below the model's default without a measurement.

## Facts the design rests on

- `docs/autopilot/decisions.md`: entry 174 counts 30 days of every project on one computer (short questions under 1%); entries 172 and 173 estimate one long session, 30 October to 25 December (carried load about 42%, output 19%).
- A skill's `effort` lasts until the end of the turn, reaches helpers without an effort of their own, and overrides a higher level the user picked (https://code.claude.com/docs/en/model-config, https://code.claude.com/docs/en/sub-agents). For a forked skill it sets the fork only (https://code.claude.com/docs/en/skills).
- A skill's `model` does not apply when Claude opens the skill. No hook output that sets the session's model or effort was found.
- An agent's file sets its model and effort unless the call names others. The kit's four agents do so already.
- Opus 5.6 and Sonnet 5.6 default to medium. The Claude Code advisor is switched off from 5 January 2027.

Checked here on 2026-12-25 with one session a side (Claude Code 2.1.332, Sonnet 5.5): with `effort: high` in `bk-review`, the steps inside the fork reported high and the step after it medium; without the line, medium throughout. A chained skill, a helper and a user on xhigh were not checked. The rest comes from documentation.

## Candidates

| Idea | Verdict |
|---|---|
| Sonnet main, Opus and Fable on call | Rejected: relies on the smaller model noticing what is beyond it; saves on price, not on waste |
| `opusplan` | Rejected: every switch rereads the conversation without the cache |
| A hook that classifies each message and sets the model | Rejected: no such hook output found |
| `effort: high` on seven skills (first draft) | Rejected by the critique: leaks into the later steps of a chain and into helpers, and lowers a user on xhigh |
| Steady main conversation, hard parts sent to a fork or an agent with a fixed level | Chosen |

## Design

1. **Main conversation:** the newest Opus the host offers (`opus`), at that model's default effort, whatever the message. The model itself thinks more or less at each step.
2. **Hard parts:** no higher effort on the forked skills. `effort: high` on `bk-review` found 6 of 6 defects against 5 of 6 at medium, below the bar of two more; `bk-audit` has no outcome task. Hot-path review keeps its own agent at high (point 3). `bk-debug` sends a bug to `bk-audit` after three failed fixes, as before.
3. **Helpers:** agents with a fixed level. Reading, research, query plans, design critique: Sonnet, at the default (medium). Hot-path review: Opus, high. As now; checked by one session on 2026-12-25.
4. **Advisor:** replaced in the merge gate on 2026-12-25 by a second independent Opus reviewer at high effort, for high-risk merges only (`docs/autopilot/decisions.md` entry 177).
5. **Waste:** independent calls go in one step, and a look-up of a few calls gets no helper. Turning connectors off per project (`disableClaudeAiConnectors`) is withdrawn: the four account connectors add about 2,600 tokens (estimated from 7,907 characters) to a step of about 191,000, little over 1%, and the price is losing them in that project. Unused plugins are worth a look only where `usage` shows a large start.
6. **Other projects and computers:** the same through the kit where it is installed; elsewhere medium is already the default, so only a saved higher level needs a look. Routing text in the owner's global instructions stays the owner's.

7. **Family, not version (owner, 2026-12-25).** Settings, agents and instructions name `opus`, `sonnet`, `haiku`, `fable`, never a number, so a new version is used as soon as the host knows it. Facts read 2026-12-25 (https://code.claude.com/docs/en/model-config):
   - The names move over time, but only as far as the installed Claude Code knows: 2.1.332, the terminal version on this computer, still gives 5.5 for `opus` and `sonnet`; 5.6 needs 2.1.354. So Claude Code has to be kept up to date.
   - A resumed session keeps the model it was saved on; an old session is moved by hand, or a new one started.
   - Registered measurements keep a full version. A new version there is a new measurement, never mixed with old rows.
8. **Newer is the default, not a proof.** For 5.6 against 5.5 at medium, Anthropic reports 56% against 31% (Opus) and 47% against 15% (Sonnet) on FrontierCode 2.0; the Opus cost per task similar or lower, the Sonnet cost per attempt higher (0.59 against 0.37 USD), token prices the same (https://www.anthropic.com/news/claude-opus-5-6). Not measured here. When a version arrives: use it, and compare `usage` and rework over the first week. Going back follows point 9 and nothing else.
9. **Choosing between versions (owner's question, 2026-12-25: weigh by job, never go deep).** The kind of work picks the family, its difficulty picks the effort, and the version is the newest. The version is not a cost lever:
   - Token prices are the same, so an older version saves only if it does the job in fewer tokens. On FrontierCode 2.0, cost per attempt divided by share solved: Sonnet 5.5 medium 0.37/0.15 = 2.47 USD per solved task, 5.6 medium 0.59/0.47 = 1.26, 5.6 low 0.48/0.42 = 1.14. Published coding scores, our division; easy reading jobs, which both versions may solve, are not covered.
   - The ceiling of the gain is small: Sonnet helpers were 56 of 1,217 USD in 30 days, and 10% more (Anthropic's figure for Sonnet 5.6 in Claude Code at default levels) is under 0.5% of the total.
   - So for a light, high-volume job the first thing to try is `low` effort on the newest version, after a measurement; not an older version.
   - **Fallback, at most one release back (5.6 to 5.5, never 5.0)**, only when the newest is unavailable or measured worse on that kind of job: same tasks, at least three sessions a side, cost per passed task, bar fixed first. The older version is then written as a full model ID in that one helper's file (documented: https://code.claude.com/docs/en/sub-agents.md; a single Agent call takes only a family name), with the reason and date. The next release ends the exception: it is measured again or removed.
   - The main conversation never changes version midway: it would reload the whole conversation.

## What must change with it

Point 4 changed the merge gate (`docs/specs/2026-10-06-autopilot-design.md`) and `tests/agents.test.cjs`. Point 2 was removed, so `skills/` stays as it was.

## Proof, smallest first

1. **Mechanism:** done for a fork, see the facts above.
2. **Waste:** withdrawn with point 5.
3. **Outcome:** `2026-12-25-effort-high-registration.md`: medium against high on `real-01`, Opus 5.6, bar fixed first. Done: not kept.
