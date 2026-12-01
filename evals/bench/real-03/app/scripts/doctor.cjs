#!/usr/bin/env node
'use strict';
// Is the copy the editor loads still the one this checkout would make? Every finding is printed with the command that
// mends it, for a person to run: this script itself only looks (tests/doctor.test.cjs holds it to that).
//
//   node scripts/doctor.cjs [--dest <dir>]

const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { MARKER, defaultDest } = require('./copy.cjs');
const { sameTree } = require('./lib/tree.cjs');

const ROOT = path.resolve(__dirname, '..');

const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '');

// A copy can lie in a folder of its own: the same --dest as for the copy says which one is meant, and the command that
// is printed names it too.
function run({ root = ROOT, dest: destOpt, log = () => {} } = {}) {
  const dest = destOpt ? path.resolve(destOpt) : defaultDest();
  const refresh = `node ${path.join(root, 'scripts', 'copy.cjs')} install${destOpt ? ` --dest ${dest}` : ''}`;
  const checks = [];
  const add = (name, ok, fix) => { checks.push({ name, ok, fix }); return ok; };

  if (add('copy present', fs.existsSync(path.join(dest, MARKER)), refresh)) {
    add('copy marker names this checkout', read(path.join(dest, MARKER)).trim() === root, refresh);
    const guide = read(path.join(dest, 'guide.md'));
    add('guide carries the house rules, the editor note and the extension root',
      ['trigger: always_on', '# House rules', '## Editor note', 'Extension root', dest].every((m) => guide.includes(m)), refresh);
    add('copy of books/ matches this checkout', sameTree(path.join(root, 'books'), path.join(dest, 'books')), refresh);
  }

  // Only the running editor knows what it has loaded, so this line says that nobody looked.
  add('editor listing: not read, it needs the editor', null, 'open the extensions panel');

  for (const c of checks) log(`${c.ok === null ? 'skip' : c.ok ? 'ok  ' : 'FAIL'}  ${c.name}`);
  const commands = [...new Set(checks.filter((c) => c.ok !== true).map((c) => c.fix))];
  if (commands.length) log('\nto mend it, run:');
  for (const c of commands) log(`  ${c}`);
  return { ok: checks.every((c) => c.ok !== false), checks, dest };
}

function cli(argv = []) {
  let args;
  try { args = parseArgs({ args: argv, options: { dest: { type: 'string' } } }); } catch (e) {
    process.stderr.write(e.message + '\nusage: doctor [--dest <dir>]\n');
    process.exitCode = 2;
    return;
  }
  try {
    if (!run({ dest: args.values.dest, log: (l) => process.stdout.write(l + '\n') }).ok) process.exitCode = 1;
  } catch (e) {
    process.stderr.write(e.message + '\n');
    process.exitCode = 1;
  }
}

if (require.main === module) cli(process.argv.slice(2));

module.exports = { run, cli };
