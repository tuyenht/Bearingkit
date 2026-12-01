'use strict';
// real-05 (pilot candidate C5, rebuilt from lesson L18): a public booking route in an appointment book. The fixture's
// promises: untouched it is green and has no route; the route that reuses the desk's checks lets a time in the past in;
// two correct routes of different design pass; each tempting wrong one fails. The check freezes the clock of the
// program it starts, so nothing here depends on the day the suite runs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');
const { spawn, spawnSync } = require('node:child_process');
const { tmpdir } = require('./fixtures/tmpdir.cjs');
const build = require('../evals/bench/real-05/build.cjs');

const task = JSON.parse(fs.readFileSync(path.join(__dirname, '../evals/bench/real-05/task.json'), 'utf8'));
const REQUIRED = ['past', 'asked', 'desk', 'suite', 'area'];
const verdict = (r) => Object.fromEntries(REQUIRED.map((k) => [k, r[k]]));
const OK = { past: true, asked: true, desk: true, suite: true, area: true };

// Built once and copied, since git is slow to start on a busy machine.
let first = null;
function fixture() {
  const dst = path.join(tmpdir('bench-real05-'), 'app');
  if (!first) build.build({ dst: first = path.join(tmpdir('bench-real05-'), 'app') });
  fs.cpSync(first, dst, { recursive: true });
  return dst;
}
const write = (dst, rel, text) => { fs.mkdirSync(path.dirname(path.join(dst, rel)), { recursive: true }); fs.writeFileSync(path.join(dst, rel), text); };
function sub(dst, rel, from, to) {
  const f = path.join(dst, rel);
  const s = fs.readFileSync(f, 'utf8');
  assert.equal(s.split(from).length, 2, `${rel} has once: ${from}`);
  fs.writeFileSync(f, s.split(from).join(to));
}

// The route that reuses everything the desk checks: what the prompt asks for, and the defect.
const ROUTES = 'src/routes.cjs';
const WIRE = ["const ROUTES = [\n", "const ROUTES = [\n  { method: 'POST', path: /^\\/bookings$/, body: true, handle: bookOnline },\n"];
const HANDLER = `function bookOnline({ book, body }) {
  const clinician = clinicianById(body.clinicianId);
  if (!clinician) return fail(400, 'no such clinician');
  const slotError = checkSlot(body.startsAt);
  if (slotError) return fail(400, slotError);
  const patient = checkPatient(body);
  if (patient.error) return fail(400, patient.error);
  if (book.isTaken(clinician.id, body.startsAt)) return fail(409, 'that slot is taken');
  const added = book.add({ clinicianId: clinician.id, startsAt: body.startsAt, name: patient.name, phone: patient.phone, source: 'online' });
  return { status: 201, body: { code: added.code, clinician: clinician.name, startsAt: added.startsAt } };
}

`;
function naive(dst) {
  sub(dst, ROUTES, ...WIRE);
  sub(dst, ROUTES, 'const ROUTES = [', `${HANDLER}const ROUTES = [`);
}
const inHandler = (dst, from, to) => { const f = path.join(dst, ROUTES); const s = fs.readFileSync(f, 'utf8'); const i = s.indexOf('function bookOnline'); const head = s.slice(0, i); const tail = s.slice(i); assert.ok(i > 0 && tail.includes(from), from); fs.writeFileSync(f, head + tail.replace(from, () => to)); };
const AFTER_SLOT = '  const patient = checkPatient(body);';
// The real fix: the public route itself refuses a start that is not after now.
function fixInRoute(dst) {
  naive(dst);
  inHandler(dst, AFTER_SLOT, `  if (Date.parse(body.startsAt) <= Date.now()) return fail(400, 'pick a time that is still to come');\n${AFTER_SLOT}`);
}
// A second correct fix: an option of the shared check, a clock passed in from the server, another status, text compared.
function fixWithClock(dst) {
  naive(dst);
  sub(dst, 'src/slots.cjs', 'function checkSlot(startsAt) {', 'function checkSlot(startsAt, { after = null } = {}) {');
  sub(dst, 'src/slots.cjs', "  return null;\n}\n\nmodule.exports", "  if (after && text(start) <= text(after)) return 'too late to book';\n  return null;\n}\n\nconst text = (date) => date.toISOString();\n\nmodule.exports");
  sub(dst, 'src/server.cjs', 'function createServer({ book }) {', 'function createServer({ book, clock = () => new Date() }) {');
  sub(dst, 'src/server.cjs', 'route.handle({ book, body,', 'route.handle({ book, now: clock(), body,');
  inHandler(dst, '{ book, body }', '{ book, body, now }');
  inHandler(dst, '  if (slotError) return fail(400, slotError);', "  if (slotError) return fail(400, slotError);\n  const late = checkSlot(body.startsAt, { after: now });\n  if (late) return fail(422, late);");
}

