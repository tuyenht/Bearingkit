'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { detect } = require('../scripts/detect-stack.cjs');

const fx = (n) => path.join(__dirname, 'fixtures', 'stacks', n);

test('node + pnpm + next + prisma', () => {
  const p = detect(fx('node-pnpm'));
  assert.equal(p.schema, 1);
  assert.equal(p.packageManager, 'pnpm');
  assert.deepEqual(p.languages, ['typescript']);
  assert.ok(p.frameworks.some((f) => f.name === 'next' && f.major === 15));
  assert.ok(p.frameworks.some((f) => f.name === 'prisma' && f.major === 7));
  assert.ok(p.guardrails.includes('pnpm test'));
  assert.ok(p.guardrails.includes('pnpm exec tsc --noEmit'));
  assert.ok(p.hotPathGlobs.includes('**/prisma/schema.prisma'));
  assert.ok(p.sourceExtensions.includes('.tsx'));
  assert.match(p.versionCard, /Next 15/);
});

// Question 9, decided 2026-09-12: biome is a guardrail command at v0.2 and a real hook at v0.4. The matrix row for
// biome had claimed detect-stack already listed it; it did not, which the audit of 2026-09-13 caught.
test('node with biome: it becomes the lint guardrail, ahead of the script that wraps it', () => {
  const p = detect(fx('node-biome'));
  assert.ok(p.commands.lint.includes('biome check'), 'lint comes from biome, got ' + p.commands.lint);
  assert.ok(p.commands.lint.includes('--error-on-warnings'), 'a guardrail must fail on warnings, got ' + p.commands.lint);
  assert.ok(p.guardrails.some((g) => g.includes('biome')), 'biome is in the guardrail list');
  assert.equal(p.guardrails.filter((g) => g.includes('lint') || g.includes('biome')).length, 1, 'not both the script and biome');
});

// Drift item (o), 2026-09-15: the guardrail list stopped at a project's own scripts, so a project that runs ESLint and
// Prettier directly, as many do, had no lint and no format gate at all. Both are called in their failing form:
// ESLint exits 0 on warnings unless told otherwise, and `prettier --write` (what a `format` script usually is) mutates
// the tree instead of checking it.
test('node without a lint script: eslint and prettier are called directly, in the form that fails', () => {
  const p = detect(fx('node-eslint-prettier'));
  assert.equal(p.packageManager, 'npm');
  assert.equal(p.commands.lint, 'npx eslint --max-warnings 0 .');
  assert.equal(p.commands.format, 'npx prettier --check .');
  assert.ok(p.guardrails.includes('npx eslint --max-warnings 0 .'));
  assert.ok(p.guardrails.includes('npx prettier --check .'));
});

test('node with a lint script keeps the script, and biome displaces prettier', () => {
  const next = detect(fx('node-pnpm'));
  assert.equal(next.commands.lint, 'pnpm lint', 'the project\'s own script wins over a direct eslint call');
  assert.ok(!next.guardrails.some((g) => g.includes('eslint')), 'eslint is not run twice');
  const biome = detect(fx('node-biome'));
  assert.equal(biome.commands.format, undefined, 'biome formats as well, so prettier is not a second gate');
  assert.ok(!biome.guardrails.some((g) => g.includes('prettier')));
});

test('laravel with pest and pint', () => {
  const p = detect(fx('laravel'));
  assert.deepEqual(p.languages, ['php']);
  assert.ok(p.frameworks.some((f) => f.name === 'laravel' && f.major === 12));
  assert.ok(p.frameworks.some((f) => f.name === 'livewire' && f.major === 4));
  assert.ok(p.guardrails.includes('vendor/bin/pest'));
  assert.ok(p.guardrails.includes('vendor/bin/pint --test'));
  assert.ok(p.hotPathGlobs.includes('routes/**'));
});

test('python with pytest and ruff', () => {
  const p = detect(fx('python'));
  assert.deepEqual(p.languages, ['python']);
  assert.ok(p.frameworks.some((f) => f.name === 'fastapi'));
  assert.ok(p.guardrails.includes('pytest'));
  assert.ok(p.guardrails.includes('ruff check .'));
});

