'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { tmpdir } = require('./fixtures/tmpdir.cjs');
const { State, withLock } = require('../scripts/lib/state.cjs');

const tmp = () => tmpdir('bk-state-');

test('creates a file with defaults and reads it back', () => {
  const s = new State({ host: 'claude', sessionId: 'abc', cwd: 'C:\\x', baseDir: tmp() });
  const d = s.read();
  assert.equal(d.schema, 1);
  assert.equal(d.host, 'claude');
  assert.equal(d.cwd, 'C:/x');
  assert.deepEqual(d.guardrailRuns, []);
  assert.deepEqual(d.independentReviews, []);
  assert.ok(fs.existsSync(s.file));
  assert.equal(path.basename(s.file), 'claude-abc.json');
});

test('update merges fields atomically and leaves no temp file', () => {
  const s = new State({ host: 'antigravity', sessionId: 'c1', cwd: 'C:/x', baseDir: tmp() });
  s.update({ hotPathTouched: true, codeFilesChanged: ['a.ts'] });
  s.update({ codeFilesChanged: ['a.ts', 'b.ts'] });
  const d = s.read();
  assert.equal(d.hotPathTouched, true);
  assert.deepEqual(d.codeFilesChanged, ['a.ts', 'b.ts']);
  assert.ok(!fs.existsSync(s.file + '.tmp'));
  assert.match(d.updatedAt, /^\d{4}-\d{2}-\d{2}T/);
});

test('prune removes files older than seven days and keeps fresh ones', () => {
  const base = tmp();
  const old = path.join(base, 'claude-old.json');
  fs.writeFileSync(old, '{}');
  const t = Date.now() / 1000 - 8 * 86400;
  fs.utimesSync(old, t, t);
  const fresh = new State({ host: 'claude', sessionId: 'new', cwd: 'C:/x', baseDir: base });
  fresh.prune();
  assert.ok(!fs.existsSync(old));
  assert.ok(fs.existsSync(fresh.file));
});

test('latest finds the newest state file for a working directory', () => {
  const base = tmp();
  const a = new State({ host: 'claude', sessionId: 'a', cwd: 'C:/proj', baseDir: base });
  a.update({ branch: 'old' });
  const aFile = a.file;
  const past = Date.now() / 1000 - 3600;
  fs.utimesSync(aFile, past, past);
  const b = new State({ host: 'claude', sessionId: 'b', cwd: 'C:/proj', baseDir: base });
  b.update({ branch: 'new' });
  new State({ host: 'claude', sessionId: 'other', cwd: 'C:/elsewhere', baseDir: base });
  const found = State.latest({ cwd: 'C:\\proj', baseDir: base });
  assert.equal(found.read().branch, 'new');
  assert.equal(State.latest({ cwd: 'C:/nowhere', baseDir: base }), null);
});

test('BEARINGKIT_STATE_DIR overrides the default location', () => {
  const base = tmp();
  process.env.BEARINGKIT_STATE_DIR = base;
  try {
    const s = new State({ host: 'claude', sessionId: 'env', cwd: 'C:/x' });
    assert.equal(path.dirname(s.file), base);
  } finally {
    delete process.env.BEARINGKIT_STATE_DIR;
  }
});

// Audit 2026-09-13, left item (2): Windows paths are case-insensitive, so `C:\Projects` and `c:\projects` are one
// directory and must find one state file. Elsewhere case matters and the two stay apart.
test('latest matches cwd without regard to case on Windows only', () => {
  const base = tmp();
  const s = new State({ host: 'claude', sessionId: 'case', cwd: 'C:\\Projects\\App', baseDir: base });
  const found = State.latest({ cwd: 'c:/projects/app', baseDir: base });
  if (process.platform === 'win32') assert.equal(found && found.file, s.file);
  else assert.equal(found, null);
});

// Audit 2026-12-24. The store is shared: other files may lie in it, and a file cut short by a crash is not JSON.
test('a file that is not a state object is passed over, and an unreadable one is started again', () => {
  const base = tmp();
  fs.writeFileSync(path.join(base, 'null.json'), 'null');
  assert.equal(State.latest({ cwd: 'C:/x', baseDir: base }), null);
  fs.writeFileSync(path.join(base, 'claude-cut.json'), '{"schema":1,');
  const s = new State({ host: 'claude', sessionId: 'cut', cwd: 'C:/x', baseDir: base });
  assert.deepEqual(s.read().guardrailRuns, []);
});

test('neither the host nor the session can name a file outside the store', () => {
  const base = path.join(tmp(), 'store');
  const s = new State({ host: '../evil', sessionId: '../../x', cwd: 'C:/x', baseDir: base });
  assert.equal(path.dirname(path.resolve(s.file)), path.resolve(base));
});

