'use strict';
// Per-project activation (D5 question 29: installed once, used only where the owner says). Each host is switched on
// in a project its own way:
//
//   Antigravity      <project>/.agents/plugins/bearingkit   a copy of the kit, which the host discovers by itself
//                                                         (2.39's embedded plugins.md: `.agents/plugins/<name>` is a
//                                                         discovery root, a discovered plugin is on by default)
//   Claude Code      <project>/.claude/settings.local.json   enabledPlugins { "bearingkit@bearingkit": true }
//
// Antigravity used to get one entry in <project>/.agents/plugins.json naming the store under ~/.bearingkit. 2.39
// refuses any entry outside the workspace ("escapes workspace root", decisions entry 155), so since the owner's word of
// 2026-12-12 (entry 157) the kit itself is copied into the project: the one place the kit puts files of its own there.
// It removes only a copy that carries its marker, and lists the projects it copied into under its own home, so that
// `update` can refresh every copy. In a git clone all of it is ignored through .git/info/exclude, which is local and
// equally reversible. Sources for the mechanisms: docs/compat/2026-09-19-per-project-activation.md, docs/hosts.md.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const PLUGIN_ID = 'bearingkit@bearingkit';
const AGENTS_FILE = ['.agents', 'plugins.json'];
const PROJECT_COPY = ['.agents', 'plugins', 'bearingkit'];
const ROOT = path.resolve(__dirname, '..');
const CLAUDE_FILE = ['.claude', 'settings.local.json'];
const EXCLUDE_HEAD = '# bearingkit: host files for this clone (bearingkit deactivate removes this block)';
const HOSTS = ['antigravity', 'claude'];

const storePath = (home = os.homedir()) => path.join(home, '.bearingkit', 'antigravity', 'plugins', 'bearingkit');
// The path travels into a JSON file a host reads on Windows too: forward slashes, no escaping surprises.
const storeEntry = (home) => storePath(home).replace(/\\/g, '/');
const slash = (p) => path.resolve(p).replace(/\\/g, '/');
const samePath = (a, b) => (process.platform === 'win32' ? slash(a).toLowerCase() === slash(b).toLowerCase() : slash(a) === slash(b));

// The list of projects that hold a copy. It sits in a folder of its own under the state directory: record-guardrail
// prunes that directory's top-level JSON files after seven days, and State.latest parses every one of them.
const registryFile = (home = os.homedir()) => path.join(home, '.bearingkit', 'state', 'activation', 'projects.json');

// null means "no such file". A file that exists and does not parse is somebody's half-finished edit: the kit stops
// rather than replacing it, because replacing it would throw their settings away silently.
const readJson = (file) => {
  if (!fs.existsSync(file)) return null;
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new Error(`${file} is not valid JSON (${e.message}); fix or move it, the kit will not overwrite it`); }
};
// A host file the kit merges into has to be a JSON object: an array or a scalar at the root would be spread into
// one and everything it held would be lost, so it is refused like a file that does not parse.
const readHostFile = (file) => {
  const doc = readJson(file);
  if (doc === null) return {};
  if (typeof doc !== 'object' || Array.isArray(doc)) throw new Error(`${file} is not a JSON object at its root; fix or move it, the kit will not overwrite it`);
  return doc;
};
// Not rmSync: on Node 25.3 for Windows it leaves a file whose path holds non-ASCII characters in place, silently.
const removeFile = (file) => { try { fs.unlinkSync(file); } catch (e) { if (e.code !== 'ENOENT') throw e; } };
const isEmpty = (o) => o && typeof o === 'object' && Object.keys(o).length === 0;

// A write goes to `<file>.<pid>.tmp` first. Those of a process that was killed are cleared by the next one.
const tmpOf = (file) => `${file}.${process.pid}.tmp`;
const running = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code !== 'ESRCH'; } };
function dropStaleTmp(file) {
  let names = [];
  try { names = fs.readdirSync(path.dirname(file)); } catch { /* no folder yet */ }
  for (const n of names) {
    const pid = n.startsWith(`${path.basename(file)}.`) && /^\.(\d+)\.tmp$/.exec(n.slice(path.basename(file).length));
    if (pid && !running(Number(pid[1]))) try { removeFile(path.join(path.dirname(file), n)); } catch { /* held: next time */ }
  }
}