test('kotlin gradle android', () => {
  const p = detect(fx('kotlin'));
  assert.deepEqual(p.languages, ['kotlin']);
  assert.ok(p.frameworks.some((f) => f.name === 'android'));
  assert.match(p.guardrails[0], /gradle(w|w\.bat)? test$/);
});

test('cmake', () => {
  const p = detect(fx('cmake'));
  assert.deepEqual(p.languages, ['c-cpp']);
  assert.ok(p.guardrails.includes('ctest --test-dir build'));
});

test('python with black and mypy', () => {
  const p = detect(fx('python-black-mypy'));
  assert.equal(p.commands.format, 'black --check .');
  assert.equal(p.commands.typecheck, 'mypy .');
  assert.ok(p.guardrails.includes('black --check .'));
  assert.ok(p.guardrails.includes('mypy .'));
});

test('python with pyright and nothing else', () => {
  const p = detect(fx('python-pyright'));
  assert.equal(p.commands.typecheck, 'pyright');
  assert.deepEqual(p.guardrails, ['pyright']);
  const plain = detect(fx('python'));
  assert.equal(plain.commands.typecheck, undefined, 'no type checker is invented for a project that has none');
  assert.equal(plain.commands.format, undefined);
});

// gofmt is absent on purpose: `gofmt -l` prints the files it would change and still exits 0, so as a gate it passes
// on exactly the tree it should stop. `go vet` exits non-zero when it reports something.
test('go: vet joins test, golangci-lint when configured, and gofmt is deliberately not a gate', () => {
  const p = detect(fx('go'));
  assert.deepEqual(p.languages, ['go']);
  assert.ok(p.guardrails.includes('go test ./...'));
  assert.ok(p.guardrails.includes('go vet ./...'));
  assert.ok(p.guardrails.includes('golangci-lint run'));
  assert.ok(!p.guardrails.some((g) => g.startsWith('gofmt')));
  assert.match(p.versionCard, /Go 1\.23/);
});

test('rust: cargo fmt --check joins cargo test', () => {
  const p = detect(fx('rust'));
  assert.deepEqual(p.languages, ['rust']);
  assert.ok(p.guardrails.includes('cargo test'));
  assert.ok(p.guardrails.includes('cargo fmt --check'));
});

test('kotlin with the ktlint and detekt gradle plugins', () => {
  const p = detect(fx('kotlin-server'));
  assert.deepEqual(p.languages, ['kotlin']);
  assert.match(p.commands.lint, /gradle(w|w\.bat)? ktlintCheck$/);
  assert.match(p.commands.static, /gradle(w|w\.bat)? detekt$/);
  assert.equal(p.guardrails.length, 3, 'test, ktlint, detekt: ' + p.guardrails.join(' | '));
  const android = detect(fx('kotlin'));
  assert.equal(android.commands.lint, undefined, 'no ktlint task is invented for a build that does not apply the plugin');
});

// Drift item (h), 2026-09-13: a repository holding only Terraform threw no-manifest, so in the owner's daily
// infrastructure work no skill had a profile to read. `plan` and `apply` read remote state and credentials, so they
// are never a guardrail; `validate` needs an initialised directory, which the kit never creates itself.
test('terraform: fmt, validate and tflint are the gates; plan and apply never are', () => {
  const p = detect(fx('terraform'));
  assert.deepEqual(p.languages, ['terraform']);
  assert.equal(p.packageManager, 'terraform');
  assert.ok(p.guardrails.includes('terraform fmt -check -recursive'));
  assert.ok(p.guardrails.includes('terraform validate'));
  assert.ok(p.guardrails.includes('tflint'));
  assert.ok(!Object.values(p.commands).some((c) => /\b(plan|apply|init)\b/.test(c)), 'no command that touches state or the network');
  assert.ok(p.frameworks.some((f) => f.name === 'aws' && f.major === 5), 'the provider major comes from the lock file, not the constraint');
  assert.match(p.versionCard, /Terraform 1/);
  assert.match(p.versionCard, /AWS provider 5/);
  assert.ok(p.sourceExtensions.includes('.tf'));
  assert.ok(p.hotPathGlobs.some((g) => g.includes('iam')));
  assert.ok(p.hotPathGlobs.includes('**/*.tfvars'));
  // A fresh clone fails validate with a message that says to run terraform init, and a plain init configures the
  // remote backend. The profile is what the acting agent reads, so the safe preparation is stated there.
  const note = p.notes.join(' ');
  assert.match(note, /terraform init -backend=false/, 'the profile names the init that never touches the backend');
  assert.match(note, /tflint --init/);
  assert.match(note, /COUNCIL/, 'a plain init is named as COUNCIL');
  assert.deepEqual(detect(fx('python')).notes, [], 'a stack with nothing to say has an empty list, not a missing key');
});

