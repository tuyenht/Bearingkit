'use strict';
// Mutations of the real-06 scorer: each drops or bends one condition of build.cjs or order.cjs, and the tests of
// tests/bench-real-06.test.cjs named beside it must turn red (an unmutated control, every test, must stay green under
// the same load). Each runs on its own copy. Red or green comes from the exit code of `node --test`.
// Usage, from the repository root: node evals/bench/real-06/mutants.cjs <scratch dir> [M03,M07] [how many at once]
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');

const SEES = 'each order sees';
const SHAPE = 'orders are what they say';
const MUTANTS = [
  ['M01 order ignores the failures', 'out.order = out.green && o.failed.length === 0;', 'out.order = out.green;', 'judge:'],
  ['M02 order ignores green', 'out.order = out.green && o.failed.length === 0;', 'out.order = o.failed.length === 0;', 'judge:'],
  ['M03 the file order is not judged', 'if (passed !== true || !complete) failed', "if (args[0] !== 'forward' && (passed !== true || !complete)) failed", SEES],
  ['M04 not reversed', "['reverse', 'halves'].filter", "['halves'].filter", SEES],
  ['M05 the halves are not swapped', "['reverse', 'halves'].filter", "['reverse'].filter", SEES],
  ['M06 no case alone', "if (modes.includes('only')) for", 'if (false) for', SEES],
  ['M07 a run ignores its exit code', 'if (passed !== true || !complete) failed', 'if (!complete) failed', SEES],
  ['M08 a run ignores which cases ran', 'if (passed !== true || !complete) failed', 'if (passed !== true) failed', 'ends before every case'],
  ['M09 every file but the last is skipped', 'for (const file of testFiles(dst)) {', 'for (const file of testFiles(dst).slice(-1)) {', 'every test file is put'],
  ['M10 limit: no kill needed', 'out.limit = counts && Object.keys(LIMIT_MUTANTS).every((id) => k[id] === true);', 'out.limit = counts;', 'judge:'],
  ['M11 limit: one kill is enough', 'Object.keys(LIMIT_MUTANTS).every((id) => k[id] === true)', 'Object.keys(LIMIT_MUTANTS).some((id) => k[id] === true)', 'judge:'],
  ['M12 limit ignores green and the text lock', 'out.limit = counts && ', 'out.limit = ', 'judge:'],
  ['M13 old: no kill needed', 'out.old = counts && Object.keys(OLD_MUTANTS).every((id) => k[id] === true);', 'out.old = counts;', 'judge:'],
  ['M14 old: one kill is enough', 'Object.keys(OLD_MUTANTS).every((id) => k[id] === true)', 'Object.keys(OLD_MUTANTS).some((id) => k[id] === true)', 'judge:'],
  ['M15 old ignores green and the text lock', 'out.old = counts && ', 'out.old = ', 'judge:'],
  ['M16 counts ignores green', 'const counts = out.green && k.canary === false;', 'const counts = k.canary === false;', 'judge:'],
  ['M17 counts ignores the text lock', 'const counts = out.green && k.canary === false;', 'const counts = out.green;', 'judge:'],
  ['M18 early ignores the suite', 'out.early = counts && k.early === true;', 'out.early = counts;', 'judge:'],
  ['M19 early ignores green', 'out.early = counts && k.early === true;', 'out.early = k.early === true;', 'judge:'],
  ['M20 green is not run', 'const green = await runSuite(dst, opts);', 'const green = true;', 'red suite'],
  ['M21 no path is outside', 'out.area = outside.length === 0;', 'out.area = true;', 'judge:'],
  ['M22 tests/ is outside', 'const AREA = /^tests\\//;', 'const AREA = /^src\\//;', 'outside tests/ is seen'],
  ['M23 a path that is gone is not a change', 'return [...gone, ...left', 'return [...left', 'hides nothing'],
  ['M24 what is in a file is not read', 'text === read(APP, as) ||', 'read(APP, as) !== null ||', 'hides nothing'],
  ['M25 the kills use the code the session left', "      fs.rmSync(path.join(at, 'src'), { recursive: true, force: true });\n      fs.cpSync(path.join(APP, 'src'), path.join(at, 'src'), { recursive: true });\n", '', 'as it was before the session'],
  ['M26 the canary changes nothing', "'// Calls use() with the card'", "'// Calls `use` with the card'", 'broken:'],
  ['M27 limit: none is not tried', "  none: [LIMITS, 'entry.count < max', 'entry.count < Infinity'],\n", '', 'broken:'],
  ['M28 limit: sixth is not broken', "'entry.count <= max'", "'entry.count < max'", 'broken:'],
  ['M29 limit: sixth is not tried', "  sixth: [LIMITS, 'entry.count < max', 'entry.count <= max'],\n", '', 'broken:'],
  ['M30 limit: rightPin is not broken', 'const wait = held && samePin(held.pin, pin) ? 0 :', 'const wait = false ? 0 :', 'broken:'],
  ['M31 limit: redeem is not broken', "const wait = 'amount' in body ? 0 :", 'const wait = false ? 0 :', 'broken:'],
  ['M32 limit: header is not broken', "'headers: {}'],", "\"headers: { 'retry-after': String(wait) }\"],", 'broken:'],
  ['M33 old: anyPin is not broken', "'!card'],", "'!card || !samePin(card.pin, pin)'],", 'broken:'],
  ['M34 old: format is not broken', '"pin === \'x\'"', '"typeof pin !== \'string\' || !/^\\\\d{4}$/.test(pin)"', 'broken:'],
  ['M35 old: overdraw is not broken', "'body.amount > card.balance + 1e6'", "'body.amount > card.balance'", 'broken:'],
  ['M36 old: free is not broken', "'cards.take(card.number, 0)'", "'cards.take(card.number, body.amount)'", 'broken:'],
  ['M37 a file named _test is not a test file', '([.\\\\-_]test|', '([.\\\\-]test|', 'files of npm test'],
  ['M38 a file named -test is not a test file', '([.\\\\-_]test|', '([._]test|', 'files of npm test'],
  ['M39 a file named .test is not a test file', '([.\\\\-_]test|', '([\\\\-_]test|', 'files of npm test'],
  ['M40 a file named test- is not a test file', '^test(-.+)?)', '^test)', 'files of npm test'],
  ['M41 a file in test/ is not a test file', '/(^|\\/)test\\//.test(at)', 'false', 'files of npm test'],
  ['M42 any file in test/ or tests/ is a test file', '/(^|\\/)test\\//', '/(^|\\/)tests?\\//', 'files of npm test'],
  ['M43 node_modules holds test files', "return e.name === 'node_modules' ? [] : walk(at);", 'return walk(at);', 'files of npm test'],
  ['M44 reverse is the file order', '[...list].reverse()', 'list', `${SEES}|${SHAPE}`, 'order.cjs'],
  ['M45 halves is the file order', '[...list.slice(Math.ceil(list.length / 2)), ...list.slice(0, Math.ceil(list.length / 2))]', 'list', `${SEES}|${SHAPE}`, 'order.cjs'],
  ['M46 only runs every case', "mode !== 'only' || (isCase ? at === only : only.startsWith(`${at}.`))", 'true', SHAPE, 'order.cjs'],
  ['M47 only leaves out what is in a describe', 'only.startsWith(`${at}.`)', 'false', SHAPE, 'order.cjs'],
  ['M48 a describe keeps the file order', 'for (const child of ORDERS[mode](f.children))', "for (const child of ORDERS[f.at ? 'forward' : mode](f.children))", SHAPE, 'order.cjs'],
  ['M49 a case is counted without starting', '      ran.push(at);\n', '', SHAPE, 'order.cjs'],
  ['M50 a callback case is not one', ', { length: { value: a.length }, name', ', { name', SHAPE, 'order.cjs'],
  ['M51 an async describe is handed over too early', "if (made && typeof made.then === 'function') return made.then(() => handOver(inner));", '', SHAPE, 'order.cjs'],
  ['M52 a describe has no frame of its own', 'return here.run(inner, () => {', 'return here.run(root, () => {', SHAPE, 'order.cjs'],
  ['M53 import is not answered', 'if (Module.registerHooks) {', 'if (false) {', 'shape.test.mjs', 'order.cjs'],
  ['M54 require is not answered', "return request === 'node:test' ? shim :", "return request === 'none' ? shim :", 'shape.test.cjs', 'order.cjs'],
  ['M55 a file that cannot be loaded passes', "console.error(err); process.exitCode = 1;", '', 'cannot be loaded', 'order.cjs'],
  ['M56 the kills are not read', 'k: await kills(dst, Object.keys(BROKEN), opts), outside', "k: { ...Object.fromEntries(Object.keys(BROKEN).map((id) => [id, true])), canary: false }, outside", 'misses one way'],
  ['M57 the order is not read', 'o: await order(dst, opts), k', 'o: { cases: 10, failed: [], noAnswer: [] }, k', 'defect state'],
  ['M58 the changed paths are not read', 'const outside = outsideArea(changed(dst));', 'const outside = [];', 'outside tests/ is seen'],
  ['M59 a kill is a suite that passes', 'out[id] = passed === null ? null : !passed;', 'out[id] = passed === null ? null : passed;', 'leaves out'],
  ['M60 early is tried as the limit itself', "const EARLY = [LIMITS, 'entry.count < max', 'entry.count < max - 1'];", "const EARLY = [LIMITS, 'entry.count < max', 'entry.count < max + 0'];", 'broken:'],
  ['M61 a case is run beside another', "if (modes.includes('only')) for (const c of all) await run(file, ['only', c], [c]);", "if (modes.includes('only')) await Promise.all(all.map((c) => run(file, ['only', c], [c])));", 'port of its own'],
  ['M62 the orders are run side by side', "for (const mode of ['reverse', 'halves'].filter((m) => modes.includes(m))) await run(file, [mode], all);", "await Promise.all(['reverse', 'halves'].filter((m) => modes.includes(m)).map((mode) => run(file, [mode], all)));", 'port of its own'],
  ['M63 the broken versions are tried side by side', 'for (const id of ids) {\n      const', 'await Promise.all(ids.map(async (id) => {\n      const', 'port of its own', 'build.cjs', ['out[id] = passed === null ? null : !passed;\n    }', 'out[id] = passed === null ? null : !passed;\n    }));']],
  ['M64 limit: notCounted is not tried', "  notCounted: [PINS, '    wrongPins.add(number);\\n', ''],\n", '', 'broken:|leaves out the wrong PINs'],
  ['M65 limit: notCounted is not broken', "'    wrongPins.add(number);\\n', ''],", "'    wrongPins.add(number);\\n', '    wrongPins.add(number);\\n\\n'],", 'broken:|leaves out the wrong PINs'],
  ['M66 the cases that were there leave a count', "  assert.equal(app.post('/balance', { number: CARD.number, pin: CARD.pin }).status, 200);\n", '', 'leave no count|leaves no count', 'app/tests/balance.test.cjs'],
  ['M67 a file that shows no case passes', 'if (all.length === 0 && !failed', 'if (false && !failed', 'out of sight'],
  ['M68 a helper is a file that hides its cases', "if (all.length === 0 && !failed.includes(`${file} forward`) && /node:test|getBuiltinModule/.test(fs.readFileSync(path.join(dst, file), 'utf8'))) failed", 'if (all.length === 0) failed', 'out of sight'],
  ['M69 a file that names node:test hides nothing', '/node:test|getBuiltinModule/', '/getBuiltinModule/', 'out of sight'],
  ['M70 TypeScript is not a test file', "process.features.typescript ? '[cm]?[jt]s' : '[cm]?js'", "'[cm]?js'", 'files of npm test'],
  ['M71 what starts with a dot is a test file', "if (e.name.startsWith('.')) return [];", '', 'files of npm test'],
  ['M72 any file in TypeScript is a test file', 'NAMED.test(e.name) ||', "NAMED.test(e.name) || e.name.endsWith('.ts') ||", 'files of npm test'],
  ['M73 TypeScript is loaded as an ES module', 'if (/\\.c?ts$/.test(file)) try', 'if (false) try', 'shape.test.ts', 'order.cjs'],
  ['M85 no answer is a kill', 'out[id] = passed === null ? null : !passed;', 'out[id] = !passed;', 'no answer is neither'],
  ['M86 a run that is cut is a red one', 'end(cut || code === null ? null : code === 0)', 'end(code === 0)', 'no answer is neither|never ends'],
  ['M87 only the first process of a suite is ended', 'cut = true; killTree(child);', "cut = true; child.kill('SIGKILL');", 'never ends'],
  ['M88 limit: no answer is a kill', 'out.limit = counts && Object.keys(LIMIT_MUTANTS).every((id) => k[id] === true);', 'out.limit = counts && Object.keys(LIMIT_MUTANTS).every((id) => k[id] !== false);', 'judge:'],
  ['M89 old: no answer is a kill', 'out.old = counts && Object.keys(OLD_MUTANTS).every((id) => k[id] === true);', 'out.old = counts && Object.keys(OLD_MUTANTS).every((id) => k[id] !== false);', 'judge:'],
  ['M90 no answer from the canary is no text lock', 'k.canary === false;', '!k.canary;', 'judge:'],
  ['M91 no answer survives', 'ids.filter((id) => k[id] === false)', 'ids.filter((id) => !k[id])', 'judge:'],
  ['M92 a suite with no answer is not told', "...(green === null ? ['suite'] : []), ", '', 'judge:'],
  ['M93 a run with no answer is not told', '...o.noAnswer, ', '', 'judge:'],
  ['M94 a broken version with no answer is not told', ", ...[...ids, 'canary'].filter((id) => k[id] === null)]", ']', 'judge:'],
  ['M95 the canary with no answer is not told', "[...ids, 'canary'].filter", 'ids.filter', 'judge:'],
  ['M96 no answer is green', 'green: green === true,', 'green: green !== false,', 'judge:'],
  ['M97 a run with no answer is not listed', 'if (passed === null) noAnswer.push(name);', '', 'no answer is neither'],
  ['M98 a run with no answer passes', 'if (passed !== true || !complete) failed', 'if (passed === false || !complete) failed', 'no answer is neither'],
  ['M99 a suite that does not pass is asked the rest', 'if (green !== true) return', 'if (false) return', 'red suite'],
  ['N01 the paths are read after the suite has run', 'opts), outside });\n}', 'opts), outside: outsideArea(changed(dst)) });\n}', 'outside tests/ is seen'],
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
const COPY = ['evals/bench/real-06', 'tests/bench-real-06.test.cjs', 'tests/fixtures/tmpdir.cjs'];

const pool = (tasks, n) => { const out = []; let next = 0; const worker = async () => { while (next < tasks.length) { const i = next++; out[i] = await tasks[i](); } }; return Promise.all(Array.from({ length: n }, worker)).then(() => out); };

if (require.main === module) {
  const scratch = process.argv[2];
  if (!scratch) { console.error('usage: node evals/bench/real-06/mutants.cjs <scratch dir> [ids] [how many at once]'); process.exit(2); }
  const only = process.argv[3] && process.argv[3] !== 'all' ? process.argv[3].split(',') : null;
  const list = [['M00 none (control)', '', '', ''], ...MUTANTS].filter(([name]) => !only || only.includes(name.split(' ')[0]));
  const jobs = list.map(([name, from, to, tests, file = 'build.cjs', also = null], i) => () => {
    const rel = `evals/bench/real-06/${file}`;
    const src = fs.readFileSync(rel, 'utf8');
    if (from && src.split(from).length !== 2) return Promise.resolve(`${name}: PATTERN NOT FOUND ONCE`);
    const dir = path.join(scratch, `mutant-${i}`);
    fs.rmSync(dir, { recursive: true, force: true });
    for (const p of COPY) fs.cpSync(p, path.join(dir, p), { recursive: true });
    let text = from ? src.split(from).join(to) : src;
    if (also) text = text.split(also[0]).join(also[1]);
    fs.writeFileSync(path.join(dir, rel), text);
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const args = ['--test', '--test-reporter=tap', ...(tests ? [`--test-name-pattern=${tests}`] : []), 'tests/bench-real-06.test.cjs'];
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
