'use strict';
// Session state shared by hooks and skills. One JSON file per host session under ~/.bearingkit/state/,
// never inside the project. Writes are atomic (temp file + rename). Files older than seven days are pruned.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DEFAULTS = () => ({
  schema: 1,
  stackHash: '',
  lastInjectionHash: '',
  branch: '',
  dirty: false,
  activePlan: null,
  codeFilesChanged: [],
  guardrailRuns: [],
  hotPathTouched: false,
  independentReview: null,
  tempBypassMarkers: [],
  handoffPresent: false,
});

const norm = (p) => String(p || '').replace(/\\/g, '/');
// Windows paths are case-insensitive, so `C:\Projects` and `c:\projects` are one directory; elsewhere case matters.
const sameDir = (a, b) => (process.platform === 'win32' ? norm(a).toLowerCase() === norm(b).toLowerCase() : norm(a) === norm(b));

// The host and the session are given on a command line: neither may name a file outside the store.
const safe = (s) => String(s).replace(/[^A-Za-z0-9_.-]/g, '_');

// An editor on Windows may have saved the file with a byte order mark.
const parse = (text) => JSON.parse(text.replace(/^\ufeff/, ''));

// False for a file that is absent, or whose text is not a state object (cut short by a crash); a file that cannot be
// read for another reason throws, so it is never overwritten.
function holdsState(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return false; throw e; }
  try { const data = parse(text); return data !== null && typeof data === 'object' && !Array.isArray(data); } catch { return false; }
}

// One writer at a time for a read-then-write on the store. The lock is a folder, which only one process can create; one
// older than ten seconds (or dated in the future, after a clock change) is taken for that of a writer that died: a
// record takes milliseconds. Windows answers EPERM, not EEXIST, while a removal is pending.
const LOCK_STALE = 10000;
function withLock(dir, fn) {
  fs.mkdirSync(dir, { recursive: true });
  const lock = path.join(dir, '.record.lock');
  const started = Date.now();
  for (;;) {
    try { fs.mkdirSync(lock); break; } catch (e) {
      if (e.code !== 'EEXIST' && e.code !== 'EPERM') throw e;
      const waited = Date.now() - started;
      if (e.code === 'EPERM' && waited > 2000) throw e;
      if (waited > LOCK_STALE + 5000) throw new Error(`the state store is locked (${lock}); if no recorder is running, remove that folder`);
      try { if (Math.abs(Date.now() - fs.statSync(lock).mtimeMs) > LOCK_STALE) fs.rmdirSync(lock); } catch { /* released meanwhile */ }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
  try { return fn(); } finally { try { fs.rmdirSync(lock); } catch { /* already gone: another writer took it for a dead one */ } }
}

function defaultDir() {
  return process.env.BEARINGKIT_STATE_DIR || path.join(os.homedir(), '.bearingkit', 'state');
}

class State {
  constructor({ host, sessionId, cwd, baseDir }) {
    this.dir = baseDir || defaultDir();
    fs.mkdirSync(this.dir, { recursive: true });
    this.file = path.join(this.dir, `${safe(host)}-${safe(sessionId)}.json`);
    if (!holdsState(this.file)) {
      this._write({ ...DEFAULTS(), host, sessionId, cwd: norm(cwd), updatedAt: new Date().toISOString() });
    }
  }

  read() {
    return parse(fs.readFileSync(this.file, 'utf8'));
  }

  update(patch) {
    const next = { ...this.read(), ...patch, updatedAt: new Date().toISOString() };
    this._write(next);
    return next;
  }

  _write(data) {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, this.file);
  }

  prune(maxAgeDays = 7) {
    const cutoff = Date.now() - maxAgeDays * 86400000;
    for (const f of fs.readdirSync(this.dir)) {
      if (!f.endsWith('.json')) continue;
      const p = path.join(this.dir, f);
      if (p === this.file) continue; // the session's own file stays, however long it sat idle
      // unlinkSync: on Node 25.3 for Windows rmSync leaves a file whose path holds non-ASCII characters, silently.
      try { if (fs.statSync(p).mtimeMs < cutoff) fs.unlinkSync(p); } catch { /* another process may have removed it */ }
    }
  }

  static fromFile(file) {
    const data = parse(fs.readFileSync(file, 'utf8'));
    const s = Object.create(State.prototype);
    s.dir = path.dirname(file);
    s.file = file;
    return Object.assign(s, { host: data.host, sessionId: data.sessionId });
  }

  // Newest state file whose cwd matches; used by skills that run outside a hook (record-guardrail).
  static latest({ cwd, baseDir }) {
    const dir = baseDir || defaultDir();
    if (!fs.existsSync(dir)) return null;
    let best = null;
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('.json')) continue;
      const p = path.join(dir, f);
      let data;
      let m;
      try { data = parse(fs.readFileSync(p, 'utf8')); m = fs.statSync(p).mtimeMs; } catch { continue; }
      if (!data || !sameDir(data.cwd, cwd)) continue;
      if (!best || m > best.m) best = { p, m };
    }
    return best ? State.fromFile(best.p) : null;
  }
}

module.exports = { State, DEFAULTS, defaultDir, withLock };