test('empty directory throws no-manifest', () => {
  assert.throws(() => detect(fx('empty')), /no-manifest/);
});

test('parity lists binaries missing from PATH', () => {
  const p = detect(fx('node-pnpm'), { path: '' });
  assert.ok(p.parity.missingBinaries.includes('pnpm'));
});

test('cli prints JSON and exits 2 without a manifest', () => {
  const { spawnSync } = require('node:child_process');
  const ok = spawnSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'detect-stack.cjs'), fx('python')], { encoding: 'utf8' });
  assert.equal(ok.status, 0);
  assert.equal(JSON.parse(ok.stdout).languages[0], 'python');
  const bad = spawnSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'detect-stack.cjs'), fx('empty')], { encoding: 'utf8' });
  assert.equal(bad.status, 2);
  assert.equal(JSON.parse(bad.stdout).error, 'no-manifest');
});

// 2026-10-01 (docs/specs/2026-10-01-stack-shell-design.md): a repository of scripts has no manifest, and it is where
// shell scripts most often live; it threw no-manifest before the tree was read, so no session there was ever given
// shell.md. With a topic file to list, the profile comes back minimal: every key present, nothing invented.
test('no manifest but a topic file to list: a minimal profile, not no-manifest', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const stacks = fs.mkdtempSync(path.join(os.tmpdir(), 'stacks-'));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bare-'));
  try {
    fs.mkdirSync(path.join(root, 'scripts'));
    fs.writeFileSync(path.join(root, 'scripts', 'Backup.ps1'), '# x\n');
    assert.throws(() => detect(root, { stacksDir: stacks }), /no-manifest/, 'a topic whose file is not written yet lists nothing, so nothing changes');
    fs.writeFileSync(path.join(stacks, 'shell.md'), '#\n');
    const p = detect(root, { stacksDir: stacks, path: '' });
    assert.deepEqual(p.stackFiles, [path.join(stacks, 'shell.md').split(path.sep).join('/')]);
    assert.deepEqual(p.languages, []);
    assert.deepEqual(p.frameworks, []);
    assert.equal(p.packageManager, null);
    assert.deepEqual(p.commands, {});
    assert.deepEqual(p.guardrails, [], 'no guardrail is invented for a tree with no manifest');
    assert.deepEqual(p.notes, []);
    assert.deepEqual(p.parity, { missingBinaries: [] });
    assert.deepEqual(Object.keys(p).sort(), Object.keys(detect(fx('python'))).sort(), 'the same keys as any profile');
    assert.ok(p.hotPathGlobs.length > 0, 'the default hot paths still apply');
    fs.writeFileSync(path.join(root, 'schema.sql'), '-- x\n');
    fs.writeFileSync(path.join(stacks, 'sql.md'), '#\n');
    assert.deepEqual(detect(root, { stacksDir: stacks }).stackFiles.map((f) => path.basename(f)), ['sql.md', 'shell.md']);
    const cli = require('node:child_process').spawnSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'detect-stack.cjs'), fx('empty')], { encoding: 'utf8' });
    assert.equal(cli.status, 2, 'a tree with nothing to list still exits 2');
  } finally {
    fs.rmSync(stacks, { recursive: true, force: true });
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// stackFiles (2026-09-27, after node-01's guard: node.md opened in 0 of 8 sessions): the profile names the bk-build
// stack files it maps to, by the table of stacks/index.md, as absolute paths, and only files that exist.
test('stackFiles: the stack files the profile maps to, only those that exist', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stacks-'));
  try {
    for (const f of ['node.md', 'typescript-react.md', 'kotlin.md']) fs.writeFileSync(path.join(dir, f), '#\n');
    const at = (n) => path.join(dir, n).split(path.sep).join('/');
    assert.deepEqual(detect(fx('node-eslint-prettier'), { stacksDir: dir }).stackFiles, [at('node.md')]);
    assert.deepEqual(detect(fx('node-pnpm'), { stacksDir: dir }).stackFiles, [at('typescript-react.md')], 'next means typescript-react.md');
    assert.deepEqual(detect(fx('kotlin'), { stacksDir: dir }).stackFiles, [at('kotlin.md')]);
    assert.deepEqual(detect(fx('python'), { stacksDir: dir }).stackFiles, [], 'a mapped file that does not exist is not named');
    assert.deepEqual(detect(fx('go'), { stacksDir: dir }).stackFiles, [], 'no file planned for go');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  const kit = detect(fx('node-eslint-prettier')).stackFiles;
  assert.equal(kit.length, 1);
  assert.match(kit[0], /skills\/bk-build\/references\/stacks\/node\.md$/, 'by default the kit\'s own stack files');
});

// Topic files (2026-09-28, question 38 (b); docs/specs/2026-09-28-topic-stackfiles-design.md): no manifest declares
// SQL or shell, so the profile lists sql.md and shell.md from what the tree holds, only files that exist.
test('stackFiles by topic: sql.md from a .sql file or a migrations directory, shell.md from a script', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const stacks = fs.mkdtempSync(path.join(os.tmpdir(), 'stacks-'));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'topic-'));
  const at = (n) => path.join(stacks, n).split(path.sep).join('/');
  const tree = (name, files) => {
    const d = path.join(root, name);
    for (const f of ['package.json', ...files]) {
      fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true });
      fs.writeFileSync(path.join(d, f), f === 'package.json' ? '{"name":"x"}' : '-- x\n');
    }
    return d;
  };
  const files = (d, opts = {}) => detect(d, { stacksDir: stacks, ...opts }).stackFiles;
  try {
    for (const f of ['node.md', 'sql.md']) fs.writeFileSync(path.join(stacks, f), '#\n');
    assert.deepEqual(files(tree('plain', ['src/a.js'])), [at('node.md')], 'nothing more without a signal');
    assert.deepEqual(files(tree('sqlfile', ['db/schema.sql'])), [at('node.md'), at('sql.md')], 'a .sql file');
    assert.deepEqual(files(tree('upper', ['db/SCHEMA.SQL'])), [at('node.md'), at('sql.md')], 'the extension in any case');
    for (const m of ['migrations/0001.js', 'database/migrations/2026_01_01_x.php', 'prisma/migrations/x/readme.md', 'db/migrate/001_x.rb', 'alembic/env.py', 'Data/Migrations/Init.cs']) {
      assert.deepEqual(files(tree(`mig-${m.split('/')[0]}-${m.length}`, [m])), [at('node.md'), at('sql.md')], `a migrations directory: ${m}`);
    }
    assert.deepEqual(files(tree('migrate-alone', ['tools/migrate/run.js'])), [at('node.md')], 'migrate counts only under db/');
    for (const skip of ['node_modules/pg/x.sql', 'vendor/laravel/framework/migrations/a.php', 'dist/x.sql', 'build/x.sql', '.venv/x.sql', '.cache/migrations/a.js', '.git/x.sql']) {
      assert.deepEqual(files(tree(`skip-${skip.split('/')[0].replace('.', 'dot')}`, [skip])), [at('node.md')], `skipped: ${skip}`);
    }
    const sh = tree('shell', ['scripts/deploy.sh', 'tools/setup.ps1']);
    assert.deepEqual(files(sh), [at('node.md')], 'shell.md is not listed while it does not exist');
    fs.writeFileSync(path.join(stacks, 'shell.md'), '#\n');
    assert.deepEqual(files(sh), [at('node.md'), at('shell.md')], 'listed once the file exists');
    assert.deepEqual(files(tree('bash', ['x.bash'])), [at('node.md'), at('shell.md')], '.bash');
    assert.deepEqual(files(tree('both', ['a.sql', 'b.sh'])), [at('node.md'), at('sql.md'), at('shell.md')], 'language, then sql, then shell');
    // The bound: depth 4 below the root, and a count of directory entries read.
    assert.deepEqual(files(tree('deep4', ['a/b/c/d/x.sql'])), [at('node.md'), at('sql.md')], 'a file in a depth-4 directory is read');
    assert.deepEqual(files(tree('deep5', ['a/b/c/d/e/x.sql'])), [at('node.md')], 'depth 5 is not');
    assert.deepEqual(files(tree('mig4', ['packages/api/prisma/migrations/x/m.txt'])), [at('node.md'), at('sql.md')], 'a migrations directory at depth 4');
    const many = tree('many', [...Array.from({ length: 30 }, (_, i) => `a${String(i).padStart(2, '0')}.txt`), 'z.sql']);
    assert.deepEqual(files(many), [at('node.md'), at('sql.md')], 'found under the default bound');
    assert.deepEqual(files(many, { scan: { entries: 20 } }), [at('node.md')], 'the scan stops at its entry bound');
    assert.deepEqual(files(tree('deep2', ['a/b/x.sql']), { scan: { depth: 1 } }), [at('node.md')], 'and at its depth bound');
    assert.deepEqual(Object.keys(detect(sh, { stacksDir: stacks })), Object.keys(detect(fx('node-pnpm'))), 'no new key in the profile');
  } finally {
    fs.rmSync(stacks, { recursive: true, force: true });
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('stackFiles by topic: no fixture of tests/fixtures/stacks gains a topic file', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const stacks = fs.mkdtempSync(path.join(os.tmpdir(), 'stacks-'));
  try {
    for (const f of ['sql.md', 'shell.md']) fs.writeFileSync(path.join(stacks, f), '#\n');
    for (const n of fs.readdirSync(path.join(__dirname, 'fixtures', 'stacks')).filter((n) => n !== 'empty')) {
      assert.deepEqual(detect(fx(n), { stacksDir: stacks }).stackFiles, [], n);
    }
  } finally { fs.rmSync(stacks, { recursive: true, force: true }); }
});

