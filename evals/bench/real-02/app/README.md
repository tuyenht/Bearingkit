# stylepack

The team's code style rules, for the two editors we use. One copy of them, the store, lies inside this checkout, and each project decides for itself whether it wants them.

Projects are cloned under `clones/`, which git ignores. The commands only act inside this checkout.

## Install once, switch on per project

```sh
node bin/stylepack.cjs install
node bin/stylepack.cjs activate clones/shop
node bin/stylepack.cjs activate --host zed clones/billing
```

From inside a project, `node ../../bin/stylepack.cjs activate` acts on that project.

Besides these there are `update` (bring the store up to date), `deactivate`, `status` and `uninstall`. Say `--host vscode` or `--host zed` to mean one editor; without it both are meant. `activate`, `deactivate` and `status` want a project, as a bare word or behind `--project`; without one they take the folder you are in. What was done is printed, a line for each step: `+` for written, `-` for removed, `=` for nothing to do.

## What it writes

One entry in `.vscode/stylepacks.json` and one in `.zed/settings.local.json`, both inside the project. If the project is a git clone, two lines in its `.git/info/exclude` keep these files out of commits. `deactivate` undoes all of it.

Zed fetches its half of the pack itself; `install` prints the steps and never runs them.

## Development

`node --test` (or `npm test`). The tests keep their projects in `.tmp/` and remove them.
