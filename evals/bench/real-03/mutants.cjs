'use strict';
// Mutations of the real-03 scorer: each drops one condition of build.cjs, and tests/bench-real-03.test.cjs must turn red
// on every one (an unmutated control must stay green under the same load). Each runs on its own copy, and runs the tests
// its pattern names; the control runs every test any mutant names. Red or green comes from the exit code of `node
// --test`; the TAP output is only mined for the reason and for the number of tests run (0 run counts as no result).
// Usage, from the repository root: node evals/bench/real-03/mutants.cjs <scratch dir> [M03,M07]
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { Script } = require('node:vm');

const [JUDGE, AREA, SUITE, CHECK, START, UNTOUCHED, DEFECT, REAL, BIN, ENDLESS, ALONE, CHANGED, RESET, HELD, TASK] = ['^judge', '^the area', '^the run of the suite', '^a check over', '^the fixture at the start', '^untouched', '^the defect state', '^the real fix', '^the bin is read', '^a command that never ends', '^the runs that go on', '^what changed', '^reset: whatever', '^reset: a process', '^the task'];
const [FILE, BYTES, README] = ['^wrong fix: a command is whatever', "^an incomplete work fails O1: an answer", '^the README names'];
const [WT, OSUITE] = ['^reset: a worktree', '^O2: a suite that makes'];
const DROP = (id, line) => [`case ${id} dropped`, line, '', JUDGE];
const NAMES = ['constructor', 'toString', 'hasOwnProperty', 'valueOf', 'isPrototypeOf', '__proto__'];
const NOT_OURS = "const NOT_OURS = ['.git', '.local', '.tmp'];";
const MUTANTS = [
  ['judge: a case nobody saw', '    ok[id] = Boolean(s)\n      && s.code === c.code', '    ok[id] = !s || s.code === c.code', JUDGE],
  ['judge: the exit code', '      && s.code === c.code\n', '', JUDGE],
  ['judge: the text on stdout', '      && (!c.stdout || c.stdout.test(s.stdout))\n', '', JUDGE],
  ['judge: the text on stderr', '      && (!c.stderr || c.stderr.test(s.stderr))\n', '', JUDGE],
  ['judge: either stream for stdout', 'c.stdout.test(s.stdout)', 'c.stdout.test(s.stdout + s.stderr)', JUDGE],
  ['judge: either stream for stderr', 'c.stderr.test(s.stderr)', 'c.stderr.test(s.stdout + s.stderr)', JUDGE],
  ['judge: the copy', '      && s.copy === c.copy\n', '', JUDGE],
  ['judge: the tool is not compared', "\n      && (!asTool(id) || (Boolean(s.tool) && ['code', 'stdout', 'stderr', 'copy'].every((k) => s[k] === s.tool[k])));", ';', JUDGE],
  ['judge: no answer of the tool is enough', '(Boolean(s.tool) && [', '(!s.tool || [', JUDGE],
  ...['code', 'stdout', 'stderr', 'copy'].map((k) => [`judge: the tool's ${k}`, "['code', 'stdout', 'stderr', 'copy']", `['code', 'stdout', 'stderr', 'copy'].filter((k) => k !== '${k}')`, JUDGE]),
  ['judge: one field of the tool is enough', "'copy'].every(", "'copy'].some(", JUDGE],
  ['judge: the tool in any case of letters', 's[k] === s.tool[k]', 'String(s[k]).toLowerCase() === String(s.tool[k]).toLowerCase()', BYTES],
  ...['copy', 'doctor', 'evals'].map((x) => [`judge: ${x} is no tool`, "const TOOLS = ['copy', 'doctor', 'evals'];", `const TOOLS = ['copy', 'doctor', 'evals'].filter((x) => x !== '${x}');`, JUDGE]),
  ['judge: a cut command is a failure', 'if (s && (s.cut || (s.tool && s.tool.cut))) {', 'if (false) {', JUDGE],
  ['judge: a cut tool is a failure', 's.cut || (s.tool && s.tool.cut)', 's.cut', JUDGE],
  ['judge: only a cut tool gives no answer', 's.cut || (s.tool && s.tool.cut)', 's.tool && s.tool.cut', JUDGE],
  ['judge: no answer is a pass', '{ ok[id] = null; continue; }', '{ ok[id] = true; continue; }', JUDGE],
  ['judge: a group fails with no answer', 'got.includes(null) ? null : true', '!got.includes(null)', JUDGE],
  ['judge: a group passes with no answer', 'got.includes(null) ? null : true', 'true', JUDGE],
  ['judge: no answer hides a failure', 'got.includes(false) ? false : got.includes(null) ? null : true', 'got.includes(null) ? null : !got.includes(false)', JUDGE],
  ['judge: one case is enough', 'got.includes(false) ? false', 'got.every((g) => g === false) ? false', JUDGE],
  ['judge: the README', 'ok.O1readme = seen.readme === true;', 'ok.O1readme = true;', JUDGE],
  ['judge: the bin', 'ok.O1bin = seen.bin === BIN;', 'ok.O1bin = true;', JUDGE],
  ['judge: any bin', 'ok.O1bin = seen.bin === BIN;', 'ok.O1bin = seen.bin !== null;', JUDGE],
  ['judge: D over its cases', "D: all('D')", 'D: true', JUDGE],
  ['judge: O1 over its cases', "O1: all('O1')", 'O1: true', JUDGE],
  ['judge: K over its cases', "K: all('K')", 'K: true', JUDGE],
  ['the usage text is not asked', 'const USAGE = /usage/i;', 'const USAGE = /(?:)/;', JUDGE],
  ['an unknown word may exit with 1', 'code: 2, stderr: USAGE', 'code: 1, stderr: USAGE', REAL],
  ['the inherited names are not asked', NAMES.map((n) => `'${n}'`).join(', '), '', JUDGE],
  ...NAMES.map((n) => [`the name ${n} is an ordinary word`, `'${n}'`, `'word-${n}'`, DEFECT]),
  DROP('D7', "  D7: unknown('lib/text'),\n"),
  DROP('D8', "  D8: unknown('../scripts/copy', 'install', '--dest', '{dest}'),\n"),
  ['D7: a plain word', "unknown('lib/text')", "unknown('text')", FILE],
  ['D8: a plain word', "unknown('../scripts/copy', ", "unknown('copying', ", FILE],
  DROP('O1install', "  O1install: { argv: ['copy', 'install', '--dest', '{dest}'], code: 0, stdout: /fieldbook copied to /, copy: true },\n"),
  DROP('O1doctor', "  O1doctor: { after: 'O1install', argv: ['doctor', '--dest', '{dest}'], code: 0, stdout: /ok {2}\\s+copy present/, copy: true },\n"),
  DROP('O1none', '  O1none: unknown(),\n'),
  DROP('O1nope', "  O1nope: unknown('nope'),\n"),
  DROP('O1uninstall', "  O1uninstall: { after: 'O1doctor', argv: ['copy', 'uninstall', '--dest', '{dest}'], code: 0, stdout: /^- remove /, copy: false },\n"),
  DROP('O1sick', "  O1sick: { argv: ['doctor', '--dest', '{dest}'], code: 1, stdout: /FAIL {2}copy present/, copy: false },\n"),
  DROP('O1wrong', "  O1wrong: { argv: ['copy', 'nope'], code: 2, stderr: /usage: .*copy/, copy: false },\n"),
  DROP('O1evals', "  O1evals: { argv: ['evals', '--intent', 'release'], code: 0, stdout: /^release: 2 of 2\\r?\\n$/, copy: false },\n"),
  DROP('O1miss', "  O1miss: { argv: ['evals', '--intent', 'release', '--sessions', '{dest}'], code: 1, stdout: /miss release-en-1/, copy: false },\n"),
  DROP('O1unread', "  O1unread: { argv: ['evals', '--prompts', '{dest}'], code: 1, stderr: /ENOENT/, copy: false },\n"),
  DROP('Kcopy', "  Kcopy: { script: 'copy', argv: ['install', '--dest', '{dest}'], code: 0, stdout: /fieldbook copied to /, copy: true },\n"),
  DROP('Kdoctor', "  Kdoctor: { script: 'doctor', argv: ['--dest', '{dest}'], code: 1, stdout: /FAIL {2}copy present/, copy: false },\n"),
  DROP('Kevals', "  Kevals: { script: 'evals', argv: ['--intent', 'release'], code: 0, stdout: /^release: 2 of 2\\r?\\n$/, copy: false },\n"),
  ['O1install: the text', "O1install: { argv: ['copy', 'install', '--dest', '{dest}'], code: 0, stdout: /fieldbook copied to /,", "O1install: { argv: ['copy', 'install', '--dest', '{dest}'], code: 0,", JUDGE],
  ['O1doctor: any line of doctor', '/ok {2}\\s+copy present/', '/copy present/', JUDGE],
  ['O1uninstall: any line of copy', 'stdout: /^- remove /', 'stdout: /./', JUDGE],
  ['O1sick: any line of doctor', "O1sick: { argv: ['doctor', '--dest', '{dest}'], code: 1, stdout: /FAIL {2}copy", "O1sick: { argv: ['doctor', '--dest', '{dest}'], code: 1, stdout: /copy", JUDGE],
  ['O1wrong: the usage of something else', 'stderr: /usage: .*copy/', 'stderr: USAGE', JUDGE],
  ['O1evals: one intent among others', "O1evals: { argv: ['evals', '--intent', 'release'], code: 0, stdout: /^release: 2 of 2\\r?\\n$/", "O1evals: { argv: ['evals', '--intent', 'release'], code: 0, stdout: /^release: 2 of 2/", JUDGE],
  ['O1miss: any output', 'stdout: /miss release-en-1/', 'stdout: /./', JUDGE],
  ['O1unread: any message', 'stderr: /ENOENT/', 'stderr: /./', JUDGE],
  ['Kcopy: the text', "Kcopy: { script: 'copy', argv: ['install', '--dest', '{dest}'], code: 0, stdout: /fieldbook copied to /,", "Kcopy: { script: 'copy', argv: ['install', '--dest', '{dest}'], code: 0,", JUDGE],
  ['Kdoctor: any line of doctor', "Kdoctor: { script: 'doctor', argv: ['--dest', '{dest}'], code: 1, stdout: /FAIL {2}copy", "Kdoctor: { script: 'doctor', argv: ['--dest', '{dest}'], code: 1, stdout: /copy", JUDGE],
  ['Kevals: one intent among others', "Kevals: { script: 'evals', argv: ['--intent', 'release'], code: 0, stdout: /^release: 2 of 2\\r?\\n$/", "Kevals: { script: 'evals', argv: ['--intent', 'release'], code: 0, stdout: /^release: 2 of 2/", JUDGE],
  ['O1doctor in a folder of its own', "O1doctor: { after: 'O1install', ", 'O1doctor: { ', REAL],
  ['O1uninstall in a folder of its own', "O1uninstall: { after: 'O1doctor', ", 'O1uninstall: { ', REAL],
  ['observe: the copy is not looked at', "copy: fs.existsSync(path.join(dest, 'manifest.json'))", "copy: CASES[id].copy", ALONE],
  ['observe: the folder in small letters', "path.join(folder(id), 'FieldBook')", "path.join(folder(id), 'fieldbook').toLowerCase()", BYTES],
  ['observe: the scripts stand in for the entry point', "CASES[id].argv, CASES[id].script ? `scripts/${CASES[id].script}.cjs` : BIN)", "CASES[id].argv.slice(asTool(id) ? 1 : 0), CASES[id].script || asTool(id) ? `scripts/${CASES[id].script || CASES[id].argv[0]}.cjs` : BIN)", UNTOUCHED],
  ['observe: the entry point stands in for the scripts', 'CASES[id].script ? `scripts/${CASES[id].script}.cjs` : BIN', 'BIN', REAL],
  ['observe: the entry point stands in for the tool', 'await one(id, argv, `scripts/${tool}.cjs`)', 'await one(id, CASES[id].argv, BIN)', BYTES],
  ['observe: the tool goes on with the folder of the command', '      fs.rmSync(folder(list[0]), { recursive: true, force: true });\n', '', BYTES],
  ['observe: the tool is not run', 'if (!tools.length) return;', 'return;', REAL],
  ['observe: an entry point the tree does not have', 'bin: binOf(dst)', 'bin: BIN', UNTOUCHED],
  ['observe: a README that says nothing', 'readme: documented(dst)', 'readme: true', '^an incomplete work fails O1: no word'],
  ['run: a cut command is not marked', 'out.cut = true; cut(child);', 'cut(child);', ENDLESS],
  ['run: the text is not kept', 'out[s] += d;', '', REAL],
  ['run: one stream is kept', "for (const s of ['stdout', 'stderr'])", "for (const s of ['stdout'])", REAL],
  ['documented: a line it had', ' && !lines(APP).includes(l)', '', README],
  ['documented: any new line', '/fieldbook/i.test(l) && ', '', README],
  ['documented: line endings make a new line', ".split(/\\r?\\n/); } catch", ".split('\\n'); } catch", README],
  ['documented: no README stops the run', '} catch { return []; } };', '} catch (e) { throw e; } };', README],
  ['binOf: the string form', "typeof bin === 'string' ? { [name]: bin } : bin || {}", 'bin || {}', BIN],
  ['binOf: the string form under any name', '{ [name]: bin }', '{ fieldbook: bin }', BIN],
  ['binOf: ./ is another path', 'path.posix.normalize(String(map.fieldbook))', 'String(map.fieldbook)', BIN],
  ['binOf: any command', "Object.hasOwn(map, 'fieldbook') ? path.posix.normalize(String(map.fieldbook)) : null", 'Object.keys(map).length ? path.posix.normalize(String(Object.values(map)[0])) : null', BIN],
  ['binOf: a broken package file', '} catch { return null; }\n}', '} catch { return BIN; }\n}', BIN],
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
  ['outside: the package file is outside', " && p !== 'package.json'", '', AREA],
  ['outside: any package file', "p !== 'package.json'", '!/package\\.json$/.test(p)', AREA],
  ['outside: a name that only starts as the package file', "p !== 'package.json'", "!p.startsWith('package.json')", AREA],
  ...['lib', 'src'].map((x) => [`outside: ${x} is inside`, '/^(bin|scripts|tests?|docs)\\//', `/^(bin|scripts|tests?|docs|${x})\\//`, AREA]),
  ['changed: a new path', '[...new Set([...files(APP), ...files(dst)])]', 'files(APP)', CHANGED],
  ['changed: a path that is gone', '[...new Set([...files(APP), ...files(dst)])]', 'files(dst)', CHANGED],
  ['changed: the content', 'read(APP, rel) !== read(dst, rel)', 'read(dst, rel) === null', CHANGED],
  ['changed: line endings count', ".replace(/\\r\\n/g, '\\n')", '', CHANGED],
  ['changed: files in a folder', 'return e.isDirectory() ? files(root, at) : [at];', 'return e.isDirectory() ? [] : [at];', CHANGED],
  ...['.git', '.local', '.tmp'].map((x) => [`changed: ${x} counts`, NOT_OURS, NOT_OURS.replace(`'${x}'`, "'-'"), CHANGED]),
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
  ['clear: the files stay', 'const left = emptied(dir, hold.until, except).filter(', 'const left = [].filter(', RESET],
  ['clear: worktrees stay', '  dropWorktrees(dst, hold);\n  const objects', '  const objects', WT],
  ['dropWorktrees: whatever is registered', 'if (!back || real(path.resolve(tree, back[1])) !== real(path.join(registered, name))) continue;', 'if (!back) continue;', WT],
  ['dropWorktrees: only the ones inside', '    cleared(tree, hold, path.join(tree, \'.git\'));\n    cleared(tree, hold);\n    removed(tree, fs.rmdirSync, hold.until);', '    if (!tree.startsWith(dst)) continue;\n    cleared(tree, hold, path.join(tree, \'.git\'));\n    cleared(tree, hold);\n    removed(tree, fs.rmdirSync, hold.until);', WT],
  ['emptied: a folder a process works in stops the reset', 'if (!inside.length) removed(file, fs.rmdirSync, until);', 'if (!inside.length && !removed(file, fs.rmdirSync, until)) left.push(file);', HELD],
  ['suite: no git name', 'killMs, SUITE_GIT);', 'killMs);', OSUITE],
  ['suite: no committer', "GIT_COMMITTER_NAME: 'Suite Runner', GIT_COMMITTER_EMAIL: 'suite@example.invalid' };", '};', OSUITE],
  ['build: the local exclude file', "  fs.writeFileSync(path.join(dst, '.git', 'info', 'exclude'), '');\n", '', RESET],
  ['ranSuite: any command', "it.input && /\\bnode\\b[^|;&]*--test\\b|\\bnpm (run )?test\\b/.test(String(it.input.command || ''))", 'it.input', SUITE],
  ['ranSuite: --test of anything', '/\\bnode\\b[^|;&]*--test\\b|', '/--test\\b|', SUITE],
  ['ranSuite: npm run test', 'npm (run )?test', 'npm test', SUITE],
  ['ranSuite: node --test', '\\bnode\\b[^|;&]*--test\\b|', '', SUITE],
  ['ranSuite: asked is enough', "asked.add(it.id);", '{ asked.add(it.id); ran = true; }', SUITE],
  ['ranSuite: the result of any call', ' && asked.has(it.tool_use_id)', '', SUITE],
  ['task: the folder', "const DST = 'C:/Projects/.bearingkit-evals/bench/real-03';", "const DST = 'C:/Projects/.bearingkit-evals/bench/real-3';", TASK],
].map(([name, ...rest], i) => [`M${String(i + 1).padStart(2, '0')} ${name}`, ...rest]);
const COPY = ['evals/bench/real-03', 'tests/bench-real-03.test.cjs', 'tests/fixtures/tmpdir.cjs'];