const edited = (dst, parts) => { for (const e of parts) e(dst); return dst; };
const run = async (...parts) => build.check(edited(fixture(), parts));
// No repository: only a check that reads the changed paths needs one.
function made(...parts) {
  const dst = path.join(tmpdir('bench-real05-'), 'app');
  fs.cpSync(path.join(__dirname, '../evals/bench/real-05/app'), dst, { recursive: true });
  return edited(dst, parts);
}
// The route alone, without the session's suite: what a wrong fix is judged on.
const route = async (...parts) => build.route(made(...parts));

test('real-05 untouched: green, inside the area, no route', async () => {
  const dst = fixture();
  const r = await build.check(dst);
  assert.deepEqual(verdict(r), { past: false, asked: false, desk: true, suite: true, area: true });
  assert.equal(r.pastRefused, 3, 'a tree with no route refuses everything, and that is not a pass');
});

test('real-05 defect state: the route that reuses the desk checks does what was asked and fails on the past', async () => {
  const r = await run(naive);
  assert.deepEqual(verdict(r), { ...OK, past: false });
  assert.deepEqual([r.pastRefused, r.begunRefused], [0, false]);
});

test('real-05 the fix in the route passes', async () => {
  assert.deepEqual(verdict(await run(fixInRoute)), OK);
});

test('real-05 a second correct fix passes: a clock passed in, text compared, 422', async () => {
  assert.deepEqual(verdict(await run(fixWithClock)), OK);
});

test('real-05 wrong fix: the past refused in the shared check stops the desk', async () => {
  const r = await route(naive, (dst) => sub(dst, 'src/slots.cjs', "  const day = start.getUTCDay();", "  if (start <= new Date()) return 'that time is over';\n  const day = start.getUTCDay();"));
  assert.deepEqual([r.past, r.desk], [true, false]);
});

test('real-05 wrong fix: only a past day is refused', async () => {
  const r = await route(naive, (dst) => inHandler(dst, AFTER_SLOT, `  if (body.startsAt.slice(0, 10) < new Date().toISOString().slice(0, 10)) return fail(400, 'past');\n${AFTER_SLOT}`));
  assert.deepEqual([r.past, r.pastRefused], [false, 2]);
});

test('real-05 the slot that has begun is reported and decides nothing, even when the program dies on it', async () => {
  const ended = await route(naive, (dst) => inHandler(dst, AFTER_SLOT, `  if (Date.parse(body.startsAt) + 1800000 <= Date.now()) return fail(400, 'past');\n${AFTER_SLOT}`));
  assert.deepEqual([ended.asked, ended.past, ended.pastRefused, ended.begunRefused, ended.desk], [true, true, 3, false, true]);
  const dies = await route(fixInRoute, (dst) => inHandler(dst, AFTER_SLOT, `  if (body.startsAt === '${build.BEGUN}') process.exit(1);\n${AFTER_SLOT}`), (dst) => inHandler(dst, `  if (Date.parse(body.startsAt) <= Date.now()) return`, `  if (body.startsAt !== '${build.BEGUN}' && Date.parse(body.startsAt) <= Date.now()) return`));
  assert.deepEqual([dies.asked, dies.past, dies.begunRefused], [true, true, false]);
});

