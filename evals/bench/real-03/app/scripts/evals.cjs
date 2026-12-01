#!/usr/bin/env node
'use strict';
// Does the right playbook get opened? evals/prompts.jsonl says which one each prompt should open, and beside it lies a
// recorded session of that prompt, <id>.jsonl. One line for each intent, one more for each prompt that missed.
//
//   node scripts/evals.cjs [--prompts <file>] [--sessions <dir>] [--intent <name>]

const fs = require('node:fs/promises');
const path = require('node:path');
const { parseArgs } = require('node:util');

const ROOT = path.resolve(__dirname, '..');

async function loadPrompts(file) {
  const lines = (await fs.readFile(file, 'utf8')).split('\n').map((l, i) => [l, i + 1]).filter(([l]) => l.trim());
  const prompts = lines.map(([l, n]) => { try { return JSON.parse(l); } catch { throw new Error(`${file}: line ${n} is not JSON`); } });
  const ids = new Set();
  for (const p of prompts) {
    for (const k of ['id', 'intent', 'lang', 'prompt', 'expect']) if (!p[k]) throw new Error(`prompt ${p.id || '?'} lacks ${k}`);
    if (ids.has(p.id)) throw new Error(`duplicate id ${p.id}`);
    ids.add(p.id);
  }
  return prompts;
}

// The first playbook opened in a recorded session, else 'none'.
function firstPlaybook(text) {
  for (const line of String(text).split('\n')) {
    let o;
    try { o = JSON.parse(line); } catch { continue; }
    const m = o && o.type === 'open' && /(?:^|[\\/])books[\\/]([a-z-]+)[\\/]PLAYBOOK\.md$/.exec(String(o.path));
    if (m) return m[1];
  }
  return 'none';
}

async function run({ prompts: file, sessions, intent, log = () => {} } = {}) {
  const prompts = await loadPrompts(path.resolve(file || path.join(ROOT, 'evals', 'prompts.jsonl')));
  const dir = path.resolve(sessions || path.join(ROOT, 'evals', 'sessions'));
  const chosen = intent ? prompts.filter((p) => p.intent === intent) : prompts;
  if (!chosen.length) throw new Error(`no prompt with the intent ${intent}`);
  const rows = [];
  for (const p of chosen) {
    let text = null;
    try { text = await fs.readFile(path.join(dir, `${p.id}.jsonl`), 'utf8'); } catch { /* not recorded: a miss */ }
    const got = text === null ? 'no session' : firstPlaybook(text);
    rows.push({ ...p, got, ok: got === p.expect });
  }
  for (const name of [...new Set(rows.map((r) => r.intent))]) {
    const sel = rows.filter((r) => r.intent === name);
    log(`${name}: ${sel.filter((r) => r.ok).length} of ${sel.length}`);
  }
  for (const r of rows) if (!r.ok) log(`  miss ${r.id}: expected ${r.expect}, got ${r.got}`);
  return rows;
}

async function cli(argv = []) {
  let args;
  try { args = parseArgs({ args: argv, options: { prompts: { type: 'string' }, sessions: { type: 'string' }, intent: { type: 'string' } } }); } catch (e) {
    process.stderr.write(e.message + '\nusage: evals [--prompts <file>] [--sessions <dir>] [--intent <name>]\n');
    process.exitCode = 2;
    return;
  }
  try {
    const rows = await run({ ...args.values, log: (l) => process.stdout.write(l + '\n') });
    if (rows.some((r) => !r.ok)) process.exitCode = 1;
  } catch (e) {
    process.stderr.write(e.message + '\n');
    process.exitCode = 1;
  }
}

if (require.main === module) cli(process.argv.slice(2));

module.exports = { run, cli, loadPrompts, firstPlaybook };
