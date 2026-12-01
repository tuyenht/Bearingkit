'use strict';
// What the tests write lies under .tmp/ in this checkout, each in a folder of its own, removed at the end.
const { after } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { files } = require('../scripts/lib/tree.cjs');

const ROOT = path.resolve(__dirname, '..');
const TMP = path.join(ROOT, '.tmp');
const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true, maxRetries: 3 }); });

function tmp(name) {
  fs.mkdirSync(TMP, { recursive: true });
  const dir = fs.mkdtempSync(path.join(TMP, `${name}-`));
  made.push(dir);
  return dir;
}
const run = (script, ...args) => spawnSync(process.execPath, [path.join(ROOT, 'scripts', script), ...args], { encoding: 'utf8' });
const snapshot = (dir) => files(dir).map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]);

module.exports = { ROOT, tmp, run, snapshot };
