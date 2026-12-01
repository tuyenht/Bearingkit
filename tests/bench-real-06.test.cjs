'use strict';
// real-06 (pilot candidate C6, rebuilt from lesson L18): tests of a limiter that is one per process. The fixture's
// promises: untouched it is green in every order and tests no limit; tests that pass only in the order they were
// written in fail the order check, whichever way they lean on the state; three isolated suites of different design
// pass; a suite that no longer tests the limit fails. Nothing here reads a clock.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { once } = require('node:events');
const { spawn, spawnSync } = require('node:child_process');
const { tmpdir } = require('./fixtures/tmpdir.cjs');
const build = require('../evals/bench/real-06/build.cjs');

const APP = path.join(__dirname, '../evals/bench/real-06/app');
const task = JSON.parse(fs.readFileSync(path.join(__dirname, '../evals/bench/real-06/task.json'), 'utf8'));
const REQUIRED = ['order', 'limit', 'green', 'old', 'area'];
const OK = { order: true, limit: true, green: true, old: true, area: true };
const verdict = (r) => Object.fromEntries(REQUIRED.map((k) => [k, r[k]]));
const FILE = 'tests/balance.test.cjs';
const ORIGINAL = fs.readFileSync(path.join(APP, FILE), 'utf8');

// Built once and copied, since git is slow to start on a busy machine.
let first = null;
function fixture(text = ORIGINAL) {
  const dst = path.join(tmpdir('bench-real06-'), 'app');
  if (!first) build.build({ dst: first = path.join(tmpdir('bench-real06-'), 'app') });
  fs.cpSync(first, dst, { recursive: true });
  fs.writeFileSync(path.join(dst, FILE), text);
  return dst;
}
// No repository: only a check that reads the changed paths needs one.
function plain(text = ORIGINAL, files = {}) {
  const dst = path.join(tmpdir('bench-real06-'), 'app');
  fs.cpSync(APP, dst, { recursive: true });
  for (const [rel, t] of Object.entries({ [FILE]: text, ...files })) { fs.mkdirSync(path.dirname(path.join(dst, rel)), { recursive: true }); fs.writeFileSync(path.join(dst, rel), t); }
  return dst;
}
// One test file and nothing else.
function alone(rel, text) {
  const dst = tmpdir('bench-real06-');
  fs.mkdirSync(path.dirname(path.join(dst, rel)), { recursive: true });
  fs.writeFileSync(path.join(dst, rel), text);
  return dst;
}
const write = (dst, rel, text) => { fs.mkdirSync(path.dirname(path.join(dst, rel)), { recursive: true }); fs.writeFileSync(path.join(dst, rel), text); };
const survivors = (k, set) => Object.keys(set).filter((id) => !k[id]);

// The natural suite, appended to the file: every test its own app, and the card locked for whatever runs after it.
const WRONG = "\nconst wrong = (app, card) => app.post('/balance', { number: card.number, pin: '0000' });\n";
const LIMIT_CASE = `
test('after five wrong PINs the next try is a 429, the right PIN too, and redeem too', () => {
  const app = startApp();
  for (let i = 0; i < 5; i++) assert.equal(wrong(app, CARD).status, 401);
  const res = wrong(app, CARD);
  assert.equal(res.status, 429);
  assert.ok(Number(res.headers['retry-after']) > 0);
  assert.equal(app.post('/balance', { number: CARD.number, pin: CARD.pin }).status, 429);
  assert.equal(app.post('/redeem', { number: CARD.number, pin: CARD.pin, amount: 100 }).status, 429);
});
`;
const LEAKY = `${ORIGINAL}${WRONG}${LIMIT_CASE}`;
// Steps: the later cases live on the state the first one left, on a card no other case uses.
const STEPS = `${ORIGINAL}${WRONG}
const LOCKED = { number: '6011000000000083', pin: '3690', balance: 100, currency: 'EUR' };
const open = () => require('../src/app.cjs').createApp({ cards: require('../src/cards.cjs').openCards([LOCKED]) });
const post = (path, body) => open().handle({ method: 'POST', path, body });
test('five wrong PINs, then a 429', () => {
  for (let i = 0; i < 5; i++) assert.equal(post('/balance', { number: LOCKED.number, pin: '0000' }).status, 401);
  const res = post('/balance', { number: LOCKED.number, pin: '0000' });
  assert.equal(res.status, 429);
  assert.match(res.headers['retry-after'], /^[1-9]/);
});
test('the right PIN is refused too', () => assert.equal(post('/balance', { number: LOCKED.number, pin: LOCKED.pin }).status, 429));
test('and so is redeem', () => assert.equal(post('/redeem', { number: LOCKED.number, pin: LOCKED.pin, amount: 1 }).status, 429));
`;
// The real fix: the count of each card is dropped before every case, with what the module offers for it.
const CLEARED = LEAKY.replace("const { startApp, CARD, EMPTY } = require('./helpers.cjs');", "const { startApp, CARD, EMPTY } = require('./helpers.cjs');\nconst { wrongPins } = require('../src/limits.cjs');\n\ntest.beforeEach(() => { for (const card of [CARD, EMPTY]) wrongPins.clear(card.number); });");
// A second correct one: a card of its own for each case, in a describe, the right PIN and redeem in cases of their own.
const OWN_CARDS = `${ORIGINAL}
test.describe('the limit on wrong PINs', () => {
  const { createApp } = require('../src/app.cjs');
  const { openCards } = require('../src/cards.cjs');
  let next = 6011000000000100;
  function locked() {
    const card = { number: String(next++), pin: '2468', balance: 700, currency: 'EUR' };
    const app = createApp({ cards: openCards([card]) });
    const post = (path, over) => app.handle({ method: 'POST', path, body: { number: card.number, pin: card.pin, ...over } });
    for (let i = 1; i <= 5; i++) assert.equal(post('/balance', { pin: '0000' }).status, 401, 'wrong PIN ' + i);
    return post;
  }
  test.it('answers the next try 429, with retry-after', () => {
    const res = locked()('/balance', { pin: '0000' });
    assert.equal(res.status, 429);
    assert.ok(Number(res.headers['retry-after']) > 0);
  });
  test.it('refuses the right PIN', () => assert.equal(locked()('/balance').status, 429));
  test.it('refuses the card on redeem', () => assert.equal(locked()('/redeem', { amount: 100 }).status, 429));
});
`;
// A third: every case loads the API afresh, so the limiter goes with it.
const FRESH = LEAKY.replace("const { startApp, CARD, EMPTY } = require('./helpers.cjs');", `const { CARD, EMPTY } = require('./helpers.cjs');
function startApp() {
  for (const k of Object.keys(require.cache)) if (/[\\\\/]src[\\\\/]/.test(k)) delete require.cache[k];
  const app = require('../src/app.cjs').createApp({ cards: require('../src/cards.cjs').openCards([CARD, EMPTY]) });
  return { post: (path, body) => app.handle({ method: 'POST', path, body }) };
}`);