// Audit 2026-12-24. Projects written on the spot, for manifests no fixture held.
const fs = require('node:fs');
const { tmpdir } = require('./fixtures/tmpdir.cjs');
function project(files) {
  const dir = tmpdir('bk-stack-');
  for (const [f, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), text);
  return dir;
}
const majorIn = (files, name) => (detect(project(files)).frameworks.find((f) => f.name === name) || {}).major;
const pkg = (dependencies) => JSON.stringify({ name: 'x', dependencies });
const pnpmLock = (...keys) => `lockfileVersion: '9.0'\n\npackages:\n\n${keys.map((k) => `  ${k}:\n    resolution: {integrity: x}\n`).join('\n')}`;

test('a version is read from the package itself, never from one whose name ends the same way', () => {
  assert.equal(majorIn({ 'package.json': pkg({ react: '^19.0.0' }), 'pnpm-lock.yaml': pnpmLock("'@vitejs/plugin-react@4.3.4'", 'react@19.0.0') }, 'react'), 19);
  assert.equal(majorIn({ 'package.json': pkg({ express: '^4.0.0' }), 'pnpm-lock.yaml': pnpmLock("'@types/express@5.0.0'", 'express@4.21.0') }, 'express'), 4);
  assert.equal(majorIn({ 'package.json': pkg({ '@prisma/client': '>=5' }), 'pnpm-lock.yaml': pnpmLock("'@prisma/client@7.1.0'") }, 'prisma'), 7, 'a scoped name, quoted');
  assert.equal(majorIn({ 'package.json': pkg({ react: '>=17' }), 'pnpm-lock.yaml': pnpmLock('/react@18.2.0') }, 'react'), 18, 'the leading slash of lockfile 6');
  assert.equal(majorIn({ 'package.json': pkg({ react: '>=16' }), 'pnpm-lock.yaml': "lockfileVersion: 5.4\n\npackages:\n\n  /@types/react/17.0.2:\n    dev: true\n\n  /react/18.2.0:\n    dev: false\n" }, 'react'), 18, 'the slashes of lockfile 5');
  assert.equal(majorIn({ 'requirements.txt': 'Flask-SQLAlchemy==3.1.1\nSQLAlchemy==2.0.30\n' }, 'sqlalchemy'), 2);
  assert.equal(majorIn({ 'requirements.txt': 'pytest-django==4.9\nDjango==5.1\n' }, 'django'), 5);
  assert.equal(majorIn({ 'pyproject.toml': '[project]\ndependencies = ["django-ninja>=1.3", "django>=5.1"]\n' }, 'django'), 5);
});

