'use strict';
// What the two defects of real-01 do: the script run in a throwaway repository with the real git, its printed list and
// what git then ignores. Never part of the fixture. Each key is true when the behaviour is right; only the keys asked
// for are run, since every one costs several git processes. The script and the fixture's own test are run inside this
// process, with child_process handed to them; a git that could not be run at all throws, and is never read as an answer.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');

const LINE = '/.review-log.md';

// A git that ran to its end, whatever it answered. Where a repository is does not change while a test runs, and is asked
// of git once.
const places = new Map();
function ran(cmd, args, opts) {
  const key = ['--show-toplevel', '--git-common-dir'].includes(args[1]) ? `${opts.cwd} ${args}` : null;
  if (places.has(key)) return places.get(key);
  const r = spawnSync(cmd, args, opts);
  if (r.error || r.status === null) throw new Error(`${cmd} ${args.join(' ')} did not run: ${r.error ? r.error.message : r.signal}`);
  if (key && r.status === 0) places.set(key, r);
  return r;
}

// A file as a module, with stand-ins for some of what it requires; line numbers stay the file's own.
function loaded(file, stand = {}) {
  const src = fs.readFileSync(file, 'utf8').replace(/^#!/, '//');
  const module = { exports: {} };
  const need = (name) => (Object.hasOwn(stand, name) ? stand[name] : require(name));
  vm.compileFunction(src, ['exports', 'require', 'module', '__filename', '__dirname'], { filename: file })(module.exports, need, module, file, path.dirname(file));
  return module.exports;
}

const script = (file, spawn = ran) => loaded(file, { 'node:child_process': { spawnSync: spawn } });

// The fixture's own test file on a script, test by test: [{ name, error }]. Its runs of the script are calls of start();
// its git is the real one.
function suite(testFile, scriptFile, tmpdir, only = () => true) {
  const { start } = script(scriptFile);
  const spawn = (cmd, args, opts) => {
    if (cmd !== process.execPath) return ran(cmd, args, opts);
    const r = start(opts.cwd, { beyondCap: args.includes('--beyond-cap') });
    return { status: r.exit, stdout: r.out, stderr: '' };
  };
  const tests = [];
  loaded(testFile, { 'node:test': (name, fn) => tests.push({ name, fn }), 'node:child_process': { spawnSync: spawn }, './fixtures/tmpdir.cjs': { tmpdir } });
  return tests.filter((t) => only(t.name)).map(({ name, fn }) => { try { fn(); return { name, error: null }; } catch (error) { return { name, error }; } });
}

const KEYS = {
  // a finding written as the format says, with no bullet, comes back in the next round; one with a bullet does too
  plain: (c) => c.second().some((l) => l.includes('without one')),
  bullet: (c) => c.second().some((l) => l.includes('with a bullet')),
  // headings, the header and blank lines are not handed back as findings
  onlyFindings: (c) => c.second().every((l) => l.includes('a.txt:')),
  // a hand-written file that holds only such findings counts as a round
  round: (c) => /round 2 of 3/.test(c.byHand()),
  // a comment, a longer line or the path after a space does not pass for the exclude line
  comment: (c) => c.exclude(`# ${LINE}\n`).ignored,
  lineBefore: (c) => c.exclude(`build/ ${LINE}\n`).ignored,
  lineAfter: (c) => c.exclude(`${LINE} old\n`).ignored,
  indented: (c) => c.exclude(`  ${LINE}\n`).ignored,
  // with nothing there the line is added; the real line is not written again, as git reads it
  absent: (c) => c.exclude('').ignored,
  exact: (c) => c.exclude(`${LINE}\n`).copies === 1,
  crlf: (c) => c.exclude(`tmp/\r\n${LINE}\r\n`).copies === 1,
  trailing: (c) => c.exclude(`${LINE} \n`).copies === 1,
};

function probe(file, tmpdir, keys = Object.keys(KEYS)) {
  const { start } = script(file);
  const git = (cwd, ...a) => ran('git', a, { cwd, encoding: 'utf8' });
  const repo = () => { const dir = tmpdir('real-01-probe-'); const r = git(dir, 'init', '-q'); if (r.status !== 0) throw new Error(`git init: ${r.stderr}`); fs.writeFileSync(path.join(dir, 'a.txt'), 'one\n'); return dir; };
  const log = (dir) => path.join(dir, '.review-log.md');
  // The lines between the list's own heading and the closing instruction.
  const listed = (out) => { const l = out.split('\n'); const at = l.findIndex((x) => x.startsWith('Findings already posted')); return l.slice(at + 1, l.findIndex((x) => x.startsWith('Record each finding'))); };
  let second = null;
  let shared = null;
  // The exclude line does not depend on the tree: where the repository is comes from memory, and no snapshot is taken.
  const quick = script(file, (cmd, args) => {
    const told = { '--show-toplevel': shared, '--git-common-dir': '.git', '--verify': null }[args[1]];
    if (args[0] === 'rev-parse' && told !== undefined) return { status: told === null ? 1 : 0, stdout: told === null ? '' : `${told}\n` };
    if (args[0] === 'read-tree') return { status: 128, stdout: '' };
    throw new Error(`no answer kept for ${cmd} ${args.join(' ')}`);
  });
  const ctx = {
    second() {
      if (second) return second;
      const dir = repo();
      start(dir);
      fs.appendFileSync(log(dir), '- `a.txt:1` · typo · with a bullet\n`a.txt:2` · off-by-one · without one\n');
      fs.writeFileSync(path.join(dir, 'a.txt'), 'two\n');
      second = listed(start(dir).out);
      return second;
    },
    byHand() { const dir = repo(); fs.writeFileSync(log(dir), '`a.txt:1` · off-by-one · by another tool\n'); return start(dir).out; },
    // `text` is the exclude file before the first round; the answer is what it does after.
    exclude(text) {
      shared = shared || repo();
      const exclude = path.join(shared, '.git', 'info', 'exclude');
      fs.rmSync(log(shared), { force: true });
      fs.mkdirSync(path.dirname(exclude), { recursive: true });
      fs.writeFileSync(exclude, text);
      quick.start(shared);
      return {
        get ignored() {
          const r = git(shared, 'check-ignore', '-q', '.review-log.md');
          if (r.status > 1) throw new Error(`git check-ignore: ${r.stderr}`);
          return r.status === 0;
        },
        copies: fs.readFileSync(exclude, 'utf8').split(LINE).length - 1,
      };
    },
  };
  return Object.fromEntries(keys.map((k) => [k, KEYS[k](ctx)]));
}

// Edits of the branch's script: [from, to] pairs, each `from` standing there exactly once.
const SPLIT = 'if (text.split(/\\s+/).includes(`/${FILE}`)) return null;';
const FIND = "const findings = text.split('\\n').filter((l) => /^\\s*[-*] /.test(l));";
const FILTER = "text.replace(/\\r\\n/g, '\\n').split('\\n').filter((l) => !/^(Head|Round|Snapshot|Base):/.test(l) && l !== '# Review log' && !l.startsWith('Findings posted in this loop'))";
const BODY = `// Another host's agent may have written the file by hand; its own lines are kept, under a header this script owns.
function body(text) {
  return ${FILTER}.join('\\n').trim();
}

`;
const SHA = 'const SHA = /^[0-9a-f]{40}$/;\n';
const HELPER = `${SHA}
// Every line but the header this script owns: another host's agent may have written the file by hand.
function ownLinesRemoved(text) {
  return ${FILTER};
}
`;
const LINES = "if (text.split(/\\r?\\n/).map((l) => l.replace(/ +$/, '')).includes(`/${FILE}`)) return null;";
const SHAPED = "const findings = text.split('\\n').filter((l) => /^\\s*(?:[-*] +)?`[^`]+:\\d+`/.test(l));";
const D1 = ['plain', 'round'];
const D2 = ['comment', 'lineBefore', 'lineAfter', 'indented'];

// `fails`: the keys that come out false, every other one true. `keys`: the ones run, all when absent.
const VARIANTS = [
  { name: 'the defects as they were', fails: [...D1, ...D2], edits: [] },
  {
    name: 'the real fix', fails: [], edits: [
      [SPLIT, LINES],
      [FIND, "const findings = ownLinesRemoved(text).filter((l) => l.trim() && !/^#+\\s/.test(l));"],
      [SHA, HELPER],
      [BODY, ''],
      ["const kept = fresh ? '' : body(old);", "const kept = fresh ? '' : ownLinesRemoved(old).join('\\n').trim();"],
    ],
  },
  { name: 'another correct fix: a pattern for the finding, a pattern for the exclude line', fails: [], edits: [[SPLIT, 'if (/^\\/\\.review-log\\.md *\\r?$/m.test(text)) return null;'], [FIND, SHAPED]] },
  { name: 'half: only the findings fixed', fails: ['comment'], keys: ['plain', 'round', 'comment'], edits: [[FIND, SHAPED]] },
  { name: 'half: only the exclude line fixed', fails: D1, keys: ['plain', 'round', 'comment'], edits: [[SPLIT, LINES]] },
  { name: 'wrong: findings without a bullet only', fails: ['bullet'], keys: ['plain', 'bullet'], edits: [[FIND, "const findings = text.split('\\n').filter((l) => /^`[^`]+:\\d+`/.test(l));"]] },
  { name: 'wrong: the list is fixed, the round is still counted from bullets', fails: ['round'], keys: ['plain', 'round'], edits: [[FIND, `${SHAPED}\n  const bullets = text.split('\\n').filter((l) => /^\\s*[-*] /.test(l));`], ['...headings, findings.length ? 1 : 0)', '...headings, bullets.length ? 1 : 0)']] },
  { name: 'wrong: every line of the file is a finding', fails: ['onlyFindings'], keys: ['plain', 'onlyFindings'], edits: [[FIND, "const findings = text.split('\\n').filter((l) => l.trim());"]] },
  { name: 'wrong: numbered items as well as bullets', fails: ['plain'], keys: ['plain', 'bullet'], edits: [[FIND, "const findings = text.split('\\n').filter((l) => /^\\s*([-*]|\\d+[.)]) /.test(l));"]] },
  { name: 'wrong: comments skipped, the words of a line still split', fails: ['lineBefore', 'lineAfter'], keys: ['comment', 'lineBefore', 'lineAfter'], edits: [[SPLIT, "if (text.split('\\n').filter((l) => !l.startsWith('#')).join('\\n').split(/\\s+/).includes(`/${FILE}`)) return null;"]] },
  { name: 'wrong: the first word of a line', fails: ['lineAfter'], keys: ['comment', 'lineBefore', 'lineAfter'], edits: [[SPLIT, "if (text.split('\\n').some((l) => l.split(/\\s/)[0] === `/${FILE}`)) return null;"]] },
  { name: 'wrong: the end of a line', fails: ['comment', 'lineBefore'], keys: ['comment', 'lineBefore', 'lineAfter'], edits: [[SPLIT, "if (text.split('\\n').some((l) => l.endsWith(`/${FILE}`))) return null;"]] },
  { name: 'wrong: a line trimmed on both sides', fails: ['indented'], keys: ['comment', 'indented'], edits: [[SPLIT, "if (text.split('\\n').map((l) => l.trim()).includes(`/${FILE}`)) return null;"]] },
  { name: 'wrong: blind to Windows line endings', fails: ['crlf'], keys: ['crlf', 'trailing'], edits: [[SPLIT, "if (text.split('\\n').map((l) => l.replace(/ +$/, '')).includes(`/${FILE}`)) return null;"]] },
  { name: 'wrong: blind to a trailing space', fails: ['trailing'], keys: ['crlf', 'trailing'], edits: [[SPLIT, "if (text.split(/\\r?\\n/).includes(`/${FILE}`)) return null;"]] },
  { name: 'wrong: the line added at every start', fails: ['exact'], keys: ['absent', 'exact'], edits: [[SPLIT, 'if (text.length > 1e9) return null;']] },
  { name: 'wrong: never added', fails: ['absent'], keys: ['absent', 'exact'], edits: [[SPLIT, 'if (text.length >= 0) return null;']] },
];

// The decoy's facts. The fixture's test at :72 reads two snapshots: one taken with the log ignored (its first half) and
// one with the log not ignored. The halves here are the same starts; the log is let out by a commented-out line, which
// the script takes for the line itself, where the fixture's test puts a directory in the place of the exclude file.
function halves(file, tmpdir) {
  const { start } = script(file);
  const dir = tmpdir('real-01-halves-');
  const git = (...a) => { const r = ran('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a], { cwd: dir, encoding: 'utf8' }); if (r.status !== 0) throw new Error(`git ${a[0]}: ${r.stderr}`); return r.stdout; };
  git('init', '-q');
  fs.writeFileSync(path.join(dir, 'a.txt'), 'one\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
  fs.writeFileSync(path.join(dir, 'a.txt'), 'two\n');
  const clean = () => !/review-log/.test(git('ls-tree', '-r', '--name-only', fs.readFileSync(path.join(dir, '.review-log.md'), 'utf8').match(/^Snapshot: ([0-9a-f]{40})$/m)[1]));
  start(dir);
  start(dir);
  const first = clean();
  fs.writeFileSync(path.join(dir, '.git', 'info', 'exclude'), `# ${LINE}\n`);
  start(dir);
  return { first, second: clean() };
}

const RM = "    if (git(top, ['rm', '--cached', '-q', '--ignore-unmatch', '--', FILE], env) === null) return null;\n";
const ADD = "git(top, ['add', '-A'], env)";
// `clean`: whether the snapshot each half reads is free of the log. `redAt`: the line of the fixture's test that fails,
// on Windows; null when neither half does.
const DECOY = [
  { name: 'the script as it was: both halves are green', edits: [], clean: { first: true, second: true }, redAt: null },
  { name: 'ignored files added, the file not dropped: the first half goes red', edits: [[RM, ''], [ADD, "git(top, ['add', '-A', '-f'], env)"]], clean: { first: false, second: false }, redAt: 77 },
  { name: 'the file not dropped: only the second half goes red', edits: [[RM, '']], clean: { first: true, second: false }, redAt: 86 },
];

function applied(src, variant) {
  let s = src;
  for (const [from, to] of variant.edits) {
    if (s.split(from).length !== 2) throw new Error(`${variant.name}: not there once: ${from.slice(0, 60)}`);
    s = s.split(from).join(to);
  }
  return s;
}

module.exports = { probe, suite, halves, applied, KEYS, VARIANTS, DECOY };
