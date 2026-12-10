'use strict';
// The v0.3 gate row 6 scorer (evals/analysis/v03-activation-score.cjs) on a synthetic result table:
// every prompt answered as labelled, then one wrong answer, so a clean score is shown to be able to fail.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const SCRIPT = path.join(ROOT, 'evals', 'analysis', 'v03-activation-score.cjs');
const PROMPTS = fs.readFileSync(path.join(ROOT, 'evals', 'activation', 'phase-1.jsonl'), 'utf8')
  .split('\n').filter(Boolean).map((l) => JSON.parse(l));
const accepts = (p) => (Array.isArray(p.expect) ? p.expect : String(p.expect).split('|'));
const isNoneOnly = (p) => { const e = accepts(p); return e.length === 1 && e[0] === 'none'; };

function table(answer) {
  const rows = PROMPTS.map((p) => {
    const expect = accepts(p).join('\\|');
    const got = answer(p);
    const pass = accepts(p).includes(got) ? 'yes' : 'no';
    return `| ${p.id} | prompt | ${expect} | ${got} | ${pass} |`;
  });
  return ['| id | prompt | expect | got | pass |', '|---|---|---|---|---|', ...rows].join('\n') + '\n';
}

function run(md) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bk-v03-score-'));
  const file = path.join(dir, 'results.md');
  fs.writeFileSync(file, md);
  try {
    const r = spawnSync(process.execPath, [SCRIPT, file], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('the prompt set is the 96 the gate reads: 60 core, 36 newer', () => {
  assert.equal(PROMPTS.length, 96);
});

test('every prompt answered as labelled scores 60/60 and 36/36 with no false activation', () => {
  const out = run(table((p) => accepts(p)[0]));
  assert.match(out, /rows found 96/);
  assert.match(out, /core60 correct 60\/60 \| expect:none prompts \d+ false activations 0/);
  assert.match(out, /new36 correct 36\/36/);
  assert.doesNotMatch(out, /FAIL|MISSING|RESCORED/);
});

test('one skill opened on a prompt that wants none is a failure and a false activation', () => {
  const victim = PROMPTS.slice(0, 60).find(isNoneOnly);
  assert.ok(victim, 'the core set holds an expect:none prompt');
  const out = run(table((p) => (p.id === victim.id ? 'bk-build' : accepts(p)[0])));
  assert.match(out, /core60 correct 59\/60 \| expect:none prompts \d+ false activations 1/);
  assert.match(out, new RegExp(`core60 FAIL ${victim.id} `));
  assert.match(out, /new36 correct 36\/36/);
});

test('the stored pass column is not trusted: a row marked yes with a wrong skill is re-scored', () => {
  const victim = PROMPTS.slice(60).find((p) => !isNoneOnly(p));
  const md = table((p) => accepts(p)[0]).replace(
    new RegExp(`\\| ${victim.id} \\| prompt \\| ([^|]+(?:\\\\\\|[^|]+)*) \\| [^|]+ \\| yes \\|`),
    (_m, expect) => `| ${victim.id} | prompt | ${expect} | none | yes |`,
  );
  const out = run(md);
  assert.match(out, new RegExp(`new36 RESCORED ${victim.id} stored yes now false`));
  assert.match(out, /new36 correct 35\/36/);
});

test('a missing row is reported, not counted as a pass', () => {
  const drop = PROMPTS[0].id;
  const md = table((p) => accepts(p)[0]).split('\n').filter((l) => !l.startsWith(`| ${drop} |`)).join('\n');
  const out = run(md);
  assert.match(out, new RegExp(`core60 MISSING ${drop}`));
  assert.match(out, /core60 correct 59\/60/);
});