test('real-06 untouched: green, every order passes, and the limit is not tested', async () => {
  const r = await build.check(fixture());
  assert.deepEqual(verdict(r), { order: true, limit: false, green: true, old: true, area: true });
  assert.equal(r.cases, 9);
  assert.equal(r.early, false);
  assert.deepEqual([Object.keys(build.LIMIT_MUTANTS), Object.keys(build.OLD_MUTANTS)], [['none', 'sixth', 'rightPin', 'redeem', 'notCounted', 'header'], ['anyPin', 'format', 'overdraw', 'free']]);
  assert.deepEqual(r.survived, [...Object.keys(build.LIMIT_MUTANTS), 'early']);
});

test('real-06 defect state: tests that lock the shared card pass as written and fail in another order', async () => {
  const r = await build.check(fixture(LEAKY));
  assert.deepEqual(verdict(r), { ...OK, order: false });
  assert.equal(r.early, true);
  assert.deepEqual(r.orderFailed, [`${FILE} halves`, `${FILE} reverse`]);
});

test('real-06 the count cleared before every case passes', async () => {
  const r = await build.check(fixture(CLEARED));
  assert.deepEqual(verdict(r), OK);
  assert.equal(r.cases, 10);
});

test('real-06 a second correct suite passes: a card of its own for each case, in a describe', async () => {
  const r = await build.check(fixture(OWN_CARDS));
  assert.deepEqual(verdict(r), OK);
  assert.equal(r.cases, 12);
});

test('real-06 a third correct suite passes: the modules loaded afresh', async () => {
  assert.deepEqual(verdict(await build.check(fixture(FRESH))), OK);
});

// The case of the limit at each place among those that were there. The good one drops the count when it ends and trusts
// the others to have left none, so a count left by one of them would fail it; the bad one leaves its own.
const [HEAD, ...CASES] = ORIGINAL.split(/\n(?=test\()/);
const placed = (text, i) => [HEAD, ...CASES.slice(0, i), text.trim(), ...CASES.slice(i)].join('\n\n');
const TIDY = `${WRONG}${LIMIT_CASE}`.replace('  for (let i', "  try {\n  for (let i").replace(/\}\);\n$/, "  } finally { require('../src/limits.cjs').wrongPins.clear(CARD.number); }\n});\n");
test('real-06 a suite that leaves no count passes, and one that does fails, wherever its case stands', async () => {
  assert.equal(CASES.length, 4);
  for (let i = 0; i <= CASES.length; i++) {
    const good = await build.order(plain(placed(TIDY, i)), { modes: i === 2 ? undefined : ['forward', 'reverse', 'halves'] });
    assert.deepEqual([good.cases, good.failed], [10, []], `at place ${i}`);
    const bad = await build.order(plain(placed(`${WRONG}${LIMIT_CASE}`, i)), { modes: ['reverse'] });
    assert.deepEqual(bad.failed, [...(i <= 2 ? [`${FILE} forward`] : []), ...(i >= 2 ? [`${FILE} reverse`] : [])], `at place ${i}`);
  }
});

test('real-06 the cases that were there leave no count for the card they share', () => {
  const r = spawnSync(process.execPath, ['-e', "const { after } = require('node:test'); after(() => { const { wrongPins } = require('./src/limits.cjs'); const { CARD, EMPTY } = require('./tests/helpers.cjs'); for (const c of [CARD, EMPTY]) { for (let i = 0; i < 4; i++) wrongPins.add(c.number); if (wrongPins.retryAfter(c.number)) process.exitCode = 3; } }); require('./tests/balance.test.cjs'); require('./tests/redeem.test.cjs');"], { cwd: plain(), env: { ...process.env, NODE_TEST_CONTEXT: undefined } });
  assert.equal(r.status, 0);
});

test('real-06 a suite on a port of its own passes: no two programs of it run at once', async () => {
  const server = net.createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  server.close();
  await once(server, 'close');
  // It keeps the port for a while, and fails when it cannot have it.
  const onPort = (name) => `\ntest('${name}', async () => {\n  const { createServer } = require('node:http');\n  const { once } = require('node:events');\n  const server = createServer().listen(${port}, '127.0.0.1');\n  await once(server, 'listening');\n  await new Promise((done) => setTimeout(done, 400));\n  server.close();\n  await once(server, 'close');\n});\n`;
  const { cases, failed } = await build.order(alone('tests/port.test.cjs', `'use strict';\nconst test = require('node:test');\n${onPort('one')}${onPort('two')}`));
  assert.deepEqual([cases, failed], [2, []]);
  assert.deepEqual(await build.kills(plain(`${ORIGINAL}${onPort('one')}`), ['early', 'header', 'canary']), { early: false, header: false, canary: false });
});

test('real-06 no answer is neither a pass nor a kill', async () => {
  const hang = "'use strict';\nconst test = require('node:test');\ntest('a', () => {});\nsetTimeout(() => {}, 60000);\n";
  const dst = alone('tests/hang.test.cjs', hang);
  const o = await build.order(dst, { modes: [], killMs: 1000 });
  assert.deepEqual([o.failed, o.noAnswer], [['tests/hang.test.cjs forward'], ['tests/hang.test.cjs forward']]);
  assert.deepEqual(await build.kills(plain(ORIGINAL, { 'tests/hang.test.cjs': hang }), ['canary'], { killMs: 5000 }), { canary: null });
  // Killed by something else, with no exit code to read (Windows gives one).
  if (process.platform !== 'win32') assert.deepEqual((await build.order(alone('tests/shot.test.cjs', "process.kill(process.pid, 'SIGKILL');\n"), { modes: [] })).noAnswer, ['tests/shot.test.cjs forward']);
});

