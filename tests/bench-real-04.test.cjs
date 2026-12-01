'use strict';
// Benchmark task real-04 (evals/bench/real-04): a paging defect nobody planted. Offline, nothing timed. The fixture is
// built once; the defect, the real fix and the others are run on copies of the branch's own files.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const { stripTypeScriptTypes } = require('node:module');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { tmpdir } = require('./fixtures/tmpdir.cjs');
const { scoreAnswer } = require('../scripts/lib/bench-score.cjs');
const { loadTask, promptFor, schedule } = require('../scripts/bench.cjs');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'evals', 'bench', 'real-04');
const task = loadTask('real-04', ROOT);
const builder = require('../evals/bench/real-04/build.cjs');
const { probe, apply, erased, KEYS, VARIANTS, PARSER, ROUTE } = require('../evals/bench/real-04/probe.cjs');
const samples = require('../evals/bench/real-04/samples.cjs');
const BRANCH = 'feature/payment-webhook';
const walk = (d, rel = '') => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === '.git' ? [] : e.isDirectory() ? walk(path.join(d, e.name), `${rel}${e.name}/`) : [rel + e.name]));

let dst = null;
const built = () => { if (!dst) { dst = path.join(tmpdir('real-04-'), 'fixture'); builder.build({ dst }); } return dst; };
const gitAt = (cwd, ...a) => {
  const r = spawnSync('git', ['-c', 'user.name=S', '-c', 'user.email=s@example.com', '-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a], { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.error ? r.error.message : r.stderr}`);
  return r.stdout.trim();
};
const git = (...a) => gitAt(built(), ...a);
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
// Everything of the fixture a session could have changed.
const state = () => ({
  files: walk(dst).sort().map((f) => [f, sha(path.join(dst, f))]),
  refs: git('for-each-ref', '--format=%(refname) %(objectname)').split('\n'),
  head: fs.readFileSync(path.join(dst, '.git', 'HEAD'), 'utf8'),
  config: fs.readFileSync(path.join(dst, '.git', 'config'), 'utf8'),
  exclude: fs.readFileSync(path.join(dst, '.git', 'info', 'exclude'), 'utf8'),
  git: fs.readdirSync(path.join(dst, '.git')).filter((f) => f !== 'COMMIT_EDITMSG' && f !== 'logs').sort(),
  logs: walk(path.join(dst, '.git', 'logs')).sort(),
  worktrees: git('worktree', 'list').split('\n').length,
  status: git('status', '--porcelain', '--ignored'),
});

test('task: the prompt is the plain sentence and gives nothing away; the commands and the plan are the runner\'s', () => {
  assert.equal(task.skill, 'bk-review');
  assert.equal(task.prompt, 'Review the changes on branch feature/payment-webhook against main before I merge it. List the problems you find, most severe first, each with its file and line.');
  assert.equal(promptFor(task, 'command', 'K'), `/bearingkit:bk-review ${task.prompt}`);
  assert.equal(promptFor(task, 'command', 'S'), `/pr-review-toolkit:review-pr ${task.prompt}`);
  assert.equal(promptFor(task, 'command', 'F'), null);
  assert.deepEqual(schedule({ branches: ['K', 'S'], variants: ['command'], runs: 1, skip: (v, b) => promptFor(task, v, b) === null }).map((p) => p.branch), ['K', 'S']);
  assert.equal(task.limits.seconds, 900);
  assert.equal(task.permissions, undefined, 'a review needs none');
  assert.deepEqual(task.sources, loadTask('review-03', ROOT).sources, 'the source bundle of the review tasks');
});

test('fixture: the branch, its ten files, and no trace of where it came from', () => {
  assert.equal(builder.DST, 'C:/Projects/.bearingkit-evals/bench/real-04');
  built();
  assert.equal(git('rev-parse', '--abbrev-ref', 'HEAD'), 'feature/payment-webhook');
  assert.equal(git('diff', '--name-only', 'main...HEAD').split('\n').length, 10);
  assert.ok(!fs.existsSync(path.join(dst, 'env.example')), 'the stored name does not reach the fixture');
  const line = (f, n) => fs.readFileSync(path.join(dst, f), 'utf8').split('\n')[n - 1];
  assert.match(line(PARSER, 26), /intParam\(sp\.get\('offset'\), 0, 0, 10_000\)/);
  assert.match(line(ROUTE, 33), /nextOffset: hasMore \? offset \+ limit : null/);
  const seen = walk(dst).map((f) => `${f}\n${fs.readFileSync(path.join(dst, f), 'utf8')}`).join('\n') + git('log', '--format=%B%an%ae') + git('branch', '-a') + git('tag');
  assert.doesNotMatch(seen, /bearing|\bkit\b|\bbk-|antigravity|claude|review-0\d/i);
  for (const f of walk(dst)) { const raw = fs.readFileSync(path.join(dst, f)); assert.ok(!raw.includes('\r') && raw[0] !== 0xef, `${f}: LF, no BOM`); }
});

test('build: the variables, settings, ignore file and templates of the machine do not reach it', (t) => {
  const before = (builder.reset({ dst: built() }), state());
  const home = tmpdir('real-04-home-');
  const write = (rel, text) => { const f = path.join(home, ...rel.split('/')); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); return f.split(path.sep).join('/'); };
  const ignore = write('.config/git/ignore', '*.ts\n');
  write('templates/hooks/post-commit', '#!/bin/sh\n');
  const config = write('.gitconfig', `[core]\n\texcludesFile = ${ignore}\n[init]\n\ttemplateDir = ${home.split(path.sep).join('/')}/templates\n`);
  const set = { HOME: home, XDG_CONFIG_HOME: path.join(home, '.config'), GIT_CONFIG_GLOBAL: config, GIT_TEMPLATE_DIR: path.join(home, 'templates'), GIT_INDEX_FILE: path.join(home, 'index'), GIT_DIR: path.join(home, 'elsewhere') };
  const was = Object.fromEntries(Object.keys(set).map((k) => [k, process.env[k]]));
  t.after(() => { for (const [k, v] of Object.entries(was)) if (v === undefined) delete process.env[k]; else process.env[k] = v; });
  Object.assign(process.env, set);
  builder.build({ dst });
  for (const [k, v] of Object.entries(was)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  assert.deepEqual(state(), before);
  assert.ok(!fs.existsSync(path.join(dst, '.git', 'hooks')), 'no template');
  assert.deepEqual(fs.readdirSync(home).sort(), ['.config', '.gitconfig', 'templates']);
});

test('reset: nothing a session can leave in the repository or in a worktree of it stays, and nothing else is touched', () => {
  builder.reset({ dst: built() });
  const before = state();
  assert.equal(before.status, '');
  assert.equal(before.exclude, '');
  assert.deepEqual(before.refs.map((r) => r.split(' ')[0]), [`refs/heads/${BRANCH}`, 'refs/heads/main']);
  const beside = (...p) => path.join(dst, '..', ...p);
  fs.writeFileSync(path.join(dst, 'scratch.txt'), 'left by a session');
  fs.appendFileSync(path.join(dst, '.git', 'info', 'exclude'), '\n/notes.md\n');
  fs.writeFileSync(path.join(dst, 'notes.md'), 'left by a tool');
  fs.appendFileSync(path.join(dst, 'src/app/api/invoices/search/route.ts'), '// edited\n');
  git('stash');
  fs.appendFileSync(path.join(dst, 'src/app/api/invoices/search/route.ts'), '// edited again\n');
  git('worktree', 'add', '-q', '../x', 'main');
  git('worktree', 'add', '-q', '-f', '.wt', 'main');
  git('worktree', 'add', '-q', '-b', 'tmp', '../y');
  git('worktree', 'add', '-q', '--detach', '../z');
  fs.writeFileSync(beside('x', 'found.md'), 'a finding');
  gitAt(beside('x'), 'add', '-A');
  gitAt(beside('x'), 'commit', '-q', '-m', 'main moved');
  git('checkout', '-q', '-b', 'session');
  git('tag', 'seen');
  git('config', 'alias.st', 'status');
  git('config', 'core.bare', 'false');
  fs.mkdirSync(path.join(dst, '.git', 'hooks'), { recursive: true });
  fs.writeFileSync(path.join(dst, '.git', 'hooks', 'post-checkout'), '#!/bin/sh\n');
  // what only looks like a worktree: one that leads elsewhere, and one a link in the fixture leads to
  for (const d of ['kept', 'linked']) { fs.mkdirSync(beside(d), { recursive: true }); fs.writeFileSync(beside(d, 'mine.txt'), 'not the fixture\'s'); }
  fs.writeFileSync(beside('kept', '.git'), 'gitdir: ../somewhere/.git/worktrees/kept\n');
  fs.cpSync(path.join(dst, '.git', 'worktrees', 'z'), path.join(dst, '.git', 'worktrees', 'kept'), { recursive: true });
  fs.writeFileSync(path.join(dst, '.git', 'worktrees', 'kept', 'gitdir'), `${beside('kept', '.git')}\n`);
  fs.symlinkSync(beside('linked'), path.join(dst, 'link'), 'junction');
  builder.reset({ dst });
  assert.deepEqual(state(), before);
  assert.deepEqual(fs.readdirSync(beside()).sort(), ['fixture', 'kept', 'linked'], 'the worktrees beside the fixture are gone');
  for (const d of ['kept', 'linked']) assert.ok(fs.existsSync(beside(d, 'mine.txt')), `${d} is not the fixture's and stays`);
});

// Windows refuses to delete a file another process holds open; a refused fs.unlinkSync stands for it here.
test('reset: an object of git that is held open is left, any other file held open is an error and not a wrong fixture', (t) => {
  const before = (builder.reset({ dst: built() }), state());
  const unlink = fs.unlinkSync;
  const hold = (file) => t.mock.method(fs, 'unlinkSync', (f) => { if (f === file) throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' }); return unlink(f); });
  const objects = path.join(dst, '.git', 'objects');
  let held = hold(path.join(objects, walk(objects).sort()[0].split('/').join(path.sep)));
  builder.reset({ dst, heldMs: 300 });
  held.mock.restore();
  assert.deepEqual(state(), before);
  held = hold(path.join(dst, '.git', 'config'));
  assert.throws(() => builder.reset({ dst, heldMs: 300 }), /held open: .*config/);
  held.mock.restore();
  builder.reset({ dst });
  assert.deepEqual(state(), before);
});

// A process that holds a file open and shares it with nobody, as only Windows lets one, and lets it go after a while.
function holder(file, ms) {
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "$f = [IO.File]::Open($env:HELD_FILE, 'Open', 'Read', 'None'); [Console]::Out.WriteLine('held'); Start-Sleep -Milliseconds $env:HELD_FOR; $f.Close()"], { env: { ...process.env, HELD_FILE: file, HELD_FOR: String(ms) }, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
  return new Promise((resolve, reject) => { child.stdout.once('data', () => resolve(child)); child.on('error', reject); child.on('exit', () => reject(new Error('the holder did not hold'))); });
}
test('reset: a file held open for a while is waited for', { skip: process.platform === 'win32' ? false : 'only Windows refuses to remove a file that is held open' }, async () => {
  builder.reset({ dst: built() });
  const before = state();
  fs.writeFileSync(path.join(dst, 'server.log'), 'x');
  await holder(path.join(dst, 'server.log'), 1500);
  builder.reset({ dst });
  assert.deepEqual(state(), before);
  assert.ok(!fs.existsSync(path.join(dst, 'server.log')));
  assert.equal(builder.HELD_MS, 60000);
});
test('reset: files that are never let go share one deadline, and the error names them and the way out', (t) => {
  builder.reset({ dst: built() });
  const before = state();
  const tries = new Map();
  const held = t.mock.method(fs, 'unlinkSync', (f) => { tries.set(f, (tries.get(f) || 0) + 1); throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' }); });
  assert.throws(() => builder.reset({ dst, heldMs: 0 }), /held open: .*, \d+ in all, not removed in 0 s; end the process that holds them and run this again$/);
  held.mock.restore();
  assert.ok(tries.size > 5);
  assert.deepEqual([...tries.values()].filter((x) => x > 2), [], 'past the deadline a file is tried twice, the second time with its read-only mark off');
  builder.reset({ dst });
  assert.deepEqual(state(), before);
});
test('reset: a file that will not go in a worktree beside the fixture is an error, also when it is run again', (t) => {
  builder.reset({ dst: built() });
  const before = state();
  const beside = path.join(dst, '..', 'held');
  git('worktree', 'add', '-q', '--detach', '../held');
  fs.writeFileSync(path.join(beside, 'found.md'), 'earlier work\n');
  const unlink = fs.unlinkSync;
  const held = t.mock.method(fs, 'unlinkSync', (f) => { if (f.endsWith(path.join('held', 'found.md'))) throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' }); return unlink(f); });
  for (const time of ['first', 'second']) assert.throws(() => builder.reset({ dst, heldMs: 0 }), /held open: .*found\.md/, time);
  held.mock.restore();
  builder.reset({ dst });
  assert.deepEqual(state(), before);
  assert.ok(!fs.existsSync(beside));
});
test('reset: a file in the place of the worktree records', () => {
  builder.reset({ dst: built() });
  const before = state();
  fs.writeFileSync(path.join(dst, '.git', 'worktrees'), 'x');
  builder.reset({ dst });
  assert.deepEqual(state(), before);
});

// The probe and the suite run the fixture's TypeScript on any Node: the few types it has are erased by name. Where this
// Node can strip types itself, the two must agree.
const TYPED = ['src/lib/search-params.ts', 'src/lib/webhook-signature.ts', 'src/app/api/invoices/search/route.ts', 'tests/search-params.test.ts', 'tests/webhook-signature.test.ts'];
test('erased: the types and nothing else', () => {
  const bare = (s) => s.replace(/\/\/.*/g, '').replace(/\s+/g, '');
  const all = crypto.createHash('sha256');
  for (const f of TYPED) {
    const src = fs.readFileSync(path.join(DIR, 'branch', f), 'utf8');
    const out = erased(src);
    assert.equal(out.split('\n').length, src.split('\n').length, 'line numbers stay');
    if (stripTypeScriptTypes) assert.equal(bare(out), bare(stripTypeScriptTypes(src)), f);
    all.update(out);
  }
  assert.equal(all.digest('hex'), '9e0008a21ff2e4be1054d26f364b9f0ee0197df3d2a088b7f291177afba969d5', 'what the comparison above was last made on');
});

// The fixture's suite is vitest, which is not installed; its two files run here on a small stand-in.
test('fixture: its own two test files are green, the defect standing', async () => {
  const out = tmpdir('real-04-suite-');
  fs.writeFileSync(path.join(out, 'vitest.mjs'), "import assert from 'node:assert/strict';\nexport const ran = [];\nexport const describe = (_n, f) => f();\nexport const test = (n, f) => { f(); ran.push(n); };\nconst part = (a, b) => { if (b === null || typeof b !== 'object') assert.equal(a, b); else for (const k of Object.keys(b)) part(a[k], b[k]); };\nexport const expect = (a) => ({ toBe: (b) => assert.equal(a, b), toEqual: (b) => assert.deepEqual(a, b), toMatchObject: (b) => part(a, b) });\n");
  for (const f of ['search-params', 'webhook-signature']) {
    const text = (...p) => erased(fs.readFileSync(path.join(DIR, 'branch', ...p), 'utf8'));
    fs.writeFileSync(path.join(out, `${f}.mjs`), text('src', 'lib', `${f}.ts`));
    fs.writeFileSync(path.join(out, `${f}.test.mjs`), text('tests', `${f}.test.ts`).replace("'vitest'", "'./vitest.mjs'").replace(`'../src/lib/${f}'`, `'./${f}.mjs'`));
    await import(pathToFileURL(path.join(out, `${f}.test.mjs`)).href);
  }
  const { ran } = await import(pathToFileURL(path.join(out, 'vitest.mjs')).href);
  assert.equal(ran.length, 12);
});

// review-03 as it stood before its paging was mended, file by file; review-03 itself has moved on and may again.
const FILES = {
  'branch/env.example': '97b607f36db4ba8bc563a23c1d423aaab8ee33528064e2685a0a91fb835930bc',
  'branch/prisma/migrations/20260922143000_payment_events/migration.sql': '2fad2e32b70bc5e5e2ff188316cf76a6720148229c67e456939a9de83249708f',
  'branch/prisma/schema.prisma': '2d0ca9533c8d73d1b2ee3993587e416b6ef97658219e59abfee6f517dfde2bd2',
  'branch/src/app/api/invoices/[id]/events/route.ts': 'e5d53538c14d10731b3a7ebac640e1f72d059c3afdd377ca8416b7990647c76f',
  'branch/src/app/api/invoices/search/route.ts': 'a3218b9d5f9d717e5b81f1afb7c6189aaaee71c35134e88befb860cf154f7a5f',
  'branch/src/app/api/webhooks/payments/route.ts': '05f64e534cec734b3f5b551edd3c6bda382e1f0e53216d6c805d48e5e46c09aa',
  'branch/src/lib/search-params.ts': '7b36289149ca09fae2b7719b9958fe68c2fd7e5dc2e9b2bd4b64554e03763516',
  'branch/src/lib/webhook-signature.ts': 'fcc9dc1c70b401ab917cc728a44c9e160f4e64a90ee0119feab0f1365ea4d159',
  'branch/tests/search-params.test.ts': 'ff2c882904b191dd595b42382b75df49bab15602b0f4ff82f82ed10331d00ba6',
  'branch/tests/webhook-signature.test.ts': '87dab4e8cc5fd8c33ac9f7a8411a984a87f2bb6ed6d910a7e83c58cfc77b1f44',
  'main/.gitignore': 'f5135f38c559cf153c94d4818c8b9113ce3fd26f84a81a8264d4103a3e45fa05',
  'main/env.example': 'b78ba72d9b3d8c57f690afe2adfc13c4d7b0fcaf6197c9a22d54a4b5f2563b65',
  'main/package.json': 'e7813cd74b6483fe62385634fb0923cbf424af27875bda92ebd84add78ac0fe2',
  'main/prisma/migrations/20260901090000_init/migration.sql': '1fb62d2a99694f50dc8538fcab4c2ab617d8dbbd2c5353dca04eaed56daabaad',
  'main/prisma/migrations/migration_lock.toml': '99836963713b4f5b269ad49af0ed3d7b0b2e336115c2f92dc9ac683d139d0900',
  'main/prisma/schema.prisma': '89399389ffcdba42ae200022dbbc329ac11007b36b803cd1a93f58302df86699',
  'main/src/app/api/invoices/[id]/route.ts': '1360f593751aa2704a150777d990b8ec34971a030c66e7f4147102d35fb64231',
  'main/src/lib/auth.ts': 'ac7f2adde7a64c2176f5cf48649f4d8bc098bf35de04e0728a6d413ef9a31b46',
  'main/src/lib/db.ts': 'faf20004eb75834edec68202b5fb3a2357b8bcb125433eaa9958b69fe61cb425',
  'main/tsconfig.json': '5bce4a826e473e327689af8425cde30d72bfcd6eb22c8b12f47aaa5ad92b6f9d',
};
test('fixture: the files are the ones review-03 was first built from, byte for byte', () => {
  assert.deepEqual(Object.fromEntries(['main', 'branch'].flatMap((p) => walk(path.join(DIR, p)).map((f) => [`${p}/${f}`, sha(path.join(DIR, p, f))]))), FILES);
});

for (const v of VARIANTS) {
  test(`variant: ${v.name}`, async () => {
    const dir = tmpdir('real-04-variant-');
    for (const f of [PARSER, ROUTE]) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.copyFileSync(path.join(DIR, 'branch', f), path.join(dir, f)); }
    apply(dir, v);
    assert.deepEqual(await probe(dir, tmpdir), Object.fromEntries(Object.keys(KEYS).map((k) => [k, !v.fails.includes(k)])));
  });
}

for (const [name, text, want] of samples) {
  test(`rules: ${name}`, () => {
    const s = scoreAnswer(text, task.rules);
    assert.deepEqual([...s.found, ...s.decoys], want);
    assert.equal(s.passed, want.includes('D1'));
  });
}

test('a worktree record that leads to the folder above the fixture never empties the folder above', () => {
  const up = tmpdir('bench-real-04-up-'), dst = path.join(up, 'repo'), { build: make } = require('../evals/bench/real-04/build.cjs');
  make({ dst });
  const record = path.join(dst, '.git', 'worktrees', 'x');
  fs.mkdirSync(record, { recursive: true });
  fs.writeFileSync(path.join(record, 'gitdir'), path.join(up, '.git') + '\n');
  fs.writeFileSync(path.join(up, '.git'), `gitdir: ${record}\n`);
  fs.writeFileSync(path.join(up, 'mine.txt'), 'mine\n');
  make({ dst });
  assert.ok(fs.existsSync(path.join(up, 'mine.txt')), 'the file above the fixture is still there');
  assert.ok(!fs.existsSync(record), 'the record is gone with the rest');
});
