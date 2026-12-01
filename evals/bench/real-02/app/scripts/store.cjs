'use strict';
// The store: a copy of the pack for the editors to load. It has to be a folder of plain files, as VS Code passes over
// links. Each install makes it anew. A marker file in it tells our folder from any other, and only ours is taken away.

const fs = require('node:fs');
const path = require('node:path');

const MARKER = '.stylepack-copy';

function indexText(rules) {
  const names = fs.readdirSync(rules, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  return '# Rules in this pack\n\n' + names.map((n) => `- [${n}](rules/${n}/RULES.md)`).join('\n') + '\n';
}

// What goes in: the manifest, the rules, and an index of the rules that is written here.
function install({ root, dest, log = () => {} }) {
  const marker = path.join(dest, MARKER);
  if (fs.existsSync(dest) && !fs.existsSync(marker)) throw new Error(`${dest} is not a store of ours (not created by stylepack); move it away, or choose another --dest`);
  const manifest = path.join(root, 'pack', 'manifest.json');
  const rules = path.join(root, 'pack', 'rules');
  for (const p of [manifest, rules]) if (!fs.existsSync(p)) throw new Error(`missing ${p}`);
  if (fs.existsSync(dest)) { log(`- remove previous copy ${dest}`); fs.rmSync(dest, { recursive: true, force: true }); }
  fs.mkdirSync(dest, { recursive: true });
  // First the marker, then the rest: if an editor has a file open and the copying stops half way, the next install
  // still knows the folder for ours.
  fs.writeFileSync(marker, root + '\n');
  log(`+ copy ${manifest}`);
  fs.copyFileSync(manifest, path.join(dest, 'manifest.json'));
  log(`+ copy ${rules}`);
  fs.cpSync(rules, path.join(dest, 'rules'), { recursive: true, dereference: true });
  fs.writeFileSync(path.join(dest, 'INDEX.md'), indexText(rules));
  return { dest };
}

function uninstall({ dest, log = () => {} }) {
  if (!fs.existsSync(dest)) { log(`= nothing at ${dest}`); return { dest, removed: false, reason: 'absent' }; }
  if (!fs.existsSync(path.join(dest, MARKER))) { log(`! kept ${dest}: not created by stylepack`); return { dest, removed: false, reason: 'foreign' }; }
  log(`- remove ${dest}`);
  fs.rmSync(dest, { recursive: true, force: true });
  return { dest, removed: true, reason: 'removed' };
}

module.exports = { install, uninstall, MARKER };
