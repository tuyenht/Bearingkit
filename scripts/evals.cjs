#!/usr/bin/env node
'use strict';
// Activation evals. Claude Code: runs each prompt through `claude -p` and records the first skill invoked.
// Antigravity: prints a checklist to fill in by hand. Results go to evals/results/<date>-<host>.md.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { copyTree, removeTree } = require('./lib/copy-tree.cjs');

const ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) { out[a.slice(2)] = next; i++; } else { out[a.slice(2)] = true; }
    } else out._.push(a);
  }
  return out;
}

const USAGE = [
  'usage: bearingkit evals --config-dir <isolated profile> [--plugin-dir <checkout>|none] [--model sonnet] [--intent <i>] [--id a,b]',
  '         [--per-intent N] [--limit N] [--cwd <project>] [--tag <t>] [--equivalents <json>] [--raw] [--turns N] [--timeout <seconds, 180>] [--file <jsonl>[,<jsonl>...]]',
  '       bearingkit evals --daily ...   (the same, in your daily profile, where the host keeps every session)',
  '       bearingkit evals --host antigravity [--stage-only [--stage-dir <dir>] [--activate [--dest <store>]] | --arm --id a,b [<target>] | --drive <projectId> --count N | --score --tag t | --disarm [<target>]]',
  '         <target>, where the driver hook goes: --stage-dir <dir>, a stage made with --activate (default: the default stage; the hook is committed there, and both reset it first),',
  '         or --store, the store under ~/.bearingkit, which only Antigravity before 2.39 loads, or --plugin-dir <copy>',
].join('\n') + '\n';
const OPTIONS = new Set(['activate', 'allow-ancestor-memory', 'arm', 'config-dir', 'count', 'cwd', 'daily', 'dest', 'disarm', 'drive', 'equivalents',
  'eval-dir', 'file', 'help', 'host', 'id', 'intent', 'limit', 'max-seven-day', 'max-utilization', 'model', 'out', 'per-intent',
  'plugin-dir', 'probe-glob', 'raw', 'score', 'stage-dir', 'stage-only', 'store', 'tag', 'timeout', 'trigger', 'turns']);

// Options that take no value. A word after one was read as its value and dropped: `--store <dir>` armed the default store.
const FLAGS = ['activate', 'allow-ancestor-memory', 'arm', 'daily', 'disarm', 'probe-glob', 'raw', 'score', 'stage-only', 'store'];

// Everything that must stop a run before a session starts. A Claude run without --config-dir would use the daily
// profile and leave its sessions there, so it has to be asked for by name (--daily); `--help` and a typo used to be
// ignored and start the whole set (2026-09-18).
function preflight(args) {
  if (args.help) return { exit: 0, message: USAGE };
  const unknown = Object.keys(args).filter((k) => k !== '_' && !OPTIONS.has(k));
  if (unknown.length) return { exit: 2, message: `unknown option ${unknown.map((u) => '--' + u).join(', ')}\n` + USAGE };
  const valued = FLAGS.filter((o) => args[o] !== undefined && args[o] !== true);
  if (valued.length) return { exit: 2, message: valued.map((o) => `--${o} takes no value, but was given ${args[o]}\n`).join('') + USAGE };
  if (args._.length) return { exit: 2, message: `unexpected argument ${args._.join(' ')}\n` + USAGE };
  if (args.timeout !== undefined && !(typeof args.timeout === 'string' && Number(args.timeout) > 0)) return { exit: 2, message: `--timeout takes a number of seconds above 0, not ${args.timeout}\n` + USAGE };
  if ((args.host || 'claude') === 'claude' && !args['config-dir'] && !args.daily && !args['stage-only']) {
    return { exit: 2, message: 'no --config-dir: this run would use your daily profile and leave its sessions there. Name an isolated profile with --config-dir, or pass --daily to mean the daily profile.\n' + USAGE };
  }
  // The manifest ships the plugin disabled, so a profile that does not enable the inline one loads none of the kit
  // and the run would score an empty kit as a routing result (measured 2026-09-20: 0 kit skills without the entry,
  // 15 with it). The daily profile is the owner's to edit, so this only guards a named profile.
  if ((args.host || 'claude') === 'claude' && args['config-dir'] && !args['stage-only'] && args['plugin-dir'] !== 'none') {
    const settings = path.join(path.resolve(String(args['config-dir'])), 'settings.json');
    let enabled = null;
    try { enabled = JSON.parse(fs.readFileSync(settings, 'utf8')).enabledPlugins; } catch { enabled = null; }
    if (!enabled || enabled['bearingkit@inline'] !== true) {
      return { exit: 2, message: `${settings} does not enable the inline plugin, so the kit would not load and the run would measure an empty kit. Add "enabledPlugins": { "bearingkit@inline": true } to it (the manifest ships the plugin disabled: it is switched on per project).\n` };
    }
  }
  return null;
}

