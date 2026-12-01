#!/usr/bin/env node
'use strict';
// The editor's copy of the playbooks: a folder of plain files, since the editor passes over links, with the manifest, the
// books and a guide it always loads (the house rules). Each install makes the folder anew. A marker file in it tells our
// folder from any other, and only ours is taken away. The folder lies inside this checkout.
//
//   node scripts/copy.cjs install [--dest <dir>] [--dry-run]
//   node scripts/copy.cjs uninstall [--dest <dir>] [--dry-run]

const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { stripFrontmatter } = require('./lib/text.cjs');

const ROOT = path.resolve(__dirname, '..');
const MARKER = '.fieldbook-copy';
const USAGE = 'usage: copy <install|uninstall> [--dest <dir>] [--dry-run]\n';

// Anything outside this checkout is taken for a typing error, and nothing is written there.
const inside = (p) => { const rel = path.relative(ROOT, p); return !(rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)); };
const defaultDest = () => path.join(ROOT, '.local', 'extensions', 'fieldbook');

// In the editor a playbook is a file like any other: the guide has to say that it must be opened, and where it lies.
const HOST_NOTE = [
  '## Editor note',
  '',
  'A playbook is the file `books/<name>/PLAYBOOK.md` in this extension. Open it first, then do what it says, however small the request looks.',
].join('\n');

function guideText(root, dest) {
  const house = fs.readFileSync(path.join(root, 'books', 'house', 'PLAYBOOK.md'), 'utf8');
  return '---\ntrigger: always_on\n---\n' + stripFrontmatter(house).trim() + '\n\n' + HOST_NOTE + `\n\nExtension root: \`${dest}\`.\n`;
}

// What goes in: the manifest, the books, and the guide that is written here.
function install(opts = {}) {
  const root = opts.root || ROOT;
  const dest = opts.dest || defaultDest();
  const log = opts.log || (() => {});
  const dryRun = Boolean(opts.dryRun);
  const marker = path.join(dest, MARKER);
  if (fs.existsSync(dest) && !fs.existsSync(marker)) throw new Error(`${dest} is not a copy of ours (not created by fieldbook); move it away, or choose another --dest`);
  const manifest = path.join(root, 'manifest.json');
  const books = path.join(root, 'books');
  for (const p of [manifest, books]) if (!fs.existsSync(p)) throw new Error(`missing ${p}`);
  const actions = [];
  if (fs.existsSync(dest)) actions.push(`- remove previous copy ${dest}`);
  actions.push(`+ write ${marker}`);
  actions.push(`+ copy ${manifest} to ${path.join(dest, 'manifest.json')}`);
  actions.push(`+ copy ${books} to ${path.join(dest, 'books')} (dereferenced)`);
  actions.push(`+ write ${path.join(dest, 'guide.md')} (house rules, editor note, extension root)`);
  for (const a of actions) log(a);
  if (!dryRun) {
    if (fs.existsSync(dest)) fs.rmSync(dest, { recursive: true, force: true });
    fs.mkdirSync(dest, { recursive: true });
    // First the marker, then the rest: if the editor has a file open and the copying stops half way, the next install
    // still knows the folder for ours.
    fs.writeFileSync(marker, root + '\n');
    fs.copyFileSync(manifest, path.join(dest, 'manifest.json'));
    fs.cpSync(books, path.join(dest, 'books'), { recursive: true, dereference: true });
    fs.writeFileSync(path.join(dest, 'guide.md'), guideText(root, dest));
  }
  return { dest, actions, dryRun };
}

function uninstall(opts = {}) {
  const dest = opts.dest || defaultDest();
  const log = opts.log || (() => {});
  const dryRun = Boolean(opts.dryRun);
  if (!fs.existsSync(dest)) { log(`= nothing at ${dest}`); return { dest, removed: false, reason: 'absent' }; }
  if (!fs.existsSync(path.join(dest, MARKER))) { log(`! kept ${dest}: not created by fieldbook`); return { dest, removed: false, reason: 'foreign' }; }
  log(`- remove ${dest}`);
  if (!dryRun) fs.rmSync(dest, { recursive: true, force: true });
  return { dest, removed: !dryRun, reason: dryRun ? 'dry-run' : 'removed' };
}

function cli(argv) {
  const usage = (why) => { process.stderr.write(why + USAGE); process.exitCode = 2; };
  let args;
  try { args = parseArgs({ args: argv, allowPositionals: true, options: { dest: { type: 'string' }, 'dry-run': { type: 'boolean' } } }); } catch (e) { return usage(e.message + '\n'); }
  const opts = { dest: args.values.dest ? path.resolve(args.values.dest) : undefined, dryRun: args.values['dry-run'], log: (l) => process.stdout.write(l + '\n') };
  const cmd = args.positionals[0];
  if (cmd !== 'install' && cmd !== 'uninstall') return usage('');
  if (opts.dest && !inside(opts.dest)) return usage(`${opts.dest} is outside this checkout\n`);
  try {
    if (cmd === 'uninstall') { uninstall(opts); return; }
    const r = install(opts);
    process.stdout.write(`${r.dryRun ? 'dry run: ' : ''}fieldbook copied to ${r.dest}\n`);
  } catch (e) {
    process.stderr.write(e.message + '\n');
    process.exitCode = 1;
  }
}

if (require.main === module) cli(process.argv.slice(2));

module.exports = { install, uninstall, cli, defaultDest, guideText, MARKER };
