#!/usr/bin/env node
'use strict';
// bearingkit gate. Copies the push gate (hooks/pre-push-gate.cjs) to ~/.bearingkit/gate and prints the one command
// that switches it on. It writes nowhere else and never runs `git config`: the owner types that command, for every
// project or for one. Run again after the kit is updated, it refreshes the copy; what was switched on stays on.
//
//   node bin/bearingkit.cjs gate

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { realDir, sameDir } = require('./lib/state.cjs');

const ROOT = path.resolve(__dirname, '..');
// Git reads a hook from its configuration since this version; an older one ignores the lines and says nothing.
const NEEDS = [2, 54];
const INCLUDE = "include.path '~/.bearingkit/gate/gate.gitconfig'";

// The gate and what it requires, in the kit's own layout so that each finds the others.
const FILES = ['hooks/pre-push-gate.cjs', 'scripts/privacy-scan.cjs', 'scripts/detect-stack.cjs', 'scripts/lib/state.cjs'];

// The first file Git's command starts. A gate that cannot even load must not stop a push, so that is caught here.
const LAUNCHER = `'use strict';
// Written by \`bearingkit gate\`: change the kit and run that again, not this copy.
try {
  require('./hooks/pre-push-gate.cjs').main(process.argv.slice(2));
} catch (e) {
  process.stderr.write(\`bearingkit gate: it could not start and let the push through unchecked (\${String(e.message).split('\\n')[0]}); run bearingkit gate again\\n\`);
}
`;

// The variable is looked at before Node starts, so a push of the user's own costs nothing. A gate that is gone lets
// the push through: Git would otherwise stop everyone. \`node\` comes last because Git adds its arguments at the end.
// The value is quoted because a semicolon starts a comment in a configuration file. \`event\` never stands without
// \`command\`: Git would then refuse to commit, fetch and push.
const CONFIG = `# Written by \`bearingkit gate\`.
[hook "bearingkit"]
	command = "test -z $CLAUDECODE || { test ! -f ~/.bearingkit/gate/gate.cjs && echo bearingkit gate missing >&2; } || node ~/.bearingkit/gate/gate.cjs"
	event = pre-push
`;

const gateDir = (home) => path.join(home, '.bearingkit', 'gate');

function contents(root) {
  const files = new Map(FILES.map((f) => [f, fs.readFileSync(path.join(root, ...f.split('/')))]));
  files.set('gate.cjs', Buffer.from(LAUNCHER));
  files.set('gate.gitconfig', Buffer.from(CONFIG));
  const digest = crypto.createHash('sha256');
  for (const bytes of files.values()) digest.update(bytes);
  const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  // Where the kit is goes along: a refusal prints the path of its recorder, so a kit that moved makes the copy old.
  const stamp = { version, digest: digest.digest('hex').slice(0, 12), kit: root.split(path.sep).join('/') };
  files.set('version.json', Buffer.from(JSON.stringify(stamp, null, 2) + '\n'));
  return files;
}

// true when a copy is there and differs from what this checkout would write, false when it is current, null when there is none.
function stale(root, home) {
  const dir = gateDir(home);
  if (!fs.existsSync(path.join(dir, 'gate.cjs')) && !fs.existsSync(path.join(dir, 'gate.gitconfig'))) return null;
  return [...contents(root)].some(([rel, bytes]) => { try { return !fs.readFileSync(path.join(dir, ...rel.split('/'))).equals(bytes); } catch { return true; } });
}

// Written aside and moved into place, so a push at this moment never reads half a file.
function place(file, bytes) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const aside = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(aside, bytes);
  fs.renameSync(aside, file);
}

const gitVersion = () => { const r = spawnSync('git', ['--version'], { encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : ''; };

// What `~` means to Git and its shell. On Windows it can be another folder than the one Node calls home.
function gitHome(env = process.env) {
  if (env.HOME) return env.HOME;
  if (process.platform === 'win32' && env.HOMEDRIVE && env.HOMEPATH && fs.existsSync(env.HOMEDRIVE + env.HOMEPATH)) return env.HOMEDRIVE + env.HOMEPATH;
  return os.homedir();
}

function run({ root = ROOT, home = os.homedir(), gitSees = gitHome(), version = gitVersion(), log = () => {} } = {}) {
  const found = /(\d+)\.(\d+)[\d.]*/.exec(version);
  if (!found) { log('git was not found, so there is nothing to switch the gate on in. Nothing was written.'); return { ok: false }; }
  const [major, minor] = [Number(found[1]), Number(found[2])];
  if (major < NEEDS[0] || (major === NEEDS[0] && minor < NEEDS[1])) {
    log(`git ${found[0]} is too old: the gate needs ${NEEDS.join('.')} or later. An older git would skip it without a word. Update git, then run this again. Nothing was written.`);
    return { ok: false };
  }
  if (!sameDir(realDir(gitSees), realDir(home))) {
    log(`git takes ~ for ${gitSees}, and the kit keeps its files under ${home}, so git would not find the gate. Set HOME to ${home} for git, then run this again. Nothing was written.`);
    return { ok: false };
  }
  const dir = gateDir(home);
  const files = contents(root);
  const stamp = JSON.parse(files.get('version.json'));
  for (const [rel, bytes] of files) place(path.join(dir, ...rel.split('/')), bytes);
  log(`The push gate is copied to ${dir} (version ${stamp.version}, ${stamp.digest}). git ${found[0]} can run it.`);
  log('');
  log('Switch it on yourself, in PowerShell or a POSIX shell, once for every project:');
  log(`  git config --global --add ${INCLUDE}`);
  log('For one project only, run it in that project without --global.');
  log('');
  log('Switch it off the same way (without --global for one project):');
  log(`  git config --global --unset-all --fixed-value ${INCLUDE}`);
  return { ok: true, dir };
}

function cli(argv = []) {
  if (argv.length) { process.stderr.write('usage: bearingkit gate\n'); process.exitCode = 2; return; }
  if (!run({ log: (l) => process.stdout.write(l + '\n') }).ok) process.exitCode = 1;
}

if (require.main === module) cli(process.argv.slice(2));

module.exports = { run, cli, stale, gateDir, gitHome };