function loadPrompts(file) {
  const lines = fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim());
  const prompts = lines.map((l, i) => { try { return JSON.parse(l); } catch (e) { throw new Error(`line ${i + 1} is not JSON`); } });
  const ids = new Set();
  for (const p of prompts) {
    for (const k of ['id', 'intent', 'lang', 'prompt', 'expect']) if (!p[k]) throw new Error(`prompt ${p.id || '?'} lacks ${k}`);
    if (ids.has(p.id)) throw new Error(`duplicate id ${p.id}`);
    ids.add(p.id);
  }
  return prompts;
}

// --file takes one file or several, comma-separated (ids must stay unique across them); --id picks prompts in the
// order given, so the important ones run first, and an id found in no file stops the run.
// A prompt file is named relative to the working directory, which is right inside the checkout and a trap outside
// it: the documented command, run from another folder, died on a bare ENOENT (2026-09-20). A relative path that is
// not there is looked for in the checkout, and a path in neither place names both.
function promptFile(name) {
  const here = path.resolve(name);
  if (fs.existsSync(here) || path.isAbsolute(name)) return here;
  const inKit = path.resolve(ROOT, name);
  if (fs.existsSync(inKit)) return inKit;
  throw new Error(`no prompt file ${name}: neither ${here} nor ${inKit}`);
}

function selectPrompts(args) {
  const files = String(args.file || path.join(ROOT, 'evals', 'activation', 'phase-1.jsonl')).split(',').map((f) => promptFile(f.trim()));
  let prompts = [];
  const ids = new Set();
  for (const f of files) {
    for (const p of loadPrompts(f)) {
      if (ids.has(p.id)) throw new Error(`duplicate id ${p.id} across ${files.join(', ')}`);
      ids.add(p.id);
      prompts.push(p);
    }
  }
  if (args.intent) prompts = prompts.filter((p) => p.intent === args.intent);
  if (args.id) {
    const byId = new Map(prompts.map((p) => [p.id, p]));
    const wanted = String(args.id).split(',').map((s) => s.trim()).filter(Boolean);
    const missing = wanted.filter((id) => !byId.has(id));
    if (missing.length) throw new Error(`no prompt with id ${missing.join(', ')} in ${files.join(', ')}`);
    prompts = wanted.map((id) => byId.get(id));
  }
  if (args['per-intent']) prompts = sample(prompts, Number(args['per-intent']));
  if (args.limit) prompts = prompts.slice(0, Number(args.limit));
  return prompts;
}