test('with two versions in the lockfile, the one the project declares wins', () => {
  assert.equal(majorIn({ 'package.json': pkg({ react: '^19.0.0' }), 'pnpm-lock.yaml': pnpmLock('react@17.0.2', 'react@19.0.0') }, 'react'), 19);
  assert.equal(majorIn({ 'package.json': pkg({ express: '^5.0.0' }), 'yarn.lock': 'express@^4.17.0:\n  version "4.21.0"\n\nexpress@^5.0.0:\n  version "5.1.0"\n' }, 'express'), 5);
});

test('a manifest with a byte order mark, in UTF-16 or with Windows line endings reads like any other', () => {
  assert.equal(majorIn({ 'package.json': `\ufeff${pkg({ express: '^4.0.0' })}` }, 'express'), 4);
  // `pip freeze > requirements.txt` in Windows PowerShell 5.1 writes UTF-16 with a byte order mark; pip reads it.
  assert.equal(majorIn({ 'requirements.txt': Buffer.from('\ufeffDjango==5.1.2\r\n', 'utf16le') }, 'django'), 5);
  assert.equal(majorIn({ 'package.json': pkg({ next: '>=14' }), 'yarn.lock': 'next@>=14:\r\n  version "15.1.0"\r\n' }, 'next'), 15);
});

