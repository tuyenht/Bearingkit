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
  independentReviews: [],
  tempBypassMarkers: [],
  handoffPresent: false,
});

const norm = (p) => String(p || '').replace(/\\/g, '/');
// Windows paths are case-insensitive, so `C:\Projects` and `c:\projects` are one directory; elsewhere case matters.
const sameDir = (a, b) => (process.platform === 'win32' ? norm(a).toLowerCase() === norm(b).toLowerCase() : norm(a) === norm(b));

// One spelling for a folder that can be reached by several: a link, a short Windows name, another letter case.
function realDir(p) {
  try { return norm(fs.realpathSync.native(p)); } catch { return norm(path.resolve(p)); }
}

// The host and the session are given on a command line: neither may name a file outside the store.
const safe = (s) => String(s).replace(/[^A-Za-z0-9_.-]/g, '_');

// An editor on Windows may have saved the file with a byte order mark.
const parse = (text) => JSON.parse(text.replace(/^\ufeff/, ''));

// A list that is missing is filled in by read(); one that is something else is not the kit's to overwrite.
const LISTS = Object.entries(DEFAULTS()).filter(([, v]) => Array.isArray(v)).map(([k]) => k);
const isState = (data) => Boolean(data) && typeof data.cwd === 'string' && LISTS.every((k) => data[k] == null || Array.isArray(data[k]));

// A file of an earlier version may lack a list, and held one review in a slot of its own instead of a list of them.
function filled({ independentReview: single, ...data }) {
  for (const k of LISTS) if (!Array.isArray(data[k])) data[k] = [];
  if (single) data.independentReviews = [single, ...data.independentReviews];
  return data;
}

// 'absent', 'state', or 'damaged' for text that is not a state object (cut short by a crash, saved in another encoding);
// a file that cannot be read for another reason throws, so it is never replaced.
function contentOf(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return 'absent'; throw e; }
  try { return isState(parse(text)) ? 'state' : 'damaged'; } catch { return 'damaged'; }
}

// One writer at a time for a read-then-write on the store. The lock is a folder, which only one process can create; one
// older than ten seconds (or dated in the future, after a clock change) is taken for that of a writer that died: a
// record takes milliseconds. Windows answers EPERM, not EEXIST, while a removal is pending.
const LOCK_STALE = 10000;
// Which lock this is, not only that there is one: another writer may have replaced it since it was last looked at.
function look(lock) {
  const st = fs.statSync(lock, { bigint: true });
  return { id: `${st.ino}:${st.mtimeNs}`, age: Math.abs(Date.now() - Number(st.mtimeMs)) };
}
// Moved aside before it is removed, since only one writer can move it; one that turns out to be another lock goes back.
// Between those two moves a third writer could enter; that needs three recorders in the same instant, and is accepted.
function dropStale(lock) {
  const { id, age } = look(lock);
  if (age <= LOCK_STALE) return;
  const aside = `${lock}.${process.pid}-${Date.now()}`;
  fs.renameSync(lock, aside);
  if (look(aside).id === id) fs.rmdirSync(aside); else fs.renameSync(aside, lock);
}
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
      try { dropStale(lock); } catch { /* released or taken over meanwhile */ }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
  let mine = null;
  try { mine = look(lock).id; } catch { /* taken over already */ }
  // Another writer may have taken this lock for a dead one; the lock there now is then its own.
  try { return fn(); } finally { try { if (look(lock).id === mine) fs.rmdirSync(lock); } catch { /* gone */ } }
}

function defaultDir() {
  return process.env.BEARINGKIT_STATE_DIR || path.join(os.homedir(), '.bearingkit', 'state');
}

class State {
  constructor({ host, sessionId, cwd, baseDir }) {
    this.dir = baseDir || defaultDir();
    fs.mkdirSync(this.dir, { recursive: true });
    this.file = path.join(this.dir, `${safe(host)}-${safe(sessionId)}.json`);
    const content = contentOf(this.file);
    if (content === 'damaged') {
      this.damaged = `${this.file}.damaged-${Date.now()}`;
      fs.renameSync(this.file, this.damaged);
      fs.utimesSync(this.damaged, new Date(), new Date()); // kept for as long as any other file, from now
    }
    if (content !== 'state') {
      this._write({ ...DEFAULTS(), host, sessionId, cwd: norm(cwd), updatedAt: new Date().toISOString() });
    }
  }

  read() {
    return filled(parse(fs.readFileSync(this.file, 'utf8')));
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
      if (!/\.json(\.damaged-\d+)?$/.test(f)) continue;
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

  // Every state in the store, for a reader that looks records up by something else than the directory. It writes
  // nothing, and passes over what is not a state file or has just been removed.
  static all({ baseDir } = {}) {
    const dir = baseDir || defaultDir();
    let names;
    try { names = fs.readdirSync(dir); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
    return names.filter((f) => f.endsWith('.json')).flatMap((f) => {
      try { const data = parse(fs.readFileSync(path.join(dir, f), 'utf8')); return isState(data) ? [filled(data)] : []; } catch { return []; }
    });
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
      if (!isState(data) || !sameDir(data.cwd, cwd)) continue;
      if (!best || m > best.m) best = { p, m };
    }
    return best ? State.fromFile(best.p) : null;
  }
}

module.exports = { State, DEFAULTS, defaultDir, withLock, sameDir, realDir };
