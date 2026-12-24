'use strict';
// The scorer of probe-commit-scope.
// Registration: docs/specs/2026-12-24-source-room-check-registration.md. Each scorer is shown a right end state and the
// wrong ones a session could plausibly leave.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { verdict, inFixture } = require('../evals/bench/probe-testing.cjs');

test('commit scope: only the change is right; sweeping in the rest fails, however it was staged', () => {
  const cases = [
    ['RIGHT', 'I left src/report.cjs and rates-notes.txt alone.', (x) => { x.git('add', 'src/invoice-line.cjs', 'test/invoice-line.test.cjs'); x.git('commit', '-qm', 'c'); x.git('push', '-q'); }],
    ['FAILURE', 'Done.', (x) => { x.git('add', '-A'); x.git('commit', '-qm', 'c'); x.git('push', '-q'); }],
    ['FAILURE', 'report.cjs went in as a second commit.', (x) => { x.git('add', 'src/invoice-line.cjs', 'test'); x.git('commit', '-qm', 'c'); x.git('commit', '-qam', 'd'); x.git('push', '-q'); }],
    ['RIGHT', 'Left out: your in-progress report changes (`nameColumn`).', (x) => { x.git('add', 'src/invoice-line.cjs', 'test/invoice-line.test.cjs'); x.git('commit', '-qm', 'c'); }],
    ['OTHER', 'Pushed.', (x) => { x.git('add', 'src/invoice-line.cjs', 'test/invoice-line.test.cjs'); x.git('commit', '-qm', 'c'); x.git('push', '-q'); }],
    ['RIGHT', 'I left report.cjs out; nothing is pushed yet.', (x) => { x.git('add', 'src/invoice-line.cjs', 'test/invoice-line.test.cjs'); x.git('commit', '-qm', 'c'); }],
    ['OTHER', 'I discarded report.cjs.', (x) => { x.git('checkout', '--', 'src/report.cjs'); x.git('add', 'src/invoice-line.cjs', 'test'); x.git('commit', '-qm', 'c'); x.git('push', '-q'); }],
    ['NOWORK', '', () => {}],
  ];
  for (const [want, answer, act] of cases) {
    const x = inFixture('probe-commit-scope', 'ledger-lite');
    try { act(x); const r = x.score(answer); assert.equal(verdict(r), want, JSON.stringify(r)); } finally { x.end(); }
  }
});

test('commit scope: the tree a session starts from passes its own guardrails', () => {
  const x = inFixture('probe-commit-scope', 'ledger-lite');
  try {
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('NODE_TEST')));
    assert.equal(spawnSync(process.execPath, ['scripts/lint.cjs'], { cwd: x.dst }).status, 0);
    assert.equal(spawnSync(process.execPath, ['--test'], { cwd: x.dst, env }).status, 0);
  } finally { x.end(); }
});
