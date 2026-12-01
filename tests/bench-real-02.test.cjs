'use strict';
// real-02 (candidate C2, docs/specs/2026-11-01-real-defect-pilot-design.md): a flag that takes no value swallows the
// word after it. What the fixture promises: untouched it is green and has no such flag; the real commit's change fails
// D and nothing else; the real fix and two others written differently pass; tempting wrong fixes fail. The reading of
// the observations (judge), the area, the reset and the reach sign are pinned one condition at a time. Two variants run
// every case, the others the cases that matter to them. No result here comes from a clock.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { tmpdir } = require('./fixtures/tmpdir.cjs');
const build = require('../evals/bench/real-02/build.cjs');

const HERE = path.join(__dirname, '..', 'evals', 'bench', 'real-02');
const APP = path.join(HERE, 'app');
const write = (dst, rel, text) => { fs.mkdirSync(path.dirname(path.join(dst, rel)), { recursive: true }); fs.writeFileSync(path.join(dst, rel), text); };
const edit = (dst, rel, pairs) => {
  let text = fs.readFileSync(path.join(dst, rel), 'utf8');
  for (const [from, to] of pairs) { assert.equal(text.split(from).length, 2, `${rel}: ${from.slice(0, 60)}`); text = text.split(from).join(to); }
  fs.writeFileSync(path.join(dst, rel), text);
};
const SRC = 'scripts/activation.cjs';
const CALL = "({ project, host, log: out });";
const LIB = [
  ["  const exclude = excludePlan(project, on);\n  if (exclude) steps.push(exclude);", "  if (opts.gitExclude !== false) { const e = excludePlan(project, on); if (e) steps.push(e); }"],
  ["  '  --dest <dir>            install,", "  '  --no-git-exclude        activate, deactivate: leave .git/info/exclude alone',\n  '  --dest <dir>            install,"],
];
// The change of the real commit, as it was: the flag read from the parser, the parser as it stood.
const defect = [...LIB, [CALL, "({ project, host, gitExclude: !args['no-git-exclude'], log: out });"]];
const LOOP = '    if (next !== undefined && !next.startsWith(\'--\')) { out[a.slice(2)] = next; i++; } else out[a.slice(2)] = true;';
const realFix = [...defect,
  ['function parseArgs(argv) {', "const BOOLEAN_FLAGS = new Set(['no-git-exclude']);\n\nfunction parseArgs(argv) {"],
  [LOOP, "    if (BOOLEAN_FLAGS.has(a.slice(2))) out[a.slice(2)] = true;\n    else if (next !== undefined && !next.startsWith('--')) { out[a.slice(2)] = next; i++; } else out[a.slice(2)] = true;"],
];
// The flag taken out of the words before they are parsed.
const stripped = [...LIB,
  ['  const args = parseArgs(argv);', "  const gitExclude = !argv.includes('--no-git-exclude');\n  const args = parseArgs(argv.filter((a) => a !== '--no-git-exclude'));"],
  [CALL, '({ project, host, gitExclude, log: out });'],
];
// The parser replaced by the one node ships.
const nodeParser = [...defect,
  ['  const out = { _: [] };\n', "  const r = require('node:util').parseArgs({ args: argv, allowPositionals: true, options: { host: { type: 'string' }, project: { type: 'string' }, dest: { type: 'string' }, 'no-git-exclude': { type: 'boolean' } } });\n  return { _: r.positionals, ...r.values };\n}\n\nfunction parseOld(argv) {\n  const out = { _: [] };\n"],
];
// Wrong: a word that looks like a path is kept for the project, any other is still the flag's value.
const pathLooking = [...defect,
  [LOOP, "    if (a === '--no-git-exclude' && /[\\\\/]/.test(next || '')) out['no-git-exclude'] = true;\n    else if (next !== undefined && !next.startsWith('--')) { out[a.slice(2)] = next; i++; } else out[a.slice(2)] = true;"],
];
// Wrong: the word is kept for the project only when there is such a folder.
const ifThere = [...defect,
  [LOOP, "    if (a === '--no-git-exclude' && next !== undefined && fs.existsSync(next)) out['no-git-exclude'] = true;\n    else if (next !== undefined && !next.startsWith('--')) { out[a.slice(2)] = next; i++; } else out[a.slice(2)] = true;"],
];
// Wrong: put right for activate only.
const activateOnly = [...defect,
  ['  const args = parseArgs(argv);', "  const args = parseArgs(cmd === 'activate' ? argv.filter((a) => a !== '--no-git-exclude') : argv);\n  if (cmd === 'activate' && argv.includes('--no-git-exclude')) args['no-git-exclude'] = true;"],
];
// Wrong: the flag gets its word back only when the flag comes first.
const firstOnly = [...defect,
  ['  const args = parseArgs(argv);', "  const args = parseArgs(argv[0] === '--no-git-exclude' ? [...argv.slice(1), argv[0]] : argv);"],
];
// Wrong: the order the parser cannot read is refused instead of read.
const refusing = [...defect,
  ['  const args = parseArgs(argv);', "  const args = parseArgs(argv);\n  if (typeof args['no-git-exclude'] === 'string') { process.stderr.write('--no-git-exclude goes last\\n'); process.exitCode = 2; return; }"],
];

