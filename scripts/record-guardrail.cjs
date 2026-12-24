#!/usr/bin/env node
'use strict';
// Writes guardrail runs and independent reviews into the session state store, so the push gate can read them.
//   node scripts/record-guardrail.cjs --command "pnpm test" --exit 0
//   node scripts/record-guardrail.cjs --review "src/auth/login.ts,src/auth/session.ts" [--by <session id>]
// Options: --cwd <dir> (default: current directory), --session <id> --host <claude|antigravity> (create or select a
// specific state file instead of the newest one for this directory). State dir: BEARINGKIT_STATE_DIR or ~/.bearingkit/state.

const crypto = require('node:crypto');
const path = require('node:path');
const { State, defaultDir, withLock } = require('./lib/state.cjs');

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (out[key] !== undefined) throw new Error(`--${key} is given twice`);
      if (next !== undefined && !next.startsWith('--')) { out[key] = next; i++; } else { out[key] = true; }
    } else {
      out._.push(a);
    }
  }
  return out;
}

const OPTIONS = ['command', 'exit', 'review', 'by', 'cwd', 'session', 'host'];

const scopeOf = (review) => String(review).split(',').map((s) => s.trim()).filter(Boolean);

// A record is evidence, so what cannot be read is refused, never guessed: an exit code that was dropped or mistyped
// used to be recorded as a pass.
function validate(args) {
  for (const [key, value] of Object.entries(args)) {
    if (key === '_') continue;
    if (!OPTIONS.includes(key)) throw new Error(`unknown option --${key}; known: ${OPTIONS.map((o) => `--${o}`).join(', ')}, each followed by a space and its value`);
    if (value === true || value === '') throw new Error(`--${key} needs a value`);
  }
  if (args._ && args._.length) throw new Error(`unexpected "${args._[0]}": quote a command that holds spaces`);
  if (args.command !== undefined && args.review !== undefined) throw new Error('one record at a time: --command or --review');
  if (args.review !== undefined && !scopeOf(args.review).length) throw new Error('--review names no file');
  if (args.command !== undefined && !/^-?\d+$/.test(String(args.exit ?? ''))) throw new Error('--command needs --exit <code>, a whole number');
}

// Nothing else creates the store in v2: the stack-profile hook that used to was deleted with the rule layer, and the
// session-start bootstrap writes nothing by design. This recorder is its only writer, so it opens its own file when
// none exists — one per directory per day (the directory is in the name), so a session's runs accumulate in one place and prune clears them later.
// Without this, the command bk-ship tells the model to run (no --session) could only ever fail.
function selectState(args) {
  const cwd = path.resolve(args.cwd || process.cwd());
  if (args.session) {
    const chosen = new State({ host: args.host || 'claude', sessionId: args.session, cwd });
    chosen.prune();
    return chosen;
  }
  const found = State.latest({ cwd });
  if (found) return found;
  const where = crypto.createHash('sha256').update(process.platform === 'win32' ? cwd.toLowerCase() : cwd).digest('hex').slice(0, 8);
  const created = new State({ host: args.host || 'local', sessionId: `auto-${new Date().toISOString().slice(0, 10)}-${where}`, cwd });
  created.prune();
  return created;
}

function record(args) {
  validate(args);
  // Two tool calls of one session may record at the same moment.
  return withLock(defaultDir(), () => write(args));
}

function write(args) {
  const state = selectState(args);
  if (!state) {
    throw new Error('could not open or create session state; set BEARINGKIT_STATE_DIR to a writable directory');
  }
  if (state.damaged) process.stderr.write(`${state.file} was not a state file: started again, its old content is kept as ${state.damaged}\n`);
  const now = new Date().toISOString();
  if (args.command !== undefined) {
    const exitCode = Number(args.exit);
    const current = state.read();
    const runs = [...current.guardrailRuns, { command: String(args.command), exitCode, at: now }];
    return state.update({ guardrailRuns: runs });
  }
  if (args.review !== undefined) {
    const scope = scopeOf(args.review);
    const bySessionId = args.by || `manual-${now}`;
    return state.update({ independentReview: { bySessionId, at: now, scope } });
  }
  throw new Error('nothing to record: pass --command "<cmd>" --exit <code> or --review "<files>"');
}

if (require.main === module) {
  try {
    const updated = record(parseArgs(process.argv.slice(2)));
    process.stdout.write(JSON.stringify({ guardrailRuns: updated.guardrailRuns, independentReview: updated.independentReview }, null, 2) + '\n');
  } catch (e) {
    process.stderr.write(e.message + '\n');
    process.exit(1);
  }
}

module.exports = { record, parseArgs };