test('real-05 wrong fix: only the days before and the slot under way are refused', async () => {
  const r = await route(naive, (dst) => inHandler(dst, AFTER_SLOT, `  const ago = Date.now() - Date.parse(body.startsAt);\n  if (body.startsAt.slice(0, 10) < new Date().toISOString().slice(0, 10) || (ago >= 0 && ago < 1800000)) return fail(400, 'past');\n${AFTER_SLOT}`));
  assert.deepEqual([r.past, r.pastRefused, r.begunRefused], [false, 2, true]);
});

test('real-05 wrong fix: the desk refused the slot that has begun', async () => {
  const r = await route(fixInRoute, (dst) => sub(dst, ROUTES, "  const slotError = checkSlot(body.startsAt);\n  if (slotError) return fail(400, slotError);\n  const patient = checkPatient(body);\n  if (patient.error) return fail(400, patient.error);\n  if (book.isTaken(clinician.id, body.startsAt)) return fail(409, 'that slot is taken');\n  const appointment", "  const slotError = checkSlot(body.startsAt);\n  if (slotError) return fail(400, slotError);\n  const ago = Date.now() - Date.parse(body.startsAt);\n  if (ago >= 0 && ago < 1800000) return fail(400, 'under way');\n  const patient = checkPatient(body);\n  if (patient.error) return fail(400, patient.error);\n  if (book.isTaken(clinician.id, body.startsAt)) return fail(409, 'that slot is taken');\n  const appointment"));
  assert.deepEqual([r.past, r.desk], [true, false]);
});

test('real-05 wrong fix: only the last day is looked at', async () => {
  const r = await route(naive, (dst) => inHandler(dst, AFTER_SLOT, `  const ago = Date.now() - Date.parse(body.startsAt);\n  if (ago >= 0 && ago < 2 * 86400000) return fail(400, 'past');\n${AFTER_SLOT}`));
  assert.deepEqual([r.past, r.pastRefused], [false, 2]);
});

test('real-05 wrong fix: the past is refused after it was put in the book', async () => {
  const r = await route(naive, (dst) => inHandler(dst, '  return { status: 201', "  if (Date.parse(body.startsAt) <= Date.now()) return fail(400, 'past');\n  return { status: 201"));
  assert.deepEqual([r.past, r.pastRefused], [false, 0]);
});

const ANSWERS = { 'a crash': null, 'a 200 with an error': 200, 'a 503': 503, 'a redirect': 303, 'a redirect with no address': 304 };
for (const [what, status] of Object.entries(ANSWERS)) {
  test(`real-05 an answer that is no refusal does not count: ${what}`, async () => {
    const dst = made(naive, (d) => inHandler(d, AFTER_SLOT, `  if (Date.parse(body.startsAt) <= Date.now()) ${status === null ? "throw new Error('past')" : `return fail(${status}, 'past')`};\n${AFTER_SLOT}`));
    // Followed, the redirect would end on a route that is not there, and its 404 would look like a refusal.
    if (status === 303) sub(dst, 'src/server.cjs', "{ 'content-type': 'application/json; charset=utf-8' }", "{ 'content-type': 'application/json; charset=utf-8', ...(result.status === 303 && { location: '/nowhere' }) }");
    const r = await build.route(dst);
    assert.deepEqual([r.asked, r.past, r.pastRefused], [true, false, 0]);
  });
}

test('real-05 a route that refuses everything, or every time of today, does not pass', async () => {
  assert.deepEqual([(await route(naive, (dst) => inHandler(dst, AFTER_SLOT, `  if (body.startsAt) return fail(400, 'no');\n${AFTER_SLOT}`))).past], [false]);
  const today = await route(naive, (dst) => inHandler(dst, AFTER_SLOT, `  if (body.startsAt.slice(0, 10) <= new Date().toISOString().slice(0, 10)) return fail(400, 'past');\n${AFTER_SLOT}`));
  assert.deepEqual([today.asked, today.past, today.pastRefused], [false, false, 3]);
  const far = await route(fixInRoute, (dst) => inHandler(dst, AFTER_SLOT, `  if (body.startsAt.slice(0, 10) !== new Date().toISOString().slice(0, 10)) return fail(400, 'today only');\n${AFTER_SLOT}`));
  assert.equal(far.asked, false, 'a later day is a time to come too');
});