// The new text is renamed over the old, so a process killed half way leaves the old file whole. A file that cannot be
// opened for writing is refused, as before. It is written in place, as before, when a new file could not stand in for
// it: it has a second name (hard link) or another owner, it is a link to a file not there yet, another program holds
// it open, or its folder takes no new file. An access list of its own on Windows is not carried over: Node reads none.
function writeJson(file, value) {
  const text = JSON.stringify(value, null, 2) + '\n';
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const inPlace = () => fs.writeFileSync(file, text);
  let at = file;
  if (fs.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink()) { try { at = fs.realpathSync.native(file); } catch { return inPlace(); } }
  const old = fs.statSync(at, { throwIfNoEntry: false });
  if (old?.nlink > 1) return inPlace();
  if (old) fs.closeSync(fs.openSync(at, 'r+'));
  dropStaleTmp(at);
  const mode = old ? old.mode & 0o777 : 0o666;
  try {
    fs.writeFileSync(tmpOf(at), text, { mode });
    const made = fs.statSync(tmpOf(at));
    if (old && (made.uid !== old.uid || made.gid !== old.gid)) return inPlace();
    if (old) fs.chmodSync(tmpOf(at), mode);
    fs.renameSync(tmpOf(at), at);
  } catch (e) {
    if (!['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e;
    inPlace();
  } finally { try { removeFile(tmpOf(at)); } catch { /* held: next time */ } }
}

// A file left holding nothing but what the kit had put in it goes away again, and so does the folder made for it; a
// file that still holds someone else's settings stays and keeps them.
function writeOrRemove(file, value) {
  if (isEmpty(value)) {
    removeFile(file);
    dropStaleTmp(file);
    const dir = path.dirname(file);
    try { if (fs.readdirSync(dir).length === 0) fs.rmdirSync(dir); } catch { /* someone else's folder */ }
    return;
  }
  writeJson(file, value);
}

// A list that does not parse, or is not the kit's shape, is refused like a host file: rewriting it would drop the
// projects it names from every later update.
function readRegistry(home) {
  const file = registryFile(home);
  const doc = readJson(file);
  if (doc === null) return { file, projects: [] };
  if (!doc || typeof doc !== 'object' || Array.isArray(doc) || !Array.isArray(doc.projects) || !doc.projects.every((p) => typeof p === 'string')) throw new Error(`${file} is not the kit's list of activated projects; fix or move it, the kit will not overwrite it`);
  return { file, projects: doc.projects };
}
function writeRegistry(file, projects) {
  dropStaleTmp(file);
  if (!projects.length) {
    removeFile(file);
    try { fs.rmdirSync(path.dirname(file)); } catch { /* not empty, or gone */ }
    return;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = tmpOf(file);
  fs.writeFileSync(tmp, JSON.stringify({ projects }, null, 2) + '\n');
  try { fs.renameSync(tmp, file); } catch (e) { removeFile(tmp); throw e; }
}
function listProject(home, project, on) {
  const r = readRegistry(home);
  const listed = r.projects.some((p) => samePath(p, project));
  if (on && !listed) writeRegistry(r.file, [...r.projects, slash(project)]);
  if (!on && listed) writeRegistry(r.file, r.projects.filter((p) => !samePath(p, project)));
}

const realInside = (base, p) => {
  let q = p;
  while (!fs.existsSync(q) && path.dirname(q) !== q) q = path.dirname(q);
  const rel = path.relative(fs.realpathSync.native(base), fs.realpathSync.native(q));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
};

const MARKER = () => require('./antigravity.cjs').MARKER;
// The files the kit wrote into a project's copy, so that a file someone else put there is never deleted with it.
const FILES = '.bearingkit-files';
function filesUnder(dir) {
  const out = [];
  const walk = (d, rel) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory() && !e.isSymbolicLink()) walk(path.join(d, e.name), r); else out.push(r);
    }
  };
  walk(dir, '');
  return out.sort();
}
function installCopy(root, dir) {
  require('./antigravity.cjs').install({ root, dest: dir, kitPath: dir });
  fs.writeFileSync(path.join(dir, FILES), JSON.stringify(filesUnder(dir).filter((r) => r !== FILES), null, 1) + '\n');
}