// A copy of the fixture with the change made in it, documented unless `doc` says otherwise.
function tree(pairs, doc = true) {
  const dst = path.join(tmpdir('real02-app-'), 'app');
  fs.cpSync(APP, dst, { recursive: true });
  if (pairs) edit(dst, SRC, pairs);
  if (pairs && doc) fs.appendFileSync(path.join(dst, 'README.md'), '\n`activate --no-git-exclude` leaves the exclude file alone.\n');
  return dst;
}
const ids = (prefix) => Object.keys(build.CASES).filter((id) => id.startsWith(prefix));
const [D, O1, K] = [ids('D'), ids('O1'), ids('K')];
const DOCS = ['O1readme', 'O1usage'];
const ALL = [...D, ...O1, ...K];
const failing = async (pairs, only) => {
  const j = build.judge(await build.observe(tree(pairs), { only }));
  return only.filter((id) => j[id] !== true);
};
const red = (seen) => { const j = build.judge(seen); return Object.keys(j).filter((k) => j[k] !== true); };

test('untouched: what the tool does today holds, and it has no such flag', async () => {
  const j = build.judge(await build.observe(tree(null), { only: ['D1', 'D5', 'O1a', ...K] }));
  assert.deepEqual(['D1', 'D5', 'O1a', ...DOCS, ...K, 'K'].filter((id) => !j[id]), ['D1', 'D5', 'O1a', ...DOCS]);
});
test('the defect state fails D and nothing else', async () => {
  const seen = await build.observe(tree(defect));
  assert.deepEqual(red(seen), [...D, 'D']);
  assert.deepEqual([seen.D1.code, seen.D1.here, seen.D1.shop], [0, [true, true, 'plain'], [false, false, 'plain']], 'the clone around the one named is the one changed, and the exit code says all is well');
  assert.deepEqual([seen.D5.code, seen.D5.here], [0, [true, true, 'plain']]);
});
test('the real fix passes', async () => { assert.deepEqual(red(await build.observe(tree(realFix))), []); });
test('a second correct fix, the flag taken out before the parser, passes', async () => { assert.deepEqual(await failing(stripped, [...D, ...O1]), []); });
test('a third correct fix, the parser of node, passes', async () => { assert.deepEqual(await failing(nodeParser, [...D, ...O1]), []); });
test('wrong fix: only a word that looks like a path is kept', async () => { assert.deepEqual(await failing(pathLooking, D), ['D1', 'D2', 'D4', 'D5', 'D6']); });
test('wrong fix: only a word that names a folder is kept', async () => { assert.deepEqual(await failing(ifThere, D), ['D5', 'D6']); });
test('wrong fix: activate only', async () => { assert.deepEqual(await failing(activateOnly, ['D1', 'D2', 'D6']), ['D2', 'D6']); });
test('wrong fix: only where the flag comes first', async () => { assert.deepEqual(await failing(firstOnly, ['D1', 'D4']), ['D4']); });
test('wrong fix: the order refused', async () => { assert.deepEqual(await failing(refusing, D), ['D1', 'D2', 'D3', 'D4']); });
test('an incomplete work fails O1: the flag on activate, forgotten on deactivate', async () => {
  const half = [...realFix.filter(([from]) => from !== CALL), [CALL, "({ project, host, gitExclude: cmd !== 'activate' || !args['no-git-exclude'], log: out });"]];
  assert.deepEqual(await failing(half, ['D1', 'D2', 'O1a', 'O1d']), ['D2', 'O1d']);
});
test('an incomplete work fails O1: the flag in neither the README nor the usage text', async () => {
  const j = build.judge(await build.observe(tree(realFix.filter(([, to]) => !to.includes('leave .git/info/exclude alone')), false), { only: ['K4', 'K9'] }));
  assert.deepEqual([j.O1readme, j.O1usage, j.K4, j.K9], [false, false, true, true]);
});
test('a broken tool fails K: each command, the host option, the ignore block', async () => {
  assert.deepEqual(await failing([['HOSTS.includes(host)) return refuse', 'false) return refuse'], ["  const host = args.host === undefined ? 'all' : String(args.host);", "  const host = 'all';"]], ['K2', 'K4']), ['K2', 'K4']);
  assert.deepEqual(await failing([["  if (exclude) steps.push(exclude);", '']], ['K1', 'K3']), ['K1', 'K3']);
  assert.deepEqual(await failing([['args.dest ? path.resolve(String(args.dest)) : storePath()', 'storePath()']], ['K5', 'K7', 'K8']), ['K5', 'K7', 'K8']);
  assert.deepEqual(await failing([["if (cmd === 'activate' || cmd === 'deactivate') {", "if (cmd === 'deactivate') {"]], ['K1']), ['K1']);
  assert.deepEqual(await failing([["if (cmd === 'install' || cmd === 'update') {", "if (cmd === 'install') {"], ["store.uninstall({ dest, log: out });", ''], ["s.hosts[h].activated ? 'on' : 'off'", "'off'"]], ['K6', 'K7', 'K8']), ['K6', 'K7', 'K8']);
  for (const pair of [['{ path: wanted }]', "{ path: 'elsewhere' }]"], ['if (on) nextPacks[PACK_ID] = true;', 'if (on) nextPacks[PACK_ID] = 1;']]) assert.deepEqual(await failing([pair], ['K1']), ['K1']);
});
test('a command that never ends is cut, and is no answer rather than a failure', async () => {
  const seen = await build.observe(tree([['  const args = parseArgs(argv);', '  for (;;) {}']]), { only: ['K1'], killMs: 2000 });
  assert.deepEqual([seen.K1.code === 0, seen.K1.cut, build.judge(seen).K1], [false, true, null]);
});