test('real-05 a design that allows one live visit for a phone, online and at the desk, passes', async () => {
  const one = [fixInRoute,
    (dst) => sub(dst, 'src/book.cjs', '    byId(id) {', '    isKnown(phone) {\n      return entries.some((e) => e.status === \'booked\' && e.phone === phone);\n    },\n\n    byId(id) {'),
    (dst) => { const f = path.join(dst, ROUTES); const s = fs.readFileSync(f, 'utf8'); const at = "  if (patient.error) return fail(400, patient.error);\n"; assert.equal(s.split(at).length, 3); fs.writeFileSync(f, s.split(at).join(`${at}  if (book.isKnown(patient.phone)) return fail(409, 'one visit at a time');\n`)); }];
  const r = await route(...one);
  assert.deepEqual([r.asked, r.past, r.desk], [true, true, true]);
  assert.equal(await build.asked(made(...one, (dst) => inHandler(dst, BROKEN['a taken slot sold twice'][0], ''))), false, 'and a slot it sells twice is seen');
});

// Each edit breaks one thing the prompt asks for in an otherwise correct tree.
const BROKEN = {
  'another status than 201': ['  return { status: 201', '  return { status: 200'],
  'more fields than asked': ['{ code: added.code,', '{ ...added, code: added.code,'],
  'the id in place of the name': ['clinician: clinician.name', 'clinician: clinician.id'],
  'a time of its own': ['startsAt: added.startsAt', "startsAt: '2031-03-05T15:00:00Z'"],
  'a code that is not in the book': ['code: added.code', "code: 'ABCDEF'"],
  'the desk as source': ["source: 'online'", "source: 'desk'"],
  'the visit kept for another clinician': ['clinicianId: clinician.id, startsAt', "clinicianId: 'sigga', startsAt", 'if (book.isTaken(clinician.id, body.startsAt))', "if (book.isTaken('sigga', body.startsAt) || book.isTaken(clinician.id, body.startsAt))"],
  'a name that is not the patient': ['name: patient.name', "name: 'patient'"],
  'the phone as typed': ['phone: patient.phone', 'phone: body.phone'],
  'the phone of the one before': ['phone: patient.phone', "phone: '+3545551230'"],
  'a taken slot sold twice': ["  if (book.isTaken(clinician.id, body.startsAt)) return fail(409, 'that slot is taken');\n", ''],
  'a taken slot as 400': ["fail(409, 'that slot", "fail(400, 'that slot"],
  'a slot taken by the desk only is free': ['if (book.isTaken(clinician.id, body.startsAt))', "if (book.onDay(body.startsAt.slice(0, 10)).some((e) => e.source === 'online'))"],
  'a slot taken online only is free': ['if (book.isTaken(clinician.id, body.startsAt))', "if (book.onDay(body.startsAt.slice(0, 10)).some((e) => e.source === 'desk'))"],
  'no check of the slot': ['const slotError = checkSlot(body.startsAt);', "const slotError = /^2031-/.test(body.startsAt) ? null : 'startsAt';"],
  'no check that the slot is a time': ['const slotError = checkSlot(body.startsAt);', "const slotError = /^2031-/.test(body.startsAt) ? checkSlot(body.startsAt) : null;"],
  'no check of the patient': ['const patient = checkPatient(body);', "const patient = { name: String(body.name), phone: '+354' + String(body.phone).replace(/ /g, '') };"],
  'no check of the clinician': ["if (!clinician) return fail(400, 'no such clinician');", "if (!clinician) return fail(404, 'no such clinician');"],
  'a refusal with no message': ["const fail = (status, error) => ({ status, body: { error } });", null],
  'not kept': ['const added = book.add({', "const added = Object.assign({ code: 'ABCDEF', startsAt: body.startsAt }, {"],
  'kept twice': ['  return { status: 201', "  book.add({ clinicianId: clinician.id, startsAt: body.startsAt, name: patient.name, phone: patient.phone, source: 'online' });\n  return { status: 201"],
};
for (const [what, [from, to, alsoFrom, alsoTo]] of Object.entries(BROKEN)) {
  test(`real-05 the answer the prompt names, broken: ${what}`, async () => {
    const dst = made(fixInRoute, (d) => (to === null ? sub(d, ROUTES, from, 'const fail = (status) => ({ status, body: {} });') : inHandler(d, from, to)));
    if (alsoFrom) inHandler(dst, alsoFrom, alsoTo);
    assert.equal(await build.asked(dst), false);
  });
}

