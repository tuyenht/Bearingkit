'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPrompts, firstPlaybook } = require('../scripts/evals.cjs');
const { tmp, run } = require('./helpers.cjs');

const prompts = (text) => { const f = path.join(tmp('prompts'), 'prompts.jsonl'); fs.writeFileSync(f, text); return f; };
const line = (over = {}) => JSON.stringify({ id: 'a', intent: 'release', lang: 'en', prompt: 'p', expect: 'release', ...over });

test('prompts are read one per line, and a line that is not whole is refused', async () => {
  assert.equal((await loadPrompts(prompts(`${line()}\n\n${line({ id: 'b' })}\n`))).length, 2);
  await assert.rejects(loadPrompts(prompts(`${line()}\n\n{"id":\n`)), /line 3 is not JSON/);
  await assert.rejects(loadPrompts(prompts(line({ expect: '' }))), /prompt a lacks expect/);
  await assert.rejects(loadPrompts(prompts(`${line()}\n${line()}\n`)), /duplicate id a/);
});

test('the first playbook opened counts, on either kind of path', () => {
  const open = (p) => JSON.stringify({ type: 'open', path: p });
  assert.equal(firstPlaybook([open('src/books.js'), open('C:\\x\\books\\release\\PLAYBOOK.md'), open('books/incident/PLAYBOOK.md')].join('\n')), 'release');
  assert.equal(firstPlaybook(open('/home/x/books/incident/PLAYBOOK.md')), 'incident');
  assert.equal(firstPlaybook('not json\n{"type":"answer"}\n'), 'none');
});

test('the command line: the recorded sessions pass, one intent at a time too', () => {
  const all = run('evals.cjs');
  assert.equal(all.status, 0, all.stdout + all.stderr);
  assert.equal(all.stdout, 'release: 2 of 2\nincident: 2 of 2\n');
  assert.equal(run('evals.cjs', '--intent', 'release').stdout, 'release: 2 of 2\n');
});

test('the command line: a miss fails, and so does what cannot be read', () => {
  const miss = run('evals.cjs', '--sessions', tmp('none'), '--intent', 'release');
  assert.equal(miss.status, 1);
  assert.match(miss.stdout, /release: 0 of 2\n {2}miss release-en-1: expected release, got no session/);
  const unread = run('evals.cjs', '--prompts', path.join(tmp('none'), 'missing.jsonl'));
  assert.equal(unread.status, 1);
  assert.match(unread.stderr, /missing\.jsonl/);
  assert.match(run('evals.cjs', '--intent', 'nope').stderr, /no prompt with the intent nope/);
  const wrong = run('evals.cjs', '--nope');
  assert.equal(wrong.status, 2);
  assert.match(wrong.stderr, /usage: evals/);
});