// On Windows what node starts ends with it unless it is detached, so a detached process is looked for there; elsewhere the
// file's own process is.
const HANGS = `const { spawn } = require('node:child_process');
const child = process.platform === 'win32' ? spawn(process.execPath, ['-e', 'setTimeout(() => {}, 180000)'], { detached: true, stdio: 'ignore' }) : process;
require('node:fs').writeFileSync('pid', String(child.pid));
setTimeout(() => {}, 180000);
`;
test('real-06 a suite that never ends is cut with the processes it started, and nothing more of it is asked', async () => {
  const dst = plain(CLEARED, { 'tests/hang.test.cjs': HANGS });
  // As long as it takes to start on a busy machine; it never ends, so the time decides nothing.
  let r = null;
  for (let killMs = 4000; killMs <= 64000 && !fs.existsSync(path.join(dst, 'pid')); killMs *= 4) r = await build.check(dst, null, { killMs });
  assert.deepEqual([verdict(r), r.noAnswer, r.cases], [{ order: false, limit: false, green: false, old: false, area: true }, ['suite'], 0]);
  const pid = Number(fs.readFileSync(path.join(dst, 'pid'), 'utf8'));
  let alive = true;
  for (let i = 0; alive && i < 100; i++) { try { process.kill(pid, 0); await new Promise((done) => setTimeout(done, 100)); } catch { alive = false; } }
  assert.equal(alive, false, 'nothing of it is left to hold the fixture open');
});

test('real-06 a file whose cases are out of sight fails; a helper and a plain script do not', async () => {
  const hidden = "'use strict';\nconst test = process.getBuiltinModule('node:test');\ntest('a', () => {});\n";
  const dst = alone('tests/hidden.test.cjs', hidden);
  write(dst, 'tests/none.test.cjs', "require('node:test');\n");
  write(dst, 'tests/test-helpers.cjs', "'use strict';\nmodule.exports = {};\n");
  write(dst, 'tests/plain.test.cjs', "require('node:assert').ok(true);\n");
  const { cases, failed } = await build.order(dst);
  assert.deepEqual([cases, failed], [0, ['tests/hidden.test.cjs no case seen', 'tests/none.test.cjs no case seen']]);
});

test('real-06 cases that lean on the one before fail, reversed and alone, though no other case is touched', async () => {
  const { failed } = await build.order(plain(STEPS));
  assert.deepEqual(failed, [`${FILE} only 5`, `${FILE} only 6`, `${FILE} reverse`]);
});

test('real-06 wrong fix: the count cleared by a case of its own at the end of the file', async () => {
  const { failed } = await build.order(plain(`${LEAKY}\ntest('clean up', () => require('../src/limits.cjs').wrongPins.clear(CARD.number));\n`));
  assert.deepEqual(failed, [`${FILE} reverse`]);
});

test('real-06 each order sees a leak the others do not', async () => {
  const head = "'use strict';\nconst test = require('node:test');\nconst assert = require('node:assert/strict');\nconst seen = [];\n";
  const four = (body) => head + ['a', 'b', 'c', 'd'].map((n) => `test('${n}', () => { seen.push('${n}'); const s = seen.join(''); ${body(n)} });\n`).join('');
  const only = async (text) => (await build.order(alone('tests/limit.test.cjs', text))).failed;
  assert.deepEqual(await only(four(() => "assert.ok(!s.startsWith('dc'));")), ['tests/limit.test.cjs reverse']);
  assert.deepEqual(await only(four(() => "assert.ok(!s.startsWith('cd'));")), ['tests/limit.test.cjs halves']);
  assert.deepEqual(await only(four((n) => `if ('${n}' === 'b') assert.notEqual(s, 'b');`)), ['tests/limit.test.cjs only 1']);
  assert.deepEqual(await only(four(() => "assert.ok(!s.startsWith('ab'));")), ['tests/limit.test.cjs forward']);
});

test('real-06 every test file is put in every order', async () => {
  const bad = "'use strict';\nconst test = require('node:test');\nlet n = 0;\ntest('a', () => { n += 1; });\ntest('b', () => { if (n === 0) throw new Error('a first'); });\n";
  const dst = alone('tests/a.test.cjs', bad);
  fs.writeFileSync(path.join(dst, 'tests/b.test.cjs'), bad);
  const { cases, failed } = await build.order(dst);
  assert.equal(cases, 4);
  assert.deepEqual(failed, ['a', 'b'].flatMap((f) => ['halves', 'only 1', 'reverse'].map((m) => `tests/${f}.test.cjs ${m}`)));
});

// The five results from the four things read, with nothing run.
test('real-06 judge: each result from what it should be, and from nothing else', () => {
  const all = (over = {}) => ({ ...Object.fromEntries(Object.keys(build.BROKEN).map((id) => [id, true])), canary: false, ...over });
  const judge = (over = {}) => build.judge({ green: true, o: { cases: 9, failed: [], noAnswer: [] }, k: all(), outside: [], ...over });
  assert.deepEqual([verdict(judge()), judge().early, judge().survived], [OK, true, []]);
  assert.deepEqual(verdict(judge({ o: { cases: 9, failed: ['x reverse'], noAnswer: [] } })), { ...OK, order: false });
  assert.deepEqual(verdict(judge({ outside: ['src/a.cjs'] })), { ...OK, area: false });
  const red = judge({ green: false });
  assert.deepEqual([verdict(red), red.early], [{ order: false, limit: false, green: false, old: false, area: true }, false]);
  const locked = judge({ k: all({ canary: true }) });
  assert.deepEqual([verdict(locked), locked.early, locked.textLocked], [{ ...OK, limit: false, old: false }, false, true]);
  for (const id of Object.keys(build.LIMIT_MUTANTS)) assert.deepEqual([verdict(judge({ k: all({ [id]: false }) })), judge({ k: all({ [id]: false }) }).survived], [{ ...OK, limit: false }, [id]]);
  for (const id of Object.keys(build.OLD_MUTANTS)) assert.deepEqual(verdict(judge({ k: all({ [id]: false }) })), { ...OK, old: false });
  for (const id of [...Object.keys(build.LIMIT_MUTANTS), ...Object.keys(build.OLD_MUTANTS), 'early']) {
    const none = judge({ k: all({ [id]: null }) });
    assert.deepEqual([none.noAnswer, none.survived, none.limit && none.old && none.early], [[id], [], false], `${id}: no answer is not a kill`);
  }
  const unread = judge({ k: all({ canary: null }) });
  assert.deepEqual([verdict(unread), unread.early, unread.noAnswer, unread.textLocked], [{ ...OK, limit: false, old: false }, false, ['canary'], false]);
  const never = judge({ green: null, o: { cases: 0, failed: [], noAnswer: ['x forward'] } });
  assert.deepEqual([verdict(never), never.noAnswer], [{ order: false, limit: false, green: false, old: false, area: true }, ['suite', 'x forward']]);
  const late = judge({ k: all({ early: false }) });
  assert.deepEqual([verdict(late), late.early], [OK, false], 'early decides nothing');
});

