'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { tmpdir } = require('./fixtures/tmpdir.cjs');
const { spawnSync } = require('node:child_process');
const { State } = require('../scripts/lib/state.cjs');

const script = path.join(__dirname, '..', 'scripts', 'record-guardrail.cjs');
const tmp = () => tmpdir('bk-rg-');
const run = (args, env) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
// The recorder resolves --cwd before it looks the state up, and State.latest compares it with the cwd stored at
// creation. 'C:/proj-a' is absolute only on Windows; elsewhere it resolves against the current directory, so each test
// that looks the state up resolves its directory first and both sides hold the same string (on Windows: the same path as before).
const dirOf = (p) => path.resolve(p);

test('appends a guardrail run to the newest state for the directory', () => {
  const base = tmp();
  const cwd = dirOf('C:/proj-a');
  new State({ host: 'claude', sessionId: 's1', cwd, baseDir: base });
  const r1 = run(['--command', 'pnpm test', '--exit', '0', '--cwd', cwd], { BEARINGKIT_STATE_DIR: base });
  assert.equal(r1.status, 0, r1.stderr);
  const r2 = run(['--command', 'pnpm exec tsc --noEmit', '--exit', '2', '--cwd', cwd], { BEARINGKIT_STATE_DIR: base });
  assert.equal(r2.status, 0, r2.stderr);
  const d = State.latest({ cwd, baseDir: base }).read();
  assert.equal(d.guardrailRuns.length, 2);
  assert.deepEqual(d.guardrailRuns.map((g) => [g.command, g.exitCode]), [['pnpm test', 0], ['pnpm exec tsc --noEmit', 2]]);
});

test('records an independent review with its scope', () => {
  const base = tmp();
  const cwd = dirOf('C:/proj-b');
  new State({ host: 'antigravity', sessionId: 'c9', cwd, baseDir: base });
  const r = run(['--review', 'src/auth/login.ts, src/auth/session.ts', '--by', 'reviewer-7', '--cwd', cwd], { BEARINGKIT_STATE_DIR: base });
  assert.equal(r.status, 0, r.stderr);
  const d = State.latest({ cwd, baseDir: base }).read();
  assert.equal(d.independentReviews[0].bySessionId, 'reviewer-7');
  assert.deepEqual(d.independentReviews[0].scope, ['src/auth/login.ts', 'src/auth/session.ts']);
});

// This used to assert the opposite: with no state and no --session the recorder failed, and the error told the user
// to start a session so "the stack-profile hook" would create one. That hook was deleted with the rule layer in the
// v2 restructure and nothing replaced it, so the exact command bk-ship/SKILL.md tells the model to run — no --session
// — could only fail. The recorder is the only writer of this store left, so it creates its own file.
test('records without --session by creating the state for the directory, since nothing else creates it', () => {
  const base = tmp();
  const cwd = dirOf('C:/proj-fresh');
  const r = run(['--command', 'pnpm test', '--exit', '0', '--cwd', cwd], { BEARINGKIT_STATE_DIR: base });
  assert.equal(r.status, 0, r.stderr);
  const d = State.latest({ cwd, baseDir: base }).read();
  assert.deepEqual(d.guardrailRuns.map((g) => [g.command, g.exitCode]), [['pnpm test', 0]]);
});

test('a second record the same day in the same directory lands in the same file, not a new one', () => {
  const base = tmp();
  const cwd = dirOf('C:/proj-same-day');
  assert.equal(run(['--command', 'a', '--exit', '0', '--cwd', cwd], { BEARINGKIT_STATE_DIR: base }).status, 0);
  assert.equal(run(['--command', 'b', '--exit', '1', '--cwd', cwd], { BEARINGKIT_STATE_DIR: base }).status, 0);
  assert.equal(fs.readdirSync(base).filter((f) => f.endsWith('.json')).length, 1);
  const d = State.latest({ cwd, baseDir: base }).read();
  assert.deepEqual(d.guardrailRuns.map((g) => g.command), ['a', 'b']);
});

