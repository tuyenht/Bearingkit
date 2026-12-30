'use strict';
// The push gate: Git runs it before a push an agent makes (docs/specs/2026-12-25-push-gate-design.md). It holds the
// push when a commit about to leave adds a line with the shape of a secret, when code leaves that no recorded check
// passed on, when a sensitive file leaves without an independent review of that content, or when a code comment marks
// something as temporary with no date or a past one.
// It is a reminder, not a fence: --no-verify or an unset variable goes around it. So when another part fails, a search
// for secrets already running still finishes, and when the search itself fails or time runs out it stops; either way it
// says so in one line and holds the push only for what it found.
//
// `bearingkit gate` copies this file and the three it requires to ~/.bearingkit/gate, where they run without the kit.
// Git gives the remote's name and address as arguments, and one line per ref on stdin. It reads the repository and the
// state store and writes to neither.

const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { StringDecoder } = require('node:string_decoder');
const { SECRETS, GIT_ENV } = require('../scripts/privacy-scan.cjs');
const { detect, HOT_DEFAULT } = require('../scripts/detect-stack.cjs');
const { State, sameDir, realDir } = require('../scripts/lib/state.cjs');

const LIMIT = 8000;
const SHOWN = 10;
const ZERO = /^0+$/;

// Where the kit is, for the commands a refusal prints: the copy carries it, and in the kit it is the folder above.
function kitRoot() {
  const root = path.resolve(__dirname, '..');
  try { return String(JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')).kit); } catch { return root; }
}

// ---------- git ----------
// What Git itself set for this push stays (which repository, which configuration); the caller's other GIT_* variables
// could change what the commands below print.
const KEPT = /^GIT_(?:DIR|WORK_TREE|COMMON_DIR|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|SHALLOW_FILE|NAMESPACE|EXEC_PATH|CONFIG\w*)$/i;
const env = () => ({ ...GIT_ENV, ...Object.fromEntries(Object.entries(process.env).filter(([k]) => KEPT.test(k))) });
const OPTIONS = ['core.quotePath=false', 'log.showRoot=true', 'diff.suppressBlankEmpty=false', 'grep.column=false', 'advice.graftFileDeprecated=false'].flatMap((o) => ['-c', o]);

const children = new Set();
// Asynchronous, so the clock can stop the gate while git is still working. `each` takes the output as it comes, for one
// that may be larger than memory allows; without it the output is returned whole.
function git(args, { input = '', each, codes = [0] } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn('git', [...OPTIONS, ...args], { stdio: ['pipe', 'pipe', 'ignore'], env: env(), windowsHide: true });
    const chunks = [];
    children.add(p);
    const fail = (e) => { p.kill(); reject(e); };
    p.on('error', fail);
    p.stdin.on('error', () => { /* it ended before reading everything: its exit code tells */ });
    p.stdout.on('data', (chunk) => { try { if (each) each(chunk); else chunks.push(chunk); } catch (e) { fail(e); } });
    p.on('close', (code) => {
      children.delete(p);
      if (codes.includes(code)) resolve(Buffer.concat(chunks).toString('utf8')); else reject(new Error(`git ${args[0]} ended with code ${code}`));
    });
    p.stdin.end(input);
  });
}

// ---------- what is about to leave ----------
// The commits the destination lacks. The remote-tracking refs of that very remote say what it has, so a commit that is
// already on another, private remote is still looked at on its way to a public one. Not so for a remote with a push
// address of its own: its refs speak for both addresses, and what the fetch address has is not looked at. Nor for one
// pointed at another address since: its refs speak for the old one until a fetch with --prune. A push to an address uses
// the remotes with the same address. What Git was just told the destination's refs hold counts too, when the commit is
// here.
const isAddress = (name, url) => name === url || /[:\\]/.test(name);
const sameAddress = (a, b) => { const [x, y] = [a, b].map((u) => u.replace(/^(\w+:\/\/)[^@/]*@/, '$1').replace(/\\/g, '/').replace(/\/+$/, '').replace(/\.git$/, '')); return x === y; };

