'use strict';
// Projects and stores of the tests live under .tmp/ in this checkout, each in a folder of its own, removed at the end.
const { after } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const TMP = path.join(ROOT, '.tmp');
const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true, maxRetries: 3 }); });

// A folder under .tmp/ would otherwise count as part of this checkout's own repository.
process.env.GIT_CEILING_DIRECTORIES = TMP;

function tmp(name) {
  fs.mkdirSync(TMP, { recursive: true });
  const dir = fs.mkdtempSync(path.join(TMP, `${name}-`));
  made.push(dir);
  return dir;
}
const git = (cwd, args) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t.invalid', ...args], { cwd, encoding: 'utf8' });
const run = (...args) => spawnSync(process.execPath, [path.join(ROOT, 'bin', 'stylepack.cjs'), ...args], { encoding: 'utf8' });
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

module.exports = { ROOT, tmp, git, run, readJson };