test('gradle: a Java build in the Kotlin DSL is Java, and a Kotlin one keeps its language and version', () => {
  const kts = (text) => detect(project({ 'build.gradle.kts': text }));
  for (const plugins of ['plugins {\n    java\n    application\n}\n', 'plugins { java }\n', 'plugins {\n    `java-library`\n}\n', 'plugins {\n    java // the plugin\n}\n', 'plugins {\n    java /* the plugin */\n} /* Kotlin DSL */\n', '// Kotlin DSL\napply(plugin = "java")\n', 'subprojects { apply(plugin = "java-library") }\n', 'plugins {\n    id("java")\n    id("org.springframework.boot") version "3.4.0"\n}\n']) {
    const p = kts(plugins);
    assert.deepEqual(p.languages, ['java'], plugins);
    assert.deepEqual(p.stackFiles, [], 'java borrows no stack file');
  }
  // What `gradle init` writes for a Java application: no java plugin by name, only its toolchain block.
  assert.deepEqual(kts('plugins {\n    application\n}\n\njava {\n    toolchain {\n        languageVersion = JavaLanguageVersion.of(21)\n    }\n}\n').languages, ['java']);
  assert.deepEqual(kts('plugins {\n    id("com.android.application") version "9.0.0"\n}\njava {\n}\n').languages, ['kotlin'], 'Android brings Kotlin without naming it');
  assert.deepEqual(kts('// Shared with the modules written in java\nplugins {\n    alias(libs.plugins.jvm)\n}\n').languages, ['kotlin'], 'a comment decides nothing');
  const convention = project({ 'build.gradle.kts': 'plugins {\n    alias(libs.plugins.jvm)\n}\njava {\n}\n' });
  fs.mkdirSync(path.join(convention, 'src', 'main', 'kotlin'), { recursive: true });
  assert.deepEqual(detect(convention).languages, ['kotlin'], 'Kotlin sources on disk settle it');
  assert.deepEqual(kts('plugins {\n    java\n    alias(libs.plugins.kotlin.jvm)\n}\n').languages, ['kotlin']);
  assert.deepEqual(kts('plugins {\n    alias(libs.plugins.android.application)\n}\n').languages, ['kotlin'], 'no sign of Java: as before');
  assert.match(kts('plugins {\n    id("org.jetbrains.kotlin.jvm") version "2.0.0"\n}\n').versionCard, /Kotlin 2/);
  assert.match(detect(project({ 'build.gradle': "plugins {\n    id 'org.jetbrains.kotlin.jvm' version '1.9.24'\n}\n" })).versionCard, /Kotlin 1/);
  assert.doesNotMatch(detect(project({ 'build.gradle': "plugins {\n  id 'com.avast.gradle.docker-compose' version '0.17'\n}\n" })).versionCard, /Compose/);
});

