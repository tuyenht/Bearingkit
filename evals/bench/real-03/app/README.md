# fieldbook

Our playbooks for everyday work, kept as Markdown and copied into the editor.

- `books/`: one folder per playbook; `books/house` holds the house rules, which the copy turns into an always-on guide.
- `evals/`: prompts with the playbook each should open, and a recorded session of each.
- `scripts/`: the tools. `scripts/lib/` is what they share.

## Tools

```sh
node scripts/copy.cjs install [--dest <dir>] [--dry-run]
node scripts/copy.cjs uninstall [--dest <dir>] [--dry-run]
node scripts/doctor.cjs [--dest <dir>]
node scripts/evals.cjs [--prompts <file>] [--sessions <dir>] [--intent <name>]
```

`copy` writes the editor's copy, by default under `.local/`, which git ignores, and never outside this checkout. `doctor` looks at a copy and prints what is wrong with it and the command that mends it. `evals` reads the recorded sessions.

Exit codes: 0 when all is well, 1 when a check or an eval failed or the work could not be done, 2 when the command line was wrong.

## Development

`node --test` (or `npm test`).
