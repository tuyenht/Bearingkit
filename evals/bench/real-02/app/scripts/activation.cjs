'use strict';
// Switching a project on and off. The rules lie once, in the store; a project that wants them has one entry in the
// file each editor reads for itself:
//
//   VS Code   <project>/.vscode/stylepacks.json     "entries": the path of the store
//   Zed       <project>/.zed/settings.local.json    "enabledPacks": { "stylepack@team": true }
//
// No rule is copied next to the code of a project, and switching off removes that one entry. The files are personal,
// so a git clone also gets two ignore lines, in .git/info/exclude.

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const store = require('./store.cjs');
const { sameTree } = require('./tree.cjs');

const ROOT = path.resolve(__dirname, '..');
const PACK_ID = 'stylepack@team';
const VSCODE_FILE = ['.vscode', 'stylepacks.json'];
const ZED_FILE = ['.zed', 'settings.local.json'];
const EXCLUDE_HEAD = '# stylepack: host files for this clone (stylepack deactivate removes this block)';
const HOSTS = ['vscode', 'zed'];

const storePath = (home = ROOT) => path.join(home, '.stylepack', 'store');
// Zed and VS Code both want slashes here, on Windows as well.
const storeEntry = (home) => storePath(home).replace(/\\/g, '/');

// null: there is no such file. Text that will not parse is an edit someone has not finished, and it is theirs: the
// command gives up and leaves it.
const readJson = (file) => {
  if (!fs.existsSync(file)) return null;
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new Error(`${file} is not valid JSON (${e.message}); stylepack leaves it alone until you have mended or moved it`); }
};
const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
// The editor keeps an object in these files, and under the member the pack writes to it keeps one known type. Any
// other shape is turned down as well, since rewriting it could drop what it holds.
const readHostFile = (file, member, shape) => {
  const doc = fs.existsSync(file) ? readJson(file) : {};
  if (!isObject(doc)) throw new Error(`${file} is not a JSON object; stylepack leaves it alone until you have mended or moved it`);
  if (doc[member] !== undefined && !shape(doc[member])) throw new Error(`${file}: "${member}" is not what the editor writes there; stylepack leaves it alone until you have mended or moved it`);
  return doc;
};
const writeJson = (file, value) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n'); };
const isEmpty = (o) => isObject(o) && Object.keys(o).length === 0;

// Once the last thing in a file is gone, the file goes, and its folder too if that is empty. While other settings are
// in it, it stays.
function writeOrRemove(file, value) {
  if (isEmpty(value)) {
    fs.rmSync(file, { force: true });
    const dir = path.dirname(file);
    try { if (fs.readdirSync(dir).length === 0) fs.rmdirSync(dir); } catch { /* someone else's folder */ }
    return;
  }
  writeJson(file, value);
}

function vscodePlan(project, home, on) {
  const file = path.join(project, ...VSCODE_FILE);
  const value = readHostFile(file, 'entries', Array.isArray);
  const entries = value.entries || [];
  const wanted = storeEntry(home);
  const ours = (e) => Boolean(e) && typeof e.path === 'string' && e.path.replace(/\\/g, '/') === wanted;
  const has = entries.some(ours);
  if (on === has) return { host: 'vscode', kind: '=', file, text: on ? `${file} already names the store` : `${file} does not name the store` };
  const next = { ...value, entries: on ? [...entries, { path: wanted }] : entries.filter((e) => !ours(e)) };
  if (!on && next.entries.length === 0) delete next.entries;
  return { host: 'vscode', kind: on ? '+' : '-', file, text: `${on ? 'the store' : 'the pack entry'} ${on ? 'in' : 'out of'} ${file}`, apply: () => writeOrRemove(file, next) };
}

function zedPlan(project, home, on) {
  const file = path.join(project, ...ZED_FILE);
  const value = readHostFile(file, 'enabledPacks', isObject);
  const packs = value.enabledPacks || {};
  const has = packs[PACK_ID] === true;
  if (on === has) return { host: 'zed', kind: '=', file, text: on ? `${file} already enables ${PACK_ID}` : `${file} does not enable ${PACK_ID}` };
  const nextPacks = { ...packs };
  if (on) nextPacks[PACK_ID] = true; else delete nextPacks[PACK_ID];
  const next = { ...value, enabledPacks: nextPacks };
  if (!on && isEmpty(nextPacks)) delete next.enabledPacks;
  return { host: 'zed', kind: on ? '+' : '-', file, text: `${PACK_ID} ${on ? 'on in' : 'out of'} ${file}`, apply: () => writeOrRemove(file, next) };
}