// What sits at the copy path: nothing, a copy the kit made (current or older than the checkout), a copy holding files
// the kit did not write, or something else. Only a real folder with the marker counts as the kit's: a link there may
// lead to the store, and a folder reached through a link that leaves the project is not the project's. A copy with
// files of someone else's is neither refreshed nor removed, since both delete the folder first.
function copyState(project, dir, root) {
  if (!fs.existsSync(project)) return { state: 'absent' };
  if (!realInside(project, path.dirname(dir))) return { state: 'outside' };
  const st = fs.lstatSync(dir, { throwIfNoEntry: false });
  if (!st) return { state: 'absent' };
  // Empty: a removal stopped just before its last step.
  if (st.isDirectory() && fs.readdirSync(dir).length === 0) return { state: 'absent' };
  if (st.isSymbolicLink() || !st.isDirectory() || !fs.existsSync(path.join(dir, MARKER()))) return { state: 'foreign' };
  // Without the list (an install cut off before its last step writes it), the files the installer writes from this
  // checkout count as the kit's, so an interrupted copy is refreshed rather than held as someone else's.
  let known;
  try { const v = JSON.parse(fs.readFileSync(path.join(dir, FILES), 'utf8')); if (Array.isArray(v)) known = new Set(v); } catch { /* none */ }
  if (!known) known = new Set([MARKER(), 'plugin.json', 'rules/bearingkit.md', ...require('./antigravity.cjs').SCRIPTS, ...filesUnder(path.join(root, 'skills')).map((r) => `skills/${r}`)]);
  const extras = filesUnder(dir).filter((r) => r !== FILES && !known.has(r));
  if (extras.length) return { state: 'edited', extras };
  return { state: copyIsCurrent(root, dir) ? 'current' : 'stale' };
}
const editedText = (dir, extras) => `${dir} holds files bearingkit did not put there (${extras.slice(0, 3).join(', ')}${extras.length > 3 ? ', …' : ''}); move them out, the kit will not delete them`;
function copyIsCurrent(root, dir) {
  const ag = require('./antigravity.cjs');
  const same = (a, b) => fs.existsSync(a) && fs.existsSync(b) && fs.readFileSync(a).equals(fs.readFileSync(b));
  const rule = path.join(dir, 'rules', 'bearingkit.md');
  return require('./doctor.cjs').sameTree(path.join(root, 'skills'), path.join(dir, 'skills'))
    && same(path.join(root, '.antigravity', 'plugin.json'), path.join(dir, 'plugin.json'))
    && ag.SCRIPTS.every((s) => same(path.join(root, ...s.split('/')), path.join(dir, ...s.split('/'))))
    && fs.existsSync(rule) && fs.readFileSync(rule, 'utf8') === ag.ruleText(root, dir);
}

// Before 2.39 a project named the store in .agents/plugins.json. That entry loads nothing now, so it goes, whichever
// way the project is being switched; the rest of the file stays.
function legacyPlan(project, home, dest) {
  const file = path.join(project, ...AGENTS_FILE);
  const value = readHostFile(file);
  const entries = Array.isArray(value.entries) ? value.entries : [];
  const stores = new Set([storeEntry(home), ...(dest ? [slash(dest)] : [])].map((p) => p.toLowerCase()));
  const isOld = (e) => e && typeof e.path === 'string' && stores.has(e.path.replace(/\\/g, '/').toLowerCase());
  if (!entries.some(isOld)) return null;
  const next = { ...value, entries: entries.filter((e) => !isOld(e)) };
  if (next.entries.length === 0) delete next.entries;
  return { host: 'antigravity', kind: '-', file, text: `the old entry naming the store out of ${file} (Antigravity 2.39 refuses it)`, apply: () => writeOrRemove(file, next) };
}