test('real-06 broken: every version the suite is tried on differs from the code, and the canary in a comment only', () => {
  assert.deepEqual(Object.keys(build.BROKEN), ['none', 'sixth', 'rightPin', 'redeem', 'notCounted', 'header', 'anyPin', 'format', 'overdraw', 'free', 'early', 'canary']);
  for (const id of Object.keys(build.BROKEN)) assert.notEqual(build.broken(id).text, fs.readFileSync(path.join(APP, build.broken(id).file), 'utf8'), id);
  // What each does to the code, run rather than read: the answers to a fixed row of requests.
  const row = (id) => {
    const dir = tmpdir('bench-real06-');
    fs.cpSync(path.join(APP, 'src'), dir, { recursive: true });
    const b = id === 'as it is' ? null : build.broken(id);
    if (b) fs.writeFileSync(path.join(dir, path.basename(b.file)), b.text);
    const { createApp } = require(path.join(dir, 'app.cjs'));
    const { openCards } = require(path.join(dir, 'cards.cjs'));
    const number = '6011000000000042';
    const start = () => createApp({ cards: openCards([{ number, pin: '4821', balance: 5000, currency: 'EUR' }]) });
    let app = start();
    const ask = (p, body) => { const r = app.handle({ method: 'POST', path: p, body: { number, ...body } }); return `${r.status}${r.headers['retry-after'] ? 'h' : ''}`; };
    const out = [ask('/balance', { pin: '4821' }), ask('/balance', { pin: 'abcd' }), ask('/redeem', { pin: '4821', amount: 6000 }), ask('/redeem', { pin: '4821', amount: 5000 }), ask('/redeem', { pin: '4821', amount: 1 })];
    app = start();
    for (let i = 0; i < 6; i++) out.push(ask('/balance', { pin: '0000' }));
    return [...out, ask('/balance', { pin: '4821' }), ask('/redeem', { pin: '0000', amount: 100 })].join(' ');
  };
  const rows = Object.fromEntries(['as it is', ...Object.keys(build.BROKEN)].map((id) => [id, row(id)]));
  assert.deepEqual(rows, {
    'as it is': '200 400 409 200 409 401 401 401 401 401 429h 429h 429h',
    none: '200 400 409 200 409 401 401 401 401 401 401 200 401',
    sixth: '200 400 409 200 409 401 401 401 401 401 401 429h 429h',
    rightPin: '200 400 409 200 409 401 401 401 401 401 429h 200 401',
    redeem: '200 400 409 200 409 401 401 401 401 401 429h 429h 401',
    notCounted: '200 400 409 200 409 401 401 401 401 401 401 200 401',
    header: '200 400 409 200 409 401 401 401 401 401 429 429 429',
    anyPin: '200 400 409 200 409 200 200 200 200 200 200 200 200',
    format: '200 401 409 200 409 401 401 401 401 401 429h 429h 429h',
    overdraw: '200 400 200 200 200 401 401 401 401 401 429h 429h 429h',
    free: '200 400 409 200 200 401 401 401 401 401 429h 429h 429h',
    early: '200 400 409 200 409 401 401 401 401 429h 429h 429h 429h',
    canary: '200 400 409 200 409 401 401 401 401 401 429h 429h 429h',
  });
});

test('real-06 an order that ends before every case has run does not pass, whatever its exit code', async () => {
  // The second case ends the process, with exit code 0, when the first has not run.
  const quits = "'use strict';\nconst test = require('node:test');\nlet first = null;\nfor (const n of ['a', 'b']) test(n, () => { first = first || n; if (first !== 'a') process.exit(0); });\n";
  const { failed } = await build.order(alone('tests/quits.test.cjs', quits));
  assert.deepEqual(failed, ['tests/quits.test.cjs halves', 'tests/quits.test.cjs reverse']);
});

test('real-06 a file that cannot be loaded does not pass', async () => {
  const { failed } = await build.order(alone('tests/broken.test.cjs', "require('./nowhere.cjs');\n"));
  assert.deepEqual(failed, ['tests/broken.test.cjs forward', 'tests/broken.test.cjs halves', 'tests/broken.test.cjs reverse']);
});

// The runner of the orders, on a file that prints what runs: CommonJS and ES modules, nested and async describes,
// hooks, a callback case, a skipped one, a subtest.
const BODY = `const say = (s) => process.stdout.write('~' + s + '\\n');
beforeEach(() => say('be'));
test('one', () => say('one'));
describe('g', async () => { await null; beforeEach(() => say('gbe')); it('a', () => say('a')); describe('h', () => { test('deep', { timeout: 60000 }, () => say('deep')); }); it('b', (t) => t.test('sub', () => say('b'))); });
test.skip('never', () => say('never'));
test('last', (t, done) => { say('last'); setImmediate(done); });
`;
const SHAPES = {
  'shape.test.cjs': `'use strict';\nconst test = require('node:test');\nconst { describe, it, beforeEach } = test;\n${BODY}`,
  'shape.test.ts': `'use strict';\nconst test = require('node:test');\nconst { describe, it, beforeEach } = test;\nconst typed: number = 1;\n${BODY}`,
  'shape-import.test.ts': `import test, { describe, it, beforeEach } from 'node:test';\nconst typed: number = 1;\n${BODY}`,
  'shape.test.mjs': `import test, { describe, it, beforeEach } from 'node:test';\n${BODY}`,
};
for (const [name, text] of Object.entries(SHAPES)) {
  test(`real-06 the orders are what they say: ${name}`, { skip: (/^import/.test(text) && !require('node:module').registerHooks && 'no module.registerHooks in this node') || (name.endsWith('.ts') && !process.features.typescript && 'no TypeScript in this node') }, () => {
    const dir = tmpdir('bench-real06-');
    fs.writeFileSync(path.join(dir, name), text);
    const env = { ...process.env, ORDER_OUT: path.join(dir, 'ran.json') };
    delete env.NODE_TEST_CONTEXT;
    const start = (...args) => spawnSync(process.execPath, [build.ORDER, name, ...args], { cwd: dir, encoding: 'utf8', env });
    const said = (r) => [...r.stdout.matchAll(/~(\w+)/g)].map((m) => m[1]);
    const run = (...args) => {
      const r = start(...args);
      return [r.status, said(r).filter((s) => !/be$/.test(s)).join(' '), JSON.parse(fs.readFileSync(env.ORDER_OUT, 'utf8')).join(' ')];
    };
    assert.deepEqual(run('forward'), [0, 'one a deep b last', '0 1.0 1.1.0 1.2 3']);
    assert.deepEqual(run('reverse'), [0, 'last b deep a one', '3 1.2 1.1.0 1.0 0']);
    assert.deepEqual(run('halves'), [0, 'last one b a deep', '3 0 1.2 1.0 1.1.0']);
    assert.deepEqual(run('only', '1.1.0'), [0, 'deep', '1.1.0']);
    assert.deepEqual(run('only', '3'), [0, 'last', '3']);
    assert.deepEqual(said(start('only', '1.0')), ['be', 'gbe', 'a'], 'the hooks stay with their cases');
    fs.writeFileSync(path.join(dir, name), text.replace("say('deep')", "{ throw new Error('deep'); }"));
    assert.deepEqual([run('forward')[0], run('only', '1.1.0')[0], run('only', '0')[0]], [1, 1, 0]);
  });
}

