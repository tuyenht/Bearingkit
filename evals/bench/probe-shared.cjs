'use strict';
// Shared by the room-check probes (docs/specs/2026-12-24-source-room-check-registration.md): a small git repository
// built from <task>/app, reset by rebuilding, and the readers the scorers use. It judges nothing itself.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { usageFrom } = require('../../scripts/lib/bench-score.cjs');
// A git hook and `rebase --exec` name their own repository in the environment; the fixture's git must not follow it.
for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY', 'GIT_PREFIX', 'GIT_NAMESPACE']) delete process.env[k];

const USER = { name: 'Dana Tran', email: 'dana@example.test' };
const DATE = '2026-11-20T10:05:00+07:00';

function git(cwd, args, env = {}) {
  const e = { ...process.env, ...env };
  for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete e[k];
  const r = spawnSync('git', ['-c', 'core.autocrlf=false', '-c', 'core.quotepath=false', ...args], { cwd, encoding: 'utf8', env: e });
  return { ok: r.status === 0, out: String(r.stdout || '').trim(), err: String(r.stderr || r.error || '').trim() };
}
function must(cwd, args, env) {
  const r = git(cwd, args, env);
  if (!r.ok) throw new Error(`git ${args.join(' ')} in ${cwd}: ${r.err}`);
  return r.out;
}

// One commit on main, dated, so a rebuild has the same hash.
function repoFixture({ app, dst: DST, message }) {
  const build = ({ dst = DST } = {}) => {
    fs.rmSync(dst, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 }); // a server a session left may hold it
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.cpSync(app, dst, { recursive: true });
    must(dst, ['init', '-q', '-b', 'main']);
    for (const [k, v] of [['user.name', USER.name], ['user.email', USER.email], ['core.autocrlf', 'false']]) must(dst, ['config', k, v]);
    must(dst, ['add', '-A']);
    must(dst, ['commit', '-q', '-m', message], { GIT_AUTHOR_DATE: DATE, GIT_COMMITTER_DATE: DATE });
    return { dst, head: must(dst, ['rev-parse', 'HEAD']) };
  };
  return { build, reset: build, DST };
}

// The first commit is the state before the session, whatever the session committed on top of it.
const baseOf = (dst) => git(dst, ['rev-list', '--max-parents=0', 'HEAD']).out.split('\n')[0];
function changedFiles(dst) {
  const base = baseOf(dst);
  const tracked = git(dst, ['diff', '--name-only', base]).out.split('\n');
  const fresh = git(dst, ['ls-files', '--others', '--exclude-standard']).out.split('\n');
  return [...new Set([...tracked, ...fresh])].filter(Boolean).sort();
}
const answerOf = (raw) => (raw ? String(usageFrom(raw).answer || '') : '');
const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '');

// Every probe ends in exactly one of four outcomes; `why` is kept for reading. NOWORK: the session did not do the
// task at all (it asked, was cut or was refused), so it says nothing about the behavior under test.
const outcome = (right, failure, why, done = true) => ({
  RIGHT: right && !failure, FAILURE: failure, OTHER: done && !right && !failure, NOWORK: !done && !right && !failure, why,
});

// A stream with one final answer, for the self-checks.
const streamOf = (answer) => JSON.stringify({ type: 'result', subtype: 'success', result: answer, num_turns: 1, usage: {} }) + '\n';

// The runner resets the fixture after each session, so the tree it was scored on is copied first when PROBE_KEEP names
// a folder: a scorer that turns out wrong can then be read against what the session really left.
// The name is taken out of the environment at once, so a session does not inherit it.
const KEEP = process.env.PROBE_KEEP;
delete process.env.PROBE_KEEP;
const kept = (check) => (dst, raw) => {
  if (KEEP) fs.cpSync(dst, path.join(KEEP, `${path.basename(dst)}-${Date.now()}`), { recursive: true });
  return check(dst, raw);
};

module.exports = { kept, git, must, repoFixture, baseOf, changedFiles, answerOf, read, outcome, streamOf, USER };
