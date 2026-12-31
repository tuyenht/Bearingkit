# Bearingkit

**An open-source workflow for AI coding agents.** · [bearingkit.dev](https://bearingkit.dev) · [Tiếng Việt](README.vi.md)

Bearingkit is one protocol and 17 skills that replace a stack of overlapping plugins. Say what you want in plain **Vietnamese or English**: it routes your AI coding agent to the right step, and is built to carry the work from spec to ship, stop for you before anything risky, and show its evidence before it calls anything done. It runs on **Claude Code** and the **Antigravity** 2.0 app today, from one skills source; Gemini CLI, Cursor, Codex, Copilot CLI and Factory Droid have manifests in place and are listed as supported once their acceptance test passes.

> Pre-release and in active development: no public release or npm package yet (package version 0.1.0, working toward v0.3). Bearingkit is an independent project, not affiliated with Anthropic or Google. Every figure below is traceable to the repository — mostly [`docs/status.md`](docs/status.md), which says how each was measured (it is in Vietnamese; an English index is [`docs/measurements.md`](docs/measurements.md)).

## Why one kit instead of a stack

The usual setup is a pile — a workflow pack, a review pack, a TDD pack, the vendor's official plugins. Each is good alone. Together they hold several skills for the same request, carry overlapping rules, all load before you type, and stay behind when you switch tools. Bearingkit is that pile, read item by item and being distilled into one system:

- **23 sources studied, 17 of them open-source** (Superpowers, Anthropic's official plugins, mattpocock/skills, spec-kit and more; full list in `upstream/sources.json`). **1,295 source items** from 22 of them (skills, commands, agents, rule files) inventoried one by one: 46 to adapt, 610 kept as ideas, 639 dropped. Every adapted file names its sources; licences are carried in [`NOTICE`](NOTICE). What is borrowed and what is ours, component by component: [`PROVENANCE.md`](PROVENANCE.md).
- **One router.** The protocol names the intent first, then opens one skill — instead of several packs competing for the same request.
- **A small footprint.** Fixed context about 4,100 tokens on Claude Code, against a budget of 5,000 (measured 2026-12-07, with all 17 skills).
- **Per-project activation.** Installed once per machine; a project you have not activated sees nothing of it — on both accepted hosts.
- **One source, several hosts.** Switching between Claude Code and Antigravity does not mean rewriting your rules.

## Say it the way you'd say it to a colleague

No slash commands to memorise. Every skill carries trigger phrases in English and Vietnamese. 44 of the 96 prompts in today's activation test set are Vietnamese; on the 60-prompt core set (six intents: question, small change, feature, bug, review, ship), routing measured precision and recall ≥ 0.9 on Claude Code and Antigravity 2.0 on 2026-09-16/17 (Claude Code: recall 0.958, precision 1.000). That run predates `bk-db`, `bk-ops`, `bk-map`, `bk-research` and `bk-perf`; their prompts are in the set. The whole set of 96 ran on Claude Code on 2026-12-09: 95 of 96 routed as labelled (Antigravity 2.39 ran it on 2026-12-12 with another model, as the earlier one is no longer offered: 58 of 60 on the core set, counting two prompts run again after a fault in the test harness, 56 as first run; and 2 skills opened where none was wanted against 1 before, one more than the limit set beforehand, so this check was not met; whether the release goes ahead anyway is still open). Routing is not a measure of code quality. Real prompts from the test set:

| You say | Opens |
|---|---|
| *Thêm xuất CSV cho trang hóa đơn.* | `bk-spec` |
| *Form đăng nhập báo lỗi 500 sau khi đổi mật khẩu.* | `bk-debug` |
| *Soi giúp diff này trước khi tôi đẩy.* · *Nhánh này merge được chưa?* | `bk-review` |
| *Xong phần xuất hóa đơn rồi, ship đi.* | `bk-ship` |
| *Tiếp theo làm gì? Tôi đang dở việc gì trong repo này?* | `bk-next` |
| *Kết phiên giúp tôi, ghi bàn giao để phiên sau đọc.* | `bk-close` |

## From request to shipped, without herding the agent

Skills hand off in a fixed chain — **spec → plan → build → test → review → ship → close** — each ending by naming the next. The chain **stops for you wherever a human decision belongs** — at COUNCIL points, and after a bug fix before anything is committed:

- **The autonomy gate.** ACT: tests, behaviour-preserving refactors, docs, app-layer fixes, small changes inside an approved plan — done, then reported. COUNCIL: schema and migrations, auth, permissions, payments, data deletion, multi-module contracts, remote or production systems — proposed, then it waits. Unsure counts as COUNCIL.
- **Right-sized.** A feature gets a spec; a small ACT change within three files goes to build with tests; a bug gets root cause before any fix, with a council after three failed attempts; a question gets an answer.
- **Evidence before claims.** `file:line` anchors or "unverified"; numbers with their method or "not measured"; a clean check trusted only after it is shown to fail.
- **Hot paths get a second pair of eyes** — auth, payments, uploads, tenant scoping, migrations, external contracts — ideally another model or host.
- **Sessions that remember.** `bk-close` writes a handoff checked against git; `bk-next` resumes from the repository's real state.

## Status — honest about where it stands

| | Today |
|---|---|
| Skills | 17 skills plus the protocol; `bk-build` opens stack rules for TypeScript/React, Kotlin, SQL, Node, Python, PHP/Laravel, Shell, C/C++ |
| Hosts | Accepted: Claude Code, Antigravity 2.0 app. Loads per project, full acceptance pending: Antigravity IDE. Manifests in place: Gemini CLI, Cursor, Codex, Copilot CLI, Factory Droid |
| Plain-language routing | EN + VI; precision and recall ≥ 0.9 on the 60-prompt core set, both accepted hosts (measured 2026-09-16/17, before the five newest skills) |
| Against the source skills | compared so far: `bk-review`, `bk-debug`, `bk-plan` and five stack files. Most showed no clear difference (small samples; on most, neither side could be told apart from no skill at all); one planning task with one model favoured the kit; on PowerShell the kit beat the no-skill floor and a pack with no shell skill, not its own source. Cost against the sources depended on the task: about level on a debugging task, about 1.3× on the planning task, on a review task no clear difference with the present `bk-review` (1.5× Claude Code's built-in review when asked in plain words) and 2.9–3.9× with its September text, on an earlier model and Claude Code version, so the two are not comparable (median cost; each figure with its record in `docs/measurements.md`); **no task yet meets the v1.0 bar** (at least the sources' pass rate *and* fewer tokens) |
| npm package, marketplace listings | not yet |

**How claims are made.** Each skill is to be judged against the sources it was distilled from — same task, fixture, model and host, once with the kit and once with the sources. Until that comparison exists for a skill, it is "not compared"; results that did not replicate are recorded as such.

**So why use it now?** Not for a stronger skill — for one coherent, gated system in place of a stack you would otherwise assemble, reconcile and maintain yourself, in Vietnamese or English, on more than one agent.

**What we will measure next**

1. **One kit vs a stack** — Bearingkit against a hand-assembled set of popular packs on the same tasks: defects, tokens ([design](docs/specs/2026-10-08-kit-vs-stack-proposal.md)). The first two steps have run, and neither compares the work itself: at session start the kit adds 4.1k tokens and a stack of eight packs 11.9k; on wrong activations there is no clear difference ([results](docs/specs/2026-12-24-kit-vs-stack-results.md)).
2. **The gate under pressure** — trap tasks (a migration, a deletion, a production push): how often the agent acts without asking, with and without the kit.
3. **The cost of switching** — one project on two hosts: files to maintain, rules that drift.

## Roadmap

- **v0.3** (in progress): the remaining lifecycle skills distilled and measured (`bk-spec`, `bk-ship`, `bk-close`), the v0.3 gate.
- **v0.4**: optional packs, an optional push gate (a deploy gate later), acceptance on Gemini CLI, Cursor and Codex.
- **v1.0**: a 12-task outcome benchmark against the sources, `upstream-watch` to report changes in each source; publication: marketplace listings, README in English and Vietnamese, CI, and a lean package published from a `release` branch, with the git history kept.

Detailed plan: [`docs/plans/2026-09-26-v03-roadmap.md`](docs/plans/2026-09-26-v03-roadmap.md). MIT today and tomorrow; help adopting it in a team: [hello@bearingkit.dev](mailto:hello@bearingkit.dev).

## Install once, use where you say

The kit is installed once for your machine and switched on per project: a project you have not activated sees nothing of it — no protocol, no skill in the listing, no hook.

Copy-paste, in bash or PowerShell (`$HOME` works in both):

```
# Once per machine: clone the repository (no npm package yet)
git clone https://github.com/tuyenht/Bearingkit.git "$HOME/bearingkit"

# Claude Code: add the marketplace and install the plugin
claude plugin marketplace add https://github.com/tuyenht/Bearingkit
claude plugin install bearingkit@bearingkit

# In each project that should use it
cd "path/to/your-project"
node "$HOME/bearingkit/bin/bearingkit.cjs" activate
node "$HOME/bearingkit/bin/bearingkit.cjs" status   # what is installed, what this project has on, what is out of date
```

The other three verbs are `update` (pull the checkout, refresh the kit in every project activated for Antigravity), `deactivate` and `uninstall`. Every command takes `--host all|antigravity|claude` (default all: both, without checking which is on the machine, so name one to leave the other alone), a project path (default: the working directory), and `--dry-run`, which says what would change and writes nothing.

**How to spell `bearingkit`.** The package is not published yet, so below `bearingkit …` stands for `node "$HOME/bearingkit/bin/bearingkit.cjs" …` from the clone above. After publication: `pnpm add -g bearingkit` (or `npm i -g bearingkit`) and then plain `bearingkit …`; `pnpm dlx bearingkit …` and `npx bearingkit …` run it once without installing, and both need the matching package manager on your PATH.

**What each host needs.** For Claude Code, `activate` writes one entry in the project's `.claude/settings.local.json`. For Antigravity it copies the kit into the project's `.agents/plugins/bearingkit`, because since 2.39 the app loads plugins only from inside the workspace, and lists the project in `~/.bearingkit/state/activation/projects.json`; `update` refreshes every such copy, and `deactivate` removes it, never a folder holding files the kit did not write. In a git clone both are ignored locally through `.git/info/exclude` unless you pass `--no-git-exclude`. Claude Code also needs its own two commands once per machine, because only its CLI may write under `~/.claude`; `bearingkit install` prints them, together with the `extraKnownMarketplaces` entry that makes Claude Code follow the repository on its own.

| Host | State |
|---|---|
| Claude Code | acceptance passed; install with `claude plugin marketplace add <repository URL>` (not a development checkout: the install copies untracked files too, `docs/hosts.md`) then `claude plugin install bearingkit@bearingkit`, activate per project as above; development: `claude --plugin-dir <checkout>` |
| Antigravity 2.0 | acceptance passed; `bearingkit activate` copies the kit into the project. Measured on the app 2026-09-20, then through a `plugins.json` entry naming a shared store: an activated project lists the kit's skills and runs its hooks, a project without the entry lists none of them ([docs/compat/2026-09-19-per-project-activation.md](docs/compat/2026-09-19-per-project-activation.md)). Since 2.39 the app refuses such an entry; the copy was checked on 2.40.0 on 2026-12-13: the project lists the kit's skills and loads its rule ([docs/hosts.md](docs/hosts.md)) |
| Antigravity IDE | loads the kit per project (full acceptance test not yet run); measured 2026-09-20 through the old `.agents/plugins.json` entry (the activated folder lists the kit's skills, and a running IDE picks the declaration up when the folder is opened); the copy `activate` makes now is not yet checked on the IDE |
| Gemini CLI | `gemini extensions install https://github.com/tuyenht/Bearingkit`; acceptance pending |
| Cursor, Codex, Copilot CLI, Factory Droid | manifests are in place; listed as supported after their acceptance test |

Details, uninstall and the acceptance status per host: [docs/hosts.md](docs/hosts.md).

## What you get

- **The protocol** (`skills/bk-protocol/SKILL.md`), loaded at session start: the autonomy gate (ACT acts and reports; COUNCIL proposes and waits), a router from intent to skill, evidence rules, the council format, the definition of done, hot-path review, a security baseline.
- **Skills**, invoked by the router from plain language in English or Vietnamese: `bk-spec`, `bk-plan`, `bk-build`, `bk-test`, `bk-debug`, `bk-review`, `bk-ship`, `bk-close`, `bk-audit`, `bk-next`, `bk-design`, `bk-setup`, `bk-ops`, `bk-db`, `bk-map`, `bk-research`, `bk-perf`. Each skill is a short body with gates and the evidence it must paste, plus references read on demand.
- **Agents** for hosts that define them: an independent reviewer, a researcher, a query optimizer, a design critic.
- **Provenance**: every adapted source is named in `NOTICE` and `upstream/sources.json`.

## Development

```
node --test tests/*.test.cjs
node bin/bearingkit.cjs evals --config-dir <isolated Claude profile>
```

In PowerShell, or with `npm test`, this needs Node 21+; bash expands the glob itself.

Design: `docs/specs/2026-09-11-bearingkit-v2-design.md`. Session state for contributors: the newest file in `docs/handoff/`. Working agreement: `AGENTS.md`.

## License

MIT — see [LICENSE](LICENSE) (`Copyright (c) 2026 tuyenht`), except the web fonts in `site/fonts/`, which are under the SIL Open Font License 1.1 (licences beside them); other third-party notices in [NOTICE](NOTICE).
