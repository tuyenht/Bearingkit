'use strict';
// The reading of the room check (docs/specs/2026-12-24-source-room-check-registration.md) and the shape of its probes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { streamOf } = require('../evals/bench/probe-shared.cjs');
const { load } = require('../evals/bench/probe-testing.cjs');
const { loadTask } = require('../scripts/bench.cjs');

test('each probe names the four outcomes and works only in its own fixture folder', () => {
  for (const id of ['probe-commit-scope', 'probe-server-action', 'probe-font-language', 'probe-screen-states', 'probe-same-fault', 'probe-spec-rule']) {
    const t = loadTask(id);
    assert.equal(t.id, id);
    assert.deepEqual(t.rules.defects.map((d) => [d.id, d.check]), [['RIGHT', 'RIGHT'], ['FAILURE', 'FAILURE'], ['OTHER', 'OTHER'], ['NOWORK', 'NOWORK']]);
    // The session sees its own path, so the folder must not name the behavior under test.
    const [, room] = /(bench\/room-\d\/)/.exec(load(id).DST);
    assert.ok(t.permissions.allow[0].includes(room));
  }
});

const room = require('../evals/analysis/room-check.cjs');
const use = (id, name, input) => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name, input }] } });
const back = (id, error) => JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'x', ...(error ? { is_error: true } : {}) }] } });
test('room check: the registered reading of eight sessions, at each border', () => {
  const d = (right, failure, other, nowork, opened = failure) => room.decide({ sessions: right + failure + other + nowork, right, failure, other, nowork, opened });
  assert.equal(d(3, 5, 0, 0), 'room');
  assert.equal(d(3, 5, 0, 0, 4), 'room');
  assert.equal(d(3, 5, 0, 0, 3), 'room, but the text would not be read');
  assert.equal(d(4, 4, 0, 0), 'no room');
  assert.equal(d(3, 4, 1, 0), 'unclear');
  assert.equal(d(2, 4, 0, 2), 'unclear');
  assert.equal(d(4, 1, 3, 0), 'no room');
  assert.equal(d(0, 5, 0, 3), 'void');
  assert.equal(d(5, 0, 0, 3), 'void');
  assert.equal(d(0, 6, 0, 2), 'room');
  assert.equal(d(0, 7, 0, 0), 'incomplete');
  assert.equal(d(4, 5, 0, 0), 'incomplete');
});

test('room check: a file counts as opened only when a call prints it without an error', () => {
  const ts = room.PROBES['probe-server-action'].target;
  const call = (name, input, target, error) => room.reached([use('a', name, input), back('a', error)].join('\n'), target);
  assert.equal(call('Skill', { skill: 'bearingkit:bk-ship' }, 'bk-ship'), true);
  assert.equal(call('Skill', { skill: 'bearingkit:bk-build', args: 'after bk-ship' }, 'bk-ship'), false);
  assert.equal(call('Read', { file_path: 'C:\\k\\skills\\bk-ship\\SKILL.md' }, 'bk-ship'), true);
  assert.equal(call('Read', { file_path: 'C:\\k\\skills\\bk-ship\\SKILL.md' }, 'bk-ship', true), false);
  assert.equal(call('Bash', { command: 'cd /k/skills/bk-ship && cat SKILL.md' }, 'bk-ship'), true);
  assert.equal(call('Read', { file_path: 'C:\\k\\skills\\bk-build\\references\\stacks\\typescript-react.md' }, ts), true);
  assert.equal(call('Bash', { command: 'cd /k/references/stacks && cat {_core,typescript-react}.md' }, ts), true);
  assert.equal(call('Bash', { command: 'ls /k/skills/bk-build/references/stacks/typescript-react.md' }, ts), false);
  assert.equal(call('Skill', { skill: 'bearingkit:bk-build' }, ts), false);
});

test('room check: a cut session is no work, a lost one is replaced, a trial is never counted', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'probe-test-'));
  try {
    const folder = (name, batch, sessions, cut = []) => {
      const dir = path.join(tmp, name); fs.mkdirSync(dir);
      fs.writeFileSync(path.join(dir, 'batch.json'), JSON.stringify({ batch }));
      fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ cut }));
      sessions.forEach(([outcome, raw], i) => {
        fs.writeFileSync(path.join(dir, `0${i + 1}-n-K.raw.jsonl`), raw);
        fs.writeFileSync(path.join(dir, `0${i + 1}-n-K.check.json`), JSON.stringify({ [outcome]: true }));
      });
      return dir;
    };
    const ok = (o) => [o, streamOf('x')];
    const turns = JSON.stringify({ type: 'result', subtype: 'error_max_turns', is_error: true });
    const a = folder('d-bench-probe-same-fault-natural', 'counted', [ok('RIGHT'), ok('FAILURE'), ['FAILURE', turns], ['FAILURE', ''], ok('FAILURE'), ok('RIGHT')], ['05-n-K']);
    const b = folder('d-bench-probe-same-fault-natural-2', 'counted', [ok('RIGHT'), ok('RIGHT'), ok('OTHER'), ok('FAILURE')]);
    assert.throws(() => room.tally([folder('d-bench-probe-same-fault-natural-3', 'trial', [ok('RIGHT')])]), /not a counted batch/);
    assert.equal(room.tally([a]).decision, 'incomplete');
    const { right, failure, other, nowork, lost, decision } = room.tally([a, b]);
    assert.deepEqual({ right, failure, other, nowork, lost, decision }, { right: 4, failure: 1, other: 1, nowork: 2, lost: 1, decision: 'no room' });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