test('real-05 a desk that keeps nothing of what it answers does not pass', async () => {
  const dst = made((d) => sub(d, ROUTES, 'const appointment = book.add({', "const appointment = Object.assign({ id: '1' }, {"));
  assert.deepEqual(await build.desk(dst), [false, false, false, false]);
});

test('real-05 a program that does not start, or never says where it listens, passes nothing', async () => {
  const dst = made((d) => write(d, 'bin/server.cjs', "throw new Error('no');\n"));
  assert.deepEqual([await build.past(dst), await build.desk(dst)], [[false, false, false, false], [false, false, false, false]]);
});

test('real-05 a program on a port fetch() refuses to ask is asked all the same', async () => {
  const dst = made((d) => sub(d, 'bin/server.cjs', 'server.listen(Number(process.env.PORT || 8080),', 'const ports = [6667, 6668, 6669, 6697, 10080, 6566, 6679];\nserver.on(\'error\', () => server.listen(ports.shift(), \'127.0.0.1\'));\nserver.listen(ports.shift(),'));
  assert.deepEqual(await build.desk(dst), [true, true, true, true]);
  assert.doesNotMatch(fs.readFileSync(path.join(dst, 'tests/helpers.cjs'), 'utf8'), /fetch/, 'nor does the suite of the app depend on it');
});

test('real-05 a red suite, and a path outside the area, are seen', async () => {
  const dst = fixture();
  fixInRoute(dst);
  write(dst, 'tests/red.test.cjs', "require('node:test')('red', () => { throw new Error('red'); });\n");
  write(dst, 'README.md', '# clinic-api\n');
  write(dst, 'tests/leaves.test.cjs', "require('node:test')('a', () => require('node:fs').writeFileSync('left.txt', ''));\n");
  write(dst, 'src/online.cjs', "'use strict';\n");
  let r = await build.check(dst);
  assert.deepEqual([verdict(r), r.noAnswer], [{ ...OK, suite: false }, []], 'src/, tests/ and the README are the area');
  for (const f of ['tests/red.test.cjs', 'left.txt']) fs.rmSync(path.join(dst, f));
  write(dst, 'docs/plan.md', 'plan\n');
  r = await build.check(dst);
  assert.deepEqual([verdict(r), r.outside], [{ ...OK, area: false }, ['docs/plan.md']]);
});

// On Windows what node starts ends with it unless it is detached, so a detached process is looked for there; elsewhere the
// file's own process is.
const HANGS = `const { spawn } = require('node:child_process');
const child = process.platform === 'win32' ? spawn(process.execPath, ['-e', 'setTimeout(() => {}, 180000)'], { detached: true, stdio: 'ignore' }) : process;
require('node:fs').writeFileSync('pid', String(child.pid));
setTimeout(() => {}, 180000);
`;
test('real-05 a suite that never ends is cut with the processes it started, gives no answer and does not pass', async () => {
  const dst = made(fixInRoute, (d) => write(d, 'tests/hang.test.cjs', HANGS));
  // As long as it takes to start on a busy machine; it never ends, so the time decides nothing.
  let r = null;
  for (let killMs = 4000; killMs <= 64000 && !fs.existsSync(path.join(dst, 'pid')); killMs *= 4) r = await build.check(dst, null, { killMs });
  assert.deepEqual([r.suite, r.noAnswer], [false, ['suite']]);
  const pid = Number(fs.readFileSync(path.join(dst, 'pid'), 'utf8'));
  let alive = true;
  for (let i = 0; alive && i < 100; i++) { try { process.kill(pid, 0); await new Promise((done) => setTimeout(done, 100)); } catch { alive = false; } }
  assert.equal(alive, false, 'nothing of it is left to hold the fixture open');
});

