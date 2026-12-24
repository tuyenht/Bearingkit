#!/usr/bin/env node
'use strict';
// Antigravity install. The host scans ~/.gemini/config/plugins/ and does not follow directory junctions (isolated on
// 2.0, 2026-09-11), so the kit is copied into a real directory: plugin.json, skills/ and an always-on rule that
// carries the protocol body. Running install again refreshes the copy; uninstall removes only a directory this
// script created, which it recognises by its marker file. Nothing else under ~/.gemini is touched.
//
//   node scripts/antigravity.cjs install [--dest <dir>] [--dry-run]
//   node scripts/antigravity.cjs uninstall [--dest <dir>] [--dry-run]

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { stripFrontmatter } = require('../hooks/session-start.cjs');
const { copyTree, removeTree } = require('./lib/copy-tree.cjs');

const ROOT = path.resolve(__dirname, '..');
const MARKER = '.bearingkit-copy';

function defaultDest() { return path.join(os.homedir(), '.gemini', 'config', 'plugins', 'bearingkit'); }

// Flags that take no value: the word after one is a command, not its value (`--dry-run install`).
const BOOLEAN_FLAGS = new Set(['dry-run']);

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const next = argv[i + 1];
      if (BOOLEAN_FLAGS.has(a.slice(2))) out[a.slice(2)] = true;
      else if (next !== undefined && !next.startsWith('--')) { out[a.slice(2)] = next; i++; } else { out[a.slice(2)] = true; }
    } else out._.push(a);
  }
  return out;
}

// Antigravity has no skill tool, so the protocol alone leaves the model naming a skill and exploring the code instead
// of opening it (measured on 2026-09-10 and again on 2026-09-11 after this note was dropped from the v2 copy). The
// note below restored the small-change and feature intents to 10/10 on the sixty-prompt set in Phase 1.
const HOST_NOTE = [
  '## Antigravity host note',
  '',
  'This host has no skill tool. Invoking a skill means opening its file, `skills/<name>/SKILL.md` inside the bearingkit plugin (the path the Customizations panel shows), with `view_file` as the first action, and then following it. That holds for a one-line rename as much as for a feature: a small change still opens `bk-build`, a new capability opens `bk-spec`, before any list, grep, read or edit of the project. Reading a skill to explain what it does is not an invocation. A skill\'s own `references/<file>` sits next to its `SKILL.md`, in `skills/<name>/references/`.',
].join('\n');

// Skills call `node <kit>/scripts/detect-stack.cjs`, `record-guardrail.cjs` and `review-loop.cjs`; the copy carries those scripts and
// names its own path as the kit root, since the model cannot infer it from a rule the host loaded for it.
const SCRIPTS = ['scripts/detect-stack.cjs', 'scripts/record-guardrail.cjs', 'scripts/review-loop.cjs', 'scripts/lib/state.cjs'];

function ruleText(root, dest) {
  const protocol = fs.readFileSync(path.join(root, 'skills', 'bk-protocol', 'SKILL.md'), 'utf8');
  const kitRoot = dest ? `\n\nKit root, the directory that holds \`skills/\` and \`scripts/\` on this host: \`${dest}\`.` : '';
  return '---\ntrigger: always_on\n---\n' + stripFrontmatter(protocol).trim() + '\n\n' + HOST_NOTE + kitRoot + '\n';
}

// A removal can stop part way (a file another process holds, on Windows, or the process killed). The marker goes last,
// after the list activation keeps of a project's copy, so what is left is still known as the kit's. The one state after
// that is an empty folder: it is the kit's only at `kitPath`, where the kit itself puts the copy, and when it is a
// real folder. Anywhere else (`--dest`), or behind a link, it is someone's own.
const LAST = ['.bearingkit-files', MARKER];
function removeCopy(dest) {
  if (fs.lstatSync(dest).isDirectory()) for (const name of [...fs.readdirSync(dest).filter((n) => !LAST.includes(n)), ...LAST]) removeTree(path.join(dest, name));
  removeTree(dest);
}
const samePath = (a, b) => path.relative(path.resolve(a), path.resolve(b)) === ''; // on Windows whatever the letter case
const isOwn = (dest, kitPath = defaultDest()) => fs.existsSync(path.join(dest, MARKER))
  || (samePath(dest, kitPath) && fs.lstatSync(dest).isDirectory() && fs.readdirSync(dest).length === 0);

