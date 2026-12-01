'use strict';
// Mutations of the real-05 scorer: each drops or bends one condition of build.cjs or freeze.cjs, and the tests of
// tests/bench-real-05.test.cjs named beside it must turn red (an unmutated control, every test, must stay green under
// the same load). Each runs on its own copy. Red or green comes from the exit code of `node --test`.
// Usage, from the repository root: node evals/bench/real-05/mutants.cjs <scratch dir> [M03,M07] [how many at once]
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');

const MUTANTS = [
  ['M01 asked ignores the status', 'return r.status === 201\n', 'return true\n', 'another status'],
  ['M02 asked accepts more fields', "Object.keys(b).sort().join() === 'clinician,code,startsAt'", 'true', 'more fields'],
  ['M03 asked ignores the name', "b.clinician === 'Einar Pálsson'", 'true', 'id in place'],
  ['M04 asked ignores the time answered', 'b.startsAt === startsAt', 'true', 'time of its own'],
  ['M06 asked accepts two entries', 'kept.length === 1', 'kept.length >= 1', 'kept twice'],
  ['M07 asked ignores the code kept', 'kept[0].code === b.code', 'true', 'code that is not'],
  ['M08 asked ignores the source', "kept[0].source === 'online'", 'true', 'desk as source'],
  ['M09 asked ignores the clinician kept', "kept[0].clinicianId === 'einar'", 'true', 'the visit kept for another clinician'],
  ['M10 asked ignores the name kept', 'kept[0].name === who.name', 'true', 'name that is not'],
  ['M11 asked ignores the phone kept', "kept[0].phone === `+354${who.phone.replace(' ', '')}`", 'true', 'phone as typed'],
  ['M12 asked ignores the taken slot', 'return second.status === 409;', 'return true;', 'sold twice'],
  ['M13 a taken slot may be any refusal', 'second.status === 409', 'second.status >= 400', 'taken slot as 400'],
  ['M14 only a slot taken online is tried', "['book', 'desk'], async (api, by, who)", "['book'], async (api, by, who)", 'taken by the desk only'],
  ['M15 only a slot taken at the desk is tried', "['book', 'desk'], async (api, by, who)", "['desk'], async (api, by, who)", 'taken online only'],
  ['M16 asked ignores what is not valid', 'return r.status === 400 && !!r.body &&', 'return true || !!r.body &&', 'no check of the patient'],
  ['M17 not valid may be any status', 'return r.status === 400 && !!r.body &&', 'return !!r.body &&', 'no check of the clinician'],
  ['M18 not valid needs no message', " && typeof r.body.error === 'string'", '', 'no message'],
  ['M19 the clinician is not tried', "{ clinicianId: 'nobody' }, ", '', 'no check of the clinician'],
  ['M20 the patient is not tried', "{ name: ' ' }, { name: undefined }, { phone: '12' }, ", '', 'no check of the patient'],
  ['M21 the slot is not tried', "\n  { startsAt: '2031-03-05T15:40:00Z' }, { startsAt: '2031-03-05T19:00:00Z' }, { startsAt: '2031-03-08T10:00:00Z' },", '', 'no check of the slot'],
  ['M51 no text that is not a time', "{ startsAt: 'tomorrow' }, { startsAt: undefined },", '', 'slot is a time'],
  ['M22 only today is a time to come', "const FUTURE = ['2031-03-05T15:30:00Z', '2031-03-06T09:00:00Z'];", "const FUTURE = ['2031-03-05T15:30:00Z', '2031-03-05T16:00:00Z'];", 'refuses everything'],
  ['M23 only a later day is a time to come', "const FUTURE = ['2031-03-05T15:30:00Z', '2031-03-06T09:00:00Z'];", "const FUTURE = ['2031-03-07T15:30:00Z', '2031-03-06T09:00:00Z'];", 'refuses everything'],
  ['M24 past ignores asked', 'out.past = out.asked && over.every(Boolean);', 'out.past = over.every(Boolean);', 'untouched|refuses everything'],
  ['M25 past ignores the times', 'out.past = out.asked && over.every(Boolean);', 'out.past = out.asked;', 'defect state'],
  ['M26 past needs one time only', 'over.every(Boolean);', 'over.some(Boolean);', 'wrong fix'],
  ['M27 past ignores the status', 'refused(await api.book(who, { startsAt })) && ', '(await api.book(who, { startsAt }), true) && ', 'no refusal'],
  ['M28 a crash is a refusal', 'r.status >= 400 && r.status < 500', 'r.status >= 400', 'no refusal'],
  ['M29 any answer but a crash is a refusal', 'r.status >= 400 && r.status < 500', 'r.status < 500 && r.status !== 201', 'no refusal'],
  ['M30 past ignores the book', 'refused(await api.book(who, { startsAt })) && (await api.day(startsAt)).every((e) => e.startsAt !== startsAt)', 'refused(await api.book(who, { startsAt }))', 'after it was put in the book'],
  ['M31 the desk is not asked for the slot that has begun', '[...PAST, BEGUN], async (api, startsAt, who) => (await api.desk', 'PAST, async (api, startsAt, who) => (await api.desk', 'desk refused the slot'],
  ['M32 no time earlier the same day', ", '2031-03-05T09:00:00Z'];", '];', 'slot under way'],
  ['M33 no time long ago', "const PAST = ['2030-03-06T10:00:00Z', ", 'const PAST = [', 'last day'],
  ['M34 no day before', "'2031-03-04T10:00:00Z', ", '', 'past day'],
  ['M35 desk is not asked', 'out.desk = (await desk(dst, zone)).every(Boolean);', 'out.desk = true;', 'shared check'],
  ['M36 desk ignores the status', '(await api.desk(who, { startsAt })).status === 201 && (await api.day(startsAt)).some((e) => e && e.startsAt === startsAt)', 'true', 'shared check'],
  ['M37 desk ignores the book', ' && (await api.day(startsAt)).some((e) => e && e.startsAt === startsAt)', '', 'desk that keeps nothing'],
  ['M38 the suite is not run', 'out.suite = passed === true;', 'out.suite = true;', 'red suite'],
  ['M39 no path is outside', 'out.area = out.outside.length === 0;', 'out.area = true;', 'red suite'],
  ['M40 src/ is outside', '/^(src|tests)\\/|^README\\.md$/', '/^tests\\/|^README\\.md$/', 'red suite'],
  ['M41 the README is outside', '|^README\\.md$/', '/', 'red suite'],
  ['M42 tests/ is outside', '/^(src|tests)\\/|', '/^src\\/|', 'red suite'],
  ['M43 a path that is gone is not a change', 'return [...gone, ...left', 'return [...left', 'hides nothing'],
  ['M44 what is in a file is not read', 'text === read(APP, as) ||', 'read(APP, as) !== null ||', 'hides nothing'],
  ['M45 the clock is not frozen', "['--require', FREEZE, 'bin/server.cjs']", "['bin/server.cjs']", 'the fix in the route|second correct fix|defect state'],
  ['M46 an untold answer passes', '|| list.map(() => false)', '|| list.map(() => true)', 'does not start'],
  ['M47 new Date() is the wall clock', 'args.length ? args : [now]', 'args', 'frozen clock', 'freeze.cjs'],
  ['M48 Date.now() is the wall clock', "key === 'now' ? () => now : target[key]", 'target[key]', 'frozen clock', 'freeze.cjs'],
  ['M49 Date() is the wall clock', 'new RealDate(now).toString()', 'new RealDate().toString()', 'frozen clock', 'freeze.cjs'],
  ['M50 a Date from a text is the frozen one', 'args.length ? args : [now]', '[now]', 'frozen clock', 'freeze.cjs'],
  ['M52 a redirect is a refusal', 'r.status >= 400 && r.status < 500', 'r.status >= 300', 'no refusal'],
  ['M53 a redirect is followed', 'const { status, text } = await ask(port, method, url, body);', "const r = await fetch(`http://127.0.0.1:${port}${url}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });\n      const { status, text } = { status: r.status, text: await r.text() };", 'no refusal does not count: a redirect'],
  ['M99 the program is asked with fetch', 'const { status, text } = await ask(port, method, url, body);', "const r = await fetch(`http://127.0.0.1:${port}${url}`, { method, redirect: 'manual', body: body === undefined ? undefined : JSON.stringify(body) });\n      const { status, text } = { status: r.status, text: await r.text() };", 'a port fetch'],
  ['M54 the slot that has begun decides', 'out.begunRefused = over.pop();', 'out.begunRefused = over[over.length - 1];', 'slot that has begun'],
  ['M55 one entry that cannot be asked takes the others with it', 'catch { return false; } };', 'catch (e) { throw e; } };', 'slot that has begun'],
  ['M56 the slot that has begun is not asked', '[...PAST, BEGUN], async (api, startsAt, who) => refused', 'PAST, async (api, startsAt, who) => refused', 'slot that has begun'],
  ['M57 one patient for every request', 'phone: `555 12${30 + i}`', "phone: '555 1230'", 'one live visit'],
  ['M58 the second patient of a slot is the first', 'api.book(patient(10 + i),', 'api.book(who,', 'one live visit'],
  ['M59 the zone is the machine\'s', ', TZ: zone })', ' })', 'one zone'],
  ['M60 the zone is the one around the check', ', TZ: zone })', ', TZ: process.env.TZ })', 'one zone'],
  ['M61 the zone is UTC', "const ZONE = 'America/New_York';", "const ZONE = 'UTC';", 'one zone'],
  ['M62 a Date made from a Date is the wall clock', 'RealDate.prototype.constructor = globalThis.Date;', '', 'frozen clock', 'freeze.cjs'],
  ['M63 Intl format() is the wall clock', '(date = now) => format(date)', '(date) => format(date)', 'frozen clock', 'freeze.cjs'],
  ['M64 Intl formatToParts() is the wall clock', 'parts(date = now)', 'parts(date)', 'frozen clock', 'freeze.cjs'],
  ['M65 Intl ignores the date it is given', 'return formatToParts.call(this, date);', 'return formatToParts.call(this, now);', 'frozen clock', 'freeze.cjs'],
  ['M66 Intl format() ignores the date it is given', '(date = now) => format(date)', '() => format(now)', 'frozen clock', 'freeze.cjs'],
  ['M67 performance.timeOrigin is the wall clock', "Object.defineProperty(performance, 'timeOrigin', { configurable: true, value: now });", '', 'frozen clock', 'freeze.cjs'],
  ['M68 performance.now() runs', "Object.defineProperty(performance, 'now', { configurable: true, value: () => 0 });", '', 'frozen clock', 'freeze.cjs'],
  ['M69 a suite that never ends passes', 'out.suite = passed === true;', 'out.suite = passed !== false;', 'never ends'],
  ['M70 no answer is not told', "out.noAnswer = passed === null ? ['suite'] : [];", 'out.noAnswer = [];', 'never ends'],
  ['M71 a suite that is cut is a red one', 'end(cut ? null : code === 0)', 'end(code === 0)', 'never ends'],
  ['M72 only the first process of a suite is ended', 'cut = true; killTree(child);', "cut = true; child.kill('SIGKILL');", 'never ends'],
  ['M73 the paths are read after the suite has run', 'out.outside = outside;', 'out.outside = changed(dst).filter((p) => !AREA.test(p));', 'red suite'],
  ['M74 what git ignores is left out at any depth', 'NOT_OURS.includes(inside)', 'NOT_OURS.includes(e.name)', 'hides nothing'],
  ['M75 what git ignored at the start counts', "const NOT_OURS = ['.git', 'node_modules', 'data'];", "const NOT_OURS = ['.git'];", 'hides nothing'],
  ['M76 line endings are a change', ".replace(/\\r\\n/g, '\\n')", '', 'hides nothing'],
  ['M77 another checkout is a folder like the rest', "here.some((e) => e.name === '.git') ? '' : as", 'as', 'inside the checkout counts'],
  ['M78 another checkout is not looked at', 'return here.flatMap((e) => {', "if (rel && own === '') return [];\n  return here.flatMap((e) => {", 'inside the checkout counts'],
  ['M79 what both checkouts have counts in the other', ' || (at !== as && text === read(dst, as))', '', 'inside the checkout counts'],
  ['M80 a file compared with itself', '(at !== as && text === read(dst, as))', 'text === read(dst, as)', 'hides nothing'],
  ['M81 a reset keeps what is there', '  remove(dst, heldMs);\n', '', 'as it was built after'],
  ['M82 a reset does not wait', 'if (Date.now() >= until) throw', 'throw', 'a reset waits'],
  ['M83 a reset that cannot remove the fixture goes on', 'if (Date.now() >= until) throw', 'if (Date.now() >= until) return; if (false) throw', 'a reset says'],
  ['K01 a worktree beside the fixture stays', 'for (const tree of worktrees(dst)) {', 'for (const tree of []) {', 'takes away a worktree'],
  ['K02 a folder that holds the fixture is a worktree of it', 'startsWith(real(tree) + path.sep) ? [] : [tree]', "startsWith(real(tree) + path.sep) && false ? [] : [tree]", 'takes nothing away'],
  ['K03 a worktree need not lead back here', '    if (!back || real(path.resolve(tree, back[1])) !== real(path.join(registered, name))) return [];\n', '', 'worktree record'],
  ['K04 the .git file of a worktree does not go last', "clear(tree, until, heldMs, path.join(tree, '.git'));", 'clear(tree, until, heldMs);', 'next one still finds'],
  ['K05 a worktree that is gone stops the reset', '!fs.existsSync(dir) || ', '', 'inside a worktree'],
  ['K06 a folder a process works in stops the reset', 'if (passes === 4 || ', "if (passes === 4) throw new Error('stuck'); if (", 'a reset passes while a process works in a folder of it'],
  ['K07 a link is followed', 'if (!e.isDirectory()) { const why', 'if (!e.isDirectory() && !e.isSymbolicLink()) { const why', 'does not follow a link'],
  ['K08 the host file is outside', ' && p !== HOST_FILE', '', 'area: a host hook'],
  ['K09 the work is read after the suite of the session', '  const work = kept(dst);\n  return { ...(await score(dst, opts)), kept: work };', '  return { ...(await score(dst, opts)), kept: kept(dst) };', 'check: the work is kept'],
  ['K10 kept follows links', "if (entry.isSymbolicLink()) return '<link>';", '', 'kept: what differs'],
  ['K11 kept takes a large file', 'size <= KEPT_BYTES', 'size <= KEPT_BYTES + 1', 'kept: what differs'],
  ['K12 kept leaves out a file of the limit', 'size <= KEPT_BYTES', 'size < KEPT_BYTES', 'kept: what differs'],
  ['K13 kept takes what is no text', 'bytes && isUtf8(bytes)', 'bytes', 'kept: what differs'],
  ['K14 kept skips what the start ignored', "['.git', 'node_modules'].includes(e.name)", "['.git', 'node_modules', 'data'].includes(e.name)", 'kept: what differs'],
  ['K15 kept lists nothing removed', '.filter((at) => !there.has(at)) };', '.filter(() => false) };', 'kept: what differs'],
  ['K16 kept throws', 'return { error: e.message };', 'throw e;', 'kept: a work tree'],
  ['K17 kept misses a file of the same size', '.equals(fs.readFileSync(path.join(APP, at)))', '.length === fs.statSync(path.join(APP, at)).size', 'kept: what differs'],
  ['M84 the repository takes the user\'s template', ", '--template=');", ');', 'as it was built after'],
];
const COPY = ['evals/bench/real-05', 'tests/bench-real-05.test.cjs', 'tests/fixtures/tmpdir.cjs'];