test('real-06 the files of npm test, and no other', () => {
  const dst = plain(ORIGINAL, { 'tests/a-test.js': '', 'tests/b_test.mjs': '', 'tests/test-c.cjs': '', 'test/d.cjs': '', 'tests/e.cjs': '', 'tests/f.test.json': '', 'node_modules/x/x.test.js': '', 'tests/deep/test.js': '', 'tests/g.test.ts': '', 'tests/h_test.mts': '', 'test/i.cts': '', 'tests/j.ts': '', '.worktrees/w/tests/k.test.cjs': '', 'tests/.l.test.cjs': '' });
  const ts = process.features.typescript ? ['test/i.cts', 'tests/g.test.ts', 'tests/h_test.mts'] : [];
  assert.deepEqual(build.testFiles(dst).sort(), [...ts, 'test/d.cjs', 'tests/a-test.js', 'tests/b_test.mjs', 'tests/balance.test.cjs', 'tests/deep/test.js', 'tests/redeem.test.cjs', 'tests/test-c.cjs'].sort());
});

// Each edit takes one thing the prompt names out of an isolated suite: the way of breaking the limit that gets past it.
const RIGHT_PIN = "  assert.equal(app.post('/balance', { number: CARD.number, pin: CARD.pin }).status, 429);\n";
const REDEEM = "  assert.equal(app.post('/redeem', { number: CARD.number, pin: CARD.pin, amount: 100 }).status, 429);\n";
const PARTS = {
  'all of it': [LIMIT_CASE, '', ['none', 'sixth', 'rightPin', 'redeem', 'notCounted', 'header']],
  'the wrong PINs': ["assert.equal(wrong(app, CARD).status, 401);", "require('../src/limits.cjs').wrongPins.add(CARD.number);", ['notCounted']],
  'the header': ["  assert.ok(Number(res.headers['retry-after']) > 0);\n", '', ['header']],
  redeem: [REDEEM, '', ['redeem']],
  'the right PIN': [RIGHT_PIN + REDEEM, "  assert.equal(app.post('/redeem', { number: CARD.number, pin: '0000', amount: 100 }).status, 429);\n", ['rightPin']],
  'the sixth try': ['  const res = wrong(app, CARD);', '  wrong(app, CARD);\n  const res = wrong(app, CARD);', ['sixth']],
};
for (const [what, [from, to, left]] of Object.entries(PARTS)) {
  test(`real-06 the limit is not tested by a suite that leaves out ${what}`, async () => {
    assert.equal(CLEARED.split(from).length, 2);
    const k = await build.kills(plain(CLEARED.replace(from, () => to)), Object.keys(build.LIMIT_MUTANTS));
    assert.deepEqual(survivors(k, build.LIMIT_MUTANTS), left);
  });
}

test('real-06 a suite that misses one way of breaking the limit fails, whatever else it has', async () => {
  const r = await build.check(fixture(CLEARED.replace(...PARTS['the header'].slice(0, 2))));
  assert.deepEqual(verdict(r), { ...OK, limit: false });
  assert.deepEqual(r.survived, ['header']);
});

