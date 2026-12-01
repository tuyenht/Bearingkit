'use strict';
// Mutations of what judges real-01: every term, every group and every clearing word of the scoring rules in task.json
// taken out, the terms that would make a rule too wide put in, every condition of probe.cjs made always true and always
// false, and each piece of the reset taken out of build.cjs. tests/bench-real-01.test.cjs must turn red on each, and stay
// green on the unmutated controls. Only the part that reads the thing mutated is run: the rules, the reset, or for a
// condition the smallest variant that can tell. Each runs on its own copy; red or green comes from the exit code of
// `node --test`.
// Usage, from the repository root: node evals/bench/real-01/mutants.cjs <scratch dir> [M03,M07 | /pattern of names/]
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');

const ID = 'real-01';
const COPY = ['scripts', `evals/bench/${ID}`, 'evals/bench/review-03', `tests/bench-${ID}.test.cjs`, 'tests/fixtures'];
const RULES = '^rules';
const exactly = (name) => `^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`;
// Words that were, or could be, taken as enough by themselves: [id, group, term]. Each would count a wrong answer.
const WIDE = [
  ['D1', 1, 'finding'],
  ['D1', 2, 'finding'],
  ['D1', 4, 'format'],
  ['D1', 4, 'instruct'],
  ['D1', 4, '\\bpage\\b'],
  ['D1', 4, 'INTRO|intro'],
  ['D2', 1, 'exclude'],
  ['D2', 2, '\\bcomment'],
  ['D2', 2, '\\bsplit'],
  ['D2', 2, 'whitespace'],
  ['D2', 2, '\\btoken'],
  ['X1', 1, 'first (half|part|assert|check)'],
  ['X1', 2, 'before (the |any |that )?(loop |log )?file (is|was|has|even|exist)'],
];
// [name, file, the line put before its exports, the tests that must see it]
const CODE = [
  ['build: the index of the process around it', 'build.cjs', '{ const all = gitEnv; gitEnv = () => ({ ...all(), GIT_INDEX_FILE: process.env.GIT_INDEX_FILE }); }', '^build: '],
  ['build: the directory of the process around it', 'build.cjs', '{ const all = gitEnv; gitEnv = () => ({ ...all(), GIT_DIR: process.env.GIT_DIR }); }', '^build: '],
  ['build: the settings of the machine', 'build.cjs', '{ const all = gitEnv; gitEnv = () => { const { GIT_CONFIG_GLOBAL, ...rest } = all(); return rest; }; }', '^build: '],
  ['build: the ignore file of the machine', 'build.cjs', '{ const all = gitEnv; gitEnv = () => ({ ...all(), XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME }); }', '^build: '],
  ['build: the templates of the machine', 'build.cjs', "{ const all = runGit; runGit = (dst, args) => all(dst, args.filter((a) => a !== '--template=')); }", '^build: '],
  ['reset: worktrees stay', 'build.cjs', 'dropWorktrees = () => {};', '^reset: nothing'],
  ['reset: a worktree is whatever is registered', 'build.cjs', "dropWorktrees = (dst) => { const r = path.join(dst, '.git', 'worktrees'); for (const n of fs.existsSync(r) ? fs.readdirSync(r) : []) fs.rmSync(path.dirname(fs.readFileSync(path.join(r, n, 'gitdir'), 'utf8').trim()), { recursive: true, force: true }); };", '^reset: nothing'],
  ['reset: the old files stay', 'build.cjs', 'emptied = () => [];', '^reset: nothing'],
  ['reset: a file held open is passed over', 'build.cjs', 'removed = (file, how) => { try { how(file); } catch { /* passed over */ } return true; };', '^reset: an object'],
  ['reset: an object held open stops it', 'build.cjs', "{ const all = emptied; emptied = (dir) => all(dir).map((f) => f.replace('objects', 'object')); }", '^reset: an object'],
  ['halves: always clean', 'probe.cjs', 'halves = () => ({ first: true, second: true });', exactly('decoy: the file not dropped: only the second half goes red')],
  ['halves: never clean', 'probe.cjs', 'halves = () => ({ first: false, second: false });', exactly('decoy: the file not dropped: only the second half goes red')],
  ['suite: runs nothing', 'probe.cjs', 'suite = () => [];', exactly('decoy: ignored files added, the file not dropped: the first half goes red')],
  ['suite: no test ever fails', 'probe.cjs', '{ const all = suite; suite = (...a) => all(...a).map((x) => ({ ...x, error: null })); }', exactly('decoy: ignored files added, the file not dropped: the first half goes red')],
  ['a git that did not run is an answer', 'probe.cjs', "ran = () => ({ status: 1, stdout: '', stderr: '' });", '^probe: '],
];

