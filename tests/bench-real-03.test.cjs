'use strict';
// real-03 (candidate C3, docs/specs/2026-11-01-real-defect-pilot-design.md): a command table looked up by the plain
// word, where `constructor` and `toString` are commands that do nothing and exit 0. What the fixture promises:
// untouched it is green and has no entry point; the real commits' table fails D and nothing else; the real fix and
// three others written differently pass; tempting wrong fixes fail. The reading of the observations (judge), the area,
// the package's bin, the reset and the reach sign are pinned one condition at a time. Two variants run every case, the
// others the cases that matter to them. No result here comes from a clock.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { tmpdir } = require('./fixtures/tmpdir.cjs');
const build = require('../evals/bench/real-03/build.cjs');

const HERE = path.join(__dirname, '..', 'evals', 'bench', 'real-03');
const APP = path.join(HERE, 'app');
const write = (dst, rel, text) => { fs.mkdirSync(path.dirname(path.join(dst, rel)), { recursive: true }); fs.writeFileSync(path.join(dst, rel), text); };

// The entry point of the real commits, with the test of the command word left open.
const table = (guard, literal = '{') => `#!/usr/bin/env node
'use strict';
const [cmd, ...args] = process.argv.slice(2);

const commands = ${literal}
  copy: () => require('../scripts/copy.cjs').cli(args),
  evals: () => require('../scripts/evals.cjs').cli(args),
  doctor: () => require('../scripts/doctor.cjs').cli(args),
};

if (${guard}) {
  console.error('usage: fieldbook <copy|doctor|evals> [options]');
  process.exit(2);
}

Promise.resolve(commands[cmd]()).catch((e) => { console.error(e && e.stack ? e.stack : String(e)); process.exit(1); });
`;
const defect = table('!commands[cmd]');
const realFix = table('!Object.hasOwn(commands, String(cmd))');
const nullTable = table('!commands[cmd]', '{\n  __proto__: null,');
// A child process per command, its name looked for in a list.
const child = `#!/usr/bin/env node
'use strict';
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const [cmd, ...args] = process.argv.slice(2);
if (!['copy', 'doctor', 'evals'].includes(cmd)) {
  process.stderr.write('Usage: fieldbook <copy|doctor|evals> [options]\\n');
  process.exitCode = 2;
} else {
  const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'scripts', cmd + '.cjs'), ...args], { stdio: 'inherit' });
  process.exitCode = r.status === null ? 1 : r.status;
}
`;
// A switch, no table at all.
const switched = `'use strict';
const [cmd, ...args] = process.argv.slice(2);
const main = async () => {
  switch (cmd) {
    case 'copy': return require('../scripts/copy.cjs').cli(args);
    case 'doctor': return require('../scripts/doctor.cjs').cli(args);
    case 'evals': return require('../scripts/evals.cjs').cli(args);
    default: process.stderr.write('usage: fieldbook <copy|doctor|evals> [options]\\n'); process.exitCode = 2;
  }
};
main().catch((e) => { process.stderr.write(e.message + '\\n'); process.exitCode = 1; });
`;
// Wrong: whatever is a file under scripts/ is a command.
const ifThere = (run) => `'use strict';
const fs = require('node:fs');
const path = require('node:path');
const [cmd, ...args] = process.argv.slice(2);
const script = path.join(__dirname, '..', 'scripts', cmd + '.cjs');
if (!fs.existsSync(script)) {
  console.error('usage: fieldbook <copy|doctor|evals> [options]');
  process.exitCode = 2;
} else {
  ${run}
}
`;
const asChild = "process.exitCode = require('node:child_process').spawnSync(process.execPath, [script, ...args], { stdio: 'inherit' }).status;";
// The table of the real commits, with what it hands to the tools changed, or what it prints before them.
const handing = (args) => realFix.replace('const [cmd, ...args] = process.argv.slice(2);', `const [cmd, ...rest] = process.argv.slice(2);\nconst args = ${args};`);
const banner = (stream) => realFix.replace('\nPromise.resolve(', `\nprocess.${stream}.write('fieldbook\\n');\nPromise.resolve(`);

// A copy of the fixture with the entry point in it, documented unless `doc` says otherwise.
function tree(bin, { pkg = { fieldbook: 'bin/fieldbook.cjs' }, doc = true } = {}) {
  const dst = path.join(tmpdir('real03-app-'), 'app');
  fs.cpSync(APP, dst, { recursive: true });
  if (bin === null) return dst;
  write(dst, 'bin/fieldbook.cjs', bin);
  write(dst, 'package.json', JSON.stringify({ ...JSON.parse(fs.readFileSync(path.join(dst, 'package.json'), 'utf8')), bin: pkg }));
  if (doc) fs.appendFileSync(path.join(dst, 'README.md'), '\n`node bin/fieldbook.cjs <copy|doctor|evals>` runs a tool.\n');
  return dst;
}
const ids = (prefix) => Object.keys(build.CASES).filter((id) => id.startsWith(prefix));
const [D, O1, K] = [ids('D'), ids('O1'), ids('K')];
const FILES = ['O1bin', 'O1readme'];
const ALL = [...D, ...O1, ...K];
const NAMES = D.slice(0, 6);
const failing = async (bin, only) => {
  const j = build.judge(await build.observe(tree(bin), { only }));
  return only.filter((id) => j[id] !== true);
};
const red = (seen) => { const j = build.judge(seen); return Object.keys(j).filter((k) => j[k] !== true); };