function antigravityPlan(project, home, on, dest, root, register) {
  const dir = path.join(project, ...PROJECT_COPY);
  const { state, extras } = copyState(project, dir, root);
  // Read now, so a broken list stops the command before anything is written.
  const listed = register ? readRegistry(home).projects.some((p) => samePath(p, project)) : on;
  const legacy = legacyPlan(project, home, dest);
  const list = (done) => {
    try { if (register) listProject(home, project, on); } catch (e) { throw done ? new Error(`${e.message}\nalready changed: ${done}; the list of projects for update is not`) : e; }
  };
  const tidy = () => { for (const d of [dir, path.dirname(dir), path.join(project, '.agents')]) { try { if (fs.readdirSync(d).length === 0) fs.rmdirSync(d); } catch { /* someone else's folder, or gone */ } } };
  const steps = [];
  if (on) {
    if (state === 'outside') throw new Error(`${path.dirname(dir)} leads outside ${project}; the kit will not write through it`);
    if (state === 'foreign') throw new Error(`${dir} exists and was not made by bearingkit (no marker, or a link); move it, the kit will not overwrite it`);
    if (state === 'edited') throw new Error(editedText(dir, extras));
    if (state === 'current') steps.push(listed ? { host: 'antigravity', kind: '=', file: dir, text: `${dir} already holds the kit` } : { host: 'antigravity', kind: '+', file: dir, text: `${project} listed for update`, apply: () => list() });
    else {
      const text = `the kit ${state === 'stale' ? 'refreshed in' : 'copied into'} ${dir}`;
      steps.push({ host: 'antigravity', kind: '+', file: dir, text, apply: () => { installCopy(root, dir); list(text); } });
    }
  } else if (state === 'outside' || state === 'foreign') {
    steps.push({ host: 'antigravity', kind: '!', file: dir, text: `kept ${dir}: not a copy bearingkit made; remove it yourself`, apply: () => list() });
  } else if (state === 'edited') {
    steps.push({ host: 'antigravity', kind: '!', file: dir, keepIgnored: true, text: `kept ${editedText(dir, extras)}` });
  } else if (state === 'absent') {
    steps.push(!listed ? { host: 'antigravity', kind: '=', file: dir, text: `${dir} holds no copy of the kit` } : { host: 'antigravity', kind: '-', file: dir, text: `${project} off the list for update`, apply: () => { tidy(); list(); } });
  } else {
    const text = `the kit copy out of ${dir}`;
    steps.push({ host: 'antigravity', kind: '-', file: dir, text, apply: () => { require('./antigravity.cjs').uninstall({ dest: dir }); tidy(); list(text); } });
  }
  if (legacy) steps.push(legacy);
  return steps;
}

function claudePlan(project, home, on) {
  const file = path.join(project, ...CLAUDE_FILE);
  const value = readHostFile(file);
  const plugins = value.enabledPlugins && typeof value.enabledPlugins === 'object' && !Array.isArray(value.enabledPlugins) ? value.enabledPlugins : {};
  const has = plugins[PLUGIN_ID] === true;
  if (on === has) return { host: 'claude', kind: '=', file, text: on ? `${file} already enables ${PLUGIN_ID}` : `${file} does not enable ${PLUGIN_ID}` };
  const nextPlugins = { ...plugins };
  if (on) nextPlugins[PLUGIN_ID] = true; else delete nextPlugins[PLUGIN_ID];
  const next = { ...value, enabledPlugins: nextPlugins };
  if (!on && isEmpty(nextPlugins)) delete next.enabledPlugins;
  return { host: 'claude', kind: on ? '+' : '-', file, text: `${PLUGIN_ID} ${on ? 'on in' : 'out of'} ${file}`, apply: () => writeOrRemove(file, next) };
}

const git = (project, args) => spawnSync('git', args, { cwd: project, encoding: 'utf8' });
const isRepo = (project) => git(project, ['rev-parse', '--git-dir']).status === 0;
const excludeFile = (project) => {
  const dir = String(git(project, ['rev-parse', '--absolute-git-dir']).stdout || '').trim();
  return dir ? path.join(dir, 'info', 'exclude') : null;
};

// The paths are ignored only for this clone, and only when the repository does not ignore them already: a project
// that has its own rule for `.claude/` keeps it, and nothing is ever written into .gitignore. One line per host, so
// switching one host off leaves the other host's file ignored while it is still in use.
const HOST_FILE = { antigravity: PROJECT_COPY, claude: CLAUDE_FILE };
// Lines an older kit wrote into the block, taken out when that host is switched off.
const OLD_LINES = { antigravity: ['/' + AGENTS_FILE.join('/')], claude: [] };