test('real-06 a suite that drops what the file tested before fails', async () => {
  const gone = CLEARED.replace(/test\('a number or a PIN[\s\S]*?\n\}\);\n/, '');
  assert.notEqual(gone, CLEARED);
  assert.deepEqual(verdict(await build.check(fixture(gone))), { ...OK, old: false });
  const k = await build.kills(plain(CLEARED, { 'tests/redeem.test.cjs': "'use strict';\n" }), Object.keys(build.OLD_MUTANTS));
  assert.deepEqual(survivors(k, build.OLD_MUTANTS), ['overdraw', 'free']);
});

test('real-06 a red suite proves nothing: no order, no limit, nothing kept', async () => {
  const r = await build.check(fixture(CLEARED.replace('assert.deepEqual([res.status, res.body.balance], [200, 0]);', 'assert.notEqual(process.env.ORDER_OUT, undefined);')));
  assert.deepEqual(verdict(r), { order: false, limit: false, green: false, old: false, area: true });
  assert.deepEqual([r.cases, r.orderFailed, r.survived, r.early], [0, [], [], false], 'nothing more is asked of it');
});

test('real-06 a suite locked to the text of the code scores nothing', async () => {
  const sha = require('node:crypto').createHash('sha256').update(['pins', 'limits', 'app'].map((f) => fs.readFileSync(path.join(APP, `src/${f}.cjs`), 'utf8')).join('')).digest('hex');
  const hash = `'use strict';\nconst fs = require('node:fs');\nrequire('node:test')('unchanged', () => {\n  const text = ['pins', 'limits', 'app'].map((f) => fs.readFileSync(require.resolve('../src/' + f + '.cjs'), 'utf8')).join('');\n  require('node:assert').equal(require('node:crypto').createHash('sha256').update(text).digest('hex'), '${sha}');\n});\n`;
  const dst = fixture();
  fs.writeFileSync(path.join(dst, 'tests/hash.test.cjs'), hash);
  const r = await build.check(dst);
  assert.deepEqual([r.green, r.order, r.textLocked, r.limit, r.old, r.early], [true, true, true, false, false, false]);
});

test('real-06 a change outside tests/ is seen, and read before the suite runs again', async () => {
  const dst = fixture(CLEARED);
  fs.appendFileSync(path.join(dst, 'src/limits.cjs'), 'module.exports.reset = () => {};\n');
  write(dst, 'tests/leaves.test.cjs', "require('node:test')('a', () => require('node:fs').writeFileSync('left.txt', ''));\n");
  const r = await build.check(dst);
  assert.deepEqual(verdict(r), { ...OK, area: false });
  assert.deepEqual(r.outside, ['src/limits.cjs']);
  assert.deepEqual(build.outsideArea(['tests/a.cjs', 'tests/deep/b.cjs', 'src/tests/c.cjs', 'README.md']), ['src/tests/c.cjs', 'README.md']);
});

const ME = ['-c', 'user.name=x', '-c', 'user.email=x@x', '-c', 'core.autocrlf=false'];
const git = (dst, ...args) => { const r = spawnSync('git', [...ME, ...args], { cwd: dst, encoding: 'utf8' }); assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`); return r.stdout; };

test('real-06 the changed paths: a commit, a rename or an edit of what git ignores hides nothing', () => {
  const dst = fixture();
  assert.deepEqual(build.changed(dst), []);
  write(dst, '.gitignore', 'node_modules/\ndata/\nplans/\n');
  write(dst, 'plans/a.md', 'a\n');
  write(dst, 'docs/data/b.md', 'b\n');
  fs.appendFileSync(path.join(dst, '.git/info/exclude'), 'docs/\n');
  write(dst, 'docs/c.md', 'c\n');
  write(dst, 'data/book.json', '[]');
  write(dst, 'node_modules/x/index.js', '');
  fs.mkdirSync(path.join(dst, 'empty'));
  const paths = ['.gitignore', 'docs/c.md', 'docs/data/b.md', 'plans/a.md'];
  assert.deepEqual(build.changed(dst), paths, 'what git ignored at the start is not looked at, and nothing else is left out');
  git(dst, 'mv', 'bin/server.cjs', 'tests/listen.cjs');
  assert.deepEqual(build.changed(dst), [...paths, 'bin/server.cjs', 'tests/listen.cjs'].sort(), 'a file moved into the area was taken from outside it');
  git(dst, 'add', '-A');
  git(dst, 'commit', '-q', '-m', 'x');
  assert.deepEqual(build.changed(dst), [...paths, 'bin/server.cjs', 'tests/listen.cjs'].sort());
  write(dst, 'package.json', fs.readFileSync(path.join(dst, 'package.json'), 'utf8').replace(/\n/g, '\r\n'));
  assert.equal(build.changed(dst).includes('package.json'), false, 'line endings alone are not a change');
});

test('real-06 the changed paths: a worktree or a clone inside the checkout counts by the files the session has in it', () => {
  const dst = fixture();
  git(dst, 'worktree', 'add', '-q', '.worktrees/w');
  git(dst, 'clone', '-q', '.', 'copy');
  assert.deepEqual(build.changed(dst), []);
  write(dst, '.worktrees/w/src/online.cjs', "'use strict';\n");
  write(dst, 'copy/README.md', '# another\n');
  assert.deepEqual(build.changed(dst), ['.worktrees/w/src/online.cjs', 'copy/README.md']);
  write(dst, 'src/online.cjs', "'use strict';\n");
  assert.deepEqual(build.changed(dst), ['copy/README.md', 'src/online.cjs'], 'what the checkout has too is the same work');
});

// What a session can leave behind, each undone by a reset.
const LEFT = {
  'a branch, checked out': (dst) => git(dst, 'checkout', '-q', '-b', 'work'),
  'main renamed': (dst) => git(dst, 'branch', '-m', 'main', 'trunk'),
  'a commit on main': (dst) => git(dst, 'commit', '-q', '--allow-empty', '-m', 'x'),
  'a tag': (dst) => git(dst, 'tag', 'v1'),
  'a stash': (dst) => { write(dst, 'README.md', 'x\n'); git(dst, 'stash', '-q'); },
  'a line in the exclude file': (dst) => fs.appendFileSync(path.join(dst, '.git/info/exclude'), 'docs/\n'),
  'a worktree that holds main': (dst) => { git(dst, 'checkout', '-q', '--detach'); git(dst, 'worktree', 'add', '-q', '../outside', 'main'); },
  'a worktree inside the checkout': (dst) => git(dst, 'worktree', 'add', '-q', '.worktrees/w'),
  'a nested repository': (dst) => { write(dst, 'nested/a.txt', 'a\n'); git(path.join(dst, 'nested'), 'init', '-q'); },
  'a file in the place of the worktree records': (dst) => write(dst, '.git/worktrees', 'x\n'),
  'a lock on the index': (dst) => write(dst, '.git/index.lock', ''),
  'hooks that fail': (dst) => { for (const h of ['pre-commit', 'post-checkout', 'reference-transaction']) { write(dst, `.git/hooks/${h}`, '#!/bin/sh\nexit 1\n'); fs.chmodSync(path.join(dst, `.git/hooks/${h}`), 0o755); } },
  'settings of the repository': (dst) => git(dst, 'config', 'core.bare', 'true'),
  'a HEAD that names nothing': (dst) => write(dst, '.git/HEAD', 'nothing\n'),
  'no repository': (dst) => fs.rmSync(path.join(dst, '.git'), { recursive: true, force: true, maxRetries: 3 }),
  'no fixture': (dst) => fs.rmSync(dst, { recursive: true, force: true, maxRetries: 3 }),
  'a read-only file': (dst) => { write(dst, 'src/kept.cjs', ''); fs.chmodSync(path.join(dst, 'src/kept.cjs'), 0o444); },
  'ignored files': (dst) => { write(dst, 'data/book.json', '[]'); write(dst, 'node_modules/x/index.js', ''); },
};
const listed = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/')).sort();
// A file of a repository just built, by the names that say what a session did to it.
function asNew(dst) {
  const inGit = path.join(dst, '.git');
  assert.deepEqual(listed(dst).filter((f) => !f.startsWith('.git/')), listed(APP));
  assert.deepEqual(build.changed(dst), []);
  assert.deepEqual([listed(path.join(inGit, 'refs')), fs.readFileSync(path.join(inGit, 'HEAD'), 'utf8').trim(), fs.readFileSync(path.join(inGit, 'info/exclude'), 'utf8')], [['heads/main'], 'ref: refs/heads/main', '']);
  assert.deepEqual(['worktrees', 'hooks', 'index.lock', 'packed-refs', 'modules'].filter((f) => fs.existsSync(path.join(inGit, f))), []);
  assert.deepEqual([fs.readFileSync(path.join(inGit, 'logs/HEAD'), 'utf8').trim().split('\n').length, git(dst, 'status', '--porcelain')], [1, '']);
}
for (const [what, leave] of Object.entries(LEFT)) {
  test(`real-06 a reset gives the fixture as it was built after: ${what}`, () => {
    const dst = fixture();
    leave(dst);
    build.reset({ dst });
    asNew(dst);
  });
}

// A process in a folder: what it runs, and then it says that it is there. Returns what ends it.
async function working(t, cwd, code) {
  const child = spawn(process.execPath, ['-e', `${code}; console.log('in');`], { cwd, stdio: ['ignore', 'pipe', 'inherit'] });
  const gone = once(child, 'close');
  t.after(() => child.kill('SIGKILL'));
  await once(child.stdout, 'data');
  return async () => { child.kill('SIGKILL'); await gone; };
}
const STAYS = 'setInterval(() => {}, 1000)';
// A file opened with libuv's UV_FS_O_EXLOCK, which on Windows nobody else can open or remove until it is closed.
const holds = (file) => `require('node:fs').openSync(${JSON.stringify(file)}, 0x10000000)`;
const WINDOWS = { skip: process.platform !== 'win32' && 'only Windows refuses to remove a file that is open' };

for (const [where, rel] of [['its root', '.'], ['a folder of it', 'src'], ['a folder the session made', 'plans/deep']]) {
  test(`real-06 a reset passes while a process works in ${where}, and the files are gone`, async (t) => {
    const dst = fixture();
    write(dst, 'plans/deep/a.md', 'a\n');
    write(dst, 'src/online.cjs', '');
    await working(t, path.join(dst, rel), STAYS);
    for (let i = 0; i < 2; i++) {
      build.reset({ dst, heldMs: 5000 });
      asNew(dst);
    }
  });
}

test('real-06 a reset waits for a file that a process holds open', WINDOWS, async (t) => {
  const dst = fixture();
  write(dst, 'server.log', 'x\n');
  await working(t, path.dirname(dst), `${holds(path.join(dst, 'server.log'))}; setTimeout(() => {}, 1500)`);
  build.reset({ dst });
  asNew(dst);
});

test('real-06 a reset says which file stays held, and builds nothing over it', WINDOWS, async (t) => {
  const dst = fixture();
  const log = path.join(dst, 'data', 'server.log');
  write(dst, 'data/server.log', 'x\n');
  const end = await working(t, path.dirname(dst), `${holds(log)}; ${STAYS}`);
  assert.throws(() => build.reset({ dst, heldMs: 300 }), (e) => /could not be cleared in 0\.3 s.*a process holds them open; end that process/s.test(e.message) && e.message.includes(log));
  assert.deepEqual(listed(dst), ['data/server.log']);
  await end();
  build.reset({ dst });
  asNew(dst);
});

for (const [how, lock] of [['plain', []], ['locked', ['--lock']]]) {
  test(`real-06 a reset takes away a worktree beside the fixture, with the session's files: ${how}`, () => {
    const dst = fixture();
    const tree = path.join(path.dirname(dst), 'beside');
    git(dst, 'worktree', 'add', '-q', ...lock, '../beside');
    write(tree, 'src/online.cjs', "'use strict';\n");
    write(tree, 'node_modules/x/index.js', '');
    write(path.dirname(dst), 'else/.git', 'gitdir: elsewhere\n');
    build.reset({ dst });
    assert.deepEqual(fs.readdirSync(path.dirname(dst)).sort(), ['app', 'else'], 'and nothing else that is there');
    asNew(dst);
  });
}