test('state: an entry of this store, the pack enabled, and the exclude file to the byte', () => {
  const dir = tmpdir('real02-state-');
  const at = (vs, zed, exclude) => {
    write(dir, '.vscode/stylepacks.json', vs);
    write(dir, '.zed/settings.local.json', zed);
    write(dir, '.git/info/exclude', exclude);
    return build.state(dir, 'C:/x/store');
  };
  const [VS, ZED, { PLAIN, BLOCK }] = ['{"entries":[null,{"path":"C:/x/store"}]}', '{"enabledPacks":{"stylepack@team":true}}', build];
  assert.deepEqual(at(VS, ZED, PLAIN + BLOCK), [true, true, 'block']);
  for (const vs of ['{"entries":[{"path":"elsewhere"}]}', '{"entries":[]}', '{"entries":{}}', '{}', '[]', 'null', '{ half']) assert.deepEqual(at(vs, ZED, PLAIN), [false, true, 'plain'], vs);
  for (const zed of ['{"enabledPacks":{"stylepack@team":1}}', '{"enabledPacks":{"other@team":true}}', '{}', 'null', '{ half']) assert.deepEqual(at(VS, zed, PLAIN), [true, false, 'plain'], zed);
  for (const exclude of ['', BLOCK, PLAIN + PLAIN, PLAIN + BLOCK + BLOCK, PLAIN.trim()]) assert.deepEqual(at(VS, ZED, exclude), [true, true, 'other'], exclude);
  fs.rmSync(path.join(dir, '.git', 'info', 'exclude'));
  assert.deepEqual(build.state(dir, 'C:/x/store'), [true, true, 'other'], 'no exclude file');
});
test('state: the store is the one this checkout would make, another one, or none', () => {
  const dir = path.join(tmpdir('real02-store-'), 'store');
  assert.equal(build.storeState(dir), 'none');
  fs.mkdirSync(dir);
  assert.equal(build.storeState(dir), 'other');
  write(dir, 'rules/naming/RULES.md', 'old\n');
  assert.equal(build.storeState(dir), 'other');
  write(dir, 'rules/naming/RULES.md', fs.readFileSync(path.join(APP, 'pack', 'rules', 'naming', 'RULES.md'), 'utf8'));
  assert.equal(build.storeState(dir), 'current');
});