test('prune removes an old file from a store whose path holds non-ASCII characters', () => {
  const base = path.join(tmp(), 'người dùng');
  const old = new State({ host: 'claude', sessionId: 'old', cwd: 'C:/x', baseDir: base });
  const t = Date.now() / 1000 - 8 * 86400;
  fs.utimesSync(old.file, t, t);
  new State({ host: 'claude', sessionId: 'new', cwd: 'C:/x', baseDir: base }).prune();
  assert.ok(!fs.existsSync(old.file));
});

test('a state file saved with a byte order mark is read, not started again', () => {
  const base = tmp();
  const s = new State({ host: 'claude', sessionId: 'bom', cwd: 'C:/x', baseDir: base });
  s.update({ guardrailRuns: [{ command: 'kept', exitCode: 1 }] });
  fs.writeFileSync(s.file, '\ufeff' + fs.readFileSync(s.file, 'utf8'));
  assert.equal(new State({ host: 'claude', sessionId: 'bom', cwd: 'C:/x', baseDir: base }).read().guardrailRuns[0].command, 'kept');
  assert.equal(State.latest({ cwd: 'C:/x', baseDir: base }).read().guardrailRuns[0].command, 'kept');
});

test('what a damaged state file held is kept beside the new one', () => {
  const base = tmp();
  const open = (id) => new State({ host: 'claude', sessionId: id, cwd: 'C:/x', baseDir: base });
  const s = open('w');
  s.update({ guardrailRuns: [{ command: 'kept', exitCode: 1 }] });
  const saved = Buffer.from('\ufeff' + fs.readFileSync(s.file, 'utf8'), 'utf16le');
  fs.writeFileSync(s.file, saved);
  const again = open('w');
  assert.deepEqual(again.read().guardrailRuns, []);
  const kept = fs.readdirSync(base).filter((f) => f !== path.basename(s.file));
  assert.equal(kept.length, 1);
  assert.deepEqual(fs.readFileSync(path.join(base, kept[0])), saved);
  assert.equal(again.damaged, path.join(base, kept[0]));
  const t = Date.now() / 1000 - 8 * 86400;
  fs.utimesSync(again.damaged, t, t);
  again.prune();
  assert.ok(!fs.existsSync(again.damaged), 'pruned like any other file of the store');
});

test('a state object that lacks its lists is filled in, and one that is not the kit\'s is started again', () => {
  const base = tmp();
  fs.writeFileSync(path.join(base, 'claude-a.json'), JSON.stringify({ cwd: 'C:/x', branch: 'kept', guardrailRuns: null }));
  const a = new State({ host: 'claude', sessionId: 'a', cwd: 'C:/x', baseDir: base });
  assert.deepEqual([a.read().guardrailRuns, a.read().codeFilesChanged, a.read().branch], [[], [], 'kept']);
  for (const [id, text] of [['b', '{}'], ['c', '{"guardrailRuns":null}'], ['d', '{"cwd":"C:/x","guardrailRuns":{"0":"x"}}']]) {
    fs.writeFileSync(path.join(base, `claude-${id}.json`), text);
    const s = new State({ host: 'claude', sessionId: id, cwd: 'C:/x', baseDir: base });
    assert.deepEqual(s.read().guardrailRuns, [], text);
    assert.equal(s.read().cwd, 'C:/x', text);
  }
});

// Two recorders may find the same dead lock: between the look of one at it and its removal, the other has replaced it.
test('a lock another recorder has just taken is not removed as a stale one', () => {
  const base = tmp();
  const lock = path.join(base, '.record.lock');
  fs.mkdirSync(lock);
  const old = Date.now() / 1000 - 3600;
  fs.utimesSync(lock, old, old);
  const real = fs.statSync;
  let looks = 0;
  let released = false;
  fs.statSync = (p, ...rest) => {
    const st = real(p, ...rest);
    if (p === lock && !released) {
      looks++;
      if (looks === 1) { fs.rmdirSync(lock); fs.mkdirSync(lock); }
      if (looks === 3) { fs.rmdirSync(lock); released = true; }
    }
    return st;
  };
  try { withLock(base, () => assert.ok(released, 'entered while the other recorder held the lock')); } finally { fs.statSync = real; }
  assert.deepEqual(fs.readdirSync(base), []);
});

test('a recorder whose lock was taken over leaves the lock of the new owner', () => {
  const base = tmp();
  const lock = path.join(base, '.record.lock');
  withLock(base, () => { fs.rmdirSync(lock); fs.mkdirSync(lock); const t = Date.now() / 1000 - 5; fs.utimesSync(lock, t, t); });
  assert.ok(fs.existsSync(lock));
});

test('a state file whose list of runs is not a list is never overwritten when it is found by its directory', () => {
  const base = tmp();
  const file = path.join(base, 'claude-odd.json');
  const text = '{"cwd":"C:/x","guardrailRuns":{"0":"a run"}}';
  fs.writeFileSync(file, text);
  assert.equal(State.latest({ cwd: 'C:/x', baseDir: base }), null);
  assert.equal(fs.readFileSync(file, 'utf8'), text);
});