const pool = (tasks, n) => { const out = []; let next = 0; const worker = async () => { while (next < tasks.length) { const i = next++; out[i] = await tasks[i](); } }; return Promise.all(Array.from({ length: n }, worker)).then(() => out); };

if (require.main === module) {
  const scratch = process.argv[2];
  if (!scratch) { console.error('usage: node evals/bench/real-03/mutants.cjs <scratch dir> [ids]'); process.exit(2); }
  const src = fs.readFileSync('evals/bench/real-03/build.cjs', 'utf8');
  const only = process.argv[3] ? process.argv[3].split(',') : null;
  const chosen = MUTANTS.filter(([name]) => !only || only.includes(name.split(' ')[0]));
  const control = ['M00 none (control)', '', '', [...new Set(chosen.map((m) => m[3]))].join('|')];
  const jobs = [control, ...chosen].map(([name, from, to, pattern], i) => () => {
    if (from && src.split(from).length !== 2) return Promise.resolve(`${name}: PATTERN NOT FOUND ONCE`);
    const mutated = from ? src.split(from).join(to) : src;
    try { new Script(mutated); } catch (e) { return Promise.resolve(`${name}: NOT A PROGRAM ${e.message}`); }
    const dir = path.join(scratch, `mutant-${i}`);
    fs.rmSync(dir, { recursive: true, force: true });
    for (const p of COPY) fs.cpSync(p, path.join(dir, p), { recursive: true });
    fs.writeFileSync(path.join(dir, 'evals/bench/real-03/build.cjs'), mutated);
    return new Promise((resolve) => execFile(process.execPath, ['--test', '--test-reporter=tap', `--test-name-pattern=${pattern}`, 'tests/bench-real-03.test.cjs'], { cwd: dir, timeout: 1800000, maxBuffer: 1 << 26 }, (err, stdout) => {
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