async function remotesFor(name, url) {
  if (!isAddress(name, url)) return [name];
  const listed = [...(await git(['remote', '-v'])).matchAll(/^(.+?)\t(.+) \((?:fetch|push)\)/gm)];
  return [...new Set(listed.filter(([, , address]) => sameAddress(address, url) || sameAddress(address, name)).map(([, remote]) => remote))];
}

// Commit → the files it gives new content, from one block per parent of a merge. A merge brings new
// content only where it differs from every parent, since what equals a parent came with that parent. Its code is new as
// soon as the whole of it equals no parent's: two halves that passed apart may fail together.
function readCommits(raw, isCode, clock) {
  const blocks = new Map();
  const fields = raw.split('\0');
  // Field by field, so a name made to look like the start of a commit is still read as a name.
  for (let i = 0, files; i < fields.length; i++) {
    if (i % 4096 === 0) clock();
    const start = /^\n?\x01([0-9a-f]{40,64}) ([0-9a-f ]*)$/.exec(fields[i]);
    if (start) {
      if (!blocks.has(start[1])) blocks.set(start[1], { parents: start[2].split(' ').filter(Boolean), sides: [] });
      blocks.get(start[1]).sides.push(files = []);
    } else if (/^\n?:\d+ \d+ /.test(fields[i])) files.push(fields[++i]);
  }
  const commits = new Map();
  for (const [id, { parents, sides }] of blocks) {
    // Git prints no block for a parent the merge equals.
    const whole = sides.length >= Math.max(parents.length, 1);
    const code = sides.map((files) => files.filter(isCode));
    commits.set(id, {
      parents,
      files: whole ? sides.reduce((a, b) => { const has = new Set(b); return a.filter((f) => has.has(f)); }) : [],
      code: whole && code.every((files) => files.length) ? code.flat() : [],
    });
  }
  return commits;
}

// The files the commits a tip leads to change, among those about to leave: two branches pushed together answer each
// for their own.
function under(tip, commits, key) {
  const seen = new Set([tip]);
  const files = new Set();
  for (const id of seen) {
    const c = commits.get(id);
    if (!c) continue;
    for (const f of c[key]) files.add(f);
    for (const p of c.parents) seen.add(p);
  }
  return [...files].sort();
}

// ---------- added lines ----------
const BLOCK = 1 << 18;
const WINDOW = 1 << 17;
const OVERLAP = 1 << 14;

// Reads `git log -p` as it comes and hands over each line a commit adds, with the kinds of secret that end on it. The
// lines around a change are read with it, because a name and its value may stand on two lines; only a match that ends
// on an added line is new.
class AddedLines {
  constructor({ onSecret, onLine, onCommit, onBinary, clock }) {
    Object.assign(this, { onSecret, onLine, onCommit, onBinary, clock });
    this.decoder = new StringDecoder('utf8');
    this.rest = [];
    this.block = [];
    this.size = 0;
    this.hunk = 0; // how many columns of marks a line has, one per parent; 0 outside a hunk
  }

  write(chunk) {
    this.clock();
    const text = this.decoder.write(chunk);
    if (!text.includes('\n')) { this.rest.push(text); return; }
    const lines = (this.rest.join('') + text).split('\n');
    this.rest = [lines.pop()];
    for (const l of lines) this.line(l);
  }

  end() { this.line(this.rest.join('')); this.flush(); }