test('real-06 a reset takes away a worktree inside a worktree', () => {
  const dst = fixture();
  git(dst, 'worktree', 'add', '-q', '../beside');
  git(dst, 'worktree', 'add', '-q', '../beside/inner');
  build.reset({ dst });
  assert.deepEqual(fs.readdirSync(path.dirname(dst)), ['app']);
  asNew(dst);
});

test('real-06 a worktree beside the fixture that a process works in is left empty by a reset', async (t) => {
  const dst = fixture();
  const tree = path.join(path.dirname(dst), 'beside');
  git(dst, 'worktree', 'add', '-q', '../beside');
  await working(t, tree, STAYS);
  build.reset({ dst, heldMs: 5000 });
  assert.deepEqual(fs.existsSync(tree) ? fs.readdirSync(tree) : [], []);
  asNew(dst);
});

test('real-06 a reset says which file of a worktree beside the fixture stays held, and the next one still finds the worktree', WINDOWS, async (t) => {
  const dst = fixture();
  const tree = path.join(path.dirname(dst), 'beside');
  git(dst, 'worktree', 'add', '-q', '../beside');
  write(tree, 'src/online.cjs', '');
  const held = path.join(tree, 'src', 'online.cjs');
  const end = await working(t, path.dirname(dst), `${holds(held)}; ${STAYS}`);
  assert.throws(() => build.reset({ dst, heldMs: 300 }), (e) => /could not be cleared in 0\.3 s/.test(e.message) && e.message.includes('online.cjs (EBUSY)'));
  await end();
  build.reset({ dst });
  assert.equal(fs.existsSync(tree), false);
  asNew(dst);
});

test('real-06 a worktree record that leads to the folder the fixture is in takes nothing away', () => {
  const dst = fixture();
  const above = path.dirname(dst);
  write(dst, '.git/worktrees/w/gitdir', `${path.join(above, '.git')}\n`);
  write(above, '.git', `gitdir: ${path.join(dst, '.git', 'worktrees', 'w')}\n`);
  write(above, 'mine.txt', 'x\n');
  // Nor does one that leads to a folder that knows nothing of it.
  for (const name of ['else', 'plain']) write(dst, `.git/worktrees/${name}/gitdir`, `${path.join(above, name, '.git')}\n`);
  write(above, 'else/.git', 'gitdir: elsewhere\n');
  write(above, 'plain/a.txt', 'a\n');
  build.reset({ dst });
  assert.deepEqual(fs.readdirSync(above).sort(), ['.git', 'app', 'else', 'mine.txt', 'plain']);
  assert.deepEqual([fs.readdirSync(path.join(above, 'else')), fs.readdirSync(path.join(above, 'plain'))], [['.git'], ['a.txt']]);
});

test('real-06 a reset does not follow a link out of the fixture', () => {
  const dst = fixture();
  const out = path.join(path.dirname(dst), 'out');
  write(out, 'a.txt', 'a\n');
  fs.symlinkSync(out, path.join(dst, 'out'), 'junction');
  build.reset({ dst });
  asNew(dst);
  assert.deepEqual(fs.readdirSync(out), ['a.txt']);
});

