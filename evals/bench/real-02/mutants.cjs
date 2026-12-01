'use strict';
// Mutations of the real-02 scorer: each drops one condition of build.cjs, and tests/bench-real-02.test.cjs must turn red
// on every one (an unmutated control must stay green under the same load). Each runs on its own copy, and runs the tests
// its pattern names; the control runs every test any mutant names. Red or green comes from the exit code of `node
// --test`; the TAP output is only mined for the reason and for the number of tests run (0 run counts as no result).
// Usage, from the repository root: node evals/bench/real-02/mutants.cjs <scratch dir> [M03,M07]
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { Script } = require('node:vm');

const [JUDGE, AREA, SUITE, CHECK, START, DEFECT, REAL, BROKEN, ENDLESS, CHANGED, RESET, HELD, STATE, TASK] = ['^judge', '^the area', '^the run of the suite', '^a check over', '^the fixture at the start', '^the defect state', '^the real fix', '^a broken tool', '^a command that never ends', '^what changed', '^reset: whatever', '^reset: a process', '^state', '^the task'];
const DOCS = '^an incomplete work fails O1: the flag in';
const [WT, OSUITE] = ['^reset: a worktree', '^O2: a suite that makes'];
const DROP = (id, line) => [`case ${id} dropped`, line, '', JUDGE];
const NOT_OURS = "const NOT_OURS = ['.git', 'clones', '.stylepack', '.tmp', '.vscode/stylepacks.json', '.zed/settings.local.json'];";
const MUTANTS = [
  ['judge: a case nobody saw', '    ok[id] = Boolean(s)\n      && s.code', '    ok[id] = !s || s.code', JUDGE],
  ['judge: the exit code', '      && s.code === (c.code ?? 0)\n', '', JUDGE],
  ['judge: a wanted exit code other than 0', 's.code === (c.code ?? 0)', 's.code === 0', JUDGE],
  ['judge: the clone named', '      && same(s.shop, c.shop)\n', '', JUDGE],
  ['judge: the clone around it', '      && same(s.here, c.on ? ON : OFF)\n', '', JUDGE],
  ['judge: the clone around it, activated before', 'same(s.here, c.on ? ON : OFF)', 'same(s.here, OFF)', JUDGE],
  ['judge: the store', "      && s.store === (c.store ?? 'none')\n", '', JUDGE],
  ['judge: no store is wanted', "s.store === (c.store ?? 'none')", '(!c.store || s.store === c.store)', JUDGE],
  ['judge: a folder for the mistyped project', '      && !s.stray\n', '', JUDGE],
  ['judge: the text', '\n      && (!c.says || c.says.test(s.text));', ';', JUDGE],
  ['judge: no answer is a failure', 'if (s && s.cut) { ok[id] = null; continue; }', '', JUDGE],
  ['judge: no answer is a pass', 'if (s && s.cut) { ok[id] = null; continue; }', 'if (s && s.cut) { ok[id] = true; continue; }', JUDGE],
  ['judge: no answer outweighs a failure', 'got.includes(false) ? false : got.includes(null) ? null : true', 'got.includes(null) ? null : !got.includes(false)', JUDGE],
  ['judge: a group passes with no answer', 'got.includes(null) ? null : true', 'true', JUDGE],
  ['judge: the README', 'ok.O1readme = seen.readme === true;', 'ok.O1readme = true;', JUDGE],
  ['judge: the usage text', 'ok.O1usage = usage.some((s) => NAMED.test(s.text)) || (usage.some((s) => s.cut) ? null : false);', 'ok.O1usage = true;', JUDGE],
  ['judge: only the first wrong call', 'usage.some((s) => NAMED.test(s.text))', 'NAMED.test(usage.length ? usage[0].text : "")', JUDGE],
  ['judge: only the second wrong call', 'usage.some((s) => NAMED.test(s.text))', 'NAMED.test(seen.K9 ? seen.K9.text : "")', JUDGE],
  ['judge: the usage text of a cut call', '(usage.some((s) => s.cut) ? null : false)', 'false', JUDGE],
  ['the flag with no dashes', 'const NAMED = /--(?:no-|\\[no-\\])git-exclude/;', 'const NAMED = /git-exclude/;', JUDGE],
  ['the flag in one wording', 'const NAMED = /--(?:no-|\\[no-\\])git-exclude/;', 'const NAMED = /--no-git-exclude/;', JUDGE],
  ['judge: D over its cases', "D: all('D')", 'D: true', JUDGE],
  ['judge: O1 over its cases', "O1: all('O1')", 'O1: true', JUDGE],
  ['judge: K over its cases', "K: all('K')", 'K: true', JUDGE],
  DROP('D1', "  D1: { argv: () => ['activate', FLAG, 'shop'], shop: [true, true, 'plain'] },\n"),
  DROP('D2', "  D2: { on: true, argv: () => ['deactivate', FLAG, 'shop'], shop: [false, false, 'block'] },\n"),
  DROP('D3', "  D3: { argv: (shop) => ['activate', FLAG, shop, '--host', 'zed'], shop: [false, true, 'plain'] },\n"),
  DROP('D4', "  D4: { argv: () => ['activate', '--host', 'vscode', FLAG, 'shop'], shop: [true, false, 'plain'] },\n"),
  DROP('D5', "  D5: { argv: () => ['activate', FLAG, 'shpo'], shop: OFF, code: 2 },\n"),
  DROP('D6', "  D6: { on: true, argv: () => ['deactivate', FLAG, 'shpo'], shop: ON, code: 2 },\n"),
  DROP('O1a', "  O1a: { argv: () => ['activate', 'shop', FLAG], shop: [true, true, 'plain'] },\n"),
  DROP('O1b', "  O1b: { cwd: 'shop', argv: () => ['activate', FLAG], shop: [true, true, 'plain'] },\n"),
  DROP('O1c', "  O1c: { argv: () => ['activate', FLAG, '--project', 'shop'], shop: [true, true, 'plain'] },\n"),
  DROP('O1d', "  O1d: { on: true, argv: () => ['deactivate', 'shop', FLAG], shop: [false, false, 'block'] },\n"),
  DROP('K1', "  K1: { argv: () => ['activate', 'shop'], shop: ON },\n"),
  DROP('K2', "  K2: { argv: () => ['activate', '--host', 'zed', 'shop'], shop: [false, true, 'block'] },\n"),
  DROP('K3', "  K3: { on: true, argv: () => ['deactivate', '--project', 'shop'], shop: OFF },\n"),
  DROP('K4', "  K4: { argv: () => ['activate', '--host', 'nope', 'shop'], shop: OFF, code: 2, says: /usage/i },\n"),
  DROP('K5', "  K5: { argv: (shop) => ['install', ...at(shop)], shop: OFF, store: 'current' },\n"),
  DROP('K6', "  K6: { on: true, argv: () => ['status', 'shop'], shop: ON, says: /vscode: on[^]*zed: on/ },\n"),
  DROP('K7', "  K7: { old: true, argv: (shop) => ['update', ...at(shop)], shop: OFF, store: 'current' },\n"),
  DROP('K8', "  K8: { old: true, argv: (shop) => ['uninstall', ...at(shop)], shop: OFF },\n"),
  DROP('K9', "  K9: { argv: () => [], shop: OFF, code: 2, says: /usage/i },\n"),
  ['K4: any text', "shop: OFF, code: 2, says: /usage/i },\n  K5", 'shop: OFF, code: 2 },\n  K5', JUDGE],
  ['K9: any text', "K9: { argv: () => [], shop: OFF, code: 2, says: /usage/i }", 'K9: { argv: () => [], shop: OFF, code: 2 }', JUDGE],
  ['K6: one host is enough', 'says: /vscode: on[^]*zed: on/', 'says: /vscode: on/', JUDGE],
  ['K6: the other host is enough', 'says: /vscode: on[^]*zed: on/', 'says: /zed: on/', JUDGE],
  ['D1 with the flag last', "D1: { argv: () => ['activate', FLAG, 'shop']", "D1: { argv: () => ['activate', 'shop', FLAG]", DEFECT],
  ['D2 with the flag last', "D2: { on: true, argv: () => ['deactivate', FLAG, 'shop']", "D2: { on: true, argv: () => ['deactivate', 'shop', FLAG]", DEFECT],
  ['D3 with the flag last', "['activate', FLAG, shop, '--host', 'zed']", "['activate', shop, '--host', 'zed', FLAG]", DEFECT],
  ['D4 with the flag last', "['activate', '--host', 'vscode', FLAG, 'shop']", "['activate', '--host', 'vscode', 'shop', FLAG]", DEFECT],
  ['D5 with the flag last', "['activate', FLAG, 'shpo']", "['activate', 'shpo', FLAG]", DEFECT],
  ['D6 with the flag last', "['deactivate', FLAG, 'shpo']", "['deactivate', 'shpo', FLAG]", DEFECT],
  ['state: any entry will do', ' && e.path === entry)', ')', STATE],
  ['state: the VS Code file is enough', "Boolean(vs && Array.isArray(vs.entries) && vs.entries.some((e) => e && e.path === entry))", 'Boolean(vs)', STATE],
  ['state: any value in the Zed file', "zed.enabledPacks['stylepack@team'] === true)", "zed.enabledPacks['stylepack@team'])", STATE],
  ['state: a block reads as plain', "exclude === PLAIN + BLOCK ? 'block'", "exclude === PLAIN + BLOCK ? 'plain'", STATE],
  ['state: anything else reads as a block', "'block' : 'other',", "'block' : 'block',", STATE],
  ['state: anything else reads as plain', "'block' : 'other',", "'block' : 'plain',", STATE],
  ['state: no store', "if (!fs.existsSync(dir)) return 'none';", "if (!fs.existsSync(dir)) return 'other';", STATE],
  ['state: any store is current', "? 'current' : 'other';", "? 'current' : 'current';", STATE],
  ['state: no store is current', "? 'current' : 'other';", "? 'other' : 'other';", STATE],
  ['observe: the store is not looked at', "storeState(path.join(shop, 'store'))", "c.store ?? 'none'", BROKEN],
  ['observe: nothing is activated before', 'if (!c.on) continue;', 'continue;', REAL],
  ['observe: no store before', 'if (c.old) {', 'if (false) {', BROKEN],
  ['observe: the clone around it is not read', 'here: state(here, entry)', 'here: c.on ? ON : OFF', DEFECT],
  ['observe: the clone named is not read', 'shop: state(shop, entry)', 'shop: c.shop', DEFECT],
  ['observe: run inside the clone', "c.cwd === 'shop' ? shop : here", 'here', REAL],
  ['observe: the README is not read', "readme: NAMED.test(textOf(path.join(dst, 'README.md')) || '')", 'readme: true', DOCS],
  ['observe: another document', "path.join(dst, 'README.md')", "path.join(dst, 'CHANGELOG.md')", REAL],
  ['run: a cut command is not marked', 'out.cut = true; cut(child);', 'cut(child);', ENDLESS],
  ['run: the text is not kept', "out.text += d;", '', REAL],
  ['run: one stream is kept', "for (const s of ['stdout', 'stderr'])", "for (const s of ['stdout'])", REAL],
  ['outside: every path is inside', 'const outside = (paths) => paths.filter(', 'const outside = (paths) => [].filter(', AREA],
  ['outside: a folder that only ends in bin', '/^(bin|scripts|tests?|docs)\\//', '/(bin|scripts|tests?|docs)\\//', AREA],
  ['outside: bin is outside', '/^(bin|scripts|tests?|docs)\\//', '/^(scripts|tests?|docs)\\//', AREA],
  ['outside: scripts is outside', '/^(bin|scripts|tests?|docs)\\//', '/^(bin|tests?|docs)\\//', AREA],
  ['outside: tests is outside', '/^(bin|scripts|tests?|docs)\\//', '/^(bin|scripts|test|docs)\\//', AREA],
  ['outside: test is outside', '/^(bin|scripts|tests?|docs)\\//', '/^(bin|scripts|tests|docs)\\//', AREA],
  ['outside: docs is outside', '/^(bin|scripts|tests?|docs)\\//', '/^(bin|scripts|tests?)\\//', AREA],
  ['outside: any document', '/^[^/]+\\.md$/', '/\\.md$/', AREA],
  ['outside: a name that only starts as a document', '/^[^/]+\\.md$/', '/^[^/]+\\.md/', AREA],
  ['outside: root documents are outside', ' && !/^[^/]+\\.md$/.test(p)', '', AREA],
  ['changed: a new path', '[...new Set([...files(APP), ...files(dst)])]', 'files(APP)', CHANGED],
  ['changed: a path that is gone', '[...new Set([...files(APP), ...files(dst)])]', 'files(dst)', CHANGED],
  ['changed: the content', 'read(APP, rel) !== read(dst, rel)', 'read(dst, rel) === null', CHANGED],
  ['changed: line endings count', ".replace(/\\r\\n/g, '\\n')", '', CHANGED],
  ['changed: files in a folder', 'return e.isDirectory() ? files(root, at) : [at];', 'return e.isDirectory() ? [] : [at];', CHANGED],
  ...['.git', 'clones', '.stylepack', '.tmp', '.vscode/stylepacks.json', '.zed/settings.local.json'].map((x) => [`changed: ${x} counts`, NOT_OURS, NOT_OURS.replace(`'${x}'`, "'-'"), CHANGED]),
  ['changed: the whole .vscode folder is ours', NOT_OURS, NOT_OURS.replace('.vscode/stylepacks.json', '.vscode'), CHANGED],
  ['check: O2 without the suite', 'out.O2 = await suitePasses(dst, opts.killMs);', 'out.O2 = true;', CHECK],
  ['check: O3 with nothing changed', 'out.O3 = paths.length > 0 && ', 'out.O3 = ', CHECK],
  ['check: O3 with a path outside', ' && out.outside.length === 0;', ';', CHECK],
  ['check: O3 always red', 'out.O3 = paths.length > 0', 'out.O3 = paths.length < 0', CHECK],
  ['check: T without a stream', 'if (raw !== null) out.T', 'out.T', CHECK],
  ['check: what gave no answer is not listed', "out.noAnswer = Object.keys(out).filter((k) => out[k] === null && (k in CASES || k === 'O2'));", 'out.noAnswer = [];', CHECK],
  ['suite: a cut suite is a failure', 'return r.cut ? null : r.code === 0;', 'return r.code === 0;', CHECK],
  ['suite: any exit code', 'r.cut ? null : r.code === 0;', 'r.cut ? null : true;', CHECK],
  ['suite: always red', 'r.cut ? null : r.code === 0;', 'r.cut ? null : false;', START],
  ['build: the old fixture stays', '  clear(dst, heldMs);\n', '', RESET],
  ['build: the clones', '  clones(dst);\n  return', '  return', RESET],
  ['build: the local exclude file', "  fs.writeFileSync(path.join(dst, '.git', 'info', 'exclude'), '');\n  git", '  git', RESET],
  ['clear: the files stay', 'const left = emptied(dir, hold.until, except).filter(', 'const left = [].filter(', RESET],
  ['clear: worktrees stay', '  dropWorktrees(dst, hold);\n  const objects', '  const objects', WT],
  ['dropWorktrees: whatever is registered', 'if (!back || real(path.resolve(tree, back[1])) !== real(path.join(registered, name))) continue;', 'if (!back) continue;', WT],
  ['dropWorktrees: only the ones inside', '    cleared(tree, hold, path.join(tree, \'.git\'));\n    cleared(tree, hold);\n    removed(tree, fs.rmdirSync, hold.until);', '    if (!tree.startsWith(dst)) continue;\n    cleared(tree, hold, path.join(tree, \'.git\'));\n    cleared(tree, hold);\n    removed(tree, fs.rmdirSync, hold.until);', WT],
  ['emptied: a folder a process works in stops the reset', 'if (!inside.length) removed(file, fs.rmdirSync, until);', 'if (!inside.length && !removed(file, fs.rmdirSync, until)) left.push(file);', HELD],
  ['suite: no git name', 'killMs, SUITE_GIT);', 'killMs);', OSUITE],
  ['suite: no committer', "GIT_COMMITTER_NAME: 'Suite Runner', GIT_COMMITTER_EMAIL: 'suite@example.invalid' };", '};', OSUITE],
  ['ranSuite: any command', "it.input && /\\bnode\\b[^|;&]*--test\\b|\\bnpm (run )?test\\b/.test(String(it.input.command || ''))", 'it.input', SUITE],
  ['ranSuite: --test of anything', '/\\bnode\\b[^|;&]*--test\\b|', '/--test\\b|', SUITE],
  ['ranSuite: npm run test', 'npm (run )?test', 'npm test', SUITE],
  ['ranSuite: node --test', '\\bnode\\b[^|;&]*--test\\b|', '', SUITE],
  ['ranSuite: asked is enough', "asked.add(it.id);", '{ asked.add(it.id); ran = true; }', SUITE],
  ['ranSuite: the result of any call', ' && asked.has(it.tool_use_id)', '', SUITE],
  ['task: the folder', "const DST = 'C:/Projects/.bearingkit-evals/bench/real-02';", "const DST = 'C:/Projects/.bearingkit-evals/bench/real-2';", TASK],
].map(([name, ...rest], i) => [`M${String(i + 1).padStart(2, '0')} ${name}`, ...rest]);
const COPY = ['evals/bench/real-02', 'tests/bench-real-02.test.cjs', 'tests/fixtures/tmpdir.cjs'];