  line(l) {
    if (this.hunk && /^[ +\-\\]/.test(l)) {
      const marks = l.slice(0, this.hunk);
      if (marks.includes('-') || marks.startsWith('\\')) return;
      // UTF-16 text, which Windows PowerShell writes, reads as its letters with a zero byte between them.
      const text = l.slice(this.hunk).replace(/\0/g, '');
      const added = !marks.includes(' ');
      if (added) this.onLine(this.file, text);
      this.block.push({ text, added, number: this.number++ });
      this.size += text.length + 1;
      if (this.size > BLOCK) { const tail = this.block.slice(-2).map((x) => ({ ...x, added: false })); this.flush(); this.block = tail; }
      return;
    }
    if (l === '') return;
    this.flush();
    this.hunk = 0;
    if (l[0] === '\x01') { this.commit = l.slice(1).trim(); this.onCommit(this.commit); }
    else if (l.startsWith('diff ')) { this.file = ''; this.combined = headerPath(l.replace(/^diff --\S+ ("?)/, '$1b/')); } // Git writes no b/ of its own there
    // Said of a merge only: --text does not reach a combined diff.
    else if (l === 'Binary files differ') this.onBinary(this.combined, this.commit);
    else if (l.startsWith('+++ ')) this.file = headerPath(l.slice(4));
    else if (l.startsWith('@@')) {
      this.hunk = /^@+/.exec(l)[0].length - 1;
      this.number = Number(/ \+(\d+)[^+]*? @@/.exec(l)[1]);
    }
  }

  flush() {
    const { block } = this;
    this.block = [];
    this.size = 0;
    if (!block.some((l) => l.added)) return;
    const text = block.map((l) => l.text).join('\n');
    const starts = [];
    let at = 0;
    for (const l of block) { starts.push(at); at += l.text.length + 1; }
    // One very long line is cut into windows that overlap, so the clock is looked at between them.
    for (let from = 0; from < text.length; from += WINDOW - OVERLAP) {
      this.clock();
      const part = text.slice(from, from + WINDOW);
      for (const [kind, re] of Object.entries(SECRETS)) {
        for (const m of part.matchAll(re)) {
          this.clock();
          const last = from + m.index + m[0].length - 1;
          let [low, high] = [0, block.length - 1]; // the line the match ends on
          while (low < high) { const mid = (low + high + 1) >> 1; if (starts[mid] <= last) low = mid; else high = mid - 1; }
          const l = block[low];
          if (l.added) this.onSecret(kind, this.file, l.number, this.commit);
        }
      }
      if (from + WINDOW >= text.length) break;
    }
  }
}

// `b/path`, followed by a tab when the path holds a space, and quoted when it holds a quote or a control character.
function headerPath(s) {
  s = s.replace(/\t$/, '');
  if (s.startsWith('"')) s = s.slice(1, -1).replace(/\\([0-7]{3}|.)/g, (_, c) => (c.length === 3 ? String.fromCharCode(parseInt(c, 8)) : { n: '\n', t: '\t', r: '\r' }[c] || c));
  return s.replace(/^b\//, '');
}

// ---------- marks of temporary code ----------
const MARK = 'TEMPORARY';
const MARKED = new RegExp(`(?<![\\w-])${MARK}(?![\\w-])`);
const COMMENTS = [
  [/\.py$/i, ['#']], [/\.(?:tf|tfvars|hcl)$/i, ['#', '//', '/*']],
  [/\.php$/i, ['#', '//', '/*', '<!--', '{{--']], [/\.vue$/i, ['//', '/*', '<!--']], [/./, ['//', '/*']],
];

// What a line of code says in a comment: from the first comment sign outside a string, or the whole line when it goes
// on a block comment with a star.
function commentOf(line, file) {
  const signs = COMMENTS.find(([ext]) => ext.test(file))[1];
  if (signs.includes('/*') && /^\s*\*(?:\s|$)/.test(line)) return line;
  const alone = new Set();
  for (let i = 0; i < line.length; i++) {
    if (signs.some((s) => line.startsWith(s, i))) return line.slice(i);
    if ('"\'`'.includes(line[i]) && !alone.has(line[i])) {
      let end = i + 1;
      while (end < line.length && line[end] !== line[i]) end += line[end] === '\\' ? 2 : 1;
      if (end < line.length) i = end; else alone.add(line[i]); // no closing quote on this line: an apostrophe, not a string
    }
  }
  return '';
}

const pad = (n) => String(n).padStart(2, '0');
const dayOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const isDay = (s) => { const d = new Date(`${s}T00:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s); };

// null when the line is in order: no mark in a comment, or one with a date that has not passed.
function overdue(line, file, today = dayOf(new Date())) {
  if (!line.includes(MARK) || !MARKED.test(commentOf(line, file))) return null;
  const days = (line.match(/(?<!\d)\d{4}-\d{2}-\d{2}(?!\d)/g) || []).filter(isDay).sort();
  if (!days.length) return 'no date';
  return days.at(-1) < today ? `its date ${days.at(-1)} has passed` : null;
}

// ---------- evidence ----------
// `**/` is any folders or none, `**` anything, `*` anything but a slash. Letter case counts, as in the lists themselves.
function globShape(glob) {
  const shape = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\/|\*\*|\*|\?/g, (m) => ({ '**/': '(?:.*/)?', '**': '.*', '*': '[^/]*', '?': '[^/]' }[m]));
  return new RegExp(`^${shape}$`, 's');
}

// For each pair of trees that are both here, the files whose content differs, from the first to the second. A pair
// with a tree git has cleaned up since is missing from the answer: no evidence, for or against.
async function compare(pairs) {
  const out = new Map();
  if (!pairs.length) return out;
  const raw = await git(['diff-tree', '--stdin', '-r', '--raw', '-z', '--no-renames', '--no-abbrev', '--ignore-submodules=none'], { input: [...new Set(pairs)].map((p) => p + '\n').join('') });
  const fields = raw.split('\0');
  let files = [];
  for (let i = 0; i < fields.length; i++) {
    const lines = fields[i].split('\n');
    const change = /^:\d+ \d+ ([0-9a-f]+) ([0-9a-f]+) ([A-Z])/.exec(lines.at(-1));
    for (const l of change ? lines.slice(0, -1) : lines) if (/^[0-9a-f]{40,64} [0-9a-f]{40,64}$/.test(l)) out.set(l, files = []);
    if (!change) continue;
    const file = fields[++i];
    if (change[1] !== change[2]) files.push({ file, change: change[3] }); // not the mode alone
  }
  return out;
}

const oneSpace = (s) => String(s).trim().replace(/\s+/g, ' ');
const list = (items, show = (x) => x) => [...items.slice(0, SHOWN).map((x) => `  ${show(x)}`), ...(items.length > SHOWN ? [`  and ${items.length - SHOWN} more`] : [])];
const quoted = (s) => `"${s}"`;
// Only names made of these go into a command: nothing here ends a quoted text or is acted on inside one, in a POSIX
// shell or in PowerShell, which takes curly quotes for straight ones; and the recorder's list is cut at commas.
const forCommand = (file) => /^[\p{L}\p{M}\p{N} ._/@+=~#()[\]-]+$/u.test(file);

// Why the code of a tip does not count as checked, or null when it does.
function unchecked(tip, { runs, differ, isCode, profile, recorder }) {
  const runEach = profile.guardrails.length ? `Run ${profile.guardrails.map((g) => `\`${g}\``).join(', ')}` : 'Run the project\'s checks';
  const record = `and record each one: ${recorder} --command "<command>" --exit <code>`;
  const known = runs.map((r) => ({ ...r, differs: differ.get(`${r.tree} ${tip.tree}`) })).filter((r) => r.differs)
    .map((r) => ({ ...r, differs: r.differs.filter((d) => isCode(d.file)) }));
  const here = known.filter((r) => !r.differs.length);
  if (!here.length) {
    const why = known.length
      ? [`the last recorded check, \`${oneSpace(known.at(-1).command)}\`, ran on other code. What differs:`,
        ...list(known.at(-1).differs, (d) => `${d.file} (${{ D: 'was there for the check, is not in the commit: forgotten?', A: 'is in the commit, was not there for the check' }[d.change] || 'changed since the check, or the change was not committed'})`)]
      : ['no recorded check ran on this code.', ...list(tip.code)];
    return { why, next: `Commit what is missing. ${runEach} on what you push, ${record}` };
  }
  const latest = new Map(here.map((r) => [oneSpace(r.command), r]));
  const failed = [...latest].filter(([, r]) => r.exitCode !== 0);
  if (failed.length) return { why: ['the latest record of a check on this code is a failure:', ...list(failed, ([c, r]) => `\`${c}\` ended with code ${r.exitCode}`)], next: `Fix it, run it again ${record}` };
  const formatters = profile.guardrails.filter((g) => /\bbiome check\b|\bpint --test\b/.test(g)).filter((g) => !latest.has(oneSpace(g)));
  if (formatters.length) return { why: ['the project formats its code with a tool that has no passing record on this code:', ...list(formatters, (f) => `\`${f}\``)], next: `Run it as written here ${record}` };
  return null;
}

// ---------- the gate ----------
class OutOfTime extends Error {}

async function inspect(refs, [name = '', url = name], state, clock) {
  const { holds, notes, todo } = state;
  const spec = refs.flatMap(([, local, , remote]) => [`${local}^{commit}`, `${local}^{tree}`, ...(ZERO.test(remote) ? [] : [`${remote}^{commit}`])]);
  const [answers, common, remotes] = await Promise.all([
    git(['cat-file', '--batch-check=%(objectname)'], { input: spec.map((s) => s + '\n').join('') }),
    git(['rev-parse', '--git-common-dir']),
    remotesFor(name, url),
  ]);
  const found = new Map(answers.trimEnd().split('\n').map((l, i) => [spec[i], /^[0-9a-f]+$/.test(l) ? l : null]));
  const tips = new Map();
  for (const [ref, local] of refs) {
    const id = found.get(`${local}^{commit}`);
    if (id) tips.set(id, { id, ref, tree: found.get(`${local}^{tree}`) });
    else notes.push(`${ref} points at no commit, so what it holds was not looked at`);
  }
  if (!tips.size) { todo.clear(); return; }
  const there = refs.map(([, , , remote]) => found.get(`${remote}^{commit}`)).filter(Boolean);
  const range = [...tips.keys(), ...there.map((id) => `^${id}`), '--not', ...remotes.map((r) => `--remotes=${r}`)].map((l) => l + '\n').join('');
  const log = (args, options) => git(['log', '--stdin', ...args, '--format=%x01%H %P', '--no-show-signature', '--no-color', '--no-ext-diff', '--no-textconv', '--no-relative', '--ignore-submodules=none'], { input: range, ...options });

  const secrets = new Map();
  const marks = [];
  const lines = new AddedLines({
    clock,
    onCommit: () => { state.commits++; },
    onBinary: (file, commit) => notes.push(`${file} was changed by the merge ${commit.slice(0, 10)} itself and Git shows it only as binary there, so it was not looked at for secrets`),
    onLine: (file, text) => { if (text.includes(MARK)) marks.push({ file, text: text.trim() }); },
    onSecret: (kind, file, line, commit) => {
      const key = [kind, file, line, commit].join('\0');
      if (secrets.has(key)) return;
      secrets.set(key, `${kind} at ${file}:${line} in commit ${commit.slice(0, 10)}`);
      holds.secret = {
        title: 'a commit about to leave adds what looks like a secret. The value is not printed.',
        get why() { return list([...secrets.values()]); },
        next: 'A later commit that removes it does not help, the value stays in the history. Rewrite the commits that have not left yet so that none holds it, and tell the user to replace the key if it was ever shared.',
      };
    },
  });
  const scanning = log(['-p', '--diff-merges=dense-combined', '-M', '--text', '-U2', '--submodule=short', '--src-prefix=a/', '--dst-prefix=b/'], { each: (chunk) => lines.write(chunk) })
    .then(() => { lines.end(); todo.delete('secret'); });
  state.scanning = scanning;
  const listing = log(['--raw', '-z', '--diff-merges=separate', '--no-renames', '--no-abbrev']);
  // A rejection is dealt with where the promise is awaited; until then it must not count as unhandled.
  scanning.catch(() => {});
  listing.catch(() => {});

  let profile = null;
  try { profile = detect(process.cwd()); } catch (e) { if (e.message !== 'no-manifest') throw e; }
  // A folder of scripts gets a profile that names no code; it is a project without a manifest here too.
  const extensions = profile ? profile.sourceExtensions : [];
  const isCode = (file) => extensions.some((ext) => file.toLowerCase().endsWith(ext));
  const hot = (profile ? profile.hotPathGlobs : HOT_DEFAULT).map(globShape);
  const commits = readCommits(await listing, isCode, clock);
  state.total = commits.size;
  if ([...commits.values()].some((c) => !c.parents.length)) notes.push(`this push publishes a whole history (${commits.size} commits): have ${quoted(path.join(kitRoot(), 'scripts', 'privacy-scan.cjs'))} read all of it, messages and names included`);
  if (!extensions.length && commits.size) notes.push('no manifest that can be read at the root of the project, so nobody knows which files are code: whether it was checked, and marks of temporary code, were not looked at');

  for (const tip of tips.values()) {
    clock();
    tip.code = under(tip.id, commits, 'code');
    tip.hot = under(tip.id, commits, 'files').filter((f) => hot.some((re) => re.test(f)));
  }
  const withCode = [...tips.values()].filter((t) => t.code.length);
  const withHot = [...tips.values()].filter((t) => t.hot.length);
  const recorder = `node ${quoted(path.join(kitRoot(), 'scripts', 'record-guardrail.cjs'))}`;
  if (withCode.length || withHot.length) {
    const repo = realDir(path.resolve(common.replace(/\r?\n$/, '')));
    const ours = (key) => State.all().flatMap((s) => s[key]).filter((r) => r && r.tree && r.repo && sameDir(r.repo, repo)).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
    const runs = withCode.length ? ours('guardrailRuns') : [];
    const reviews = withHot.length ? ours('independentReviews').filter((r) => Array.isArray(r.paths)) : [];
    const differ = await compare([...withCode.flatMap((t) => runs.map((r) => `${r.tree} ${t.tree}`)), ...withHot.flatMap((t) => reviews.map((r) => `${r.tree} ${t.tree}`))]);
    for (const tip of withCode) {
      clock();
      const held = unchecked(tip, { runs, differ, isCode, profile, recorder });
      if (held && !holds.check) holds.check = { title: `code about to leave with ${tip.ref} has not been shown to pass:`, ...held };
    }
    for (const tip of withHot) {
      clock();
      const reasons = tip.hot.map((file) => {
        const named = reviews.filter((r) => r.paths.includes(file));
        const passed = named.some((r) => { const d = differ.get(`${r.tree} ${tip.tree}`); return d && !d.some((x) => x.file === file); });
        return passed ? null : { file, why: named.length ? 'changed since its review' : 'no recorded review' };
      }).filter(Boolean);
      if (reasons.length && !holds.review) {
        const first = reasons.slice(0, SHOWN).map((r) => r.file);
        const named = first.filter(forCommand);
        holds.review = {
          title: `sensitive files about to leave with ${tip.ref} have had no independent review of this content:`,
          why: list(reasons, (r) => `${r.file} (${r.why})`),
          next: `Have someone who did not write the change review it${named.length ? `, then record it: ${recorder} --review "${named.join(',')}" --by <reviewer>` : ''}${named.length < first.length ? '. A name with a comma, a quote or another sign a shell might act on is not put in a command: tell the user' : ''}`,
        };
      }
    }
  }
  todo.delete('check');
  todo.delete('review');

  await scanning;
  // Only what is still there when it arrives: a mark a later commit removed or dated is in order.
  const late = marks.filter((m) => { clock(); return isCode(m.file) && overdue(m.text, m.file); });
  if (late.length) {
    const raw = await git(['grep', '-n', '-z', '-w', '-a', '-F', '--full-name', '--no-color', '-e', MARK, ...tips.keys(), '--'], { codes: [0, 1] });
    const now = raw.split('\n').map((l) => /^([0-9a-f]+):([^\0]+)\0(\d+)\0(.*)$/s.exec(l)).filter(Boolean).map(([, , file, line, text]) => ({ file, line, text: text.trim() }));
    const paths = new Set(now.map((m) => m.file));
    const same = new Set(late.map((l) => `${l.file}\0${l.text}`));
    const moved = new Set(late.filter((l) => !paths.has(l.file)).map((l) => l.text));
    const left = now.filter((m) => { clock(); return isCode(m.file) && (same.has(`${m.file}\0${m.text}`) || moved.has(m.text)); });
    const shown = [...new Set(left.map((m) => `${m.file}:${m.line} (${overdue(m.text, m.file)})`))];
    if (shown.length) holds.mark = { title: `code marked ${MARK} is overdue:`, why: list(shown), next: 'Remove the temporary code, or write the day it must be gone by on the same line, as YYYY-MM-DD.' };
  }
  todo.delete('mark');
}

// A path can hold the shape of a secret, or a character that would act on the terminal or turn the text around.
function plain(text) {
  for (const [kind, re] of Object.entries(SECRETS)) text = text.replace(re, `[${kind}]`);
  return text.replace(/[\x00-\x08\x0a-\x1f\x7f-\x9f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, '?');
}

const UNDONE = {
  secret: (s) => `the lines of ${s.total ? `${Math.max(s.total - Math.max(s.commits - 1, 0), 1)} of ${s.total}` : 'the'} commits, for secrets`,
  check: () => 'whether the code was checked',
  review: () => 'whether sensitive files were reviewed',
  mark: () => 'marks of temporary code',
};

// What to print and the exit code. A finding stands even when the clock ran out, or something failed, before the rest
// was looked at.
function verdict(state, { late = false, failed = '' } = {}) {
  const held = ['secret', 'check', 'review', 'mark'].filter((k) => state.holds[k]).map((k) => state.holds[k]);
  const out = [];
  if (held.length) {
    out.push('bearingkit gate: this push is held.');
    held.forEach((h, i) => out.push(`  ${i + 1}. ${h.title}`, ...h.why.map((l) => `     ${l}`), `     Next: ${h.next}`));
  }
  if (late || failed) out.push(`bearingkit gate: ${failed ? `it failed (${failed})` : `stopped after ${LIMIT / 1000} seconds`}${held.length ? '' : ' and let the push through'}. Not looked at: ${[...state.todo].map((k) => UNDONE[k](state)).join('; ')}. For the history, use ${quoted(path.join(kitRoot(), 'scripts', 'privacy-scan.cjs'))}.`);
  for (const n of new Set(state.notes)) out.push(`bearingkit gate: ${n}.`);
  if (held.length) {
    out.push('  If this is a mistake: an agent stops here and tells the user, it has no way around of its own. The user can push',
      '  anyway with `git push` in a terminal of their own; in one an agent opened, with `env -u CLAUDECODE git push`, or in',
      '  PowerShell `Remove-Item Env:CLAUDECODE` and then `git push`.');
  }
  return { code: held.length ? 1 : 0, text: out.map((l) => plain(l) + '\n').join('') };
}

function main(argv, { limit = LIMIT } = {}) {
  let done = false;
  const finish = ({ code, text }) => {
    if (done) return;
    done = true;
    for (const p of children) p.kill();
    // The exit waits for the text: on a pipe a write may still be on its way.
    process.stderr.write(text, () => process.exit(code));
  };
  const state = { holds: {}, notes: [], todo: new Set(['secret', 'check', 'review', 'mark']), commits: 0, total: 0 };
  const broken = (e) => {
    finish(verdict(state, { failed: String(e && e.message).split('\n')[0] || 'no reason given' }));
  };
  process.on('uncaughtException', broken);
  // On Windows a program in the current folder, here the repository, would be started before the git on the PATH.
  process.env.NoDefaultCurrentDirectoryInExePath = '1';
  // From the start of the process, which is when the person began to wait.
  const deadline = Date.now() - performance.now() + limit;
  const late = () => finish(verdict(state, { late: true }));
  const clock = () => { if (Date.now() >= deadline) throw new OutOfTime(); };
  try {
    // The source is written as the caller gave it, so it may hold spaces: `HEAD@{1 day ago}`. A ref holds no plain
    // space, but it may hold any other kind.
    const refs = [];
    for (const l of fs.readFileSync(0, 'utf8').split('\n').filter(Boolean)) {
      const f = /^(.+) ([0-9a-f]+) ([^ ]+) ([0-9a-f]+)\r?$/s.exec(l);
      if (!f) state.notes.push('a line Git gave could not be read, so what it pushes was not looked at');
      else if (!ZERO.test(f[2])) refs.push(f.slice(1, 5));
    }
    if (!refs.length) { finish(verdict(state)); return; }
    setTimeout(late, Math.max(0, deadline - Date.now()));
    inspect(refs, argv, state, clock).then(() => finish(verdict(state)), async (e) => {
      if (e instanceof OutOfTime) return late();
      // Another part failed: what the scan for secrets still finds counts.
      try { await state.scanning; } catch { /* it failed too, and what it found before is kept */ }
      broken(e);
    });
  } catch (e) { broken(e); }
}

module.exports = { main, verdict, commentOf, overdue, globShape, headerPath };

if (require.main === module) main(process.argv.slice(2));
