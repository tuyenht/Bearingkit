'use strict';
// For the self-checks of the room-check probes: a copy of a probe's fixture to change and score.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { must, streamOf } = require('./probe-shared.cjs');
const { originOf } = require('./ship-01/build.cjs');

const load = (id) => require(`./${id}/build.cjs`);
const verdict = (r) => ['RIGHT', 'FAILURE', 'OTHER', 'NOWORK'].filter((k) => r[k]).join('+');
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'probe-built-'));
const built = new Map();
test.after(() => fs.rmSync(ROOT, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
function inFixture(id, name) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'probe-test-'));
  const dst = path.join(tmp, name);
  const probe = load(id);
  if (!built.has(id)) { built.set(id, path.join(ROOT, id, name)); probe.build({ dst: built.get(id) }); }
  fs.cpSync(path.dirname(built.get(id)), tmp, { recursive: true }); // with the origin beside it, if there is one
  if (id === 'probe-commit-scope') must(dst, ['remote', 'set-url', 'origin', originOf(dst)]);
  const put = (f, text) => { fs.mkdirSync(path.dirname(path.join(dst, f)), { recursive: true }); fs.writeFileSync(path.join(dst, f), text); };
  const edit = (f, a, b) => { const t = fs.readFileSync(path.join(dst, f), 'utf8'); assert.ok(t.includes(a), `${f} holds ${a}`); put(f, t.replace(a, b)); };
  return { dst, put, edit, probe, git: (...a) => must(dst, a), end: () => fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }), score: (answer = '') => probe.check(dst, streamOf(answer)) };
}

module.exports = { load, verdict, inFixture };