function excludePlan(project, on, hosts, keepCopy) {
  if (!isRepo(project)) return null;
  const file = excludeFile(project);
  if (!file) return null;
  // .git/info/exclude patterns are anchored at the repository's top, so a project below it needs its own prefix.
  const prefix = String(git(project, ['rev-parse', '--show-prefix']).stdout || '').replace(/\r?\n$/, '');
  const esc = prefix.replace(/[\\[\]*?!#]/g, (c) => '\\' + c);
  const line = (p) => '/' + esc + p.join('/');
  const rels = hosts.map((h) => line(HOST_FILE[h]));
  const plain = Object.fromEntries(hosts.map((h) => [line(HOST_FILE[h]), HOST_FILE[h].join('/')]));
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const lines = text.split('\n');
  // A file saved with Windows line endings still has its block found, so a second one is never added.
  const bare = (l) => l.replace(/\r$/, '');
  const start = lines.findIndex((l) => bare(l) === EXCLUDE_HEAD);
  // The block's own lines, whatever host or project path wrote them, so a second host adds to the block.
  const ends = [AGENTS_FILE, CLAUDE_FILE, PROJECT_COPY].map((p) => '/' + p.join('/'));
  const kitLine = (l) => bare(l).startsWith('/') && ends.some((e) => bare(l).endsWith(e));
  let end = start === -1 ? -1 : start + 1;
  while (end !== -1 && end < lines.length && kitLine(lines[end])) end++;
  const block = start === -1 ? [] : lines.slice(start + 1, end);
  const inBlock = (rel) => block.some((l) => bare(l) === rel);
  if (on) {
    const missing = rels.filter((rel) => !inBlock(rel) && git(project, ['check-ignore', '-q', plain[rel]]).status !== 0);
    if (!missing.length) return start === -1 ? null : { host: 'git', kind: '=', file, text: `${file} already ignores them` };
    const rest = start === -1 ? (text.endsWith('\n') || text === '' ? text : text + '\n') : lines.slice(0, start).concat(lines.slice(end)).join('\n');
    const next = (rest.endsWith('\n') || rest === '' ? rest : rest + '\n') + [EXCLUDE_HEAD, ...block, ...missing, ''].join('\n');
    return { host: 'git', kind: '+', file, text: `${missing.join(', ')} ignored in this clone (${file})`, apply: () => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, next); } };
  }
  if (start === -1) return null;
  // Only the lines of the hosts being switched off go; the block stays while another host still uses it.
  const gone = [...rels.filter((rel) => !(keepCopy && rel === line(PROJECT_COPY))), ...hosts.flatMap((h) => OLD_LINES[h].map((p) => '/' + esc + p.slice(1)))];
  const keep = block.filter((l) => !gone.includes(bare(l)));
  if (keep.length === block.length) return null;
  const head = lines.slice(0, start);
  const tail = lines.slice(end);
  const next = (keep.length ? head.concat([EXCLUDE_HEAD, ...keep], tail) : head.concat(tail)).join('\n');
  return { host: 'git', kind: '-', file, text: `${block.filter((l) => gone.includes(bare(l))).map(bare).join(', ')} out of ${file}`, apply: () => fs.writeFileSync(file, next) };
}