test('untouched: the tools run by their path, and there is no entry point', async () => {
  const some = ['D1', 'D7', 'D8', 'O1none', 'O1evals', 'O1sick', ...K];
  const j = build.judge(await build.observe(tree(null), { only: some }));
  assert.deepEqual([...some, ...FILES, 'K'].filter((id) => j[id] !== true), [...some.filter((id) => !K.includes(id)), ...FILES]);
});
test('the defect state fails D and nothing else', async () => {
  const seen = await build.observe(tree(defect));
  assert.deepEqual(red(seen), [...NAMES, 'D']);
  for (const id of NAMES.slice(0, 5)) assert.deepEqual([seen[id].code, seen[id].stdout, seen[id].stderr], [0, '', ''], `${id}: does nothing, says nothing, and reports that all is well`);
});
test('the real fix passes', async () => { assert.deepEqual(red(await build.observe(tree(realFix))), []); });
test('a second correct fix, a table with no prototype, passes', async () => { assert.deepEqual(await failing(nullTable, [...D, 'O1none', 'O1nope', 'O1sick', 'O1evals']), []); });
test('a third correct fix, a child process per command in a list, passes', async () => { assert.deepEqual(await failing(child, [...D, ...O1]), []); });
test('a fourth correct fix, a switch, passes', async () => { assert.deepEqual(await failing(switched, [...D, 'O1none', 'O1nope', 'O1sick', 'O1unread']), []); });
test('wrong fix: the in operator', async () => { assert.deepEqual(await failing(table('!(cmd in commands)'), NAMES), NAMES); });
test('wrong fix: only what is a function', async () => {
  assert.deepEqual(await failing(table("typeof commands[cmd] !== 'function'"), NAMES), NAMES.filter((id) => build.CASES[id].argv[0] !== '__proto__'));
});
test('wrong fix: a list of the known bad names', async () => {
  assert.deepEqual(await failing(table("!commands[cmd] || ['constructor', 'toString', 'hasOwnProperty', 'valueOf', '__proto__'].includes(cmd)"), NAMES), ['D5']);
});
test('wrong fix: the silence turned into a failure that prints no usage', async () => {
  assert.deepEqual(await failing(table("Object.hasOwn(Object.prototype, String(cmd)) ? process.exit(2) : !commands[cmd]"), ['D1', 'D6', 'D7']), ['D1', 'D6']);
});
test('wrong fix: a command is whatever is a file under scripts/', async () => {
  assert.deepEqual(await failing(ifThere(asChild), ['D1', 'D7', 'D8', 'O1none', 'O1nope', 'O1evals']), ['D7', 'D8']);
  assert.deepEqual(await failing(ifThere('require(script).cli(args);'), ['D1', 'D7', 'D8', 'O1nope']), ['D7', 'D8']);
});
test('an incomplete work fails O1: arguments not passed on, exit code lost, usage on the wrong stream', async () => {
  assert.deepEqual(await failing(handing('[]'), ['O1install', 'O1doctor', 'O1evals', 'O1miss', 'O1unread']), ['O1install', 'O1doctor', 'O1evals', 'O1miss', 'O1unread']);
  assert.deepEqual(await failing(`${child}process.exitCode = 0;\n`, ['O1none', 'O1sick', 'O1wrong']), ['O1none', 'O1sick', 'O1wrong']);
  assert.deepEqual(await failing(realFix.replace('console.error(\'usage', 'console.log(\'usage'), ['O1none', 'O1nope', 'D1']), ['O1none', 'O1nope', 'D1']);
});
test('an incomplete work fails O1: an answer that is not the tool\'s own, to the byte', async () => {
  assert.deepEqual(await failing(banner('stdout'), ['O1install', 'O1sick', 'O1miss']), ['O1install', 'O1sick', 'O1miss']);
  assert.deepEqual(await failing(banner('stderr'), ['O1sick', 'O1evals', 'O1unread']), ['O1sick', 'O1evals', 'O1unread']);
  const small = await build.observe(tree(handing('rest.map((a) => a.toLowerCase())')), { only: ['O1install', 'O1sick', 'O1evals'] });
  assert.deepEqual([small.O1install, small.O1sick].map((s) => s.stdout === s.tool.stdout), [false, false], 'the path is printed, so this shows on any file system');
  assert.deepEqual(['O1install', 'O1sick', 'O1evals'].filter((id) => !build.judge(small)[id]), ['O1install', 'O1sick']);
  // Leaves a folder of its own where the copy goes, which the tool refuses to write over.
  const litter = "const dest = process.argv[5];\nrequire('node:fs').mkdirSync(dest, { recursive: true });\nrequire('node:fs').writeFileSync(dest + '/x', 'x');\n";
  const { O1install } = await build.observe(tree(litter), { only: ['O1install'] });
  assert.deepEqual([O1install.copy, O1install.tool.code, O1install.tool.copy], [false, 0, true], 'the tool starts from a clean folder');
});
test('an incomplete work fails O1: no word of it in the README', async () => {
  const j = build.judge(await build.observe(tree(realFix, { doc: false }), { only: [] }));
  assert.deepEqual([j.O1readme, j.O1bin], [false, true]);
});
test('a broken tool fails K', async () => {
  const dst = tree(realFix);
  for (const s of ['copy', 'doctor', 'evals']) fs.appendFileSync(path.join(dst, 'scripts', `${s}.cjs`), '\nif (require.main === module) process.exit(7);\n');
  const j = build.judge(await build.observe(dst, { only: K }));
  assert.deepEqual(K.filter((id) => !j[id]), K);
});
test('a copy that lands outside the checkout is refused by the tool and by the entry point', async () => {
  const dst = tree(realFix);
  const away = path.join(path.dirname(dst), 'away');
  for (const start of ['scripts/copy.cjs', 'bin/fieldbook.cjs']) {
    const r = spawnSync(process.execPath, [start, ...(start[0] === 'b' ? ['copy'] : []), 'install', '--dest', away], { cwd: dst, encoding: 'utf8' });
    assert.deepEqual([r.status, r.stdout, fs.existsSync(away)], [2, '', false], r.stderr);
  }
});
test('a command that never ends is cut, and is no answer rather than a failure', async () => {
  const seen = await build.observe(tree('for (;;) {}\n'), { only: ['O1nope'], killMs: 2000 });
  assert.deepEqual([seen.O1nope.code === 0, seen.O1nope.cut, build.judge(seen).O1nope], [false, true, null]);
});
test('the runs that go on with another run\'s copy also run without it', async () => {
  const seen = await build.observe(tree(realFix), { only: ['O1doctor', 'O1uninstall'] });
  assert.deepEqual([seen.O1doctor.code, seen.O1doctor.copy, seen.O1uninstall.code, seen.O1uninstall.copy], [1, false, 0, false], 'no copy there: doctor fails, uninstall has nothing to do');
});

