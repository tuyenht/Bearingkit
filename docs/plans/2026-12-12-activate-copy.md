# Plan: `activate` copies the kit into the project (Antigravity 2.39)

Owner's approval, 2026-12-12: "Duyệt sửa activate theo khuyến nghị" (the recommendation of decisions entry 156 and the handoff's item 1b). Recorded as decisions entry 157.

## Why

Antigravity 2.39 refuses a `.agents/plugins.json` entry outside the workspace (`escapes workspace root`), so the store a project declared is no longer loaded (entry 155). A real copy at `<project>/.agents/plugins/bearingkit` loads the 18 skills (measured, entry 155). 2.39's embedded `plugins.md` names `.agents/plugins/<name>` as a discovery root and says discovered plugins are on by default; a copy with no entry is documented but not yet measured on the app.

## Changes

1. `scripts/activation.cjs`, Antigravity half:
   - `activate` composes the copy with `antigravity.install({ root, dest: <project>/.agents/plugins/bearingkit })`, so the rule names the copy as the kit root. It writes no `plugins.json` entry, and removes an old one that names the store.
   - It refuses a directory at that path that the kit did not make (no marker, a link, or a path that resolves outside the project).
   - `deactivate` removes only a copy carrying the marker; it reports anything else and leaves it.
   - Both keep a list at `~/.bearingkit/state/activation/projects.json`. That is a subdirectory, because `record-guardrail` prunes top-level `*.json` files older than seven days.
   - A file there that does not parse is refused.
   - `.git/info/exclude` gets `/.agents/plugins/bearingkit`. `deactivate` also removes the old `/.agents/plugins.json` line.
2. `update` refreshes the copy in every listed project:
   - A folder that is gone is taken off the list.
   - A copy that is missing or foreign is reported, never recreated.
   - One failure does not stop the others.
3. `status` reports the copy (on, current, foreign) and a leftover old entry. `uninstall` names the listed projects.
4. `scripts/antigravity-evals.cjs` `stage()` activates without registering. The stage commit now carries the copy, which changes the contract of `stage().activated`, the `--stage-only` message and their tests.

## Acceptance

- Tests in `tests/activation.test.cjs`:
  - copy made, current, refreshed when stale, removed;
  - old entry and old exclude line removed;
  - foreign directory and junction refused, and never deleted through;
  - registry written, read, refused when corrupt, untouched by `status` and `--dry-run`;
  - `update` across a refreshed, a gone, a missing and a foreign project;
  - `git status --porcelain` empty after `activate` in a repository.
- The stage test: the copy is committed and survives the driver reset, and no registry is written.
- The full suite passes under the machine lock, and CI is green.
- The produced copy equals the measured `ag239-kit-copy` tree apart from `hooks/` and the kit-root line.
- An independent Opus review of the deletion path.
- Live check on the app: a copy with no `plugins.json` entry lists the 18 skills. Until it runs: not verified. Ran 2026-12-13 on 2.40.0 (entry 158): 17 listed, every skill but `bk-protocol`, which is hidden from the model by design; passed.

## Out of scope

- README and site text: public; the owner's separate item.
- `arm` and `defaultPluginDir` still aim at the store, which 2.39 does not load. This was already broken before this change; it stays an open item.
- Activating the owner's other projects: one `bearingkit activate` each, by the owner.