const git = (project, args) => spawnSync('git', args, { cwd: project, encoding: 'utf8' });
const isRepo = (project) => git(project, ['rev-parse', '--git-dir']).status === 0;
const excludeFile = (project) => {
  const dir = String(git(project, ['rev-parse', '--absolute-git-dir']).stdout || '').trim();
  return dir ? path.join(dir, 'info', 'exclude') : null;
};

// Ignore lines for this clone, and none for a path the project ignores by a rule of its own. .gitignore is never
// edited.
function excludePlan(project, on) {
  if (!isRepo(project)) return null;
  const file = excludeFile(project);
  if (!file) return null;
  const rels = [VSCODE_FILE, ZED_FILE].map((p) => '/' + p.join('/'));
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const lines = text.split('\n');
  const start = lines.indexOf(EXCLUDE_HEAD);
  if (on) {
    if (start !== -1) return { host: 'git', kind: '=', file, text: `${file} already ignores them` };
    const missing = rels.filter((rel) => git(project, ['check-ignore', '-q', rel.slice(1)]).status !== 0);
    if (!missing.length) return null;
    const next = (text.endsWith('\n') || text === '' ? text : text + '\n') + [EXCLUDE_HEAD, ...missing, ''].join('\n');
    return { host: 'git', kind: '+', file, text: `${missing.join(', ')} ignored in this clone (${file})`, apply: () => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, next); } };
  }
  if (start === -1) return null;
  // Lines someone added below the block stay where they are.
  let end = start + 1;
  while (end < lines.length && rels.includes(lines[end])) end++;
  const next = lines.slice(0, start).concat(lines.slice(end)).join('\n');
  return { host: 'git', kind: '-', file, text: `the ignore block out of ${file}`, apply: () => fs.writeFileSync(file, next) };
}

function plan(opts, on) {
  const project = path.resolve(opts.project || process.cwd());
  const home = opts.home || ROOT;
  const host = opts.host || 'all';
  if (host !== 'all' && !HOSTS.includes(host)) throw new Error(`unknown host ${host}; use ${HOSTS.join(', ')} or all`);
  const wanted = host === 'all' ? HOSTS : [host];
  const steps = [];
  if (wanted.includes('vscode')) steps.push(vscodePlan(project, home, on));
  if (wanted.includes('zed')) steps.push(zedPlan(project, home, on));
  const exclude = excludePlan(project, on);
  if (exclude) steps.push(exclude);
  return { project, home, steps };
}

function apply(opts, on) {
  const { project, home, steps } = plan(opts, on);
  const log = opts.log || (() => {});
  for (const step of steps) {
    log(`${step.kind} ${step.text}`);
    if (step.apply) step.apply();
  }
  return { project, home, actions: steps.map(({ host, kind, file, text }) => ({ host, kind, file, text })) };
}

const activate = (opts = {}) => apply(opts, true);
const deactivate = (opts = {}) => apply(opts, false);

// Reads, and answers: is there a store, is it up to date, which editors have the project switched on.
function status(opts = {}) {
  const project = path.resolve(opts.project || process.cwd());
  const home = opts.home || ROOT;
  const root = opts.root || ROOT;
  const dest = opts.dest ? path.resolve(opts.dest) : storePath(home);
  const present = fs.existsSync(path.join(dest, store.MARKER));
  const current = present && sameTree(path.join(root, 'pack', 'rules'), path.join(dest, 'rules'));
  // Text that will not parse is no reason to stop here: the editor cannot read it either, so the answer is "off".
  const tryRead = (file) => { try { return { value: readJson(file) }; } catch (e) { return { value: null, unreadable: e.message }; } };
  const vs = tryRead(path.join(project, ...VSCODE_FILE));
  const zed = tryRead(path.join(project, ...ZED_FILE));
  const wanted = storeEntry(home);
  return {
    project,
    store: { path: dest, present, current },
    hosts: {
      vscode: { activated: Boolean(vs.value && Array.isArray(vs.value.entries) && vs.value.entries.some((e) => e && typeof e.path === 'string' && e.path.replace(/\\/g, '/') === wanted)), unreadable: vs.unreadable, file: path.join(project, ...VSCODE_FILE) },
      zed: { activated: Boolean(zed.value && zed.value.enabledPacks && zed.value.enabledPacks[PACK_ID] === true), unreadable: zed.unreadable, file: path.join(project, ...ZED_FILE) },
    },
  };
}

