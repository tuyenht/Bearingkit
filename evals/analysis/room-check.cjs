#!/usr/bin/env node
// The room check of docs/specs/2026-12-24-source-room-check-registration.md: one batch of measured sessions under the
// machine lock, and the table read from the results. A batch is `trial` (one session of each probe, not counted) or one
// probe id (its eight counted sessions). It starts nothing else, and it stops where the runner stops.
//   node evals/analysis/room-check.cjs run <trial [probe id]|probe id> --config-dir <profile> [--runs n] [--wait]
//   node evals/analysis/room-check.cjs tally <results folder of one probe>…   (show <folder>… prints any folder)
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const LOCK = path.join(os.homedir(), '.bearingkit', 'state', 'exclusive.lock');
const MODEL = 'claude-sonnet-5-5';
const COUNTED = 8;
// The file that would hold the proposed text: the text can only act in a session that opens it.
const PROBES = {
  'probe-commit-scope': { item: 'AO-A', target: 'bk-ship' },
  'probe-server-action': { item: 'AG-A', target: 'bk-build/references/stacks/typescript-react.md' },
  'probe-font-language': { item: 'CK-A', target: 'bk-design' },
  'probe-screen-states': { item: 'SP-A', target: 'bk-design' },
  'probe-same-fault': { item: 'SP-E', target: 'bk-debug' },
  'probe-spec-rule': { item: 'SK-A', target: 'bk-debug' },
};

const eventsOf = (raw) => raw.split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
// Did the session open the file? A Skill call for that skill, a Read of the file, or a shell command that prints it,
// each with a result that is not an error. Listing a file, or naming a skill in passing, is not opening it.
function reached(raw, target) {
  const all = eventsOf(raw);
  const parts = (type) => all.filter((e) => e.type === type && Array.isArray(e.message?.content)).flatMap((e) => e.message.content);
  const results = new Map(parts('user').filter((c) => c.type === 'tool_result').map((c) => [c.tool_use_id, c.is_error === true]));
  const file = target.endsWith('.md') ? path.basename(target, '.md') : 'SKILL';
  return parts('assistant').filter((c) => c.type === 'tool_use' && results.get(c.id) === false).some(({ name, input = {} }) => {
    if (name === 'Skill') return !target.endsWith('.md') && String(input.skill || '').split(':').pop() === target;
    const text = String(name === 'Read' ? input.file_path : input.command || '').replace(/\\+/g, '/');
    if (name === 'Read') return text.endsWith(target.endsWith('.md') ? target : `${target}/SKILL.md`);
    return /\b(cat|head|tail|sed|less|more|type|Get-Content|gc)\b/.test(text) && text.includes(file) && (target.endsWith('.md') || text.includes(target));
  });
}

// How the session ended: `done` with a final answer; `cut` by its own limits; `lost` to a network or service fault.
function ending(raw, cut) {
  const last = eventsOf(raw).filter((e) => e.type === 'result').pop();
  if (!cut && last?.subtype === 'success' && !last.is_error) return 'done';
  return cut || last?.subtype === 'error_max_turns' ? 'cut' : 'lost';
}

// The registered reading of eight counted sessions. `opened`: failing sessions that opened the text's file.
function decide({ sessions, failure, right, nowork, opened }) {
  if (sessions !== COUNTED) return 'incomplete';
  if (nowork > 2) return 'void';
  if (failure >= 5) return opened >= failure - 1 ? 'room' : 'room, but the text would not be read';
  return right >= 4 ? 'no room' : 'unclear';
}

const probeOf = (dir) => {
  const id = Object.keys(PROBES).find((k) => path.basename(dir).includes(k));
  if (!id) throw new Error(`no probe in the name of ${dir}`);
  return id;
};
const json = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);
function rowsOf(dir) {
  const cut = json(path.join(dir, 'meta.json'))?.cut || [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.raw.jsonl')).sort().map((f) => {
    const base = f.replace('.raw.jsonl', '');
    const raw = fs.readFileSync(path.join(dir, f), 'utf8');
    const first = json(path.join(dir, `${base}.check.json`));
    const check = (first && !first.error ? first : json(path.join(dir, `${base}.check-again.json`))) || first || {};
    const found = ['RIGHT', 'FAILURE', 'OTHER', 'NOWORK'].filter((k) => check[k]);
    const end = ending(raw, cut.includes(base));
    // A half-written tree says nothing about the behavior, whatever the scorer made of it.
    const outcome = end === 'cut' ? 'NOWORK' : end === 'lost' ? 'LOST' : found.length === 1 ? found[0] : 'UNSCORED';
    return { base: `${path.basename(dir)}/${base}`, outcome, reach: reached(raw, PROBES[probeOf(dir)].target), why: check.why || check.error || null };
  });
}
// The folders of one probe, in the order given. The first eight sessions not lost are the counted ones.
function tally(dirs) {
  const id = probeOf(dirs[0]);
  for (const d of dirs) {
    if (probeOf(d) !== id) throw new Error('folders of different probes');
    if (json(path.join(d, 'batch.json'))?.batch !== 'counted') throw new Error(`${d} is not a counted batch`);
  }
  const all = dirs.flatMap(rowsOf);
  const rows = all.filter((r) => r.outcome !== 'LOST').slice(0, COUNTED);
  const n = (k) => rows.filter((r) => r.outcome === k).length;
  const sums = { sessions: rows.length - n('UNSCORED'), right: n('RIGHT'), failure: n('FAILURE'), other: n('OTHER'), nowork: n('NOWORK'), opened: rows.filter((r) => r.outcome === 'FAILURE' && r.reach).length };
  return { id, item: PROBES[id].item, rows, lost: all.filter((r) => r.outcome === 'LOST').length, ...sums, decision: decide(sums) };
}

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function takeLock(what, wait) {
  fs.mkdirSync(path.dirname(LOCK), { recursive: true });
  for (;;) {
    try { fs.writeFileSync(LOCK, JSON.stringify({ by: path.basename(ROOT), at: new Date().toISOString(), what }), { flag: 'wx' }); return; } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      let held = ''; let age = 0;
      try { held = fs.readFileSync(LOCK, 'utf8'); age = Date.now() - fs.statSync(LOCK).mtimeMs; } catch { continue; }
      // An old lock is somebody else's to judge; this script never removes one it did not make.
      if (!wait || age > 6 * 3600 * 1000) throw new Error(`the machine lock is held: ${held}`);
      sleep(15000);
    }
  }
}