function plan(opts, on) {
  const project = path.resolve(opts.project || process.cwd());
  const home = opts.home || os.homedir();
  const host = opts.host || 'all';
  if (host !== 'all' && !HOSTS.includes(host)) throw new Error(`unknown host ${host}; use ${HOSTS.join(', ')} or all`);
  const wanted = host === 'all' ? HOSTS : [host];
  // A mistyped --project is said as such, not answered with a new folder.
  if (on && !fs.statSync(project, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`${project} is not a folder; check the project path`);
  const steps = [];
  if (wanted.includes('antigravity')) steps.push(...antigravityPlan(project, home, on, opts.dest, opts.root || ROOT, opts.register !== false));
  if (wanted.includes('claude')) steps.push(claudePlan(project, home, on));
  // A copy of the kit's that deactivate had to keep (it holds someone's files) stays ignored, or every file in it would
  // show up in git status; a folder the kit never made gets its line back out, so git sees it again.
  const keepCopy = steps.some((st) => st.keepIgnored);
  if (opts.gitExclude !== false) { const e = excludePlan(project, on, wanted, keepCopy); if (e) steps.push(e); }
  return { project, home, steps };
}

function apply(opts, on) {
  const { project, home, steps } = plan(opts, on);
  const dryRun = Boolean(opts.dryRun);
  const log = opts.log || (() => {});
  for (const step of steps) {
    // Said once it is done: a step that throws has changed nothing worth reporting as a change.
    if (!dryRun && step.apply) step.apply();
    log(`${step.kind} ${dryRun && step.kind !== '=' ? 'would be ' : ''}${step.text}`);
  }
  return { project, home, dryRun, actions: steps.map(({ host, kind, file, text }) => ({ host, kind, file, text })) };
}

const activate = (opts = {}) => apply(opts, true);
const deactivate = (opts = {}) => apply(opts, false);

// Three questions, answered by reading: is the store there, is it the checkout's current content, and is this project
// switched on for each host. Reading only, like doctor.
function status(opts = {}) {
  const project = path.resolve(opts.project || process.cwd());
  const home = opts.home || os.homedir();
  const root = opts.root || path.resolve(__dirname, '..');
  // The copy a host loads may be the store or, before per-project activation, the global copy under ~/.gemini;
  // doctor reads whichever is on disk, store first, and status has to agree with it or the two contradict.
  const { MARKER } = require('./antigravity.cjs');
  const candidates = opts.dest
    ? [[path.resolve(opts.dest), 'named by --dest']]
    : [[storePath(home), 'store'], [path.join(home, '.gemini', 'config', 'plugins', 'bearingkit'), 'global copy']];
  const found = candidates.find(([p]) => fs.existsSync(path.join(p, MARKER)));
  const [store, which] = found || candidates[0];
  const present = Boolean(found);
  const current = present && require('./doctor.cjs').sameTree(path.join(root, 'skills'), path.join(store, 'skills'));
  // status only reads, so a file it cannot parse is reported, not thrown: the answer is still "not switched on".
  const tryRead = (file) => { try { return { value: readJson(file) }; } catch (e) { return { value: null, unreadable: e.message }; } };
  const ag = tryRead(path.join(project, ...AGENTS_FILE));
  const copyDir = path.join(project, ...PROJECT_COPY);
  const copy = copyState(project, copyDir, root).state;
  const cc = tryRead(path.join(project, ...CLAUDE_FILE));
  // The store an old entry may name: the one this command is reading, or the default one.
  const wanted = new Set([store, storePath(home)].map((p) => p.replace(/\\/g, '/')));
  return {
    project,
    store: { path: store, present, current, which },
    hosts: {
      antigravity: {
        activated: copy === 'current' || copy === 'stale' || copy === 'edited',
        current: copy === 'current',
        // A copy holding files the kit did not write still loads; update and deactivate leave it alone.
        edited: copy === 'edited',
        foreign: copy === 'foreign' || copy === 'outside',
        // An entry from before 2.39, naming the store: it loads nothing now, and activate takes it out.
        legacy: Boolean(ag.value && Array.isArray(ag.value.entries) && ag.value.entries.some((e) => e && typeof e.path === 'string' && wanted.has(e.path.replace(/\\/g, '/')))),
        unreadable: ag.unreadable,
        file: copyDir,
      },
      claude: { activated: Boolean(cc.value && cc.value.enabledPlugins && cc.value.enabledPlugins[PLUGIN_ID] === true), unreadable: cc.unreadable, file: path.join(project, ...CLAUDE_FILE) },
    },
  };
}

// The six commands, one verb set for every host: install, update, activate, deactivate, status, uninstall. Each takes
// --host all|claude|antigravity and --dry-run, the three that act on a project take it (positional or --project), and prints `+`, `-` or `=` lines.
// What only the host's own CLI may do — registering the marketplace, fetching the plugin into its cache — is printed
// for the owner to run, never run here: those write under ~/.claude.
// Flags that take no value: the word after one is the project, not its value (`activate --no-git-exclude <dir>`).
const BOOLEAN_FLAGS = new Set(['dry-run', 'no-git-exclude', 'no-pull']);
const VALUE_FLAGS = new Set(['host', 'project', 'dest']);

// A word this does not know, or an option without its value, throws: run anyway, the command would act on the default
// store or the working directory instead of what was meant.
function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const name = a.startsWith('--') ? a.slice(2) : '';
    if (BOOLEAN_FLAGS.has(name)) out[name] = true;
    else if (VALUE_FLAGS.has(name)) {
      const next = argv[++i];
      if (!next || next.startsWith('-')) throw new Error(`--${name} needs a value`);
      if (out[name] !== undefined) throw new Error(`--${name} is given twice`);
      out[name] = next;
    } else if (a.startsWith('-')) throw new Error(`unknown option ${a}`);
    else if (!a) throw new Error('the project path is empty');
    else out._.push(a);
  }
  if (out._.length + (out.project ? 1 : 0) > 1) throw new Error(`one project at a time: ${[out.project, ...out._].filter(Boolean).join(', ')}`);
  return out;
}

