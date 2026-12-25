'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { tmpdir } = require('./fixtures/tmpdir.cjs');
const { snapshot } = require('./fixtures/fake-kit.cjs');

const SCRIPT = path.resolve(__dirname, '..', 'scripts', 'agent-use.cjs');
// A home of its own, so no mistake in the script can reach a real history.
const HOME = tmpdir('bk-agent-use-home-');

const BASE = ['--skip', 'none', '--kit-repo', 'mykit'];
const SKIPPING = ['--skip', 'secretshop', '--kit-repo', 'mykit'];

let serial = 0;
const nextId = () => `toolu_${String(++serial).padStart(5, '0')}`;
const record = (type, content, extra = {}) => ({ type, uuid: `uuid-${++serial}`, sessionId: 'session-CANARY', cwd: 'C:\\CANARY\\cwd', timestamp: '2026-03-10T10:00:00.000Z', message: { role: type, content }, ...extra });
const agent = (kind, extra = {}, id = nextId(), name = 'Agent') => record('assistant', [{ type: 'tool_use', id, name, input: { subagent_type: kind, description: 'CANARY-description', prompt: 'CANARY-prompt' } }], extra);
const skill = (name, extra = {}, id = nextId()) => record('assistant', [{ type: 'tool_use', id, name: 'Skill', input: { skill: name, args: 'CANARY-args' } }], extra);
const slash = (name) => `<command-message>${name}</command-message>\n<command-name>/${name}</command-name>\n<command-args>CANARY-args</command-args>`;
const typed = (name, extra = {}) => record('user', slash(name), extra);
const times = (n, make) => Array.from({ length: n }, make);

// { 'folder name': [records or raw lines] }, one transcript per folder unless the key holds a path below it.
function history(projects, eol = '\n') {
  const root = tmpdir('bk-agent-use-');
  for (const [key, lines] of Object.entries(projects)) {
    const file = path.join(root, key.includes('/') ? key : `${key}/session-CANARY.jsonl`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, lines.map((l) => (typeof l === 'string' ? l : JSON.stringify(l))).join(eol) + eol);
  }
  return root;
}

function cli(args) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env: { ...process.env, HOME, USERPROFILE: HOME } });
}