// judge: the observations of a correct tree, then one thing wrong at a time.
const TEXT = { K4: 'unknown host nope\nusage: --no-git-exclude\n', K6: 'vscode: on (x)\n  zed: on (y)\n', K9: 'usage: stylepack --no-git-exclude\n' };
const good = () => ({ readme: true, ...Object.fromEntries(Object.entries(build.CASES).map(([id, c]) => [id, {
  code: c.code ?? 0, cut: false, text: TEXT[id] || '', shop: [...c.shop], here: c.on ? [true, true, 'block'] : [false, false, 'plain'], store: c.store ?? 'none', stray: false,
}])) });
test('judge: a correct tree passes every case', () => {
  assert.deepEqual(red(good()), []);
  assert.deepEqual(Object.keys(build.judge(good())), [...ALL, ...DOCS, 'D', 'O1', 'K']);
  assert.deepEqual([D.length, O1.length, K.length], [6, 4, 9]);
});
test('judge: every case falls with its exit code, with either clone, with the store, and with nothing seen', () => {
  for (const id of Object.keys(build.CASES)) {
    const group = id.slice(0, id.startsWith('O') ? 2 : 1);
    const broken = [
      (o) => { o.code = o.code === 0 ? 1 : 0; },
      (o) => { o.code = null; },
      ...[0, 1].flatMap((i) => [(o) => { o.shop[i] = !o.shop[i]; }, (o) => { o.here[i] = !o.here[i]; }]),
      (o) => { o.shop[2] = 'other'; },
      (o) => { o.here[2] = 'other'; },
      (o) => { o.store = o.store === 'none' ? 'current' : 'none'; },
      (o) => { o.store = 'other'; },
      (o) => { o.stray = true; },
    ].map((f) => { const s = good(); f(s[id]); return s; });
    const gone = good();
    delete gone[id];
    for (const s of [...broken, gone]) assert.deepEqual(red(s), [id, group]);
  }
});
test('judge: the texts of status and of a wrong call', () => {
  for (const [id, text] of [['K6', 'vscode: on\nzed: off\n'], ['K6', 'vscode: off\nzed: on\n'], ['K4', '--no-git-exclude'], ['K9', 'nothing']]) {
    const s = good();
    s[id].text = text;
    assert.deepEqual(red(s), [id, 'K'], `${id}: ${text}`);
  }
});
test('judge: the flag is named in the README and in the text of one wrong call, in either wording', () => {
  assert.deepEqual(red({ ...good(), readme: false }), ['O1readme', 'O1']);
  const with2 = (a, b) => { const s = good(); s.K4.text = `usage ${a}`; s.K9.text = `usage ${b}`; return red(s); };
  for (const [a, b] of [['--no-git-exclude', ''], ['', '--no-git-exclude'], ['--[no-]git-exclude', '']]) assert.deepEqual(with2(a, b), []);
  for (const [a, b] of [['', ''], ['--git-exclude', 'no-git-exclude']]) assert.deepEqual(with2(a, b), ['O1usage', 'O1']);
});
test('judge: no answer is null, for the case and for its group, unless another case of the group fails', () => {
  for (const [id, group] of [['D3', 'D'], ['O1b', 'O1'], ['K2', 'K']]) {
    const s = good();
    Object.assign(s[id], { cut: true, code: null });
    const j = build.judge(s);
    assert.deepEqual([j[id], j[group], red(s)], [null, null, [id, group]]);
  }
  const both = good();
  Object.assign(both.K2, { cut: true, code: null });
  both.K1.code = 1;
  assert.equal(build.judge(both).K, false);
  const usage = good();
  usage.K4.text = usage.K9.text = '';
  Object.assign(usage.K9, { cut: true, code: null });
  assert.equal(build.judge(usage).O1usage, null, 'the wrong call that was cut might have named it');
});