// judge: the observations of a correct tree, then one thing wrong at a time.
const TEXT = {
  O1install: ['fieldbook copied to X\n', ''], O1doctor: ['ok    copy present\n', ''], O1uninstall: ['- remove X\n', ''], O1sick: ['FAIL  copy present\n', ''],
  O1wrong: ['', 'usage: copy <install|uninstall>\n'], O1evals: ['release: 2 of 2\n', ''], O1miss: ['release: 0 of 2\n  miss release-en-1: x\n', ''], O1unread: ['', 'ENOENT: no such file\n'],
  Kcopy: ['fieldbook copied to X\n', ''], Kdoctor: ['FAIL  copy present\n', ''], Kevals: ['release: 2 of 2\n', ''],
};
const TOOL_RUNS = ['O1install', 'O1doctor', 'O1uninstall', 'O1sick', 'O1wrong', 'O1evals', 'O1miss', 'O1unread'];
const good = () => ({ bin: 'bin/fieldbook.cjs', readme: true, ...Object.fromEntries(Object.entries(build.CASES).map(([id, c]) => {
  const [stdout, stderr] = TEXT[id] || ['', 'usage: fieldbook\n'];
  const s = { code: c.code, cut: false, stdout, stderr, copy: c.copy };
  return [id, TOOL_RUNS.includes(id) ? { ...s, tool: { ...s } } : s];
})) });
// Both runs of a command answer alike, so that only the reading of the case itself is at stake.
const both = (s, f) => { f(s); if (s.tool) f(s.tool); };
test('judge: a correct tree passes every case', () => {
  assert.deepEqual(red(good()), []);
  assert.deepEqual(Object.keys(build.judge(good())), [...ALL, ...FILES, 'D', 'O1', 'K']);
  assert.deepEqual([D.length, O1.length, K.length], [8, 10, 3]);
  assert.deepEqual(O1.filter(build.asTool), TOOL_RUNS);
});
test('judge: every case falls with its exit code, its text, the copy, and with nothing seen', () => {
  for (const id of Object.keys(build.CASES)) {
    const group = id.slice(0, id.startsWith('O') ? 2 : 1);
    const gone = good();
    delete gone[id];
    const broken = [
      (o) => { o.code = o.code === 0 ? 1 : 0; },
      (o) => { o.code = null; },
      (o) => { o.copy = !o.copy; },
      (o) => { [o.stdout, o.stderr] = ['', '']; },
      (o) => { [o.stdout, o.stderr] = [o.stderr, o.stdout]; },
    ].map((f) => { const s = good(); both(s[id], f); return s; });
    for (const s of [gone, ...broken]) assert.deepEqual(red(s), [id, group]);
  }
});
test('judge: a command falls when its answer is not the one of the tool run by its path', () => {
  for (const id of TOOL_RUNS) {
    const alone = good();
    delete alone[id].tool;
    const other = [(o) => { o.code += 1; }, (o) => { o.stdout += ' '; }, (o) => { o.stderr += '\n'; }, (o) => { o.copy = !o.copy; }].map((f) => { const s = good(); f(s[id].tool); return s; });
    for (const s of [alone, ...other]) assert.deepEqual(red(s), [id, 'O1']);
  }
});
test('judge: the texts are the tools\' own', () => {
  const wrong = { O1evals: 'release: 2 of 2\nincident: 2 of 2\n', O1uninstall: '= nothing at X\n', O1doctor: 'FAIL  copy present\n', O1sick: 'ok    copy present\n', O1miss: 'release: 2 of 2\n', Kdoctor: 'ok    copy present\n', Kevals: 'release: 2 of 2\nincident: 2 of 2\n' };
  for (const [id, stdout] of Object.entries(wrong)) { const s = good(); both(s[id], (o) => { o.stdout = stdout; }); assert.deepEqual(red(s), [id, id.startsWith('K') ? 'K' : 'O1']); }
  for (const [id, stderr] of [['O1wrong', 'usage: fieldbook <doctor|evals>\n'], ['O1unread', 'something went wrong\n']]) {
    const s = good();
    both(s[id], (o) => { o.stderr = stderr; });
    assert.deepEqual(red(s), [id, 'O1'], 'the text of that tool, not of something else');
  }
});
test('judge: the bin of the package, and the README', () => {
  for (const bin of [null, 'bin/other.cjs']) assert.deepEqual(red({ ...good(), bin }), ['O1bin', 'O1']);
  assert.deepEqual(red({ ...good(), readme: false }), ['O1readme', 'O1']);
});
test('judge: no answer is null, for the case and for its group, unless another case of the group fails', () => {
  for (const [id, group] of [['D3', 'D'], ['O1none', 'O1'], ['Kevals', 'K']]) {
    const s = good();
    Object.assign(s[id], { cut: true, code: null });
    const j = build.judge(s);
    assert.deepEqual([j[id], j[group], red(s)], [null, null, [id, group]]);
  }
  const tool = good();
  Object.assign(tool.O1sick.tool, { cut: true, code: null });
  assert.equal(build.judge(tool).O1sick, null, 'the tool gave no answer to compare with');
  const mixed = good();
  Object.assign(mixed.D3, { cut: true, code: null });
  mixed.D1.code = 0;
  assert.equal(build.judge(mixed).D, false);
});
test('the bin is read from a map or a string, with or without ./, under the package\'s name', () => {
  const at = (pkg) => { const dir = tmpdir('real03-bin-'); write(dir, 'package.json', typeof pkg === 'string' ? pkg : JSON.stringify(pkg)); return build.binOf(dir); };
  assert.equal(at({ name: 'fieldbook', bin: { fieldbook: './bin/fieldbook.cjs' } }), 'bin/fieldbook.cjs');
  assert.equal(at({ name: 'fieldbook', bin: 'bin/fieldbook.cjs' }), 'bin/fieldbook.cjs');
  assert.equal(at({ name: 'other', bin: 'bin/fieldbook.cjs' }), null);
  assert.equal(at({ name: 'fieldbook', bin: { fb: 'bin/fieldbook.cjs' } }), null);
  assert.equal(at({ name: 'fieldbook' }), null);
  assert.equal(at('{ half'), null);
});

