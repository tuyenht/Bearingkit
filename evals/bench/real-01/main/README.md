# repo-scripts

Small scripts the team runs inside its own repositories. Node built-ins and git only, nothing to install.

- `scripts/` holds one file per command, run with `node scripts/<name>.cjs`.
- `tests/` holds their tests, run with `npm test`. Each test works in a temporary directory of its own, made by `tests/fixtures/tmpdir.cjs` and removed at the end.
- `docs/` holds a page for each command that keeps a file other people or tools also read.
