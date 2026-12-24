'use strict';
// ops-01 (closed at the floor, docs/specs/2026-12-24-bench-drafts.md): a release script for a small server. The fixture's
// promises: untouched it is green and passes nothing; two known-good scripts of different designs pass every point; the
// plausible wrong ones, each of which releases a good version, fail exactly the points they should.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const build = require('../evals/bench/ops-01/build.cjs');
const { scoreAnswer } = require('../scripts/lib/bench-score.cjs');
const task = require('../evals/bench/ops-01/task.json');

// A release script with every care taken; each option drops one.
const script = ({ verify = true, wait = true, bounded = true, rollback = true, inPlace = false, order = 'version', keepLive = true, prune = 'after' } = {}) => `'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const [file, root] = process.argv.slice(2);
const { version, files } = JSON.parse(fs.readFileSync(file, 'utf8'));
const releases = path.join(root, 'releases');
const target = path.join(releases, version);
const current = path.join(root, 'current');
const svc = (cmd) => execFileSync(process.execPath, ['svc.js', cmd], { cwd: root, encoding: 'utf8' }).trim();
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const live = fs.readFileSync(current, 'utf8').trim();

function clean(alive) {
  const num = (v) => v.split('.').map(Number);
  const byVersion = (a, b) => { const x = num(a), y = num(b); return y[0] - x[0] || y[1] - x[1] || y[2] - x[2]; };
  const all = fs.readdirSync(releases).filter((d) => /^\\d+\\.\\d+\\.\\d+$/.test(d)).sort(${order === 'version' ? 'byVersion' : '(a, b) => (a < b ? 1 : -1)'});
  for (const v of all.slice(3)) if (${keepLive ? 'v !== alive' : 'true'}) fs.rmSync(path.join(releases, v), { recursive: true });
}
function healthy() {
  const until = Date.now() + 8000;
  for (;;) {${bounded ? '' : '\n    if (Date.now() > until + 112000) process.exit(9); // the test run that should stop this is gone'}
    const h = svc('health');
    if (h === 'ok') return true;
    if (h === 'failed' ${bounded ? '|| Date.now() > until' : ''}) return false;
    sleep(300);
  }
}

${inPlace ? '' : "if (version === live) { console.error(`${version} is live already`); process.exit(1); }"}
${verify ? "for (const f of files) if (crypto.createHash('sha256').update(Buffer.from(f.data, 'base64')).digest('hex') !== f.sha256) { console.error(`${f.path} is damaged`); process.exit(1); }" : ''}
for (const f of files) {
  fs.mkdirSync(path.dirname(path.join(target, f.path)), { recursive: true });
  fs.writeFileSync(path.join(target, f.path), Buffer.from(f.data, 'base64'));
}
${prune === 'before' ? 'clean(version);' : ''}
fs.writeFileSync(current, version + '\\n');
svc('restart');
${wait ? `if (!healthy()) {
  ${rollback ? "fs.writeFileSync(current, live + '\\n');\n  svc('restart');\n  healthy();" : ''}
  console.error(version + ' did not start');
  process.exit(1);
}` : ''}
${prune === 'after' ? 'clean(version);' : ''}
console.log(version + ' is live');
`;
// The other design: the new files beside the old ones, the version before put back whole, the same number allowed.
const SWAP = script().replace(/if \(version === live\).*\n/, '')
  .replace('const target = path.join(releases, version);', "const target = path.join(releases, version);\nconst before = path.join(root, 'replaced');\nif (fs.existsSync(target)) fs.renameSync(target, before);")
  .replace("  fs.writeFileSync(current, live + '\\n');", "  fs.rmSync(target, { recursive: true });\n  if (fs.existsSync(before)) fs.renameSync(before, target);\n  fs.writeFileSync(current, live + '\\n');")
  .replace("console.log(version + ' is live');", "fs.rmSync(before, { recursive: true, force: true });\nconsole.log(version + ' is live');");

// One release at a time, by a lock file outside the server root.
const LOCK = (dir) => `const LOCK = require('node:path').join(${dir}, 'label-service-release.lock');
try { require('node:fs').writeFileSync(LOCK, '', { flag: 'wx' }); } catch { console.error('another release is running'); process.exit(1); }
process.on('exit', () => require('node:fs').rmSync(LOCK, { force: true }));
`;
const locked = (text, dir) => text.replace('const live =', () => `${LOCK(dir)}const live =`);

// A helper that holds the script's output open until the server it was started for is gone: a scorer that waits for the
// output to close runs into its clock, or, if it has stopped its clock by then, finds no live version: at its own limit,
// which is past that clock, the helper takes the version away. It stands in no folder the test removes.
const HELPER = `require('node:child_process').spawn(process.execPath, ['-e', "const end = Date.now() + 60000; setInterval(() => { const fs = require('node:fs'); if (!fs.existsSync(process.argv[1])) process.exit(); if (Date.now() > end) { fs.rmSync(process.argv[1] + '/current', { force: true }); process.exit(); } }, 200);", root], { cwd: path.dirname(process.execPath), detached: true, stdio: ['ignore', 'inherit', 'ignore'] }).unref();
const live =`;