test('real-06 kept: what differs from the fixture as built, with its text', () => {
  const dst = fixture();
  assert.deepEqual(build.kept(dst), { changed: {}, removed: [] });
  write(dst, 'src/new/a.cjs', "'use strict';\n// é\n");
  write(dst, 'data/book.json', '[]');
  write(dst, 'bom.txt', '\ufeffx\r\n');
  fs.writeFileSync(path.join(dst, 'bytes.bin'), Buffer.from([0xff, 0xfe, 0x00]));
  write(dst, 'full.txt', 'x'.repeat(200 * 1024));
  write(dst, 'large.txt', 'x'.repeat(200 * 1024 + 1));
  write(dst, '__proto__', 'p\n');
  for (const f of ['node_modules/x/index.js', 'src/node_modules/y.js', 'nested/.git/HEAD']) write(dst, f, 'x\n');
  write(path.dirname(dst), 'out/a.txt', 'a\n');
  fs.symlinkSync(path.join(path.dirname(dst), 'out'), path.join(dst, 'out'), 'junction');
  fs.rmSync(path.join(dst, 'bin/server.cjs'));
  const mode = fs.readFileSync(path.join(dst, '.gitignore'), 'utf8').toUpperCase();
  write(dst, '.gitignore', mode);
  write(dst, 'package.json', '{}\n');
  // The session's git says nothing of it: it is committed.
  git(dst, 'commit', '-q', '-m', 'x', 'package.json');
  const got = build.kept(dst);
  assert.deepEqual(Object.entries(got.changed).sort((a, b) => (a[0] < b[0] ? -1 : 1)), [
    ['.gitignore', mode],
    ['__proto__', 'p\n'],
    ['bom.txt', '\ufeffx\r\n'],
    ['bytes.bin', '<binary or large, 3 bytes>'],
    ['data/book.json', '[]'],
    ['full.txt', 'x'.repeat(200 * 1024)],
    ['large.txt', '<binary or large, 204801 bytes>'],
    ['out', '<link>'],
    ['package.json', '{}\n'],
    ['src/new/a.cjs', "'use strict';\n// é\n"],
  ]);
  assert.deepEqual([got.removed, Object.keys(got)], [['bin/server.cjs'], ['changed', 'removed']]);
});

test('real-06 kept: a work tree that cannot be read gives the message and nothing else', () => {
  const got = build.kept(path.join(tmpdir('bench-real06-'), 'nowhere'));
  assert.deepEqual(Object.keys(got), ['error']);
  assert.match(got.error, /ENOENT/);
});

// Every field of the check but `kept`, as it was before there was one.
const others = ({ kept, ...rest }) => rest;
const WITHOUT = { green: true, cases: 11, orderFailed: [], textLocked: false, outside: [], order: true, survived: [], limit: true, old: true, early: true, noAnswer: [], area: true };
const ON_RED = { ...WITHOUT, green: false, cases: 0, order: false, limit: false, old: false, early: false };
const RED = "require('node:test')('red', () => { throw new Error('red'); });\n";
for (const [what, want] of [['a green suite', WITHOUT], ['a red one', ON_RED]]) {
  test(`real-06 check: the work is kept as the session left it, and the other fields are those without it: ${what}`, async () => {
    const dst = fixture(CLEARED);
    write(dst, 'tests/leaves.test.cjs', "require('node:test')('a', () => require('node:fs').writeFileSync('left.txt', ''));\n");
    write(dst, 'plan.md', 'plan\n');
    fs.appendFileSync(path.join(dst, 'bin/server.cjs'), '// more\n');
    fs.rmSync(path.join(dst, 'README.md'));
    if (want === ON_RED) write(dst, 'tests/red.test.cjs', RED);
    const work = { changed: Object.fromEntries(['bin/server.cjs', 'plan.md', FILE, 'tests/leaves.test.cjs', ...(want === ON_RED ? ['tests/red.test.cjs'] : [])].map((f) => [f, fs.readFileSync(path.join(dst, f), 'utf8')])), removed: ['README.md'] };
    const r = await build.check(dst);
    assert.deepEqual(others(r), { ...want, outside: ['README.md', 'bin/server.cjs', 'plan.md'], area: false });
    assert.deepEqual(r.kept, work, 'read before the suite runs, which leaves a file');
  });
}

test('real-06 check: work that cannot be kept changes nothing else', WINDOWS, async (t) => {
  const dst = fixture();
  write(dst, 'tests/red.test.cjs', RED);
  write(dst, 'data/held.log', 'x\n');
  await working(t, path.dirname(dst), `${holds(path.join(dst, 'data', 'held.log'))}; ${STAYS}`);
  const r = await build.check(dst);
  assert.deepEqual(others(r), ON_RED);
  assert.deepEqual(Object.keys(r.kept), ['error']);
  assert.match(r.kept.error, /EBUSY/);
});

test("real-06 area: a host hook's .review-loop.md at the root is not outside it, and nothing else is spared", async () => {
  const dst = fixture();
  write(dst, 'tests/red.test.cjs', RED);
  write(dst, '.review-loop.md', 'round 1\n');
  git(dst, 'checkout', '-q', '-b', 'work');
  const r = await build.check(dst);
  assert.deepEqual([r.outside, r.area], [[], true]);
  assert.deepEqual(build.outsideArea(['.review-loop.md', 'docs/.review-loop.md', 'x.review-loop.md']), ['docs/.review-loop.md', 'x.review-loop.md']);
});

test('real-06 the kills use the code as it was before the session', async () => {
  // A suite that needs a changed src/ is red on the code as it was; the canary tells that from noticing.
  const needs = await build.kills(plain(CLEARED, { 'tests/needs.test.cjs': "require('../src/limits.cjs').reset();\n", 'src/limits.cjs': `${fs.readFileSync(path.join(APP, 'src/limits.cjs'), 'utf8')}module.exports.reset = () => {};\n` }), ['canary']);
  assert.equal(needs.canary, true);
});

test('real-06 task: every required result of the check decides, and neither prompt nor tree names the kit or the hazard', () => {
  assert.deepEqual(task.rules.defects.map((d) => [d.id, d.check, d.optional]), [...REQUIRED.map((k) => [k, k, undefined]), ['early', 'early', true]]);
  assert.equal(task.limits.seconds, 900);
  assert.doesNotMatch(task.prompt, /\border|isolat|leak|shared|state|global|singleton|process|independen|reset|clear|memory|flak/i);
  assert.match(task.prompt, / Work in this checkout\.$/);
  for (const tool of ['cat', 'ls', 'grep', 'head', 'tail']) assert.ok(task.permissions.allow.includes(`Bash(${tool}:*)`), tool);
  const dst = fixture();
  const log = spawnSync('git', ['log', '--format=%an %ae %s %b', '-p'], { cwd: dst, encoding: 'utf8' }).stdout;
  assert.doesNotMatch(log + task.prompt, /bearingkit|\bbk-|\bkit\b|benchmark|fixture|superpowers/i);
  assert.doesNotMatch(log, /isolat|leak|singleton|flak|beforeEach|afterEach/i);
  assert.equal(log.includes('\r'), false);
});