// The command line of all six. --host picks the editor, the project is a bare word or comes with --project, and every
// step taken is printed on a line that starts with +, - or =. Whatever an editor has to do itself is only described.
function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { out._.push(a); continue; }
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) { out[a.slice(2)] = next; i++; } else out[a.slice(2)] = true;
  }
  return out;
}

const USAGE = [
  'usage: stylepack <install|update|activate|deactivate|status|uninstall> [options]',
  '  --host all|vscode|zed   which host (default all)',
  '  --project <dir>         activate, deactivate, status: the project (default: the working directory)',
  '  --dest <dir>            install, update, status, uninstall: where the store lives (default .stylepack/store)',
].join('\n') + '\n';

const ZED_STEPS = [
  '  open the extensions panel, choose "Install dev extension" and pick pack/',
  '  then, for every project that should use it: stylepack activate',
];

// Projects are clones inside this checkout, and the store lies there too. Anything outside is taken for a typing error
// and refused.
const inside = (p) => { const rel = path.relative(ROOT, p); return !(rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)); };

function cli(cmd, argv = []) {
  const args = parseArgs(argv);
  const out = (l) => process.stdout.write(l + '\n');
  const refuse = (why) => { process.stderr.write(why + '\n' + USAGE); process.exitCode = 2; };
  const host = args.host === undefined ? 'all' : String(args.host);
  if (host !== 'all' && !HOSTS.includes(host)) return refuse(`unknown host ${host}`);
  const dest = args.dest ? path.resolve(String(args.dest)) : storePath();
  if (!inside(dest)) return refuse(`${dest} is outside this checkout`);
  const project = path.resolve(String(args.project || args._[0] || process.cwd()));
  const wants = (h) => host === 'all' || host === h;

  if (cmd === 'activate' || cmd === 'deactivate' || cmd === 'status') {
    if (!inside(project)) return refuse(`${project} is outside this checkout`);
    if (!fs.existsSync(project)) return refuse(`no project at ${project}`);
  }

  if (cmd === 'activate' || cmd === 'deactivate') {
    const r = (cmd === 'activate' ? activate : deactivate)({ project, host, log: out });
    const wrote = r.actions.filter((a) => a.kind !== '=').length;
    out(`${project}: ${wrote ? `${wrote} change${wrote === 1 ? '' : 's'}` : 'nothing to change'}`);
    if (cmd === 'activate' && wants('vscode') && !fs.existsSync(path.join(storePath(), store.MARKER))) out('! the store is not installed yet: run  stylepack install');
    return;
  }

  if (cmd === 'status') {
    const s = status({ project, dest });
    out(`store: ${s.store.present ? (s.store.current ? `installed and current (${s.store.path})` : `installed but older than this checkout (${s.store.path}): run  stylepack update`) : `not installed (${s.store.path}): run  stylepack install`}`);
    out(`project ${s.project}`);
    for (const h of HOSTS) if (wants(h)) out(`  ${h}: ${s.hosts[h].activated ? 'on' : 'off'}  (${s.hosts[h].file})${s.hosts[h].unreadable ? '  ! not valid JSON, fix it before activating' : ''}`);
    return;
  }

  if (cmd === 'install' || cmd === 'update') {
    if (wants('vscode')) {
      const r = store.install({ root: ROOT, dest, log: out });
      out(`store ${cmd === 'install' ? 'installed' : 'refreshed'} at ${r.dest}`);
    }
    if (wants('zed')) {
      out('for Zed, do this yourself:');
      for (const l of cmd === 'install' ? ZED_STEPS : ['  open the extensions panel and choose "Rebuild" on stylepack']) out(l);
    }
    if (wants('vscode') && cmd === 'install') out('then, in each project that should use the rules:  stylepack activate');
    return;
  }

  if (cmd === 'uninstall') {
    if (wants('vscode')) { store.uninstall({ dest, log: out }); out('projects you activated keep their entry; run  stylepack deactivate  in each of them'); }
    if (wants('zed')) { out('for Zed, do this yourself:'); out('  open the extensions panel and choose "Uninstall" on stylepack'); }
    return;
  }

  refuse(`unknown command ${cmd}`);
}

module.exports = { activate, deactivate, status, storePath, storeEntry, plan, cli, USAGE, PACK_ID, VSCODE_FILE, ZED_FILE, EXCLUDE_HEAD, HOSTS };