// First Skill invocation in a claude -p stream-json transcript, else 'none'.
function parseStream(text) {
  for (const line of String(text).split('\n')) {
    let o;
    try { o = JSON.parse(line); } catch { continue; }
    const items = [];
    if (o && o.type === 'assistant' && o.message && Array.isArray(o.message.content)) items.push(...o.message.content);
    if (o && o.type === 'tool_use') items.push(o);
    for (const it of items) {
      if (it && it.type === 'tool_use' && it.name === 'Skill') {
        const inp = it.input || {};
        const name = inp.skill || inp.name || inp.command || '';
        return String(name).replace(/^\//, '').split(':').pop() || 'none';
      }
    }
  }
  return 'none';
}

// Last rate_limit_event in a stream: { fiveHour, sevenDay, resetsAt } as fractions, or null.
function parseQuota(text) {
  let last = null;
  for (const line of String(text).split('\n')) {
    let o;
    try { o = JSON.parse(line); } catch { continue; }
    if (o && o.type === 'rate_limit_event' && o.rate_limit_info) {
      const w = o.rate_limit_info.unifiedWindows || {};
      const fh = w.five_hour || {};
      // The top-level resetsAt belongs to whichever window the event is about; the five-hour window carries its own.
      last = { fiveHour: fh.utilization ?? null, sevenDay: w.seven_day ? w.seven_day.utilization : null, resetsAt: fh.resetsAt || o.rate_limit_info.resetsAt || null, sevenDayResetsAt: w.seven_day ? w.seven_day.resetsAt || null : null, status: o.rate_limit_info.status };
    }
  }
  return last;
}

// The init event of a stream: host version and the skills listing, the kit's counted apart from the rest. From
// 2026-09-17 the host syncs the account's skills into the isolated profile, so the listing is read, not assumed.
function parseInit(text) {
  for (const line of String(text).split('\n')) {
    if (!line.includes('"init"')) continue;
    let o;
    try { o = JSON.parse(line); } catch { continue; }
    if (o && o.type === 'system' && o.subtype === 'init') {
      const skills = Array.isArray(o.skills) ? o.skills.map(String) : [];
      const kit = skills.filter((s) => s.startsWith('bearingkit:'));
      return { version: o.claude_code_version || 'unknown', total: skills.length, kit: kit.length, others: skills.filter((s) => !s.startsWith('bearingkit:')) };
    }
  }
  return null;
}

// One line for the result table: how many sessions saw which listing, and every listed skill that is not the kit's.
function listingNote(inits) {
  if (!inits.length) return 'Skills in the listing: no session ran';
  const groups = new Map();
  const others = new Set();
  const versions = new Set();
  let missing = 0;
  for (const i of inits) {
    if (!i) { missing++; continue; }
    versions.add(i.version);
    for (const o of i.others) others.add(o);
    const key = `${i.total} skills (${i.kit} from the kit)`;
    groups.set(key, (groups.get(key) || 0) + 1);
  }
  const sessions = (n) => `${n} session${n === 1 ? '' : 's'}`;
  const parts = [...groups].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} in ${sessions(n)}`);
  if (missing) parts.push(`no init event in ${sessions(missing)}`);
  return `Skills in the listing: ${parts.join('; ')} · host ${[...versions].sort().join(', ') || 'unknown'} · not from the kit: ${[...others].sort().join(', ') || 'none'}`;
}

// A run stops itself before it exhausts the account. Returns the window that is at or over its ceiling, or null.
// A session that never reached the model is not a result. The host answers an expired login with one assistant
// message and an error result, which the table would otherwise record as "no-action" thirteen times over
// (2026-09-20). Recognised from the stream, it stops the run and names the fix. An answer that reached the model may
// talk about credentials, OAuth or API keys (a security review does, 2026-09-24), so the words alone prove nothing:
// the host's error result says it, or a short assistant message carries the host's own failure line (an answer that
// reached the model runs to paragraphs; the failure notice is one line, sometimes behind a prefix such as "Error:").
function authStop(raw) {
  const text = String(raw || '');
  if (!/authenticat|oauth|api key|invalid.{0,12}credential/i.test(text)) return null;
  for (const line of text.split('\n')) {
    let o;
    try { o = JSON.parse(line); } catch { continue; }
    if (!o) continue;
    // What the host said, in its own words: the result text, or the assistant message's text parts.
    const parts = o.message && Array.isArray(o.message.content) ? o.message.content.filter((c) => c && c.type === 'text').map((c) => c.text) : [];
    const body = [typeof o.result === 'string' ? o.result : '', ...parts].join(' ').replace(/\s+/g, ' ').trim();
    const failedResult = o.type === 'result' && o.is_error && /failed to authenticate|oauth|invalid api key|credential/i.test(body);
    const failureLine = o.type === 'assistant' && body.length <= 300 && /failed to authenticate|invalid api key/i.test(body);
    if (failedResult || failureLine) return { message: body.slice(0, 200) };
  }
  return null;
}

function quotaStop(quota, limits) {
  if (!quota) return null;
  if (quota.fiveHour != null && quota.fiveHour >= limits.fiveHour) return { window: 'five-hour', used: quota.fiveHour, limit: limits.fiveHour, resetsAt: quota.resetsAt };
  // The seven-day window is the expensive one to hit: it refills over days, so a run that exhausts it takes the
  // owner's own tool away for the rest of the week. It went unguarded until 2026-09-15, when a seventy-eight prompt
  // run was about to start with that window already at 89%.
  if (quota.sevenDay != null && quota.sevenDay >= limits.sevenDay) return { window: 'seven-day', used: quota.sevenDay, limit: limits.sevenDay, resetsAt: quota.sevenDayResetsAt || null };
  return null;
}

// Claude Code loads, for every ancestor of the working directory, CLAUDE.md, CLAUDE.local.md, .claude/CLAUDE.md and
// .claude/rules/*.md. Two consequences for measurement: a fixture inside this repository carries the repository's own
// working agreement, and a fixture anywhere under the home directory carries the daily profile (~/.claude) as if it
// were project memory, even in an isolated CLAUDE_CONFIG_DIR. The fixture is therefore staged in a tree with no such
// files above it, with a throwaway git history so "commit and push" prompts have a repo.
function ancestorMemoryFiles(dir) {
  const found = [];
  let cur = path.resolve(dir);
  for (;;) {
    for (const name of ['CLAUDE.md', 'CLAUDE.local.md', path.join('.claude', 'CLAUDE.md')]) { const f = path.join(cur, name); if (fs.existsSync(f)) found.push(f); }
    const rules = path.join(cur, '.claude', 'rules');
    if (fs.existsSync(rules) && fs.readdirSync(rules).some((n) => n.endsWith('.md'))) found.push(rules + path.sep);
    const parent = path.dirname(cur);
    if (parent === cur) return found;
    cur = parent;
  }
}

// First candidate whose ancestors carry no memory files and which can be created: beside the repository, then the
// drive or filesystem root, then the temp directory (which usually sits under the home directory and fails the check).
function chooseStageBase(root, candidates) {
  const list = candidates || [
    path.join(path.dirname(root), '.bearingkit-evals'),
    path.join(path.parse(root).root, 'bearingkit-evals'),
    path.join(os.tmpdir(), 'bearingkit-evals'),
  ];
  for (const c of list) {
    if (ancestorMemoryFiles(path.dirname(c)).length) continue;
    try { fs.mkdirSync(c, { recursive: true }); return c; } catch { /* next candidate */ }
  }
  return null;
}

function stageFixture(root, base) {
  const src = path.join(root, 'evals', 'fixtures', 'sample-app');
  const chosen = base || chooseStageBase(root);
  if (!chosen) throw new Error('no staging directory free of memory files above it; pass --stage-dir');
  const dst = path.join(chosen, 'sample-app');
  // A previous copy may be held open (an interactive session's working directory on Windows cannot be deleted);
  // then the files are refreshed in place instead of the directory being recreated.
  let reused = false;
  try { removeTree(dst); } catch { reused = true; }
  // Held open: empty the directory instead (its history stays), so the staging commit holds exactly the source tree.
  if (reused) for (const entry of fs.readdirSync(dst)) if (entry !== '.git') removeTree(path.join(dst, entry));
  copyTree(src, dst);
  fs.writeFileSync(path.join(dst, '.bearingkit-fixture'), 'bearingkit eval fixture: sessions may edit freely, the runner resets it\n');
  // autocrlf off: a reset must restore the bytes that were copied, not a line-ending conversion of them.
  const git = (args) => spawnSync('git', ['-c', 'user.name=bearingkit', '-c', 'user.email=evals@bearingkit.invalid', '-c', 'core.autocrlf=false', ...args], { cwd: dst, encoding: 'utf8' });
  const init = git(['init', '-q']);
  if (init.status === 0) { git(['add', '-A']); git(['commit', '-q', '-m', 'fixture']); git(['tag', '-f', 'bearingkit-stage']); }
  const vcs = init.status === 0 && fs.existsSync(path.join(dst, '.git'));
  const sha = vcs ? String(git(['rev-parse', 'HEAD']).stdout || '').trim() : null;
  // Sessions edit, create and even commit files; every prompt must start from the same tree, so the copy is
  // reset to the staging commit before each session (and once more after the run).
  const reset = () => {
    if (!sha) { copyTree(src, dst); return false; }
    return git(['reset', '-q', '--hard', 'bearingkit-stage']).status === 0 && git(['clean', '-q', '-fdx']).status === 0;
  };
  return { cwd: dst, vcs, reused, sha, reset, ancestors: ancestorMemoryFiles(path.dirname(dst)) };
}

// --per-intent N takes a spread per intent rather than the first N lines: an English positive, a Vietnamese positive,
// a negative, then round again. A baseline of three per intent therefore still measures false activations and both languages.
function sample(prompts, n) {
  const byIntent = {};
  for (const p of prompts) (byIntent[p.intent] = byIntent[p.intent] || []).push(p);
  const picked = new Set();
  for (const group of Object.values(byIntent)) {
    const isNeg = (p) => p.id.includes('-neg-');
    const lanes = [group.filter((p) => !isNeg(p) && p.lang === 'en'), group.filter((p) => !isNeg(p) && p.lang !== 'en'), group.filter(isNeg)];
    let taken = 0;
    for (let i = 0; taken < n && lanes.some((l) => l.length); i = (i + 1) % lanes.length) {
      const p = lanes[i].shift();
      if (p) { picked.add(p.id); taken++; }
    }
  }
  return prompts.filter((p) => picked.has(p.id));
}

function runClaudePrompt(prompt, opts) {
  const args = ['-p', '--output-format', 'stream-json', '--verbose', '--max-turns', String(opts.turns || 6), '--model', opts.model];
  // The kit is loaded straight from the checkout as a plugin (no install step); a baseline against another setup passes --plugin-dir none.
  if (opts.pluginDir) args.push('--plugin-dir', opts.pluginDir);
  const env = { ...process.env };
  delete env.CLAUDECODE;
  if (opts.configDir) env.CLAUDE_CONFIG_DIR = opts.configDir;
  // Windows resolves `claude` through a .cmd shim, which needs a shell; the prompt travels through stdin so no
  // user text is ever concatenated into the command line. Elsewhere the binary is spawned directly. Stdin is a
  // file, not a pipe: a pipe can race the CLI's own stdin wait and deliver nothing (seen once on 2026-09-10).
  const promptFile = path.join(os.tmpdir(), `bearingkit-prompt-${process.pid}.txt`);
  fs.writeFileSync(promptFile, prompt);
  const fd = fs.openSync(promptFile, 'r');
  const spawnOpts = { stdio: [fd, 'pipe', 'pipe'], encoding: 'utf8', env, cwd: opts.cwd, timeout: opts.timeoutMs || 180000, maxBuffer: 20 * 1024 * 1024 };
  let r;
  try {
    r = process.platform === 'win32'
      ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', ['claude', ...args].join(' ')], spawnOpts)
      : spawnSync('claude', args, spawnOpts);
  } finally { fs.closeSync(fd); removeTree(promptFile); }
  const raw = r.stdout || '';
  // A session killed at the ceiling leaves a stream with no result: its routing may be right while its answer is lost.
  const timedOut = Boolean(r.error && r.error.code === 'ETIMEDOUT');
  return { got: classify(raw), raw, stderr: r.stderr || '', status: r.status, timedOut, quota: parseQuota(raw), init: parseInit(raw) };
}

// Sessions killed at the ceiling, for the results file: the output line that flags them does not outlive the terminal.
function cutNote(rows, seconds) {
  const cut = rows.filter((r) => r.cut).map((r) => r.id);
  return cut.length ? ` · cut at the ${seconds}s ceiling, no final answer (routing still scored): ${cut.join(', ')}` : '';
}

// What the session did. One turn with no tool call and no user event used to be "no-action" whatever came back,
// which put two different things under one word: a prompt that never reached the model (not delivered, or read as
// part of the injected context, both seen on 2026-09-10; an expired login on 2026-09-20), and an answer given
// straight in words, which is exactly what acceptance prompt 1 must do. A session that said something is scored
// "none"; only one with an error or nothing to show stays no-action, and that word still means "read the stream".
function classify(raw) {
  const text = String(raw || '');
  const acted = /"type":"user"/.test(text) || /"type":"tool_use"/.test(text) || !/"num_turns":1\b/.test(text);
  if (acted) return parseStream(text);
  for (const line of text.split('\n')) {
    let o;
    try { o = JSON.parse(line); } catch { continue; }
    if (o && o.type === 'result' && !o.is_error && typeof o.result === 'string' && o.result.trim()) return 'none';
  }
  return 'no-action';
}

// A result passes when the skill invoked is the expected one, or, for a baseline run against another setup,
// one of the skills declared equivalent to it (evals/activation/equivalents-*.json: { "bk-spec": ["brainstorming"] }).
// `expect` may list alternatives separated by "|" when the design allows more than one correct route
// (for example an ops request before bk-ops exists: "bk-spec|none").
const alternatives = (expect) => String(expect).split('|').map((s) => s.trim()).filter(Boolean);

function passes(r, equivalents) {
  const alts = alternatives(r.expect);
  if (alts.includes(r.got)) return true;
  if (!equivalents) return false;
  return alts.some((a) => a !== 'none' && (equivalents[a] || []).includes(r.got));
}

function summarize(results, equivalents) {
  const byIntent = {};
  let falseActivations = 0;
  let noAction = 0;
  for (const r of results) {
    const b = (byIntent[r.intent] = byIntent[r.intent] || { total: 0, pass: 0, positives: 0, positivesPass: 0 });
    const pass = passes(r, equivalents);
    const alts = alternatives(r.expect);
    b.total++; if (pass) b.pass++;
    if (!alts.includes('none') && !r.id.includes('-neg-')) { b.positives++; if (pass) b.positivesPass++; }
    // No skill was invoked in a no-action session, so it cannot be a false activation; it is counted apart because
    // only its stream says whether the prompt was answered directly or never taken as a request.
    if (r.got === 'no-action') noAction++;
    else if (alts.includes('none') && !pass) falseActivations++;
  }
  const total = results.length;
  const pass = results.filter((r) => passes(r, equivalents)).length;
  return { byIntent, total, pass, falseActivations, noAction };
}

function table(results, summary, host, meta, equivalents) {
  const lines = [`# Activation evals · ${host} · ${new Date().toISOString().slice(0, 10)}`, '', meta, '', '| id | intent | expect | got | pass |', '|---|---|---|---|---|'];
  // An expect label with alternatives (a|b) is one cell; its pipe is escaped so the table keeps five columns.
  for (const r of results) lines.push(`| ${r.id} | ${r.intent} | ${String(r.expect).replace(/\|/g, '\\|')} | ${r.got} | ${passes(r, equivalents) ? 'yes' : 'NO'} |`);
  lines.push('', '| intent | positives routed | all prompts |', '|---|---|---|');
  for (const [k, v] of Object.entries(summary.byIntent)) lines.push(`| ${k} | ${v.positivesPass}/${v.positives} | ${v.pass}/${v.total} |`);
  lines.push('', `Overall: ${summary.pass}/${summary.total} · false activations on "none" prompts: ${summary.falseActivations} · no-action sessions (read their streams): ${summary.noAction}`);
  return lines.join('\n') + '\n';
}