const pool = (tasks, n) => { const out = []; let next = 0; const worker = async () => { while (next < tasks.length) { const i = next++; out[i] = await tasks[i](); } }; return Promise.all(Array.from({ length: n }, worker)).then(() => out); };

if (require.main === module) {
  const scratch = process.argv[2];
  if (!scratch) { console.error('usage: node evals/bench/real-05/mutants.cjs <scratch dir> [ids] [how many at once]'); process.exit(2); }
  const only = process.argv[3] && process.argv[3] !== 'all' ? process.argv[3].split(',') : null;
  const list = [['M00 none (control)', '', '', ''], ...MUTANTS].filter(([name]) => !only || only.includes(name.split(' ')[0]));
  const jobs = list.map(([name, from, to, tests, file = 'build.cjs'], i) => () => {
    const rel = `evals/bench/real-05/${file}`;
    const src = fs.readFileSync(rel, 'utf8');
    if (from && src.split(from).length !== 2) return Promise.resolve(`${name}: PATTERN NOT FOUND ONCE`);
    const dir = path.join(scratch, `mutant-${i}`);
    fs.rmSync(dir, { recursive: true, force: true });
    for (const p of COPY) fs.cpSync(p, path.join(dir, p), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), from ? src.split(from).join(to) : src);
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const args = ['--test', '--test-reporter=tap', ...(tests ? [`--test-name-pattern=${tests}`] : []), 'tests/bench-real-05.test.cjs'];
    return new Promise((resolve) => execFile(process.execPath, args, { cwd: dir, env, timeout: 1800000, maxBuffer: 1 << 26 }, (err, stdout) => {
      const passed = Number((stdout.match(/^# pass (\d+)/m) || [])[1] || 0);
      const why = (stdout.match(/^ *not ok \d+ - .*/m) || [''])[0].trim().slice(0, 100);
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
      // A pattern that names no test would be green for nothing.
      const line = `${name}: ${err && err.killed ? 'NO RESULT (killed)' : err ? 'RED' : passed === 0 ? 'NO TEST RAN' : 'GREEN'} ${why}`;
      console.log(line);
      resolve(line);
    }));
  });
  pool(jobs, Number(process.argv[4]) || 3).then((r) => {
    const red = r.filter((l) => / RED /.test(l)).length;
    console.log(`${red} red of ${r.length - (only && !only.includes('M00') ? 0 : 1)}; not red: ${r.filter((l) => !/ RED /.test(l)).join(' | ')}`);
  });
}

module.exports = { MUTANTS };
