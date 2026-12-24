'use strict';
// The runner puts the fixture back after every session, so what a session left would be gone when a score is in doubt (a
// run the clock stopped, a statement a person has to read). Each scored session therefore keeps its changes as a patch,
// in its check file. Shared by test-02, build-02, db-01 and ops-01.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

// One character per byte, so a file in any encoding comes back as it was.
const BYTES = 'latin1';
function git(cwd, args, { env = {}, input } = {}) {
  const r = spawnSync('git', ['-c', 'core.autocrlf=false', '-c', 'core.safecrlf=false', ...args], { cwd, env: { ...process.env, ...env }, encoding: BYTES, input, maxBuffer: 1 << 26, windowsHide: true });
  if (r.status !== 0) throw new Error(`git ${args[0]}: ${r.stderr || r.error}`);
  return r.stdout;
}

// Everything that differs from the fixture, committed or not, without touching the session's own index. Ignored files
// are left out. null: it could not be read, and the session's stream is all there is.
function keep(dst, tag) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kept-'));
  const env = { GIT_INDEX_FILE: path.join(tmp, 'index') };
  try {
    git(dst, ['read-tree', tag], { env });
    git(dst, ['add', '-A'], { env });
    return git(dst, ['diff', '--cached', '--binary', '--no-ext-diff', '--no-textconv', '--no-color', tag], { env });
  } catch { return null; } finally { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}

function restore(patch, dst) {
  if (patch) git(dst, ['apply', '--whitespace=nowarn', '-'], { input: patch });
}

// Scores a kept session again: the fixture built anew, its patch on top. What came from the stream stays as it was read.
async function rescore(file, { build, check }) {
  const old = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (typeof old.patch !== 'string') throw new Error(`${file}: no tree was kept`);
  const dst = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kept-')), 'app');
  try {
    build({ dst });
    restore(old.patch, dst);
    return { ...old, ...(await check(dst)) };
  } finally { fs.rmSync(path.dirname(dst), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}

module.exports = { keep, restore, rescore };