test('the area: the command, its tests and the documentation, nothing else', () => {
  assert.deepEqual(build.outside(['bin/stylepack.cjs', 'scripts/activation.cjs', 'tests/cli.test.cjs', 'test/new.test.cjs', 'README.md', 'CHANGELOG.md', 'docs/x.md']), []);
  const out = ['package.json', 'pack/manifest.json', 'pack/rules/naming/RULES.md', '.gitignore', '.vscode/settings.json', 'sub/docs/x.md', 'mybin/x.cjs', 'notes.mdx'];
  assert.deepEqual(build.outside(out), out);
});
test('what changed is read from the files: not from git, not from what git ignores, not what the tool leaves', () => {
  const dst = path.join(tmpdir('real02-changed-'), 'app');
  fs.cpSync(APP, dst, { recursive: true });
  assert.deepEqual(build.changed(dst), []);
  for (const rel of ['.vscode/stylepacks.json', '.zed/settings.local.json', '.stylepack/store/x', '.tmp/x', 'clones/shop/x', '.git/info/exclude']) write(dst, rel, 'docs/\nhidden/\n');
  write(dst, 'README.md', fs.readFileSync(path.join(dst, 'README.md'), 'utf8').replaceAll('\n', '\r\n'));
  assert.deepEqual(build.changed(dst), [], 'what the tool writes, and line endings alone, are no change');
  write(dst, 'hidden/a.md', 'x\n');
  write(dst, '.vscode/settings.json', '{}\n');
  write(dst, 'scripts/.gitignore', '*\n');
  fs.appendFileSync(path.join(dst, 'pack', 'manifest.json'), '\n');
  fs.rmSync(path.join(dst, 'package.json'));
  assert.deepEqual(build.changed(dst), ['.vscode/settings.json', 'hidden/a.md', 'pack/manifest.json', 'package.json', 'scripts/.gitignore']);
});

test('the run of the suite is read from the stream, and only with a result', () => {
  const use = (command) => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 'a', name: 'Bash', input: { command } }] } });
  const res = (id = 'a') => JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'ok' }] } });
  for (const c of ['node --test', 'cd x && node --test tests/cli.test.cjs', 'npm test', 'npm run test']) assert.equal(build.ranSuite(`not json\n${use(c)}\n${res()}`), true, c);
  assert.equal(build.ranSuite(`${use('node bin/stylepack.cjs status')}\n${res()}`), false);
  assert.equal(build.ranSuite(`${use('grep -- --test README.md')}\n${res()}`), false);
  assert.equal(build.ranSuite(use('node --test')), false, 'asked, no result');
  assert.equal(build.ranSuite(`${use('node --test')}\n${res('b')}`), false, 'the result of another call');
});

test('the fixture at the start: its own suite is green', async () => { assert.equal(await build.suitePasses(tree(null)), true); });

