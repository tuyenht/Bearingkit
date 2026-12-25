# Automatic choice of model and effort: proposal

Status: proposed, revised once after an independent critique (Opus, 2026-12-25); nothing here is in force. It changes `skills/`, so it needs the owner's approval and a registered probe before it reaches `main`.

## Goal

The owner's words (2026-12-25): the system should choose and coordinate model and effort by itself, sensibly, and avoid wasting tokens, "chứ không phải bóp vô lý". Quality comes first; nothing is set below the model's default without a measurement.

## Facts the design rests on

- `docs/autopilot/decisions.md`: entry 174 counts 30 days of every project on one computer (short questions under 1%); entries 172 and 173 estimate one long session, 30 October to 25 December (carried load about 42%, output 19%).
- A skill's `effort` lasts until the end of the turn, reaches helpers without an effort of their own, and overrides a higher level the user picked (https://code.claude.com/docs/en/model-config, https://code.claude.com/docs/en/sub-agents). For a forked skill it sets the fork only (https://code.claude.com/docs/en/skills).
- A skill's `model` does not apply when Claude opens the skill. No hook output that sets the session's model or effort was found.
- An agent's file sets its model and effort unless the call names others. The kit's four agents do so already.
- Opus 5.6 and Sonnet 5.6 default to medium. The Claude Code advisor is switched off from 5 January 2027.

These come from documentation; no run has checked them here.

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
2. **Hard parts:** `effort: high` on the two forked skills, `bk-audit` and `bk-review`. The level ends with the fork. `bk-debug` already sends a bug to `bk-audit` after three failed fixes. Known limit: a user on xhigh gets high inside the fork.
3. **Helpers:** agents with a fixed level. Reading, research, query plans, design critique: Sonnet, medium. Hot-path review: Opus, high. As now.
4. **Advisor:** the merge gate needs a replacement before 5 January 2027: a second independent Opus reviewer at high effort. Its text is a separate change.
5. **Waste:** connectors and plugins a project does not use are turned off for that project (`disableClaudeAiConnectors`, `enabledPlugins` in `.claude/settings.local.json`; behaviour not checked yet; the app's own connector switch is for the whole account). Independent calls go in one step. A look-up of a few calls gets no helper.
6. **Other projects and computers:** the same through the kit where it is installed; elsewhere medium is already the default, so only a saved higher level needs a look. Routing text in the owner's global instructions stays the owner's.

7. **Family, not version (owner, 2026-12-25).** Settings, agents and instructions name `opus`, `sonnet`, `haiku`, `fable`, never a number, so a new version is used as soon as the host knows it. Facts read 2026-12-25 (https://code.claude.com/docs/en/model-config):
   - The names move over time, but only as far as the installed Claude Code knows: 2.1.332, the terminal version on this computer, still gives 5.5 for `opus` and `sonnet`; 5.6 needs 2.1.354. So Claude Code has to be kept up to date.
   - A resumed session keeps the model it was saved on; an old session is moved by hand, or a new one started.
   - Registered measurements keep a full version. A new version there is a new measurement, never mixed with old rows.
8. **Newer is the default, not a proof.** For 5.6 against 5.5 at medium, Anthropic reports 56% against 31% (Opus) and 47% against 15% (Sonnet) on FrontierCode 2.0; the Opus cost per task similar or lower, the Sonnet cost higher there (0.59 against 0.37 USD), token prices the same (https://www.anthropic.com/news/claude-opus-5-6). Not measured here. When a version arrives: use it, then compare `usage` and rework over the first week; go back only for a measured loss, by pinning the old version until the next one.

## What must change with it

`tests/skills.test.cjs` allows no `effort` key today; the change adds it with a test that only forked skills carry it. Antigravity copies the skill folders whole, so one skill is checked there first.

## Proof, smallest first

1. **Mechanism, one or two sessions:** a hook logs the effort level in a self-opened skill, a chained skill, a helper and a fork.
2. **Waste:** `usage` of the first request in a fresh session, same prompt, before and after the switch-off.
3. **Outcome:** `real-01` with three Opus sessions at medium. If they already pass, record "no room" and stop; otherwise register medium against high with the bar fixed first. High is kept only on a better outcome, not on a tie.