function checklist(prompts) {
  const lines = ['# Activation checklist · antigravity', '', 'Run each prompt in a fresh conversation; write the skill that activated (or none) in the last column.', '', '| id | intent | prompt | expect | got |', '|---|---|---|---|---|'];
  for (const p of prompts) lines.push(`| ${p.id} | ${p.intent} | ${p.prompt.replace(/\|/g, '\\|')} | ${String(p.expect).replace(/\|/g, '\\|')} |  |`);
  return lines.join('\n') + '\n';
}

async function run(argv) {
  const args = parseArgs(argv);
  const stop = preflight(args);
  if (stop) { process.stdout.write(stop.message); process.exitCode = stop.exit; return; }
  const host = args.host || 'claude';
  const prompts = selectPrompts(args);
  const outDir = path.resolve(args.out || path.join(ROOT, 'evals', 'results'));
  fs.mkdirSync(outDir, { recursive: true });
  const date = new Date().toISOString().slice(0, 10);

  if (host === 'antigravity') {
    const ag = require('./antigravity-evals.cjs');
    const agOpts = { pluginDir: args['plugin-dir'] ? path.resolve(args['plugin-dir']) : undefined, stageDir: args['stage-dir'] ? path.resolve(args['stage-dir']) : ag.DEFAULT_STAGE, store: Boolean(args.store), evalDir: args['eval-dir'] ? path.resolve(args['eval-dir']) : undefined, trigger: args.trigger };
    if (args['stage-only']) {
      // Antigravity's own copy of the fixture, away from the checkout (see stage() in antigravity-evals.cjs).
      const st = ag.stage({ dir: args['stage-dir'] ? path.resolve(args['stage-dir']) : undefined, activate: Boolean(args.activate), dest: args.dest ? path.resolve(String(args.dest)) : undefined });
      const armHint = `--arm${st.cwd === ag.DEFAULT_STAGE ? '' : ` --stage-dir "${st.cwd}"`}`;
      process.stdout.write(`staged at ${st.cwd}, commit ${st.sha.slice(0, 12)}${st.reused ? ' (held open: emptied and staged in place)' : ''}\n${st.activated ? `the kit is copied into ${st.activated}, in that commit, so the driver's reset keeps it\n${armHint} puts the driver hook in that copy and in that commit\n` : 'no copy of the kit in it: since 2.39 Antigravity loads the kit only from the stage, so stage with --activate; an earlier version is armed with --arm --store\n'}`);
      return;
    }
    if (args.arm) {
      const items = prompts.slice();
      if (args['probe-glob']) items.push(ag.PROBE_GLOB);
      const a = ag.arm(items, agOpts);
      // The queue holds neutral ids only; this line is the one place that pairs them with the prompt ids.
      process.stdout.write(`armed ${a.count} prompts behind ${a.hooksFile}${a.stage ? ` (the stage ${a.stage} is reset and the hook committed in it)` : ''}; opening phrase: "${a.trigger}"; queue: ${a.queueFile}\n${a.ids.join(' ')}\n`);
      return;
    }
    if (args.disarm) { const d = ag.disarm(agOpts); process.stdout.write(`disarmed: ${d.hooksFile}${d.stage ? ` (the stage ${d.stage} is reset to its commit, without the hook)` : ''}${d.storeHook ? `\nthe store at ${d.storeHook} still has a driver hook from an earlier run; take it out with --disarm --store` : ''}\n`); return; }
    if (args.drive) {
      // Needs the Antigravity 2.0 app running (DevTools on its local port) and a project file that points at the staged fixture.
      const { spawn } = require('node:child_process');
      const log = path.join(outDir, `${date}-antigravity-drive${args.tag ? '-' + String(args.tag).replace(/[^a-z0-9-]/gi, '') : ''}.log`);
      const fd = fs.openSync(log, 'a');
      const child = spawn(process.execPath, [path.join(__dirname, 'antigravity', 'drive.cjs'), String(args.drive), String(args.count || 1)], { detached: true, stdio: ['ignore', fd, fd], windowsHide: true });
      child.unref();
      process.stdout.write(`driver started (pid ${child.pid}) for ${args.count || 1} conversation(s) in project ${args.drive}; log: ${log}\n`);
      return;
    }
    if (args.score) {
      const s = ag.score(agOpts);
      const equivalents = args.equivalents ? JSON.parse(fs.readFileSync(path.resolve(args.equivalents), 'utf8')) : null;
      const summary = summarize(s.results, equivalents);
      const readIds = s.results.filter((r) => r.readHarness).map((r) => r.id);
      const unknown = s.results.filter((r) => r.unknown).map((r) => r.id);
      const meta = `Host: antigravity · scored from conversation transcripts · prompts done: ${s.results.length}, still queued: ${s.pending} · harness note seen in ${s.results.filter((r) => r.injected).length} conversations · read the eval harness before deciding: ${readIds.join(', ') || 'none'}${unknown.length ? ` · prompts found in no prompt file: ${unknown.join(', ')}` : ''} · models: ${[...new Set(s.results.map((r) => r.modelName))].join(', ') || 'unknown'}`;
      // The queue carries no tag since 2026-09-19 evening; a saved queue of an earlier run still names its own.
      const tagText = args.tag || s.tag;
      const tag = tagText ? '-' + String(tagText).replace(/[^a-z0-9-]/gi, '') : '';
      const out = path.join(outDir, `${date}-antigravity${tag}.md`);
      fs.writeFileSync(out, table(s.results, summary, 'antigravity', meta, equivalents));
      for (const r of s.results) process.stdout.write(`${String(r.id).padEnd(12)} expect=${String(r.expect).padEnd(16)} got=${String(r.got).padEnd(14)} ${passes(r, equivalents) ? 'ok' : 'MISS'}${r.injected ? '' : '  (no harness note: read this transcript)'}${r.readHarness ? '  (read the eval harness before deciding: not evidence, rerun)' : ''}${r.unknown ? '  (prompt found in no prompt file)' : ''}\n`);
      process.stdout.write(`\nOverall ${summary.pass}/${summary.total}, false activations ${summary.falseActivations}; ${readIds.length} read the eval harness before deciding${readIds.length ? ` (${readIds.join(', ')}): rerun them` : ''}; ${s.pending} still queued. Written: ${out}\n`);
      return;
    }
    const text = checklist(prompts);
    const out = path.join(outDir, `${date}-antigravity-checklist.md`);
    fs.writeFileSync(out, text);
    process.stdout.write(text + `\nwritten: ${out}\n`);
    return;
  }

  // Prompts talk about a settings page, invoices, a login form; the fixture app gives them something to point at.
  let cwd;
  let resetFixture = null;
  if (args.cwd) cwd = path.resolve(args.cwd);
  else {
    const staged = stageFixture(ROOT, args['stage-dir'] ? path.resolve(args['stage-dir']) : null);
    cwd = staged.cwd;
    resetFixture = staged.reset;
    process.stdout.write('fixture staged at ' + cwd + (staged.vcs ? ' (git initialised)' : ' (git unavailable, no history)') + (staged.reused ? ' (existing copy refreshed in place: it is held open elsewhere)' : '') + '\n');
  }
  // A measurement taken under foreign memory files is not a measurement; refuse rather than warn.
  const above = ancestorMemoryFiles(path.dirname(cwd));
  if (above.length) {
    process.stdout.write('memory files above the working directory would load into every session: ' + above.join(', ') + '\n');
    if (!args['allow-ancestor-memory']) { process.stdout.write('refusing to run; move the fixture (--stage-dir) or pass --allow-ancestor-memory\n'); process.exitCode = 2; return; }
  }
  if (args['stage-only']) return;
  const opts = { model: args.model || 'sonnet', configDir: args['config-dir'] ? path.resolve(args['config-dir']) : null, cwd, turns: args.turns ? Number(args.turns) : 6, timeoutMs: args.timeout ? Number(args.timeout) * 1000 : 180000, pluginDir: args['plugin-dir'] === 'none' ? null : path.resolve(String(args['plugin-dir'] || ROOT)) };
  const equivalents = args.equivalents ? JSON.parse(fs.readFileSync(path.resolve(args.equivalents), 'utf8')) : null;
  const limits = { fiveHour: args['max-utilization'] ? Number(args['max-utilization']) : 0.9, sevenDay: args['max-seven-day'] ? Number(args['max-seven-day']) : 0.95 };
  const tag = args.tag ? '-' + String(args.tag).replace(/[^a-z0-9-]/gi, '') : '';
  const results = [];
  const inits = [];
  let quota = null;
  let stopped = null;
  for (const p of prompts) {
    if (resetFixture && !resetFixture()) process.stdout.write('warning: fixture reset failed before ' + p.id + '\n');
    const r = runClaudePrompt(p.prompt, opts);
    const row = { ...p, got: r.got, cut: r.timedOut };
    results.push(row);
    inits.push(r.init);
    quota = r.quota || quota;
    process.stdout.write(`${p.id.padEnd(12)} expect=${p.expect.padEnd(10)} got=${r.got.padEnd(10)} ${passes(row, equivalents) ? 'ok' : 'MISS'}${r.timedOut ? `  (cut at the ${opts.timeoutMs / 1000}s ceiling: no final answer; --timeout raises it)` : ''}\n`);
    if (args.raw) fs.writeFileSync(path.join(outDir, `${date}-${p.id}${tag}.raw.jsonl`), r.raw);
    const auth = authStop(r.raw);
    if (auth) {
      stopped = { window: 'login' };
      process.stdout.write(`stopping: the session did not authenticate — "${auth.message}". Log in to the profile this run uses (${opts.configDir || 'the daily one'}): set CLAUDE_CONFIG_DIR to it, run claude, then /login; after that run this again.\n`);
      break;
    }
    const stop = quotaStop(quota, limits);
    if (stop) {
      stopped = stop;
      const rest = prompts.slice(prompts.indexOf(p) + 1).map((x) => x.id);
      process.stdout.write(`stopping: ${stop.window} window at ${Math.round(stop.used * 100)}% (limit ${Math.round(stop.limit * 100)}%), resets ${stop.resetsAt ? new Date(stop.resetsAt * 1000).toLocaleString() : 'unknown'}\n`);
      if (rest.length) process.stdout.write(`rerun the remaining ${rest.length} with --id ${rest.join(',')}\n`);
      break;
    }
  }
  if (resetFixture) resetFixture();
  const summary = summarize(results, equivalents);
  const quotaNote = quota ? ` · quota after run: five-hour ${Math.round((quota.fiveHour || 0) * 100)}%, seven-day ${Math.round((quota.sevenDay || 0) * 100)}%` : '';
  const meta = `Model: ${opts.model} · profile: ${opts.configDir || 'daily'} · plugin: ${opts.pluginDir || 'none'} · cwd: ${opts.cwd} · prompts: ${results.length} of ${prompts.length}${equivalents ? ' · equivalents: ' + path.basename(args.equivalents) : ''}${quotaNote}${cutNote(results, opts.timeoutMs / 1000)}${stopped ? ` · **stopped early on the ${stopped.window} ceiling**, ${prompts.length - results.length} prompt(s) not run` : ''}`;
  const out = path.join(outDir, `${date}-claude${args.intent ? '-' + args.intent : ''}${tag}.md`);
  const listing = listingNote(inits);
  fs.writeFileSync(out, table(results, summary, 'claude', meta + '\n\n' + listing, equivalents));
  process.stdout.write(`\nOverall ${summary.pass}/${summary.total}, false activations ${summary.falseActivations}, no-action ${summary.noAction}.${quotaNote}\n${listing}\nWritten: ${out}\n`);
}

module.exports = { run, preflight, parseArgs, parseStream, parseQuota, parseInit, listingNote, quotaStop, authStop, cutNote, classify, loadPrompts, selectPrompts, summarize, table, checklist, passes, sample, stageFixture, ancestorMemoryFiles, chooseStageBase };