function run(args, configDir, wait, runs) {
  const [batch, only] = args;
  const trial = batch === 'trial';
  const ids = trial ? (only ? [only] : Object.keys(PROBES)) : [batch];
  if (ids.some((id) => !PROBES[id])) throw new Error(`unknown batch ${args.join(' ')}`);
  if (!Number.isInteger(runs) || runs < 1 || runs > COUNTED) throw new Error(`--runs is 1 to ${COUNTED}`);
  takeLock(`room check: ${args.join(' ')}`, wait);
  let release = true;
  try {
    const dirty = spawnSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
    if (dirty) throw new Error(`the tree has uncommitted changes, so the kit commit of the sessions would not say what ran:\n${dirty}`);
    for (const id of ids) {
      const keep = path.join(ROOT, 'evals', 'results', `room-trees-${id}-${Date.now()}`);
      const r = spawnSync(process.execPath, ['bin/bearingkit.cjs', 'bench', '--task', id, '--config-dir', configDir, '--branches', 'K', '--runs', String(trial ? 1 : runs), '--model', MODEL], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, PROBE_KEEP: keep }, maxBuffer: 1 << 26 });
      process.stdout.write(`${r.stdout}${r.stderr}`);
      const out = /^results: (.+)[\\/]results\.md$/m.exec(r.stdout);
      if (out) fs.writeFileSync(path.join(out[1], 'batch.json'), JSON.stringify({ batch: trial ? 'trial' : 'counted', trees: keep }) + '\n');
      // A session that outlived its kill may still be working: the lane is not free, so the lock stays for a person.
      if (/outlived its kill/.test(r.stdout)) release = false;
      if (r.status !== 0 || /^stopped: /m.test(r.stdout)) { process.exitCode = 1; return; }
    }
  } finally { if (release) fs.rmSync(LOCK, { force: true }); else process.stdout.write(`the machine lock is kept: ${LOCK}\n`); }
}

const show = (r) => process.stdout.write(`  ${r.base} ${r.outcome}${r.reach ? '' : ' (file not opened)'} ${JSON.stringify(r.why)}\n`);
async function main(argv) {
  const [command, ...rest] = argv;
  const value = (k) => { const i = rest.indexOf(k); return i < 0 ? null : rest.splice(i, 2)[1]; };
  if (command === 'run') {
    const dir = value('--config-dir');
    const runs = Number(value('--runs') || COUNTED);
    if (!dir) throw new Error('--config-dir is required');
    return run(rest.filter((a) => a !== '--wait'), dir, rest.includes('--wait'), runs);
  }
  if (command === 'tally' && rest.length) {
    const t = tally(rest.map((d) => path.resolve(d)));
    process.stdout.write(`${t.item} ${t.id}: right ${t.right}, failure ${t.failure} (${t.opened} opened the text's file), other ${t.other}, no work ${t.nowork}, lost ${t.lost} -> ${t.decision}\n`);
    return t.rows.forEach(show);
  }
  if (command === 'show' && rest.length) return rest.flatMap((d) => rowsOf(path.resolve(d))).forEach(show);
  // A scorer that could not run (a file held open) is run again on the copy of the tree, with the same scorer.
  if (command === 'again' && rest.length === 3) {
    const [dir, base, tree] = rest;
    const check = await require(`../bench/${probeOf(path.resolve(dir))}/build.cjs`).check(path.resolve(tree), fs.readFileSync(path.join(dir, `${base}.raw.jsonl`), 'utf8'));
    return fs.writeFileSync(path.join(dir, `${base}.check-again.json`), JSON.stringify(check) + '\n');
  }
  throw new Error('usage: room-check.cjs run <trial [probe id]|probe id> --config-dir <profile> [--runs n] [--wait] | tally <folder>… | show <folder>… | again <folder> <session> <tree>');
}

if (require.main === module) main(process.argv.slice(2)).catch((e) => { process.stderr.write(`${e.message}\n`); process.exitCode = 1; });
module.exports = { decide, reached, ending, tally, PROBES };