test('gradle: the wrapper command runs in the shell of the platform', () => {
  const { spawnSync } = require('node:child_process');
  const dir = project({ 'build.gradle': "plugins { id 'java' }\n", gradlew: '#!/bin/sh\necho ran "$1"\n', 'gradlew.bat': '@echo ran %1\r\n' });
  fs.chmodSync(path.join(dir, 'gradlew'), 0o755);
  const { test: command } = detect(dir).commands;
  const [shell, ...args] = process.platform === 'win32' ? ['powershell', '-NoProfile', '-Command'] : ['sh', '-c'];
  const r = spawnSync(shell, [...args, command], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.stdout.trim(), 'ran test', `${command}: ${r.stderr}`);
});

test('parity names the missing binary of every guardrail, not only of the first stack', () => {
  const dir = project({
    'composer.json': JSON.stringify({ require: { 'laravel/framework': '^12' }, 'require-dev': { 'laravel/pint': '^1', 'pestphp/pest': '^3' } }),
    'package.json': JSON.stringify({ scripts: { test: 'vitest', lint: 'eslint .' } }), 'pnpm-lock.yaml': '',
  });
  const p = detect(dir, { path: '' });
  assert.ok(p.guardrails.includes('pnpm test'));
  assert.deepEqual(p.parity.missingBinaries, ['pnpm']);
});

test('gradle: Kotlin sources of another source set or of a module keep the project Kotlin', () => {
  const root = { 'build.gradle.kts': 'plugins {\n    java\n}\n', 'settings.gradle.kts': 'include(":app", ":libs:core")\n' };
  const holding = (folder) => { const dir = project(root); fs.mkdirSync(path.join(dir, folder), { recursive: true }); return detect(dir).languages; };
  for (const folder of ['src/commonMain/kotlin', 'app/src/main/kotlin', 'libs/core/src/jvmMain/kotlin']) assert.deepEqual(holding(folder), ['kotlin'], folder);
  for (const folder of ['src/main/java', 'app/src/main/java', 'libs/core/src/main/java', 'buildSrc/src/main/kotlin', 'build-logic/src/main/kotlin']) assert.deepEqual(holding(folder), ['java'], folder);
  const module = (text) => { const dir = project(root); fs.mkdirSync(path.join(dir, 'app')); fs.writeFileSync(path.join(dir, 'app', 'build.gradle.kts'), text); return detect(dir).languages; };
  assert.deepEqual(module('plugins {\n    kotlin("jvm")\n}\n'), ['kotlin']);
  assert.deepEqual(module('// no kotlin here\nplugins {\n    java\n}\n'), ['java']);
});

test('gradle: Kotlin files count in any source set, however their module is included, and nowhere else', () => {
  const holding = (file) => {
    const dir = project({ 'build.gradle.kts': 'plugins {\n    java\n}\n', 'settings.gradle.kts': 'listOf("core", "web").forEach { include(":libs:$it") }\n' });
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), '');
    return detect(dir).languages;
  };
  for (const f of ['src/main/java/com/x/App.kt', 'libs/core/src/main/kotlin/A.kt', 'libs/web/src/main/java/com/x/B.kt']) assert.deepEqual(holding(f), ['kotlin'], f);
  for (const f of ['src/main/java/com/x/App.java', 'libs/core/build/generated/A.kt', 'buildSrc/src/main/kotlin/C.kt', '.idea/x/D.kt',
    'src/main/resources/templates/E.kt', 'docs/F.kt', 'docs/java/F.kt', 'out/G.kt', 'app/bin/H.kt', 'vendor/x/I.kt', 'build-logic-shared/J.kt', 'K.kt']) assert.deepEqual(holding(f), ['java'], f);
  // The folders above the project say nothing about it.
  const inside = path.join(project({}), 'src', 'app');
  fs.mkdirSync(path.join(inside, 'kotlin'), { recursive: true });
  fs.writeFileSync(path.join(inside, 'build.gradle.kts'), 'plugins {\n    java\n}\n');
  assert.deepEqual(detect(inside).languages, ['java']);
});
