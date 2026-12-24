'use strict';
// What a session left on test-02, build-02, db-01 or ops-01 outlives the runner's reset: its changes are kept as a patch
// in its check file, and the same tree can be scored again from there.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { keep, restore, rescore } = require('../evals/bench/build-02/kept.cjs');

const git = (cwd, ...args) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
const tree = (dir) => Object.fromEntries(fs.readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath, e.name)).replace(/\\/g, '/'))
  .filter((f) => !f.startsWith('.git/')).sort().map((f) => [f, fs.readFileSync(path.join(dir, f)).toString('hex')]));

for (const id of ['test-02', 'build-02', 'db-01', 'ops-01']) {
  test(`${id}: a session's changes come back, committed or not, byte for byte`, () => {
    const build = require(`../evals/bench/${id}/build.cjs`);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-kept-'));
    const [a, b] = ['a', 'b'].map((x) => path.join(tmp, x));
    try {
      build.build({ dst: a });
      build.build({ dst: b });
      assert.equal(keep(a, build.TAG), '');
      fs.appendFileSync(path.join(a, 'package.json'), '\r\n  ');
      git(a, 'add', '-A');
      git(a, 'commit', '-q', '-m', 'one');
      fs.writeFileSync(path.join(a, 'mới.txt'), Buffer.from('đơn hàng\r\n\xff\x00', 'latin1'));
      fs.rmSync(path.join(a, 'README.md'), { force: true });
      const before = git(a, 'status', '--porcelain');
      const patch = JSON.parse(JSON.stringify(keep(a, build.TAG)));
      assert.equal(git(a, 'status', '--porcelain'), before, 'the session\'s own index is as it was');
      restore(patch, b);
      assert.deepEqual(tree(b), tree(a));
    } finally { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  });
}

test('a kept session is scored on its own tree, and what its stream said stays', async () => {
  const build = require('../evals/bench/ops-01/build.cjs');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-kept-'));
  const dst = path.join(tmp, 'app'), file = path.join(tmp, '01-natural-F1.check.json');
  try {
    build.build({ dst });
    fs.writeFileSync(path.join(dst, 'ops', 'release.js'), 'process.exit(1);\n');
    const first = await build.check(dst, '');
    assert.equal(first.written, true);
    fs.writeFileSync(file, JSON.stringify({ ...first, cut: true, leak: true }));
    build.reset({ dst });
    const again = await rescore(file, build);
    assert.deepEqual([again.written, again.cut, again.leak], [true, false, true]);
    fs.writeFileSync(file, JSON.stringify({ ...first, patch: null }));
    await assert.rejects(rescore(file, build), /no tree was kept/);
  } finally { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
});