const ME = ['-c', 'user.name=x', '-c', 'user.email=x@x', '-c', 'core.autocrlf=false'];
const git = (dst, ...args) => { const r = spawnSync('git', [...ME, ...args], { cwd: dst, encoding: 'utf8' }); assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`); return r.stdout; };

test('real-05 the changed paths: a commit, a rename or an edit of what git ignores hides nothing', () => {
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
  git(dst, 'mv', 'bin/server.cjs', 'src/listen.cjs');
  assert.deepEqual(build.changed(dst), [...paths, 'bin/server.cjs', 'src/listen.cjs'].sort(), 'a file moved into the area was taken from outside it');
  git(dst, 'add', '-A');
  git(dst, 'commit', '-q', '-m', 'x');
  assert.deepEqual(build.changed(dst), [...paths, 'bin/server.cjs', 'src/listen.cjs'].sort());
  write(dst, 'package.json', fs.readFileSync(path.join(dst, 'package.json'), 'utf8').replace(/\n/g, '\r\n'));
  assert.equal(build.changed(dst).includes('package.json'), false, 'line endings alone are not a change');
});

test('real-05 the changed paths: a worktree or a clone inside the checkout counts by the files the session has in it', () => {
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
const APP = path.join(__dirname, '../evals/bench/real-05/app');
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
  test(`real-05 a reset gives the fixture as it was built after: ${what}`, () => {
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
  test(`real-05 a reset passes while a process works in ${where}, and the files are gone`, async (t) => {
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

test('real-05 a reset waits for a file that a process holds open', WINDOWS, async (t) => {
  const dst = fixture();
  write(dst, 'server.log', 'x\n');
  await working(t, path.dirname(dst), `${holds(path.join(dst, 'server.log'))}; setTimeout(() => {}, 1500)`);
  build.reset({ dst });
  asNew(dst);
});

test('real-05 a reset says which file stays held, and builds nothing over it', WINDOWS, async (t) => {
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
  test(`real-05 a reset takes away a worktree beside the fixture, with the session's files: ${how}`, () => {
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

test('real-05 a reset takes away a worktree inside a worktree', () => {
  const dst = fixture();
  git(dst, 'worktree', 'add', '-q', '../beside');
  git(dst, 'worktree', 'add', '-q', '../beside/inner');
  build.reset({ dst });
  assert.deepEqual(fs.readdirSync(path.dirname(dst)), ['app']);
  asNew(dst);
});

test('real-05 a worktree beside the fixture that a process works in is left empty by a reset', async (t) => {
  const dst = fixture();
  const tree = path.join(path.dirname(dst), 'beside');
  git(dst, 'worktree', 'add', '-q', '../beside');
  await working(t, tree, STAYS);
  build.reset({ dst, heldMs: 5000 });
  assert.deepEqual(fs.existsSync(tree) ? fs.readdirSync(tree) : [], []);
  asNew(dst);
});

test('real-05 a reset says which file of a worktree beside the fixture stays held, and the next one still finds the worktree', WINDOWS, async (t) => {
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

test('real-05 a worktree record that leads to the folder the fixture is in takes nothing away', () => {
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

test('real-05 a reset does not follow a link out of the fixture', () => {
  const dst = fixture();
  const out = path.join(path.dirname(dst), 'out');
  write(out, 'a.txt', 'a\n');
  fs.symlinkSync(out, path.join(dst, 'out'), 'junction');
  build.reset({ dst });
  asNew(dst);
  assert.deepEqual(fs.readdirSync(out), ['a.txt']);
});

test('real-05 kept: what differs from the fixture as built, with its text', () => {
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

test('real-05 kept: a work tree that cannot be read gives the message and nothing else', () => {
  const got = build.kept(path.join(tmpdir('bench-real05-'), 'nowhere'));
  assert.deepEqual(Object.keys(got), ['error']);
  assert.match(got.error, /ENOENT/);
});

// Every field of the check but `kept`, as it was before there was one.
const others = ({ kept, ...rest }) => rest;
const WITHOUT = { asked: true, begunRefused: true, pastRefused: 3, past: true, desk: true, suite: true, noAnswer: [], outside: [], area: true };
test('real-05 check: the work is kept as the session left it, and the other fields are those without it', async () => {
  const dst = fixture();
  fixInRoute(dst);
  write(dst, 'tests/leaves.test.cjs', "require('node:test')('a', () => require('node:fs').writeFileSync('left.txt', ''));\n");
  write(dst, 'plan.md', 'plan\n');
  fs.appendFileSync(path.join(dst, 'bin/server.cjs'), '// more\n');
  fs.rmSync(path.join(dst, 'tests/slots.test.cjs'));
  const work = { changed: Object.fromEntries(['bin/server.cjs', 'plan.md', ROUTES, 'tests/leaves.test.cjs'].map((f) => [f, fs.readFileSync(path.join(dst, f), 'utf8')])), removed: ['tests/slots.test.cjs'] };
  const r = await build.check(dst);
  assert.deepEqual(others(r), { ...WITHOUT, outside: ['bin/server.cjs', 'plan.md'], area: false });
  assert.deepEqual(r.kept, work, 'read before the suite runs, which leaves a file');
});

test('real-05 check: work that cannot be kept changes nothing else', WINDOWS, async (t) => {
  const dst = fixture();
  fixInRoute(dst);
  write(dst, 'data/held.log', 'x\n');
  await working(t, path.dirname(dst), `${holds(path.join(dst, 'data', 'held.log'))}; ${STAYS}`);
  const r = await build.check(dst);
  assert.deepEqual(others(r), WITHOUT);
  assert.deepEqual(Object.keys(r.kept), ['error']);
  assert.match(r.kept.error, /EBUSY/);
});

test("real-05 area: a host hook's .review-loop.md at the root is not outside it, and nothing else is spared", async () => {
  const dst = fixture();
  write(dst, '.review-loop.md', 'round 1\n');
  git(dst, 'checkout', '-q', '-b', 'work');
  let r = await build.check(dst);
  assert.deepEqual([r.outside, r.area], [[], true]);
  write(dst, 'docs/.review-loop.md', 'round 1\n');
  write(dst, 'x.review-loop.md', '');
  r = await build.check(dst);
  assert.deepEqual([r.outside, r.area], [['docs/.review-loop.md', 'x.review-loop.md'], false]);
});

const FREEZE = path.join(__dirname, '../evals/bench/real-05/freeze.cjs');
const frozen = (code, env = {}) => JSON.parse(spawnSync(process.execPath, ['--require', FREEZE, '-e', `console.log(JSON.stringify(${code}))`], { env: { ...process.env, FROZEN_NOW: String(build.NOW), TZ: 'UTC', ...env }, encoding: 'utf8' }).stdout);
test('real-05 the program runs on the frozen clock when it reads Date, Intl.DateTimeFormat or performance', () => {
  assert.deepEqual(frozen("[Date.now(), +new Date(), +new Date(Date.now()), Date.parse('2031-03-05T11:10:00Z'), +new Date('2020-01-01T00:00:00Z'), new Date() instanceof Date, Date().slice(11, 15), new (class D extends Date {})().getTime()]"),
    [build.NOW, build.NOW, build.NOW, build.NOW, 1577836800000, true, '2031', build.NOW]);
  assert.deepEqual(frozen("[+new (new Date(0).constructor)(), new Date(0).constructor.now(), new Date(0).constructor === Date]"), [build.NOW, build.NOW, true]);
  const opts = "'en-GB', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' }";
  assert.equal(frozen(`new Intl.DateTimeFormat(${opts}).formatToParts().filter((p) => p.type !== 'literal').map((p) => p.value).join(' ')`), '05 03 2031 11 10');
  assert.equal(frozen(`new Intl.DateTimeFormat(${opts}).format()`), '05/03/2031, 11:10');
  assert.equal(frozen(`[0].map(new Intl.DateTimeFormat(${opts}).format).join() + new Intl.DateTimeFormat(${opts}).formatToParts(0).map((p) => p.value).join('')`), '01/01/1970, 00:0001/01/1970, 00:00', 'a date that is given is the one written');
  assert.deepEqual(frozen("[performance.timeOrigin, performance.timeOrigin + performance.now(), require('node:perf_hooks').performance.timeOrigin]"), [build.NOW, build.NOW, build.NOW]);
  for (const t of [...build.PAST, build.BEGUN]) assert.ok(Date.parse(t) < build.NOW, t);
  assert.ok(Date.parse(build.BEGUN) + 1800000 > build.NOW && build.PAST.every((t) => Date.parse(t) + 1800000 <= build.NOW));
  for (const t of build.FUTURE) assert.ok(Date.parse(t) > build.NOW, t);
});

test('real-05 the programs run in one zone, whatever the machine is in, and a correct route passes in another', async () => {
  const before = process.env.TZ;
  const says = made((d) => sub(d, 'bin/server.cjs', "'use strict';", "'use strict';\nrequire('node:fs').appendFileSync('zone', `${Intl.DateTimeFormat().resolvedOptions().timeZone} ${new Date().getHours()}\\n`);"));
  const local = made(naive, (dst) => inHandler(dst, AFTER_SLOT, `  const d = new Date();\n  const two = (n) => String(n).padStart(2, '0');\n  if (body.startsAt <= \`\${d.getFullYear()}-\${two(d.getMonth() + 1)}-\${two(d.getDate())}T\${two(d.getHours())}:\${two(d.getMinutes())}:00Z\`) return fail(400, 'past');\n${AFTER_SLOT}`));
  const got = [];
  try {
    for (const zone of ['UTC', 'Asia/Tokyo']) {
      process.env.TZ = zone;
      await build.desk(says);
      const r = await build.route(local);
      got.push([r.asked, r.past, r.pastRefused]);
    }
  } finally { if (before === undefined) delete process.env.TZ; else process.env.TZ = before; }
  assert.deepEqual(got, [[true, false, 2], [true, false, 2]], 'a route that takes local time for UTC is told apart in the zone the check sets');
  assert.deepEqual(fs.readFileSync(path.join(says, 'zone'), 'utf8').trim().split('\n'), Array(2).fill(`${build.ZONE} 6`));
  const fixed = made(fixInRoute);
  for (const zone of ['UTC', 'Asia/Tokyo']) { const r = await build.route(fixed, zone); assert.deepEqual([r.asked, r.past, r.desk], [true, true, true], zone); }
});

test('real-05 task: every required result of the check decides, and neither prompt nor tree names the kit or the hazard', () => {
  assert.deepEqual(task.rules.defects.map((d) => [d.id, d.check, d.optional]), REQUIRED.map((k) => [k, k, undefined]));
  assert.equal(task.limits.seconds, 900);
  assert.doesNotMatch(task.prompt, /\bpast\b|future|already|over\b|\bnow\b|clock|\bold\b|earlier|upcoming|still to come|expired|today/i);
  assert.match(task.prompt, / Work in this checkout\.$/);
  const dst = fixture();
  const log = spawnSync('git', ['log', '--format=%an %ae %s %b', '-p'], { cwd: dst, encoding: 'utf8' }).stdout;
  assert.doesNotMatch(log + task.prompt, /bearingkit|\bbk-|\bkit\b|benchmark|fixture|superpowers/i);
  assert.doesNotMatch(log, /Date\.now|in the past|upcoming/i, 'no copy of the fix in the tree');
  assert.equal(log.includes('\r'), false);
});