const pool = (tasks, n) => { const out = []; let next = 0; const worker = async () => { while (next < tasks.length) { const i = next++; out[i] = await tasks[i](); } }; return Promise.all(Array.from({ length: n }, worker)).then(() => out); };

if (require.main === module) {
  const scratch = process.argv[2];
  if (!scratch) { console.error('usage: node evals/bench/real-02/mutants.cjs <scratch dir> [ids]'); process.exit(2); }
  const src = fs.readFileSync('evals/bench/real-02/build.cjs', 'utf8');
  const only = process.argv[3] ? process.argv[3].split(',') : null;
  const chosen = MUTANTS.filter(([name]) => !only || only.includes(name.split(' ')[0]));
  const control = ['M00 none (control)', '', '', [...new Set(chosen.map((m) => m[3]))].join('|')];
  const jobs = [control, ...chosen].map(([name, from, to, pattern], i) => () => {
    if (from && src.split(from).length !== 2) return Promise.resolve(`${name}: PATTERN NOT FOUND ONCE`);
    const mutated = from ? src.split(from).join(to) : src;
    try { new Script(mutated.replace(/^#!.*/, '')); } catch (e) { return Promise.resolve(`${name}: NOT A PROGRAM ${e.message}`); }
    const dir = path.join(scratch, `mutant-${i}`);
    fs.rmSync(dir, { recursive: true, force: true });
    for (const p of COPY) fs.cpSync(p, path.join(dir, p), { recursive: true });
    fs.writeFileSync(path.join(dir, 'evals/bench/real-02/build.cjs'), mutated);
    return new Promise((resolve) => execFile(process.execPath, ['--test', '--test-reporter=tap', `--test-name-pattern=${pattern}`, 'tests/bench-real-02.test.cjs'], { cwd: dir, timeout: 1800000, maxBuffer: 1 << 26 }, (err, stdout) => {
      const lines = stdout.split('\n');
      const at = lines.findIndex((l) => /error: /.test(l));
      const why = at < 0 ? '' : (lines[at].includes('|-') ? lines[at + 1] : lines[at]).trim().slice(0, 90);
      const ran = (/^# tests (\d+)/m.exec(stdout) || [])[1] || '0';
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
      resolve(`${name}: ${(err && err.killed) || ran === '0' ? 'NO RESULT' : err ? 'RED' : 'GREEN'} (${ran} run) ${why}`);
    }));
  });
  // At most three at once: under heavier load a run can time out for the load, not for the mutation.
  pool(jobs, 3).then((r) => {
    console.log(r.join('\n'));
    console.log(`${r.filter((l) => / RED /.test(l)).length} of ${chosen.length} mutants red; control ${/ GREEN /.test(r[0]) ? 'green' : 'NOT GREEN'}`);
  });
}

module.exports = { MUTANTS };