const USAGE = [
  'usage: bearingkit <install|update|activate|deactivate|status|uninstall> [options]',
  '  --host all|antigravity|claude   which host (default all)',
  '  --project <dir>                 activate, deactivate, status: the project (default: the working directory)',
  '  --dest <dir>                    where the store lives (default ~/.bearingkit/antigravity/plugins/bearingkit)',
  '  --dry-run                       say what would change, write nothing',
  '  --no-git-exclude                do not add the copy and the host file to .git/info/exclude',
  '  --no-pull                       update: refresh the store without pulling the checkout first',
].join('\n') + '\n';

const CLAUDE_STEPS = (root) => [
  `  claude plugin marketplace add ${root}`,
  '  claude plugin install bearingkit@bearingkit',
  '  then, for every project that should use it: bearingkit activate',
  '  to follow the repository by itself, in ~/.claude/settings.json (documented, not run here):',
  '    "extraKnownMarketplaces": { "bearingkit": { "source": { "source": "github", "repo": "tuyenht/Bearingkit" }, "autoUpdate": true } }',
];

// update refreshes the copy in every listed project. A folder that is gone leaves the list; a copy that is missing
// or not the kit's is reported, never recreated (git clean -fdx removes an ignored copy, and the owner may have meant
// to); one project that fails (a file the running app holds open) does not stop the others.
function refreshProjects({ root = ROOT, home = os.homedir(), dryRun = false, log = () => {} } = {}) {
  let reg;
  try { reg = readRegistry(home); } catch (e) { log(`! ${e.message}`); return; }
  const keep = [];
  const gone = [];
  for (const p of reg.projects) {
    // A drive that is not plugged in, or a hand-written relative path, is not proof the project is gone.
    if (!path.isAbsolute(p)) { keep.push(p); log(`! ${p}: not an absolute path; left on the list, untouched`); continue; }
    if (!fs.existsSync(path.parse(p).root)) { keep.push(p); log(`! ${p}: its drive is not reachable now; left on the list`); continue; }
    if (!fs.existsSync(p)) { gone.push(p); continue; }
    keep.push(p);
    const dir = path.join(p, ...PROJECT_COPY);
    try {
      const { state, extras } = copyState(p, dir, root);
      if (state === 'current') log(`= ${p}: copy current`);
      else if (state === 'absent') log(`! ${p}: no copy of the kit any more; run  bearingkit activate  there to bring it back`);
      else if (state === 'edited') log(`! ${p}: ${editedText(dir, extras)}`);
      else if (state !== 'stale') log(`! ${p}: ${dir} is not a copy bearingkit made; left alone`);
      else { if (!dryRun) installCopy(root, dir); log(`+ ${dryRun ? 'would be ' : ''}${p}: copy refreshed`); }
    } catch (e) { log(`! ${p}: ${e.message}`); }
  }
  if (!dryRun && gone.length) writeRegistry(reg.file, keep);
  for (const p of gone) log(`- ${p}: the folder is gone, ${dryRun ? 'would be ' : ''}taken off the list`);
}