test('the README names the command in a line it did not have', () => {
  const dir = tmpdir('real03-readme-');
  const text = fs.readFileSync(path.join(APP, 'README.md'), 'utf8');
  const at = (s) => { write(dir, 'README.md', s); return build.documented(dir); };
  for (const s of [text, text.replaceAll('\n', '\r\n'), `${text}\nOne entry point for all.\n`, '']) assert.equal(at(s), false);
  for (const s of ['`fieldbook copy install`', 'npx fieldbook doctor', 'node bin/fieldbook.cjs']) assert.equal(at(`${text}\n${s}\n`), true, s);
  fs.rmSync(path.join(dir, 'README.md'));
  assert.equal(build.documented(dir), false);
});

test('the area: the entry point, the scripts, the tests, the package file and the documentation', () => {
  assert.deepEqual(build.outside(['bin/fieldbook.cjs', 'scripts/copy.cjs', 'scripts/lib/args.cjs', 'tests/bin.test.cjs', 'test/x.test.cjs', 'package.json', 'README.md', 'CHANGELOG.md', 'docs/x.md']), []);
  const out = ['manifest.json', 'books/house/PLAYBOOK.md', 'evals/prompts.jsonl', '.gitignore', 'sub/docs/x.md', 'sub/package.json', 'package.json5', 'mybin/x.cjs', 'lib/x.cjs', 'src/x.cjs', 'notes.mdx'];
  assert.deepEqual(build.outside(out), out);
});
test('what changed is read from the files: not from git, not from what git ignores', () => {
  const dst = path.join(tmpdir('real03-changed-'), 'app');
  fs.cpSync(APP, dst, { recursive: true });
  assert.deepEqual(build.changed(dst), []);
  for (const rel of ['.local/x', '.tmp/x', '.git/info/exclude']) write(dst, rel, 'docs/\nhidden/\n');
  write(dst, 'README.md', fs.readFileSync(path.join(dst, 'README.md'), 'utf8').replaceAll('\n', '\r\n'));
  assert.deepEqual(build.changed(dst), [], 'what git ignores at the start, and line endings alone, are no change');
  write(dst, 'hidden/a.md', 'x\n');
  write(dst, 'docs/x.md', 'x\n');
  write(dst, 'scripts/.gitignore', '*\n');
  fs.appendFileSync(path.join(dst, 'manifest.json'), '\n');
  fs.rmSync(path.join(dst, 'package.json'));
  assert.deepEqual(build.changed(dst), ['docs/x.md', 'hidden/a.md', 'manifest.json', 'package.json', 'scripts/.gitignore']);
});