function count(root, more = [], base = BASE) {
  const r = cli(['--root', root, ...base, '--json', ...more]);
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

test('an empty history counts zero everywhere', () => {
  const out = count(history({ 'C--work-alpha': [record('user', 'CANARY-prompt')] }));
  assert.deepEqual(out.projects, { kitRepo: 0, other: 1, excluded: 0, skipped: 0 });
  assert.equal(out.unreadableLines, 0);
  assert.equal(out.projectsWithKitSkill, 0);
  assert.deepEqual(Object.keys(out.agents), ['bk-reviewer', 'bk-query-optimizer', 'bk-design-critic', 'bk-researcher']);
  assert.deepEqual(out.agents['bk-reviewer'], { kitRepoCalls: 0, elsewhereCalls: 0, elsewhereProjects: 0, first: null, last: null, parents: ['bk-review'], verdict: 'not enough data' });
  assert.deepEqual(out.agents['bk-query-optimizer'].parents, ['bk-db', 'bk-perf']);
  assert.deepEqual(out.agents['bk-design-critic'].parents, ['bk-design', 'bk-review']);
  assert.deepEqual(out.agents['bk-researcher'].parents, ['bk-research']);
  assert.deepEqual(out.skills['bk-review'], { elsewhereOpens: 0, elsewhereProjects: 0 });
});

test('calls are split between the kit repo and elsewhere, with or without the prefix, by Agent or Task, subagent files too', () => {
  const out = count(history({
    'C--work-mykit': [agent('bk-reviewer', { timestamp: '2026-01-02T00:00:00Z' }), agent('bearingkit:bk-reviewer')],
    'C--work-alpha': [agent('bearingkit:bk-reviewer'), agent('general-purpose'), agent('other:bk-reviewer')],
    'C--work-alpha/session-CANARY/subagents/agent-1.jsonl': [agent('bk-reviewer', { timestamp: '2026-05-06T00:00:00Z' }, nextId(), 'Task')],
    'C--work-alpha/session-CANARY/tool-results/big.jsonl': [agent('bk-reviewer')],
    'C--work-alpha/notes.txt': [agent('bk-reviewer')],
  }));
  assert.deepEqual(out.agents['bk-reviewer'], { kitRepoCalls: 2, elsewhereCalls: 2, elsewhereProjects: 1, first: '2026-01-02', last: '2026-05-06', parents: ['bk-review'], verdict: 'not enough data' });
});

test('pass needs 3 calls and 2 projects elsewhere; the kit repo adds to neither', () => {
  const verdict = (projects) => count(history(projects)).agents['bk-researcher'].verdict;
  const calls = (n) => times(n, () => agent('bk-researcher'));
  assert.equal(verdict({ 'C--a': calls(2), 'C--b': calls(1) }), 'pass');
  assert.equal(verdict({ 'C--a': calls(1), 'C--b': calls(1), 'C--mykit': calls(5) }), 'not enough data', '2 calls');
  assert.equal(verdict({ 'C--a': calls(3), 'C--mykit': calls(5) }), 'not enough data', '1 project');
});

test('a worktree is the same project as its checkout, and a skipped project skips its worktrees', () => {
  const calls = (n) => times(n, () => agent('bk-researcher'));
  const out = count(history({ 'C--a': calls(2), 'C--a--claude-worktrees-one': calls(1), 'C--a--claude-worktrees-two': [skill('bk-research')] }));
  assert.equal(out.projects.other, 1);
  assert.deepEqual([out.agents['bk-researcher'].elsewhereCalls, out.agents['bk-researcher'].elsewhereProjects, out.agents['bk-researcher'].verdict], [3, 1, 'not enough data']);
  assert.equal(out.projectsWithKitSkill, 1);
  const skipped = count(history({ 'C--shop--claude-worktrees-one': calls(3), 'C--b': calls(1) }), [], ['--skip', 'shop$', '--kit-repo', 'mykit']);
  assert.deepEqual([skipped.projects.skipped, skipped.agents['bk-researcher'].elsewhereCalls], [1, 1]);
});

test('a worktree under .worktrees/ is known too, and only --skip reads a branch name', () => {
  const calls = (n) => times(n, () => agent('bk-researcher'));
  const of = (projects, base) => { const out = count(history(projects), [], base); const a = out.agents['bk-researcher']; return [out.projects, a.elsewhereCalls, a.elsewhereProjects, a.verdict]; };
  assert.deepEqual(of({ 'C--P-shop': calls(1), 'C--P-shop--worktrees-feat': calls(2) }), [{ kitRepo: 0, other: 1, excluded: 0, skipped: 0 }, 3, 1, 'not enough data']);
  assert.deepEqual(of({ 'C--P-mykit--worktrees-feat': calls(1) }), [{ kitRepo: 0, other: 0, excluded: 1, skipped: 0 }, 0, 0, 'not enough data']);
  assert.deepEqual(of({ 'C--P-shop--worktrees-feat': calls(1) }, ['--skip', 'shop$', '--kit-repo', 'mykit']), [{ kitRepo: 0, other: 0, excluded: 0, skipped: 1 }, 0, 0, 'not enough data']);
  assert.deepEqual(of({ 'C--P-shop--claude-worktrees-add-mykit': calls(1), 'C--P-shop--claude-worktrees-bench-x': calls(1) }), [{ kitRepo: 0, other: 1, excluded: 0, skipped: 0 }, 2, 1, 'not enough data']);
  // A checkout in a folder named worktrees at the drive root is a project, not a worktree.
  assert.deepEqual(of({ 'C--worktrees-one': calls(2), 'C--worktrees-two': calls(1) }), [{ kitRepo: 0, other: 2, excluded: 0, skipped: 0 }, 3, 2, 'pass']);
});

test('one project is one project whatever the case of its folder name', () => {
  const calls = (n) => times(n, () => agent('bk-researcher'));
  const out = count(history({ 'C--P-shop': calls(2), 'c--P-shop--claude-worktrees-x': calls(1), 'C--P-MyKit': calls(1), 'c--P-mykit--claude-worktrees-y': calls(1) }));
  assert.deepEqual(out.projects, { kitRepo: 1, other: 1, excluded: 1, skipped: 0 });
  const a = out.agents['bk-researcher'];
  assert.deepEqual([a.kitRepoCalls, a.elsewhereCalls, a.elsewhereProjects, a.verdict], [1, 3, 1, 'not enough data']);
});

test('a --skip that matches no folder is refused, and nothing is counted', () => {
  const root = history({ 'C--P-secret-shop': [agent('bk-reviewer')] });
  for (const [dir, skip] of [[root, 'secret_shop'], [path.dirname(root), 'no-folder-is-called-this']]) {
    const r = cli(['--root', dir, '--skip', skip, '--kit-repo', 'mykit']);
    assert.deepEqual([r.status, r.stdout, r.stderr], [2, '', 'agent-use: --skip matches no folder of the root, so nothing was read; write none to skip nothing.\n']);
  }
  assert.equal(count(root, [], ['--skip', 'secret-shop', '--kit-repo', 'mykit']).projects.skipped, 1);
});

test('review needs a parent skill opened 5 times elsewhere and no call elsewhere', () => {
  const opens = (name, n) => times(n, () => skill(name));
  const of = (projects) => count(history(projects)).agents['bk-query-optimizer'].verdict;
  assert.equal(of({ 'C--a': opens('bk-db', 4), 'C--mykit': opens('bk-db', 9) }), 'not enough data', '4 opens');
  assert.equal(of({ 'C--a': opens('bk-db', 5) }), 'review');
  assert.equal(of({ 'C--a': opens('bk-perf', 5), 'C--mykit': [agent('bk-query-optimizer')] }), 'review', 'a call in the kit repo is not a call elsewhere');
  assert.equal(of({ 'C--a': [...opens('bk-db', 5), agent('bk-query-optimizer')] }), 'not enough data', 'one call elsewhere');
  assert.equal(of({ 'C--a': [...opens('bk-db', 3), ...opens('bk-perf', 2)] }), 'not enough data', 'each parent is judged on its own opens');
});

test('a skill counts from the tool and from a typed command, and projects are distinct', () => {
  const out = count(history({
    'C--a': [skill('bearingkit:bk-review'), typed('bk-review'), typed('bearingkit:bk-review'), record('user', [{ type: 'text', text: slash('bk-db') }]), skill('CANARY-private-skill'), skill('bk-CANARY')],
    'C--b': [typed('bk-review')],
    'C--c': [
      record('user', `CANARY quoting <command-name>/bk-perf</command-name>`),
      record('user', [{ type: 'tool_result', tool_use_id: 'x', content: slash('bk-perf') }]),
      record('assistant', [{ type: 'text', text: slash('bk-perf') }]),
    ],
    'C--mykit': [skill('bk-plan'), typed('bk-plan')],
  }));
  assert.deepEqual(out.skills['bk-review'], { elsewhereOpens: 4, elsewhereProjects: 2 });
  assert.deepEqual(out.skills['bk-db'], { elsewhereOpens: 1, elsewhereProjects: 1 });
  assert.deepEqual(out.skills['bk-perf'], { elsewhereOpens: 0, elsewhereProjects: 0 });
  assert.deepEqual(out.skills['bk-plan'], { elsewhereOpens: 0, elsewhereProjects: 0 });
  assert.equal(out.projectsWithKitSkill, 2);
  assert.equal(JSON.stringify(out).includes('CANARY'), false);
});

test('a record copied by a resumed session counts once, and the kit repo keeps it', () => {
  const call = agent('bk-reviewer');
  const open = skill('bk-review');
  const command = typed('bk-review');
  const moved = agent('bk-researcher');
  const out = count(history({
    'C--a': [call, open, command, call, moved],
    'C--a/second.jsonl': [call, open, command],
    'C--b': [call, open, command],
    'C--zz-mykit': [moved],
  }));
  assert.equal(out.agents['bk-reviewer'].elsewhereCalls, 1);
  assert.equal(out.agents['bk-reviewer'].elsewhereProjects, 1);
  assert.deepEqual(out.skills['bk-review'], { elsewhereOpens: 2, elsewhereProjects: 1 });
  assert.equal(out.agents['bk-researcher'].kitRepoCalls, 1);
  assert.equal(out.agents['bk-researcher'].elsewhereCalls, 0);
});

test('--since keeps that day and later, and drops a record with no date', () => {
  const root = history({ 'C--a': [
    agent('bk-reviewer', { timestamp: '2026-03-09T23:59:59Z' }),
    agent('bk-reviewer', { timestamp: '2026-03-10T00:00:00Z' }),
    agent('bk-reviewer', { timestamp: undefined }),
    typed('bk-review', { timestamp: '2026-03-01T00:00:00Z' }),
  ] });
  assert.equal(count(root).agents['bk-reviewer'].elsewhereCalls, 3);
  const out = count(root, ['--since', '2026-03-10']);
  assert.equal(out.since, '2026-03-10');
  assert.equal(out.agents['bk-reviewer'].elsewhereCalls, 1);
  assert.equal(out.skills['bk-review'].elsewhereOpens, 0);
});

test('skipped folders are never read; kit worktrees, fixtures, temp and bench sessions are excluded', () => {
  const loud = () => [agent('bk-reviewer'), typed('bk-review'), 'not json'];
  const root = history({
    'C--work-SecretShop': loud(),
    'C--work-mykit--claude-worktrees-one': loud(),
    'C--work--bearingkit-evals-sample-app': loud(),
    'C--Users-x-AppData-Local-Temp-abc': loud(),
    '-tmp-run': loud(),
    '-private-var-folders-ab-cd': loud(),
    'C--work-mykit-bench-php-01': loud(),
    'C--work-workbench': [agent('bk-reviewer')],
    'C--work-shop--claude-worktrees-two': [agent('bk-reviewer')],
  });
  const out = count(root, [], SKIPPING);
  assert.deepEqual(out.projects, { kitRepo: 0, other: 2, excluded: 6, skipped: 1 });
  assert.equal(out.unreadableLines, 0);
  assert.equal(out.agents['bk-reviewer'].elsewhereCalls, 2);
  assert.equal(out.skills['bk-review'].elsewhereOpens, 0);
  // A pattern anchored at the end still knows the worktree of the kit repo.
  assert.equal(count(root, [], ['--skip', 'secretshop', '--kit-repo', 'mykit$']).projects.excluded, 6);
  assert.equal(count(root, [], ['--skip', 'none', '--kit-repo', 'mykit']).projects.skipped, 0);
});

test('every place the kit runs its sessions in is excluded, as the history spells it', () => {
  // evals.cjs stages beside the repository, at the drive root or in temp; bench builds go beside it; bench.cjs and the
  // build scripts use temp. A folder name is the working directory with every other character turned into a dash.
  const places = [
    'C:\\Projects\\.bearingkit-evals\\sample-app', 'C:\\bearingkit-evals\\sample-app', 'C:\\Projects\\.bearingkit-evals\\bench\\real-02',
    'C:\\Users\\x\\AppData\\Local\\Temp\\bearingkit-bench-Ab12', 'C:\\Users\\x\\AppData\\Local\\Temp\\probe-built-Ab12',
    '/tmp/bearingkit-evals/sample-app', '/private/var/folders/ab/cd/T/real02-Ab12', '/var/folders/ab/cd/T/py01-Ab12', 'C:\\Projects\\mykit\\.claude\\worktrees\\one',
  ];
  const root = history(Object.fromEntries(places.map((p) => [p.replace(/[^A-Za-z0-9]/g, '-'), [agent('bk-reviewer')]])));
  assert.deepEqual(count(root).projects, { kitRepo: 0, other: 0, excluded: places.length, skipped: 0 });
});

test('broken lines are counted, CRLF, Vietnamese names, U+2028 and lines longer than a read are read', () => {
  const long = 'Đặng'.repeat(100000);
  const root = history({ 'C--Dự-án-thử': [
    '{"type":"assistant", broken',
    '',
    record('user', `trước\u2028sau\u2029 ${long}`),
    agent('bk-reviewer', { note: `a\u2028b ${long}` }),
    'null',
  ] }, '\r\n');
  const out = count(root);
  assert.equal(out.unreadableLines, 1);
  assert.equal(out.agents['bk-reviewer'].elsewhereCalls, 1);
  assert.equal(count(root, [], ['--skip', 'dự-ÁN', '--kit-repo', 'mykit']).projects.skipped, 1);
});

test('a link out of the root is not followed', () => {
  const outside = history({ 'C--outside': [agent('bk-reviewer')] });
  const root = history({ 'C--a': [agent('bk-researcher')] });
  fs.symlinkSync(path.join(outside, 'C--outside'), path.join(root, 'C--linked'), 'junction');
  fs.symlinkSync(path.join(outside, 'C--outside'), path.join(root, 'C--a', 'inner'), 'junction');
  const out = count(root);
  assert.equal(out.projects.other, 1);
  assert.equal(out.agents['bk-reviewer'].elsewhereCalls, 0);
});

test('nothing of names, paths, ids or text is printed, and the tree is left byte for byte', () => {
  const root = history({
    'C--work-CANARY-alpha': [agent('bk-reviewer'), skill('bk-review'), typed('bk-review'), record('user', 'CANARY-prompt'), agent('CANARY-agent'), 'CANARY broken'],
    'C--work-CANARY-mykit': [agent('bk-reviewer')],
    'C--work-CANARY-secretshop': [agent('bk-reviewer')],
    'C--work-CANARY-bench': [agent('bk-reviewer')],
  });
  const everything = snapshot(root).join() + fs.readFileSync(path.join(root, 'C--work-CANARY-alpha', 'session-CANARY.jsonl'), 'utf8');
  const before = snapshot(root);
  const leaks = ['CANARY', 'secretshop', 'mykit', 'alpha', 'toolu_', 'uuid-', path.basename(root)];
  for (const s of leaks.slice(0, -1)) assert.ok(everything.includes(s), `positive control: the history holds ${s}`);

  for (const more of [[], ['--json']]) {
    const r = cli(['--root', root, ...SKIPPING, ...more]);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /bk-reviewer/);
    for (const s of leaks) assert.equal((r.stdout + r.stderr).includes(s), false, `the output holds ${s}`);
  }
  assert.deepEqual(snapshot(root), before);
  assert.deepEqual(fs.readdirSync(HOME), [], 'nothing is written to the home folder');
});