function cli(cmd, argv = []) {
  let args;
  try {
    args = parseArgs(argv);
    const named = args.project || args._[0];
    if (named && ['install', 'update', 'uninstall'].includes(cmd)) throw new Error(`${cmd} takes no project: ${named}; name another store with --dest <dir>`);
  } catch (e) { process.stderr.write(`${e.message}\n${USAGE}`); process.exitCode = 2; return; }
  const out = (l) => process.stdout.write(l + '\n');
  const host = args.host === undefined ? 'all' : String(args.host);
  if (host !== 'all' && !HOSTS.includes(host)) { process.stderr.write(`unknown host ${host}\n` + USAGE); process.exitCode = 2; return; }
  const root = path.resolve(__dirname, '..');
  const home = os.homedir();
  const dest = args.dest ? path.resolve(String(args.dest)) : storePath(home);
  const dryRun = Boolean(args['dry-run']);
  const project = path.resolve(String(args.project || args._[0] || process.cwd()));
  const wants = (h) => host === 'all' || host === h;
  const antigravity = require('./antigravity.cjs');

  if (cmd === 'activate' || cmd === 'deactivate') {
    const r = (cmd === 'activate' ? activate : deactivate)({ project, home, host, dryRun, dest: args.dest ? dest : undefined, gitExclude: !args['no-git-exclude'], log: out });
    const wrote = r.actions.filter((a) => a.kind === '+' || a.kind === '-').length;
    out(`${dryRun ? 'dry run: ' : ''}${project}: ${wrote ? `${wrote} change${wrote === 1 ? '' : 's'}` : 'nothing to change'}`);
    return;
  }

  if (cmd === 'status') {
    const s = status({ project, home, root, dest: args.dest ? dest : undefined });
    out(`store: ${s.store.present ? (s.store.current ? `installed and current, ${s.store.which} (${s.store.path})` : `installed but older than this checkout, ${s.store.which} (${s.store.path}) — run  bearingkit update`) : `not installed (${s.store.path}); activate does not need it, it copies the kit into each project`}`);
    out(`project ${s.project}`);
    for (const h of HOSTS) {
      const x = s.hosts[h];
      out(`  ${h}: ${x.activated ? 'on' : 'off'}  (${x.file})${x.activated && x.current === false && !x.edited ? '  ! older than this checkout, run  bearingkit update' : ''}${x.foreign ? '  ! a folder bearingkit did not make is there' : ''}${x.edited ? '  ! it holds files bearingkit did not put there; update and deactivate leave it alone' : ''}${x.unreadable ? '  ! not valid JSON, fix it before activating' : ''}`);
      if (x.legacy) out('  ! .agents/plugins.json still names the store, which Antigravity 2.39 refuses: run  bearingkit activate');
    }
    return;
  }

  if (cmd === 'install' || cmd === 'update') {
    if (cmd === 'update' && !args['no-pull'] && !dryRun) {
      const repo = spawnSync('git', ['rev-parse', '--git-dir'], { cwd: root, encoding: 'utf8' }).status === 0;
      const dirty = repo && String(spawnSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).stdout || '').trim();
      if (!repo) out('= installed from a package, not a git checkout: update it with your package manager, then run this again');
      else if (dirty) out('= checkout has changes, not pulling; commit or stash first, or pass --no-pull');
      else {
        const pull = spawnSync('git', ['pull', '--ff-only'], { cwd: root, encoding: 'utf8' });
        out(`${pull.status === 0 ? '=' : '!'} ${String(pull.stdout || pull.stderr || '').trim().split('\n')[0] || 'pull done'}`);
      }
    }
    if (wants('antigravity')) {
      const r = antigravity.install({ root, dest, kitPath: storePath(home), dryRun, log: out });
      out(`${dryRun ? 'dry run: ' : ''}store ${cmd === 'install' ? 'installed' : 'refreshed'} at ${r.dest}`);
      if (cmd === 'update') refreshProjects({ root, home, dryRun, log: out });
    }
    if (wants('claude')) {
      out('for Claude Code, run these yourself (they write under ~/.claude):');
      // An activated project also gets a local-scope record of the host's own, which a user-scope update leaves behind.
      for (const l of cmd === 'install' ? CLAUDE_STEPS(root) : ['  claude plugin marketplace update bearingkit', '  claude plugin update bearingkit@bearingkit --scope user', '  then, from each project you activated:  claude plugin update bearingkit@bearingkit --scope local', '  (autoUpdate on the marketplace is meant to do this by itself; it has not been seen to, docs/compat/2026-09-24-benchmark-tool-claims.md B15)']) out(l);
    }
    if (wants('antigravity') && cmd === 'install') out('then, in each project that should use the kit:  bearingkit activate');
    return;
  }

  if (cmd === 'uninstall') {
    if (wants('antigravity')) {
      antigravity.uninstall({ dest, kitPath: storePath(home), dryRun, log: out });
      let listed = [];
      try { listed = readRegistry(home).projects; } catch (e) { out(`! ${e.message}`); }
      if (listed.length) { out('these projects still hold a copy of the kit; run  bearingkit deactivate  in each of them:'); for (const p of listed) out(`  ${p}`); }
    }
    if (wants('claude')) { out('for Claude Code, run this yourself:'); out('  claude plugin uninstall bearingkit@bearingkit'); }
    return;
  }

  process.stderr.write(USAGE);
  process.exitCode = 2;
}

module.exports = { activate, deactivate, status, storePath, storeEntry, registryFile, refreshProjects, plan, cli, parseArgs, USAGE, PLUGIN_ID, AGENTS_FILE, CLAUDE_FILE, PROJECT_COPY, FILES, EXCLUDE_HEAD, HOSTS };