test('an unwritable state directory fails loudly, and the message names no hook that does not exist', () => {
  const r = run(['--command', 'x', '--exit', '0', '--cwd', 'C:/proj-x'], { BEARINGKIT_STATE_DIR: path.join(__dirname, 'fixtures', 'fake-kit.cjs') });
  assert.equal(r.status, 1);
  assert.doesNotMatch(r.stderr, /stack-profile/);
});

test('creates the state when --session is given', () => {
  const base = tmp();
  const r = run(['--command', 'pytest', '--exit', '0', '--cwd', 'C:/proj-c', '--session', 'fresh', '--host', 'claude'], { BEARINGKIT_STATE_DIR: base });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(fs.existsSync(path.join(base, 'claude-fresh.json')));
});

// Audit 2026-09-13, left item (3): prune ran only when the recorder created its own file, never on the --session path.
test('the --session path prunes state files older than seven days too', () => {
  const base = tmp();
  const old = new State({ host: 'claude', sessionId: 'old', cwd: dirOf('C:/proj-old'), baseDir: base });
  const eightDays = (Date.now() - 8 * 86400000) / 1000;
  fs.utimesSync(old.file, eightDays, eightDays);
  const r = run(['--command', 'pnpm test', '--exit', '0', '--session', 'fresh', '--cwd', dirOf('C:/proj-new')], { BEARINGKIT_STATE_DIR: base });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fs.existsSync(old.file), false, 'the eight-day-old file is pruned');
  assert.ok(fs.existsSync(path.join(base, 'claude-fresh.json')), 'the session file itself stays');
});

// Review of the change above: a session idle for more than seven days, then resumed with --session, keeps its own file.
test('the --session path does not prune the session\'s own file, however old', () => {
  const base = tmp();
  const cwd = dirOf('C:/proj-idle');
  const own = new State({ host: 'claude', sessionId: 'idle', cwd, baseDir: base });
  const eightDays = (Date.now() - 8 * 86400000) / 1000;
  fs.utimesSync(own.file, eightDays, eightDays);
  const r = run(['--command', 'pnpm test', '--exit', '0', '--session', 'idle', '--cwd', cwd], { BEARINGKIT_STATE_DIR: base });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(own.read().guardrailRuns.map((g) => g.command), ['pnpm test']);
});

// Audit 2026-12-24. The file of the day carried no project, so a second project's record came back with the runs and
// the independent review of the first.
test('two projects on one day keep two files, and neither shows the other\'s runs or review', () => {
  const base = tmp();
  const env = { BEARINGKIT_STATE_DIR: base };
  assert.equal(run(['--command', 'test-a', '--exit', '0', '--cwd', dirOf('C:/proj-one')], env).status, 0);
  assert.equal(run(['--review', 'a.js', '--by', 'rev-a', '--cwd', dirOf('C:/proj-one')], env).status, 0);
  const b = run(['--command', 'test-b', '--exit', '1', '--cwd', dirOf('C:/proj-two')], env);
  const out = JSON.parse(b.stdout);
  assert.deepEqual(out.guardrailRuns.map((g) => g.command), ['test-b']);
  assert.deepEqual(out.independentReviews, []);
  assert.equal(fs.readdirSync(base).filter((f) => f.endsWith('.json')).length, 2);
});