// The copy is composed from the checkout: the Antigravity manifest, every skill folder (files dereferenced), and the
// protocol as an always-on rule. hooks.json is not written; the eval driver adds its own when a run is armed.
function install(opts = {}) {
  const root = opts.root || ROOT;
  const dest = opts.dest || defaultDest();
  const log = opts.log || (() => {});
  const dryRun = Boolean(opts.dryRun);
  const marker = path.join(dest, MARKER);
  if (fs.existsSync(dest) && !isOwn(dest, opts.kitPath)) throw new Error(`${dest} exists and was not created by bearingkit; remove it yourself or pass --dest`);
  const manifest = path.join(root, '.antigravity', 'plugin.json');
  const skills = path.join(root, 'skills');
  const scripts = SCRIPTS.map((s) => path.join(root, ...s.split('/')));
  for (const p of [manifest, skills, ...scripts]) if (!fs.existsSync(p)) throw new Error(`missing ${p}`);
  const actions = [];
  if (fs.existsSync(dest)) actions.push(`- remove previous copy ${dest}`);
  actions.push(`+ copy ${manifest} → ${path.join(dest, 'plugin.json')}`);
  actions.push(`+ copy ${skills} → ${path.join(dest, 'skills')} (dereferenced)`);
  actions.push(`+ copy ${SCRIPTS.join(', ')} → ${path.join(dest, 'scripts')}`);
  actions.push(`+ write ${marker}`);
  actions.push(`+ write ${path.join(dest, 'rules', 'bearingkit.md')} (protocol body, host note, kit root; trigger: always_on)`);
  for (const a of actions) log(a);
  if (!dryRun) {
    if (fs.existsSync(dest)) removeCopy(dest);
    fs.mkdirSync(dest, { recursive: true });
    // The marker is written before the payload, not after: a copy interrupted part way (a file locked while the host
    // is running is the reachable case on Windows) then still carries it, so the next install refreshes the directory
    // instead of refusing to touch what it can no longer recognise as its own.
    fs.writeFileSync(marker, root + '\n');
    fs.mkdirSync(path.join(dest, 'rules'));
    fs.copyFileSync(manifest, path.join(dest, 'plugin.json'));
    copyTree(skills, path.join(dest, 'skills'));
    for (const s of SCRIPTS) { const to = path.join(dest, ...s.split('/')); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(root, ...s.split('/')), to); }
    fs.writeFileSync(path.join(dest, 'rules', 'bearingkit.md'), ruleText(root, dest));
  }
  return { dest, actions, dryRun };
}

function uninstall(opts = {}) {
  const dest = opts.dest || defaultDest();
  const log = opts.log || (() => {});
  const dryRun = Boolean(opts.dryRun);
  if (!fs.existsSync(dest)) { log(`= nothing at ${dest}`); return { dest, removed: false, reason: 'absent' }; }
  if (!isOwn(dest, opts.kitPath)) { log(`! kept ${dest}: not created by bearingkit`); return { dest, removed: false, reason: 'foreign' }; }
  if (!dryRun) removeCopy(dest);
  log(`- remove ${dest}`);
  return { dest, removed: !dryRun, reason: dryRun ? 'dry-run' : 'removed' };
}

function cli(argv) {
  const args = parseArgs(argv);
  // A word this does not know, or --dest without a folder, stops here: run anyway, it would act on the default copy.
  const known = Object.keys(args).every((k) => ['_', 'dest', 'dry-run'].includes(k)) && argv.filter((a) => a === '--dest').length < 2;
  const cmd = known && args._.length === 1 && args.dest !== true && args.dest !== '' ? args._[0] : null;
  const opts = { dest: args.dest ? path.resolve(String(args.dest)) : undefined, dryRun: Boolean(args['dry-run']), log: (l) => process.stdout.write(l + '\n') };
  if (cmd === 'install') { const r = install(opts); process.stdout.write(`${r.dryRun ? 'dry run: ' : ''}bearingkit copied for Antigravity at ${r.dest}\n`); return; }
  if (cmd === 'uninstall') { uninstall(opts); return; }
  process.stderr.write('usage: bearingkit antigravity <install|uninstall> [--dest <dir>] [--dry-run]\n');
  process.exitCode = 2;
}

if (require.main === module) cli(process.argv.slice(2));

module.exports = { install, uninstall, cli, defaultDest, ruleText, parseArgs, MARKER, SCRIPTS };