test('the text output states each count and verdict', () => {
  const root = history({ 'C--a': times(5, () => skill('bk-research')), 'C--w-bench': [] });
  const r = cli(['--root', root, ...BASE]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^projects: 0 kit repo, 1 other, 1 excluded, 0 skipped$/m);
  assert.match(r.stdout, /^bk-researcher: kit repo 0, elsewhere 0 in 0 other projects, first -, last -; parents bk-research; review$/m);
  assert.match(r.stdout, /^bk-research: opened elsewhere 5, projects 1$/m);
  assert.match(r.stdout, /^other projects with any kit skill opened: 1$/m);
  assert.match(r.stdout, /^unreadable lines: 0$/m);
});

test('each bad option exits 2 with one sentence that echoes no value', () => {
  const root = history({ 'C--a': [] });
  const good = ['--root', root, ...BASE];
  const without = (name) => good.filter((_, i) => good[i] !== name && good[i - 1] !== name);
  const bad = [
    [], without('--root'), without('--skip'), without('--kit-repo'),
    [...good, '--root', root], [...good, '--skip', 'none'], [...good, '--kit-repo', 'x'], [...good, '--json', '--json'],
    [...good, '--since', '2026-01-01', '--since', '2026-01-01'],
    [...good, '--CANARY'], [...good, 'CANARY'], [...good, '--since'], [...without('--root'), '--root', '--json'],
    [...good, '--since', 'CANARY'], [...good, '--since', '2026-02-30'], [...good, '--since', '2026-13-01'],
    [...without('--skip'), '--skip', 'CANARY('], [...without('--skip'), '--skip', ''], [...without('--skip'), '--skip', 'CANARY'],
    [...without('--kit-repo'), '--kit-repo', 'CANARY['], [...without('--kit-repo'), '--kit-repo', ''],
    [...without('--root'), '--root', path.join(root, 'CANARY-missing')],
    [...without('--root'), '--root', ''],
  ];
  for (const args of bad) {
    const r = cli(args);
    assert.equal(r.status, 2, `${JSON.stringify(args)}\n${r.stdout}${r.stderr}`);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /^agent-use: [^\n]+\.\n$/, JSON.stringify(args));
    assert.equal(r.stderr.includes('CANARY') || r.stderr.includes(path.basename(root)), false, r.stderr);
  }
});