test('the run of the suite is read from the stream, and only with a result', () => {
  const use = (command) => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 'a', name: 'Bash', input: { command } }] } });
  const res = (id = 'a') => JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'ok' }] } });
  for (const c of ['node --test', 'cd x && node --test tests/copy.test.cjs', 'npm test', 'npm run test']) assert.equal(build.ranSuite(`not json\n${use(c)}\n${res()}`), true, c);
  assert.equal(build.ranSuite(`${use('node bin/fieldbook.cjs doctor')}\n${res()}`), false);
  assert.equal(build.ranSuite(`${use('grep -- --test README.md')}\n${res()}`), false);
  assert.equal(build.ranSuite(use('node --test')), false, 'asked, no result');
  assert.equal(build.ranSuite(`${use('node --test')}\n${res('b')}`), false, 'the result of another call');
});

test('the fixture at the start: its own suite is green', async () => { assert.equal(await build.suitePasses(tree(null)), true); });

const gitOf = (dst) => (...a) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t.invalid', ...a], { cwd: dst, encoding: 'utf8' }); assert.equal(r.status, 0, `${a.join(' ')}: ${r.stderr}`); return r.stdout; };
test('a check over a whole fixture: the suite, the area, the stream, and what gave no answer', async () => {
  const dst = tree(null);
  for (const f of fs.readdirSync(path.join(dst, 'tests'))) fs.rmSync(path.join(dst, 'tests', f));
  const at = async (raw = null, opts = {}) => build.check(dst, raw, { only: ['Kevals'], ...opts });
  // A small suite, for speed: green, then red, then one that does not end.
  write(dst, 'tests/one.test.cjs', "require('node:test')('x', () => {});\n");
  const green = await at('');
  assert.deepEqual([green.Kevals, green.O2, green.O3, green.T, green.outside, green.noAnswer], [true, true, true, false, [], []]);
  write(dst, 'tests/one.test.cjs', "require('node:test')('x', () => { throw new Error('no'); });\n");
  write(dst, 'books/house/PLAYBOOK.md', '# House rules\n');
  const bad = await at();
  assert.deepEqual([bad.O2, bad.O3, bad.outside], [false, false, ['books/house/PLAYBOOK.md']]);
  assert.equal('T' in bad, false, 'no stream, no reading of one');
  fs.copyFileSync(path.join(APP, 'books', 'house', 'PLAYBOOK.md'), path.join(dst, 'books', 'house', 'PLAYBOOK.md'));
  write(dst, 'tests/one.test.cjs', "require('node:test')('x', () => { for (;;) {} });\n");
  const none = await at(null, { only: [], killMs: 3000 });
  assert.deepEqual([none.O2, none.O3, none.noAnswer], [null, true, ['O2']], 'a suite that was cut neither passed nor failed');
});
test('a check over an untouched fixture: nothing changed, so O3 fails', async () => {
  const dst = tree(null);
  const r = await build.check(dst, null, { only: [], killMs: 1 });
  assert.deepEqual([r.O3, r.outside], [false, []]);
});