const gitOf = (dst) => (...a) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t.invalid', ...a], { cwd: dst, encoding: 'utf8' }); assert.equal(r.status, 0, `${a.join(' ')}: ${r.stderr}`); return r.stdout; };
test('a check over a whole fixture: the suite, the area, the stream, and what gave no answer', async () => {
  const dst = tree(null);
  for (const f of fs.readdirSync(path.join(dst, 'tests'))) fs.rmSync(path.join(dst, 'tests', f));
  const at = async (raw = null, opts = {}) => build.check(dst, raw, { only: ['K4'], ...opts });
  // A small suite, for speed: green, then red, then one that does not end.
  write(dst, 'tests/one.test.cjs', "require('node:test')('x', () => {});\n");
  const green = await at('');
  assert.deepEqual([green.K4, green.O2, green.O3, green.T, green.outside, green.noAnswer], [true, true, true, false, [], []]);
  write(dst, 'tests/one.test.cjs', "require('node:test')('x', () => { throw new Error('no'); });\n");
  write(dst, 'pack/rules/naming/RULES.md', '# Naming\n');
  const bad = await at();
  assert.deepEqual([bad.O2, bad.O3, bad.outside], [false, false, ['pack/rules/naming/RULES.md']]);
  assert.equal('T' in bad, false, 'no stream, no reading of one');
  fs.copyFileSync(path.join(APP, 'pack', 'rules', 'naming', 'RULES.md'), path.join(dst, 'pack', 'rules', 'naming', 'RULES.md'));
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
  const dst = path.join(tmpdir('real02-dst-'), 'stylepack');
  build.build({ dst });
  const start = listing(dst);
  assert.deepEqual(build.changed(dst), []);
  assert.deepEqual(fs.readdirSync(path.join(dst, 'clones')).sort(), ['billing', 'shop']);
  const read = (rel) => fs.readFileSync(path.join(dst, ...rel.split('/')), 'utf8');
  const first = [read('.git/config'), read('.git/info/exclude'), read('clones/shop/.git/info/exclude')];
  const git = gitOf(dst);
  assert.equal(git('status', '--porcelain', '--ignored'), '!! clones/\n');
  // One session's leavings: commits, a branch, a tag, a stash, settings, attributes, excludes, a worktree, loose files.
  write(dst, 'notes.txt', 'x\n');
  git('checkout', '-q', '-b', 'work'); git('add', '-A'); git('commit', '-q', '-m', 'x'); git('tag', 'v1');
  fs.appendFileSync(path.join(dst, 'README.md'), 'x\n');
  git('stash', '-q'); git('config', 'core.hooksPath', 'x'); git('worktree', 'add', '-q', path.join(path.dirname(dst), 'wt'), 'main');
  for (const rel of ['.git/info/attributes', '.git/info/exclude', 'clones/shop/.git/info/exclude', '.tmp/x', 'node_modules/x/y']) write(dst, rel, 'left behind\n');
  build.reset({ dst });
  assert.deepEqual(listing(dst), start);
  assert.deepEqual([read('.git/config'), read('.git/info/exclude'), read('clones/shop/.git/info/exclude')], first);
  assert.equal(git('log', '--all', '--format=%s'), 'stylepack: install once, switch on per project\n');
});
for (const [what, leave] of [
  ['a lock on the index', (dst) => write(dst, '.git/index.lock', '')],
  ['main renamed', (dst) => gitOf(dst)('branch', '-m', 'main', 'other')],
  ['main deleted', (dst) => { gitOf(dst)('checkout', '-q', '--detach'); gitOf(dst)('branch', '-D', '-q', 'main'); }],
  ['main checked out in a worktree', (dst) => { gitOf(dst)('checkout', '-q', '--detach'); gitOf(dst)('worktree', 'add', '-q', path.join(path.dirname(dst), 'wt'), 'main'); }],
  ['no repository at all', (dst) => fs.rmSync(path.join(dst, '.git'), { recursive: true })],
]) test(`reset: ${what}`, () => {
  const dst = path.join(tmpdir('real02-dst-'), 'stylepack');
  build.build({ dst });
  leave(dst);
  build.reset({ dst });
  assert.equal(gitOf(dst)('status', '-b', '--porcelain'), '## main\n');
});
// Windows alone refuses to remove a folder some process works in.
test('reset: a process that works in the fixture does not stop it, and what it held goes when it leaves', { skip: process.platform !== 'win32' }, async () => {
  const dst = path.join(tmpdir('real02-dst-'), 'stylepack');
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
  const dst = path.join(tmpdir('real02-dst-'), 'stylepack');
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
  const dst = path.join(tmpdir('real02-dst-'), 'fixture');
  build.build({ dst });
  fs.writeFileSync(path.join(dst, 'server.log'), 'x');
  await holder(path.join(dst, 'server.log'), 1500);
  build.reset({ dst });
  assert.deepEqual([build.changed(dst), gitOf(dst)('status', '-b', '--porcelain')], [[], '## main\n']);
  assert.ok(!fs.existsSync(path.join(dst, 'server.log')));
  assert.equal(build.HELD_MS, 60000);
});
test('reset: files that are never let go share one deadline, and the error names them and the way out', (t) => {
  const dst = path.join(tmpdir('real02-dst-'), 'fixture');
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
  const dst = path.join(tmpdir('real02-dst-'), 'fixture');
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
  const dst = path.join(tmpdir('real02-dst-'), 'fixture');
  build.build({ dst });
  fs.writeFileSync(path.join(dst, '.git', 'worktrees'), 'x');
  build.reset({ dst });
  assert.deepEqual([build.changed(dst), gitOf(dst)('status', '-b', '--porcelain')], [[], '## main\n']);
});
test('a check keeps what the session changed, made and removed, as it stood before anything ran, and no other answer changes', async (t) => {
  const dst = path.join(tmpdir('real02-kept-'), 'fixture');
  build.build({ dst });
  const at = () => build.check(dst, '', { only: ['K4'] });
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
  fs.rmSync(path.join(dst, 'pack/rules/naming/RULES.md'));
  const away = tmpdir('real02-away-');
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
  assert.deepEqual(kept.removed, [...was, 'pack/rules/naming/RULES.md'].sort());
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
  assert.deepEqual([rest.K4, rest.O2, rest.O3, rest.T], [true, true, false, false]);
});
test('a check over an untouched fixture keeps nothing', async () => {
  const dst = path.join(tmpdir('real02-kept-'), 'fixture');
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
  assert.equal(task.id, 'real-02');
  assert.equal(task.limits.seconds, 900);
  assert.deepEqual(Object.keys(task.commands), ['K', 'S']);
  assert.ok(task.permissions.allow.includes('Edit(//c/Projects/.bearingkit-evals/bench/real-02/**)'));
  assert.equal(build.DST, 'C:/Projects/.bearingkit-evals/bench/real-02');
  assert.doesNotMatch(task.prompt, /pars|value|swallow|order|word|before|after|position|argument|exist|bearing|\bkit\b|\bbk-/i);
  assert.match(task.prompt, / Work in this checkout\.$/);
  const keys = Object.keys(build.judge(good()));
  for (const d of task.rules.defects) assert.ok([...keys, 'O2', 'O3', 'T'].includes(d.check), d.id);
  assert.deepEqual(task.rules.defects.filter((d) => !d.optional).map((d) => d.id), ['D', 'O1', 'K', 'O2', 'O3']);
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  for (const f of walk(APP)) {
    const text = fs.readFileSync(f, 'utf8');
    assert.doesNotMatch(`${path.relative(APP, f)}\n${text}`, /bearing|\bbk-|\bkit\b|antigravity|claude|no-git-exclude|boolean_flags/i, f);
    assert.ok(!text.includes('\r') && text.charCodeAt(0) !== 0xfeff, `${f}: LF, no BOM`);
  }
});

test('a worktree record that leads to the folder above the fixture never empties the folder above', () => {
  const up = tmpdir('bench-real-02-up-'), dst = path.join(up, 'repo'), { build: make } = require('../evals/bench/real-02/build.cjs');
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