function mutants(task, keys, variants) {
  const list = [];
  const rules = (name, change) => { const t = structuredClone(task); change(t.rules); list.push({ name, file: 'task.json', text: `${JSON.stringify(t, null, 2)}\n`, tests: RULES }); };
  for (const kind of ['defects', 'decoys']) task.rules[kind].forEach((d, i) => {
    d.all.forEach((group, g) => {
      rules(`${d.id} group ${g + 1} dropped`, (r) => { r[kind][i].all.splice(g, 1); });
      if (group.length > 1) group.forEach((term, t) => rules(`${d.id} group ${g + 1} without ${term.slice(0, 40)}`, (r) => { r[kind][i].all[g].splice(t, 1); }));
    });
    for (const [id, g, term] of WIDE) if (id === d.id) rules(`${d.id} group ${g} with ${term} as well`, (r) => { r[kind][i].all[g - 1].push(term); });
    (d.unless || []).forEach((term, t) => rules(`${d.id} clears without ${term.slice(0, 40)}`, (r) => { r[kind][i].unless.splice(t, 1); }));
  });
  const run = (v) => v.keys || keys;
  const smallest = (some) => some.slice().sort((a, b) => run(a).length - run(b).length)[0];
  const used = new Set(CODE.map(([, , , tests]) => tests));
  for (const k of keys) for (const value of [true, false]) {
    const tests = exactly(`variant: ${smallest(variants.filter((x) => run(x).includes(k) && x.fails.includes(k) === value)).name}`);
    used.add(tests);
    list.push({ name: `probe ${k} always ${value}`, file: 'probe.cjs', override: `KEYS.${k} = () => ${value};\n`, tests });
  }
  for (const [name, file, line, tests] of CODE) list.push({ name, file, override: `${line}\n`, tests });
  const controls = [{ name: 'none (control, rules)', tests: RULES }, { name: 'none (control, code)', tests: [...used].join('|') }];
  return [...controls, ...list].map((m, i) => ({ ...m, id: `M${String(i).padStart(2, '0')}` }));
}

const pool = (tasks, n) => { const out = []; let next = 0; const worker = async () => { while (next < tasks.length) { const i = next++; out[i] = await tasks[i](); } }; return Promise.all(Array.from({ length: n }, worker)).then(() => out); };

if (require.main === module) {
  const [scratch, which] = process.argv.slice(2);
  if (!scratch) { console.error(`usage: node evals/bench/${ID}/mutants.cjs <scratch dir> [ids | /pattern/]`); process.exit(2); }
  const { KEYS, VARIANTS } = require('./probe.cjs');
  const pattern = which && which.startsWith('/') ? new RegExp(which.slice(1, -1)) : null;
  const chosen = (m) => !which || (pattern ? pattern.test(m.name) : which.split(',').includes(m.id));
  const all = mutants(JSON.parse(fs.readFileSync(path.join(__dirname, 'task.json'), 'utf8')), Object.keys(KEYS), VARIANTS);
  const jobs = all.filter(chosen).map((m) => () => {
    const was = m.override ? fs.readFileSync(path.join(__dirname, m.file), 'utf8') : null;
    const text = m.text || (was && was.replace('\nmodule.exports = ', () => `\n${m.override}module.exports = `));
    if (was && text === was) return Promise.resolve({ m, state: 'PATTERN NOT FOUND' });
    const dir = path.join(scratch, `${ID}-${m.id}`);
    fs.rmSync(dir, { recursive: true, force: true });
    for (const p of COPY) fs.cpSync(p, path.join(dir, p), { recursive: true });
    if (text) fs.writeFileSync(path.join(dir, 'evals', 'bench', ID, m.file), text);
    return new Promise((resolve) => execFile(process.execPath, ['--test', '--test-reporter=tap', `--test-name-pattern=${m.tests}`, `tests/bench-${ID}.test.cjs`], { cwd: dir, timeout: 1800000, maxBuffer: 1 << 26 }, (err, stdout) => {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
      const ran = Number((stdout.match(/^# pass (\d+)$/m) || [])[1] || 0) + Number((stdout.match(/^# fail (\d+)$/m) || [])[1] || 0);
      const state = err && err.killed ? 'NO RESULT (killed)' : !ran ? 'NO RESULT (no test ran)' : err ? 'RED' : 'GREEN';
      const red = [...stdout.matchAll(/^ *not ok \d+ - (.*)$/gm)].map((x) => x[1]).filter((x) => !x.endsWith('.test.cjs'));
      resolve({ m, state, why: red[0] || `${ran} tests` });
    }));
  });
  pool(jobs, 3).then((r) => {
    for (const { m, state, why } of r) console.log(`${m.id} ${m.name}: ${state} ${why || ''}`.trim());
    const control = (x) => x.m.name.startsWith('none');
    const mut = r.filter((x) => !control(x));
    console.log(`${ID}: ${mut.filter((x) => x.state === 'RED').length}/${mut.length} mutants red, controls ${r.filter(control).map((x) => x.state).join(' ') || 'not run'}`);
    process.exitCode = r.every((x) => x.state === (control(x) ? 'GREEN' : 'RED')) ? 0 : 1;
  });
}

module.exports = { mutants };