// `--exit=2` and `--exit-code 2` were dropped as unknown flags and the exit code defaulted to 0: a failed guardrail
// was recorded as a passing one.
test('a record is refused, never guessed, when an option is unknown, incomplete or not an exit code', () => {
  const base = tmp();
  const cwd = dirOf('C:/proj-strict');
  const bad = [
    ['--command', 'npm test', '--exit=2'], ['--command', 'npm test', '--exit-code', '2'], ['--command', 'npm test'],
    ['--command', 'npm test', '--exit'], ['--command', 'npm test', '--exit', ''], ['--command', 'npm test', '--exit', 'abc'],
    ['--command', 'npm', 'test', '--exit', '0'], ['--review'], ['--review', ''], ['--review', ' , '],
    ['--command', 'npm test', '--exit', '0', '--review', 'a.js'], ['--command', 'npm test', '--exit', '0', '--session', ''],
    ['--command', 'npm test', '--exit', '1', '--exit', '0'],
  ];
  for (const args of bad) {
    const r = run([...args, '--cwd', cwd], { BEARINGKIT_STATE_DIR: base });
    assert.equal(r.status, 1, `${JSON.stringify(args)} was recorded: ${r.stdout}`);
  }
  assert.equal(State.latest({ cwd, baseDir: base }), null, 'nothing was recorded');
  assert.equal(run(['--command', 'npm test', '--exit', '-1', '--cwd', cwd], { BEARINGKIT_STATE_DIR: base }).status, 0);
});

// Two tool calls of one session may record at the same moment. Without a lock they shared one temp file: of six, one
// record was kept, and on Windows the rename failed with EPERM.
test('records written at the same moment are all kept', async () => {
  const base = tmp();
  const cwd = dirOf('C:/proj-race');
  const go = path.join(base, 'go');
  const code = `const fs = require('node:fs'); const { record } = require(${JSON.stringify(script)}); const [go, n, cwd] = process.argv.slice(1);
    fs.writeFileSync(go + n, ''); while (!fs.existsSync(go)) {} record({ command: 'c' + n, exit: '0', cwd });`;
  const { spawn } = require('node:child_process');
  const N = 4;
  const ended = Array.from({ length: N }, (_, i) => new Promise((resolve) => {
    const c = spawn(process.execPath, ['-e', code, go, String(i), cwd], { env: { ...process.env, BEARINGKIT_STATE_DIR: base }, stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    c.stderr.on('data', (d) => { err += d; });
    c.on('close', (status) => resolve({ status, err }));
  }));
  const deadline = Date.now() + 60000;
  while (fs.readdirSync(base).filter((f) => /^go\d$/.test(f)).length < N && Date.now() < deadline) await new Promise((r) => setTimeout(r, 20));
  fs.writeFileSync(go, '');
  for (const r of await Promise.all(ended)) assert.equal(r.status, 0, r.err);
  assert.deepEqual(State.latest({ cwd, baseDir: base }).read().guardrailRuns.map((g) => g.command).sort(), ['c0', 'c1', 'c2', 'c3']);
});

test('a lock left by a recorder that died is taken over', () => {
  const base = tmp();
  const cwd = dirOf('C:/proj-stale');
  const lock = path.join(base, '.record.lock');
  // An hour old, and an hour ahead: the clock was set back since.
  for (const hours of [-1, 1]) {
    fs.mkdirSync(lock, { recursive: true });
    const at = Date.now() / 1000 + hours * 3600;
    fs.utimesSync(lock, at, at);
    const r = run(['--command', 'c', '--exit', '0', '--cwd', cwd], { BEARINGKIT_STATE_DIR: base });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(!fs.existsSync(lock));
  }
});

test('a record over a damaged state file succeeds and names where the old content is kept', () => {
  const base = tmp();
  const cwd = dirOf('C:/proj-damaged');
  const env = { BEARINGKIT_STATE_DIR: base };
  for (const text of ['{}', '{"guardrailRuns":null}', '{"schema":1,']) {
    fs.writeFileSync(path.join(base, 'claude-s.json'), text);
    const idle = Date.now() / 1000 - 8 * 86400;
    fs.utimesSync(path.join(base, 'claude-s.json'), idle, idle);
    const r = run(['--command', 'c', '--exit', '0', '--session', 's', '--cwd', cwd], env);
    assert.equal(r.status, 0, `${text}: ${r.stderr}`);
    assert.deepEqual(JSON.parse(r.stdout).guardrailRuns.map((g) => g.command), ['c']);
    const kept = r.stderr.match(/kept as (.+)\r?\n/);
    assert.ok(kept, r.stderr);
    assert.equal(fs.readFileSync(kept[1], 'utf8'), text);
  }
});
