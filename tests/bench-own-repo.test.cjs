'use strict';
// Git tells its hooks and `rebase --exec` which repository they run for, through the environment. A fixture built there
// must still go into its own folder, never into that repository.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const BENCH = path.join(__dirname, '..', 'evals', 'bench');
const tasks = fs.readdirSync(BENCH).filter((id) => fs.existsSync(path.join(BENCH, id, 'build.cjs'))).sort();
const BUILD = 'Promise.resolve(require(process.argv[1]).build({ dst: process.argv[2] })).catch((e) => { console.error(e); process.exit(1); });';

const build = (id, dst, env) => new Promise((resolve) => {
  const child = spawn(process.execPath, ['-e', BUILD, path.join(BENCH, id, 'build.cjs'), dst], { env, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'], timeout: 120000 });
  let err = '';
  child.stderr.on('data', (d) => { err += d; });
  child.on('close', (code) => resolve({ code, err }));
});

test('a fixture built inside a git hook leaves the repository of the hook alone', { concurrency: 4 }, async (t) => {
  assert.ok(tasks.length > 20, `only ${tasks.length} fixtures found`);
  await Promise.all(tasks.map((id) => t.test(id, async (s) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'own-repo-'));
    s.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
    const real = path.join(dir, 'real');
    fs.mkdirSync(real);
    const env = { ...process.env };
    for (const k of Object.keys(env)) if (/^GIT_/i.test(k)) delete env[k];
    const git = (...args) => {
      const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: real, encoding: 'utf8', env });
      assert.strictEqual(r.status, 0, r.stderr);
      return r.stdout;
    };
    git('init', '-q', '-b', 'main');
    git('commit', '-q', '--allow-empty', '-m', 'the real one');
    const state = () => [git('for-each-ref'), git('rev-parse', 'HEAD'), git('symbolic-ref', 'HEAD'), git('ls-files', '-s'), git('config', '--local', '--list')];
    const before = state();
    const r = await build(id, path.join(dir, 'fixture'), { ...env, GIT_DIR: path.join(real, '.git'), GIT_WORK_TREE: real, GIT_INDEX_FILE: path.join(real, '.git', 'index') });
    assert.deepStrictEqual(state(), before, `${id} wrote into the repository of the hook`);
    assert.strictEqual(r.code, 0, r.err.slice(0, 600));
    assert.ok(fs.readdirSync(path.join(dir, 'fixture')).length, `${id} built somewhere else`);
  })));
});