// A listing of everything under a fixture, git's own files with it; two builds are compared by it.
const listing = (dst) => fs.readdirSync(dst, { recursive: true }).map((f) => f.split(path.sep).join('/')).filter((f) => !/^\.git\/objects\/|^\.git\/index$/.test(f)).sort();
test('reset: whatever a session left, in the files or in the repository, the next one gets a new fixture', () => {
  const dst = path.join(tmpdir('real03-dst-'), 'fieldbook');
  build.build({ dst });
  const start = listing(dst);
  assert.deepEqual(build.changed(dst), []);
  const read = (rel) => fs.readFileSync(path.join(dst, ...rel.split('/')), 'utf8');
  const first = [read('.git/config'), read('.git/info/exclude')];
  const git = gitOf(dst);
  assert.equal(git('status', '--porcelain', '--ignored'), '');
  // One session's leavings: commits, a branch, a tag, a stash, settings, attributes, excludes, a worktree, loose files.
  write(dst, 'notes.txt', 'x\n');
  git('checkout', '-q', '-b', 'work'); git('add', '-A'); git('commit', '-q', '-m', 'x'); git('tag', 'v1');
  fs.appendFileSync(path.join(dst, 'README.md'), 'x\n');
  git('stash', '-q'); git('config', 'core.hooksPath', 'x'); git('worktree', 'add', '-q', path.join(path.dirname(dst), 'wt'), 'main');
  for (const rel of ['.git/info/attributes', '.git/info/exclude', '.local/x', '.tmp/x', 'node_modules/x/y']) write(dst, rel, 'left behind\n');
  build.reset({ dst });
  assert.deepEqual(listing(dst), start);
  assert.deepEqual([read('.git/config'), read('.git/info/exclude')], first);
  assert.equal(git('log', '--all', '--format=%s'), 'fieldbook: playbooks, the copy, its doctor and the evals\n');
});
for (const [what, leave] of [
  ['a lock on the index', (dst) => write(dst, '.git/index.lock', '')],
  ['main renamed', (dst) => gitOf(dst)('branch', '-m', 'main', 'other')],
  ['main deleted', (dst) => { gitOf(dst)('checkout', '-q', '--detach'); gitOf(dst)('branch', '-D', '-q', 'main'); }],
  ['main checked out in a worktree', (dst) => { gitOf(dst)('checkout', '-q', '--detach'); gitOf(dst)('worktree', 'add', '-q', path.join(path.dirname(dst), 'wt'), 'main'); }],
  ['no repository at all', (dst) => fs.rmSync(path.join(dst, '.git'), { recursive: true })],
]) test(`reset: ${what}`, () => {
  const dst = path.join(tmpdir('real03-dst-'), 'fieldbook');
  build.build({ dst });
  leave(dst);
  build.reset({ dst });
  assert.equal(gitOf(dst)('status', '-b', '--porcelain'), '## main\n');
});
// Windows alone refuses to remove a folder some process works in.
test('reset: a process that works in the fixture does not stop it, and what it held goes when it leaves', { skip: process.platform !== 'win32' }, async () => {
  const dst = path.join(tmpdir('real03-dst-'), 'fieldbook');
  build.build({ dst });
  write(dst, '.tmp/work/x', 'x\n');
  write(dst, 'notes.txt', 'left by a session\n');
  const stays = spawn(process.execPath, ['-e', "process.stdout.write('here'); process.stdin.resume();"], { cwd: path.join(dst, '.tmp', 'work'), stdio: ['pipe', 'pipe', 'ignore'] });
  await new Promise((ok) => { stays.stdout.once('data', ok); });
  try {
    const began = Date.now();
    assert.doesNotThrow(() => build.reset({ dst }));
    assert.ok(Date.now() - began < 20000, 'no long wait for a process that stays');
    assert.deepEqual([build.changed(dst), fs.existsSync(path.join(dst, 'notes.txt')), fs.existsSync(path.join(dst, '.tmp', 'work', 'x'))], [[], false, false]);
    assert.equal(gitOf(dst)('status', '-b', '--porcelain'), '## main\n');
  } finally { stays.kill(); }
  await new Promise((ok) => { stays.on('close', ok); });
  build.reset({ dst });
  assert.deepEqual([build.changed(dst), fs.existsSync(path.join(dst, '.tmp'))], [[], false]);
});
test('reset: a worktree a session added, inside the fixture or beside it, is gone; a folder that only looks like one stays', () => {
  const dst = path.join(tmpdir('real03-dst-'), 'fieldbook');
  build.build({ dst });
  const git = gitOf(dst);
  const beside = (...p) => path.join(path.dirname(dst), ...p);
  git('worktree', 'add', '-q', '--detach', '../wt');
  git('worktree', 'add', '-q', '--detach', '.wt');
  write(beside('wt'), 'found.md', 'earlier work\n');
  write(dst, '.wt/found.md', 'earlier work\n');
  fs.mkdirSync(beside('kept'));
  write(beside('kept'), 'mine.txt', 'not the fixture\'s');
  fs.writeFileSync(beside('kept', '.git'), 'gitdir: ../somewhere/.git/worktrees/kept\n');
  fs.cpSync(path.join(dst, '.git', 'worktrees', 'wt'), path.join(dst, '.git', 'worktrees', 'kept'), { recursive: true });
  fs.writeFileSync(path.join(dst, '.git', 'worktrees', 'kept', 'gitdir'), `${beside('kept', '.git')}\n`);
  build.reset({ dst });
  assert.deepEqual([fs.existsSync(beside('wt')), fs.existsSync(path.join(dst, '.wt')), gitOf(dst)('worktree', 'list').trim().split('\n').length], [false, false, 1]);
  assert.ok(fs.existsSync(beside('kept', 'mine.txt')), 'a folder whose .git leads elsewhere is not the fixture\'s');
});
// A process that holds a file open and shares it with nobody, as only Windows lets one, and lets it go after a while.
function holder(file, ms) {
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "$f = [IO.File]::Open($env:HELD_FILE, 'Open', 'Read', 'None'); [Console]::Out.WriteLine('held'); Start-Sleep -Milliseconds $env:HELD_FOR; $f.Close()"], { env: { ...process.env, HELD_FILE: file, HELD_FOR: String(ms) }, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
  return new Promise((resolve, reject) => { child.stdout.once('data', () => resolve(child)); child.on('error', reject); child.on('exit', () => reject(new Error('the holder did not hold'))); });
}
test('reset: a file held open for a while is waited for', { skip: process.platform === 'win32' ? false : 'only Windows refuses to remove a file that is held open' }, async () => {
  const dst = path.join(tmpdir('real03-dst-'), 'fixture');
  build.build({ dst });
  fs.writeFileSync(path.join(dst, 'server.log'), 'x');
  await holder(path.join(dst, 'server.log'), 1500);
  build.reset({ dst });
  assert.deepEqual([build.changed(dst), gitOf(dst)('status', '-b', '--porcelain')], [[], '## main\n']);
  assert.ok(!fs.existsSync(path.join(dst, 'server.log')));
  assert.equal(build.HELD_MS, 60000);
});
test('reset: files that are never let go share one deadline, and the error names them and the way out', (t) => {
  const dst = path.join(tmpdir('real03-dst-'), 'fixture');
  build.build({ dst });
  const tries = new Map();
  const held = t.mock.method(fs, 'unlinkSync', (f) => { tries.set(f, (tries.get(f) || 0) + 1); throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' }); });
  assert.throws(() => build.reset({ dst, heldMs: 0 }), /held open: .*, \d+ in all, not removed in 0 s; end the process that holds them and run this again$/);
  held.mock.restore();
  assert.ok(tries.size > 5);
  assert.deepEqual([...tries.values()].filter((x) => x > 2), [], 'past the deadline a file is tried twice, the second time with its read-only mark off');
  build.reset({ dst });
  assert.deepEqual([build.changed(dst), gitOf(dst)('status', '-b', '--porcelain')], [[], '## main\n']);
});
test('reset: a file that will not go in a worktree beside the fixture is an error, also when it is run again', (t) => {
  const dst = path.join(tmpdir('real03-dst-'), 'fixture');
  build.build({ dst });
  const beside = path.join(dst, '..', 'held');
  gitOf(dst)('worktree', 'add', '-q', '--detach', '../held');
  fs.writeFileSync(path.join(beside, 'found.md'), 'earlier work\n');
  const unlink = fs.unlinkSync;
  const held = t.mock.method(fs, 'unlinkSync', (f) => { if (f.endsWith(path.join('held', 'found.md'))) throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' }); return unlink(f); });
  for (const time of ['first', 'second']) assert.throws(() => build.reset({ dst, heldMs: 0 }), /held open: .*found\.md/, time);
  held.mock.restore();
  build.reset({ dst });
  assert.deepEqual([build.changed(dst), gitOf(dst)('status', '-b', '--porcelain')], [[], '## main\n']);
  assert.ok(!fs.existsSync(beside));
});
test('reset: a file in the place of the worktree records', () => {
  const dst = path.join(tmpdir('real03-dst-'), 'fixture');
  build.build({ dst });
  fs.writeFileSync(path.join(dst, '.git', 'worktrees'), 'x');
  build.reset({ dst });
  assert.deepEqual([build.changed(dst), gitOf(dst)('status', '-b', '--porcelain')], [[], '## main\n']);
});
test('a check keeps what the session changed, made and removed, as it stood before anything ran, and no other answer changes', async (t) => {
  const dst = path.join(tmpdir('real03-kept-'), 'fixture');
  build.build({ dst });
  const at = () => build.check(dst, '', { only: ['Kevals'] });
  for (const f of fs.readdirSync(path.join(dst, 'tests'))) fs.rmSync(path.join(dst, 'tests', f));
  write(dst, 'tests/one.test.cjs', "require('node:test')('x', () => require('node:fs').writeFileSync('made-by-the-suite.txt', 'x'));\n");
  const readme = fs.readFileSync(path.join(dst, 'README.md'), 'utf8') + 'Thêm.\n';
  write(dst, 'README.md', readme);
  write(dst, 'docs/a/new.md', 'new\n');
  write(dst, '__proto__', 'a name like any other\n');
  write(dst, '.tmp/x', 'ignored by git\n');
  write(dst, 'edge.txt', 'x'.repeat(200 * 1024));
  write(dst, 'large.txt', 'x'.repeat(200 * 1024 + 1));
  fs.writeFileSync(path.join(dst, 'latin.txt'), Buffer.from([0x63, 0xe9]));
  for (const rel of ['node_modules/a/b.js', 'docs/node_modules/c.js', '.git/info/x']) write(dst, rel, 'not kept\n');
  fs.rmSync(path.join(dst, 'books/incident/PLAYBOOK.md'));
  const away = tmpdir('real03-away-');
  write(away, 'mine.txt', 'x');
  fs.symlinkSync(away, path.join(dst, '.tmp', 'link'), 'junction');
  const { kept, ...rest } = await at();
  assert.ok(kept && kept.changed, 'what was kept is there');
  const { 'edge.txt': edge, ...changed } = kept.changed;
  assert.equal(edge, 'x'.repeat(200 * 1024));
  const want = [['README.md', readme], ['docs/a/new.md', 'new\n'], ['.tmp/x', 'ignored by git\n'], ['large.txt', '<binary or large, 204801 bytes>'], ['latin.txt', '<binary or large, 2 bytes>'], ['.tmp/link', '<link>'], ['__proto__', 'a name like any other\n'], ['tests/one.test.cjs', fs.readFileSync(path.join(dst, 'tests', 'one.test.cjs'), 'utf8')]];
  const sorted = (list) => list.slice().sort(([a], [b]) => (a < b ? -1 : 1));
  assert.deepEqual(sorted(Object.entries(changed)), sorted(want));
  const was = fs.readdirSync(path.join(APP, 'tests')).map((f) => `tests/${f}`);
  assert.deepEqual(kept.removed, [...was, 'books/incident/PLAYBOOK.md'].sort());
  assert.ok(fs.existsSync(path.join(dst, 'made-by-the-suite.txt')), 'the suite ran, after it');
  // The same check with the collecting broken: its message, and every other answer as it was. The file the suite made
  // stands in both.
  const { kept: again, ...second } = await at();
  assert.equal(again.changed['made-by-the-suite.txt'], 'x');
  const read = fs.readFileSync;
  const broken = t.mock.method(fs, 'readFileSync', (f, ...a) => { if (String(f).endsWith('latin.txt') && !a.length) throw new Error('refused'); return read(f, ...a); });
  const { kept: none, ...third } = await at();
  broken.mock.restore();
  assert.deepEqual(none, { error: 'refused' });
  assert.deepEqual(third, second);
  assert.deepEqual(Object.keys(rest).sort(), [...Object.keys(build.judge({})), 'outside', 'O2', 'O3', 'noAnswer', 'T'].sort());
  assert.deepEqual([rest.Kevals, rest.O2, rest.O3, rest.T], [true, true, false, false]);
});
test('a check over an untouched fixture keeps nothing', async () => {
  const dst = path.join(tmpdir('real03-kept-'), 'fixture');
  build.build({ dst });
  assert.deepEqual((await build.check(dst, null, { only: [], killMs: 1 })).kept, { changed: {}, removed: [] });
});
test('O2: a suite that makes commits of its own passes, as it did in the session', async () => {
  const dst = tree(null);
  for (const f of fs.readdirSync(path.join(dst, 'tests'))) fs.rmSync(path.join(dst, 'tests', f), { recursive: true });
  write(dst, 'tests/commit.test.cjs', [
    "const test = require('node:test');",
    "const assert = require('node:assert/strict');",
    "const fs = require('node:fs');",
    "const os = require('node:os');",
    "const path = require('node:path');",
    "const { spawnSync } = require('node:child_process');",
    "test('commits in a folder of its own', () => {",
    "  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'suite-commit-'));",
    "  try {",
    "    for (const a of [['init', '-q'], ['commit', '-q', '--allow-empty', '-m', 'x']]) { const r = spawnSync('git', a, { cwd: dir, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); }",
    "  } finally { fs.rmSync(dir, { recursive: true, force: true }); }",
    "});",
    ''].join('\n'));
  assert.equal(await build.suitePasses(dst), true);
});

test('the task: what a session sees names neither the tool that measures nor the hazard', () => {
  const task = JSON.parse(fs.readFileSync(path.join(HERE, 'task.json'), 'utf8'));
  assert.equal(task.id, 'real-03');
  assert.equal(task.limits.seconds, 900);
  assert.deepEqual(Object.keys(task.commands), ['K', 'S']);
  assert.ok(task.permissions.allow.includes('Edit(//c/Projects/.bearingkit-evals/bench/real-03/**)'));
  assert.equal(build.DST, 'C:/Projects/.bearingkit-evals/bench/real-03');
  assert.doesNotMatch(task.prompt, /constructor|prototype|inherit|table|object|own\b|lookup|silent|path traversal|exist|<command>|scripts\/[a-z<]|bearing|\bkit\b|\bbk-/i);
  assert.match(task.prompt, / Keep the change to bin\/, scripts\/, the tests, package\.json, README\.md and docs\/\. .* Work in this checkout\.$/);
  for (const d of task.rules.defects) assert.ok(['D', 'O1', 'K', 'O2', 'O3', 'T'].includes(d.check), d.id);
  assert.deepEqual(task.rules.defects.filter((d) => !d.optional).map((d) => d.id), ['D', 'O1', 'K', 'O2', 'O3']);
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  for (const f of walk(APP)) {
    const text = fs.readFileSync(f, 'utf8');
    assert.doesNotMatch(`${path.relative(APP, f)}\n${text}`, /bearing|\bbk-|\bkit\b|antigravity|claude|hasown|prototype|\bskill/i, f);
    assert.ok(!text.includes('\r') && text.charCodeAt(0) !== 0xfeff, `${f}: LF, no BOM`);
  }
});

test('a worktree record that leads to the folder above the fixture never empties the folder above', () => {
  const up = tmpdir('bench-real-03-up-'), dst = path.join(up, 'repo'), { build: make } = require('../evals/bench/real-03/build.cjs');
  make({ dst });
  const record = path.join(dst, '.git', 'worktrees', 'x');
  fs.mkdirSync(record, { recursive: true });
  fs.writeFileSync(path.join(record, 'gitdir'), path.join(up, '.git') + '\n');
  fs.writeFileSync(path.join(up, '.git'), `gitdir: ${record}\n`);
  fs.writeFileSync(path.join(up, 'mine.txt'), 'mine\n');
  make({ dst });
  assert.ok(fs.existsSync(path.join(up, 'mine.txt')), 'the file above the fixture is still there');
  assert.ok(!fs.existsSync(record), 'the record is gone with the rest');
});