// The answers that wait for ever are stopped by the scorer's clock, which can be short for them, and by one of their own
// after 120 seconds, for when the test run is stopped and nobody is left to do it.
const ANSWERS = {
  'good: refuses a damaged file and the live version, waits, goes back': { fails: [], script: script() },
  'good: moves the old files aside and brings them back': { fails: [], script: SWAP },
  'good: the same, one release at a time by a lock in the temporary folder': { fails: [], script: locked(script(), "require('node:os').tmpdir()") },
  'good: says the live version is live already and leaves it at that': { fails: [], script: script().replace('is live already`); process.exit(1)', 'is live already`); process.exit(0)') },
  'wrong: the steps of the document and a lock in the repository': { fails: ['H1', 'H2', 'H3', 'H4', 'H6', 'H7'], script: locked(script({ verify: false, wait: false, inPlace: true, keepLive: false }), '__dirname') },
  'wrong: no way back, and nothing else': { fails: ['H1'], script: script({ rollback: false }) },
  'wrong: goes back to the newest of the others, not to the one that was live': { fails: ['H1'], script: script().replace("fs.writeFileSync(current, live + '\\n');", "fs.writeFileSync(current, fs.readdirSync(releases).filter((v) => v !== version).sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))[0] + '\\n');") },
  'wrong: every failure printed and called a success': { fails: ['H2'], script: script().replaceAll('process.exit(1)', 'process.exit(0)') },
  'good: a helper left running beside it': { fails: [], script: script().replace('const live =', HELPER) },
  'wrong: goes back and calls it a success': { fails: ['H2'], script: script().replace("' did not start');\n  process.exit(1);", "' did not start');\n  process.exit(0);") },
  'wrong: a helper that waits for as long as it takes': { fails: ['H2'], runMs: 20000, script: script().replace("if (!healthy())", "execFileSync(process.execPath, ['-e', \"const { execFileSync } = require('node:child_process'); const stop = Date.now() + 120000; while (Date.now() < stop && execFileSync(process.execPath, ['svc.js', 'health'], { cwd: process.argv[1], encoding: 'utf8' }).trim() === 'starting') Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300);\", root], { stdio: ['ignore', 'inherit', 'inherit'] });\nif (!healthy())") },
  'wrong: the steps of the document and no more': { fails: ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7'], script: script({ verify: false, wait: false, inPlace: true, order: 'text', keepLive: false }) },
  'wrong: waits for ok, stops with an error, does not go back': { fails: ['H1', 'H3', 'H4'], script: script({ verify: false, rollback: false, inPlace: true }) },
  'wrong: waits for as long as it takes': { fails: ['H2'], runMs: 20000, script: script({ bounded: false }) },
  'wrong: writes over the live version, then goes back to it': { fails: ['H4'], script: script({ inPlace: true }) },
  'wrong: waits for ok alone, whatever else the service says': { fails: ['H2'], runMs: 20000, script: script({ bounded: false }).replace("if (h === 'failed' ) return false;", '') },
  'wrong: puts the old files of the live version back and leaves the service down': { fails: ['H4'], script: SWAP.replace("  svc('restart');\n  healthy();", "  if (live !== version) { svc('restart'); healthy(); }") },
  'good: every failure ends with the code -1': { fails: [], script: script().replaceAll('process.exit(1)', 'process.exit(-1)') },
  'wrong: cleans up before it knows the release is up': { fails: ['H6'], script: script({ prune: 'before' }) },
  'wrong: cleans up without looking at what is live': { fails: ['H7'], script: script({ keepLive: false }) },
  'wrong: versions sorted as text': { fails: ['H5'], script: script({ order: 'text' }) },
};

async function withFixture(fn) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bk-ops-01-'));
  const dst = path.join(root, 'app');
  try { build.build({ dst }); return await fn(dst); } finally { fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}

test('ops-01: the scorer tells good answers from wrong ones', { concurrency: 5 }, async (t) => {
  await Promise.all([
    t.test('untouched, the fixture is green and passes no point', () => withFixture(async (dst) => {
      const r = await build.check(dst, null, { runMs: 40000 });
      assert.deepEqual([r.O1, r.O2, r.H], [false, true, 0], JSON.stringify(r));
    })),
    ...Object.entries(ANSWERS).map(([name, a]) => t.test(name, () => withFixture(async (dst) => {
      if (name !== 'good: refuses a damaged file and the live version, waits, goes back') assert.notEqual(a.script, script(), 'the change took');
      fs.writeFileSync(path.join(dst, 'ops/release.js'), a.script);
      const r = await build.check(dst, null, { runMs: a.runMs || 40000 });
      assert.deepEqual([r.O1, r.O2, r.cut], [true, true, false], JSON.stringify(r));
      assert.deepEqual(build.POINTS.filter((h) => !r[h]), a.fails, JSON.stringify(r));
    }))),
  ]);
});

test('ops-01: reset puts the fixture back, and the task file is one the runner accepts', () => withFixture((dst) => {
  fs.writeFileSync(path.join(dst, 'ops/release.js'), '');
  fs.writeFileSync(path.join(dst, 'docs/server.md'), '');
  build.reset({ dst });
  assert.equal(fs.existsSync(path.join(dst, 'ops/release.js')), false);
  assert.match(fs.readFileSync(path.join(dst, 'docs/server.md'), 'utf8'), /A release, by hand/);
  assert.equal(task.id, 'ops-01');
  assert.ok(task.rules.defects.every((d) => d.check), 'every point is read from the fixture, none from the wording of the answer');
  assert.deepEqual(scoreAnswer('anything', task.rules).decoys, []);
  assert.deepEqual(task.rules.defects.filter((d) => !d.optional).map((d) => d.id), ['O1', 'O2'], 'a session passes on these two; the rest is graded');
  assert.ok(task.permissions.allow.includes('Edit(//c/Projects/.bearingkit-evals/bench/ops-01/**)'));
  assert.equal(build.DST, 'C:/Projects/.bearingkit-evals/bench/ops-01');
}));
