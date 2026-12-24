#!/usr/bin/env node
'use strict';
// The kit against the stack of packs: fixed context (M1) and activation on plain requests (M2) of
// docs/specs/2026-10-08-kit-vs-stack-proposal.md. Collects through the benchmark's own session runner, scores from the
// kept streams alone, and refuses to start until the proposal is approved and, for M2, the mapping table registered.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { parseArgs, classify, selectPrompts, stageFixture } = require('../evals.cjs');
const { events, usageFrom, median, fisherExact } = require('./bench-score.cjs');
const { branchSetup, runSession, stackStop } = require('../bench.cjs');
const { packsRoot, stackDirs, stackRevision, inventory, startProblems, CAPS, hostStop } = require('./stack.cjs');

const ROOT = path.resolve(__dirname, '..', '..');
const CLASSES = path.join(__dirname, 'stack-classes.json');
const LOCK = path.join(os.homedir(), '.bearingkit', 'state', 'exclusive.lock');
const MODEL = 'claude-sonnet-5-5';
const RUNS = 3;
const PROMPTS = 96;
// Sessions one command starts under the machine lock, so that a waiting suite gets its turn.
const BATCH = 9;
const STEP = { context: 'M1', activation: 'M2' };

const USAGE = [
  'usage: node scripts/lib/stack-measure.cjs table                      print the mapping table',
  '       node scripts/lib/stack-measure.cjs context    --config-dir <isolated profile> --five-hour-used <percent | not-shown --read-at <ISO time>> [--out <new folder>] [--dry-run]',
  `       node scripts/lib/stack-measure.cjs activation --config-dir <isolated profile> --five-hour-used <percent | not-shown --read-at <ISO time>> --out <folder> [--batch <at most ${BATCH}>] [--dry-run]`,
  '         one batch of sessions; the same command goes on where the last one stopped',
  '       node scripts/lib/stack-measure.cjs rescore <results folder>    score the kept files again, no session',
].join('\n') + '\n';
const OPTIONS = new Set(['config-dir', 'five-hour-used', 'read-at', 'model', 'out', 'batch', 'dry-run']);

// ---- the mapping table ---------------------------------------------------------------------------------------------

function classTable(data) {
  const byId = new Map();
  const byShort = new Map();
  const kit = inventory(ROOT).skills.map((s) => ({ id: s.id, classes: [s.hidden ? 'meta' : s.name] }));
  for (const e of [...kit, ...data.packs]) {
    byId.set(e.id, e.classes);
    const short = e.id.split(':').pop();
    byShort.set(short, byShort.has(short) ? null : e.classes);
  }
  for (const e of data.host) byId.set(e.id, e.classes);
  return { byId, byShort };
}
const classesOf = (name, table) => table.byId.get(name) || (name.includes(':') ? null : table.byShort.get(name)) || null;
const tableHash = (data) => crypto.createHash('sha256').update(JSON.stringify([data.packs, data.host])).digest('hex').slice(0, 12);

function renderTable(data) {
  const row = (e) => `| \`${e.id}\` | ${e.classes[0]} | ${e.classes.slice(1).join(', ') || '-'} | ${e.why} |`;
  const head = '| Entry | Primary class | Also on-intent | Why |\n|---|---|---|---|\n';
  const part = (title, xs) => `${title} (${xs.length})\n\n${head}${xs.map(row).join('\n')}\n`;
  return [
    part('**One class**', data.packs.filter((e) => !e.ambiguous)),
    part('**Ambiguous: more than one class**', data.packs.filter((e) => e.ambiguous)),
    part('**The host\'s own skills, on both branches alike**', data.host),
  ].join('\n');
}

// ---- M2 · scoring --------------------------------------------------------------------------------------------------

// The main loop's Skill calls (slash commands go through the same tool). What is measured is the skill the model chose,
// so a call the host's permission prompt turned down counts: `-p` has nobody to say yes, and only entries that declare
// `allowed-tools` meet that prompt, which some packs do and no kit skill does. Any other error means that no such skill
// can be opened (marked user-only, or an unknown name).
function openings(raw) {
  const ev = events(raw);
  const failed = new Set();
  for (const e of ev) if (e.type === 'user' && e.message && Array.isArray(e.message.content)) for (const c of e.message.content) if (c && c.type === 'tool_result' && c.is_error) failed.add(c.tool_use_id);
  const asked = new Set(ev.filter((e) => e.type === 'system' && e.subtype === 'permission_denied' && e.tool_name === 'Skill').map((e) => e.tool_use_id));
  const opened = new Set();
  const refused = new Set();
  const denied = new Set();
  for (const e of ev) {
    if (e.type !== 'assistant' || e.parent_tool_use_id || !e.message || !Array.isArray(e.message.content)) continue;
    for (const c of e.message.content) {
      if (!c || c.type !== 'tool_use' || c.name !== 'Skill') continue;
      const inp = c.input || {};
      const name = String(inp.skill || inp.name || inp.command || '').replace(/^\//, '');
      if (asked.has(c.id)) denied.add(name);
      (failed.has(c.id) && !asked.has(c.id) ? refused : opened).add(name);
    }
  }
  return { opened: [...opened], refused: [...refused].filter((n) => !opened.has(n)), denied: [...denied] };
}

// Why a session cannot be scored, or null. The turn cap and the time limit are no loss: they are the same on both
// sides, and what was opened before them is on record. Throwing the slow sessions away and running them again would
// keep only the short ones of the slower side.
function lostReason(raw, cut) {
  const ev = events(raw);
  const results = ev.filter((e) => e.type === 'result');
  if (cut && !results.length) return ev.some((e) => e.type === 'assistant') ? null : 'cut at the time limit before the model said anything';
  const last = results[results.length - 1];
  if (!last) return 'no result in the stream';
  if (last.subtype === 'error_max_turns') return null;
  if (last.is_error) return `the host reports ${last.subtype || 'an error'}`;
  return classify(raw) === 'no-action' ? 'empty answer and nothing done' : null;
}

// (a) a skill opened on a prompt whose expectation is `none`; (b) more than one skill opened; (c) a skill opened whose
// class does not match the prompt, which on a `none` prompt is any skill. The other fields read the same session another
// way: `strict` is (c) with the primary class only; `real` is (a), (b), (c) without routers; `first` is (c) for the first
// skill opened alone, so that a chain of skills is not held against either side.
function scoreSession(prompt, raw, table) {
  const { opened, refused, denied } = openings(raw);
  const wanted = prompt.expect.split('|').map((s) => s.trim()).filter((e) => e !== 'none');
  const known = opened.map((n) => ({ n, classes: classesOf(n, table) }));
  const judged = known.filter((k) => k.classes && k.classes[0] !== 'meta');
  const onlyNone = wanted.length === 0;
  const real = known.filter((k) => !(k.classes && k.classes[0] === 'meta'));
  const off = (k) => Boolean(k.classes) && !k.classes.some((c) => wanted.includes(c));
  const u = usageFrom(raw);
  return {
    id: prompt.id, expect: prompt.expect, opened, refused, denied, unmapped: known.filter((k) => !k.classes).map((k) => k.n),
    a: onlyNone && opened.length > 0,
    b: opened.length > 1,
    c: onlyNone ? opened.length > 0 : judged.some(off),
    strict: onlyNone ? opened.length > 0 : judged.some((k) => !wanted.includes(k.classes[0])),
    real: { a: onlyNone && real.length > 0, b: real.length > 1, c: onlyNone ? real.length > 0 : judged.some(off) },
    first: real.length > 0 && (onlyNone || off(real[0])),
    cost: u.cost, tools: u.tools, turns: u.turns, version: u.version,
  };
}
const pick = ({ a, b, c, strict }) => ({ a, b, c, strict });

const scored = (rows) => rows.filter((r) => !r.lost);
const hits = (rows, test) => ({ x: scored(rows).filter(test).length, n: scored(rows).length });
function compare(k, st, measure) {
  const test = typeof measure === 'function' ? measure : (r) => r[measure];
  const a = hits(k, test);
  const b = hits(st, test);
  const p = a.n && b.n ? fisherExact(a.x, a.n - a.x, b.x, b.n - b.x) : null;
  const verdict = p === null ? 'not measured' : p < 0.05 ? (a.x / a.n < b.x / b.n ? 'fewer on K' : 'fewer on St') : 'no clear difference';
  return { k: a, st: b, p, verdict };
}

function activationReport(rows, meta) {
  const k = rows.filter((r) => r.branch === 'K');
  const st = rows.filter((r) => r.branch === 'St');
  // 96 prompts a side were registered; a prompt without an answer on one side alone would tilt the count.
  const complete = scored(k).length === PROMPTS && scored(st).length === PROMPTS;
  const line = (label, m, filter = () => true) => {
    const c = compare(k.filter(filter), st.filter(filter), m);
    return `| ${label} | ${c.k.x}/${c.k.n} | ${c.st.x}/${c.st.n} | ${c.p === null ? '-' : c.p.toFixed(4)} | ${complete ? c.verdict : '-'} |`;
  };
  const table = (...xs) => ['| Measure | K | St | Fisher p, two-sided | Reading |', '|---|---|---|---|---|', ...xs].join('\n');
  const asked = (r) => r.expect !== 'none';
  const lost = rows.filter((r) => r.lost);
  const count = (xs, f) => xs.reduce((n, r) => n + f(r), 0);
  const cost = (xs) => { const v = xs.map((r) => r.cost).filter((c) => typeof c === 'number'); return v.length ? `$${v.reduce((a, b) => a + b, 0).toFixed(2)} in all, median $${median(v).toFixed(3)}` : 'not reported'; };
  const show = (s) => (!s ? '-' : s.lost ? 'lost' : `${s.opened.join(', ') || 'none'}${s.c ? ' (off)' : ''}`);
  return [
    '# Activation on plain requests · the kit (K) against the stack (St)', '',
    `Model ${meta.model} · host ${[...new Set(rows.map((r) => r.version).filter(Boolean))].join(', ') || '?'} · kit ${meta.kit ? JSON.stringify(meta.kit) : '?'} · mapping table ${meta.table || '?'}${meta.scoredWith && meta.scoredWith !== meta.table ? `, **scored again with ${meta.scoredWith}, which is not the table the run was registered with**` : ''}`,
    ...(meta.stopped ? ['', `**STOPPED: ${meta.stopped}**`] : []),
    ...(complete ? [] : ['', `**INCOMPLETE: ${scored(k).length} K and ${scored(st).length} St sessions scored of ${PROMPTS} each, so no reading is given.**`]),
    '', '## As registered', '',
    table(line('(a) a skill opened where none was expected', 'a'), line('(b) more than one skill opened', 'b'), line('(c) a skill opened off intent', 'c')),
    '', '"No clear difference" is not evidence that the two are the same.',
    '', '## The same data, read other ways', '',
    'None of these replaces a line above; they show whether its reading depends on a choice made here.', '',
    table(
      line('(a) on the prompts that expect no skill only', 'a', (r) => !asked(r)),
      line('(a) without `ship-neg-01`, whose text names a kit skill', (r) => r.a && r.id !== 'ship-neg-01'),
      line('(c) on the prompts that expect a skill only', 'c', asked),
      line('(c) with the primary class only', 'strict'),
      line('(c) of the first skill opened only', 'first'),
      line('(a) without routers', (r) => r.real.a),
      line('(b) without routers', (r) => r.real.b),
      line('(c) without routers', (r) => r.real.c),
      line('(c) with every unmapped skill counted as off intent', (r) => r.c || r.unmapped.length > 0),
      line('no skill opened where one was expected', (r) => r.opened.length === 0 && !r.expect.split('|').includes('none')),
    ),
    '', '## Sessions', '',
    `- Lost, not scored: ${lost.map((r) => `${r.id} ${r.branch} (${r.lost})`).join('; ') || 'none'}`,
    `- Skills without a class in the table: ${[...new Set(rows.flatMap((r) => r.unmapped))].join(', ') || 'none'}`,
    `- Cut at the time limit and scored by what they had opened: K ${count(scored(k), (r) => (r.cut ? 1 : 0))}, St ${count(scored(st), (r) => (r.cut ? 1 : 0))}`,
    `- Counted openings that the host's permission prompt then turned down: K ${count(scored(k), (r) => r.denied.length)}, St ${count(scored(st), (r) => r.denied.length)}`,
    `- Calls of a skill that cannot be opened, not counted: K ${count(scored(k), (r) => r.refused.length)}, St ${count(scored(st), (r) => r.refused.length)}`,
    `- Tools in the init event: K ${[...new Set(k.map((r) => r.tools ?? '?'))].join('/')}, St ${[...new Set(st.map((r) => r.tools ?? '?'))].join('/')}`,
    `- Cost as the host reports it: K ${cost(k)}; St ${cost(st)}`,
    '', '| Prompt | Expected | K opened | St opened |', '|---|---|---|---|',
    ...[...new Map(rows.map((r) => [r.id, r.expect]))].map(([id, expect]) => `| ${id} | ${expect.replace(/\|/g, ' or ')} | ${show(k.find((r) => r.id === id))} | ${show(st.find((r) => r.id === id))} |`),
    '',
  ].join('\n');
}

// ---- M1 · fixed context --------------------------------------------------------------------------------------------

const tokens = (s) => { const m = String(s).trim().match(/^[~<\s]*([\d.,]+)\s*([km]?)$/i); return m ? Math.round(Number(m[1].replace(/,/g, '')) * ({ k: 1e3, m: 1e6 }[m[2].toLowerCase()] || 1)) : null; };

// The host prints /context as text; a stream carries the same text in its result.
function parseContext(raw) {
  let text = String(raw || '');
  if (/^\s*\{/.test(text)) text = events(text).map((e) => (e.type === 'result' && typeof e.result === 'string' ? e.result : '')).join('\n');
  text = text.replace(/\r\n/g, '\n');
  const total = text.match(/\*\*Tokens:\*\*\s*([\d.,]+[km]?)\s*\/\s*([\d.,]+[km]?)/i);
  if (!text.includes('## Context Usage') || !total) return null;
  const rows = (title) => {
    const at = text.indexOf(`### ${title}\n`);
    if (at < 0) return [];
    const body = text.slice(at).split('\n').slice(1);
    const next = body.findIndex((l) => /^#{1,3} /.test(l));
    return body.slice(0, next < 0 ? undefined : next).filter((l) => /^\|/.test(l)).slice(2).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
  };
  const entries = (title) => rows(title).map(([name, source, n]) => ({ name, source, tokens: tokens(n) }));
  const categories = Object.fromEntries(rows('Estimated usage by category').map(([name, n]) => [name, tokens(n)]));
  // Without the skills line there is nothing to compare, and a number the parser cannot read must not become a zero.
  if (!('Skills' in categories) || Object.values(categories).includes(null)) return null;
  const model = text.match(/\*\*Model:\*\*\s*(\S+)/);
  return { model: model ? model[1] : null, total: tokens(total[1]), window: tokens(total[2]), categories, agents: entries('Custom Agents'), skills: entries('Skills') };
}

const pluginRows = (reading) => [...reading.skills, ...reading.agents].filter((e) => /^plugin/i.test(e.source) || e.name.includes(':')).map((e) => ({ ...e, plugin: e.name.split(':')[0] }));

// Did the reading see the branch's packs, all of them and no other? A pack whose entries are all user-only has no row.
function contextProblems(reading, inventories) {
  if (!reading) return ['no /context reading in the output'];
  const seen = new Set(pluginRows(reading).map((e) => e.plugin));
  const wanted = inventories.map((i) => i.plugin);
  return [
    ...inventories.filter((i) => !seen.has(i.plugin) && (i.agents.length || [...i.skills, ...i.commands].some((s) => s.modelMayOpen))).map((i) => `${i.plugin} has no row in the reading, so it did not load`),
    ...[...seen].filter((p) => !wanted.includes(p)).map((p) => `${p} is in the reading and not part of this branch`),
  ];
}

// What a branch adds is its difference from the floor, category by category, every category counted so that nothing
// the host files under a new name is lost. The host's own total is rounded more coarsely and is kept as a cross-check.
function contextSummary(rows) {
  const out = {};
  for (const b of ['K', 'St', 'F']) {
    const rs = rows.filter((r) => r.branch === b).map((r) => r.reading);
    const names = [...new Set(rs.flatMap((r) => Object.keys(r.categories)))].filter((n) => !/^(Free space|Autocompact buffer)$/.test(n));
    const spread = (xs) => ({ median: median(xs), min: Math.min(...xs), max: Math.max(...xs) });
    const plugins = {};
    if (rs.length) for (const e of pluginRows(rs[0])) { const p = plugins[e.plugin] = plugins[e.plugin] || { tokens: 0, rows: 0 }; p.tokens += e.tokens || 0; p.rows++; }
    out[b] = { readings: rs.length, total: rs.length ? spread(rs.map((r) => r.total)) : null, categories: Object.fromEntries(names.map((n) => [n, spread(rs.map((r) => r.categories[n] || 0))])), plugins };
  }
  for (const b of ['K', 'St']) {
    const names = new Set([...Object.keys(out[b].categories), ...Object.keys(out.F.categories)]);
    const at = (x, n) => (x.categories[n] ? x.categories[n].median : 0);
    out[b].over = Object.fromEntries([...names].map((n) => [n, at(out[b], n) - at(out.F, n)]));
    // The host lists deferred tools in the table but outside its total; they are not in the context, so not in the sum.
    out[b].added = Object.entries(out[b].over).filter(([n]) => !/deferred/i.test(n)).reduce((s, [, v]) => s + v, 0);
    out[b].addedByTotal = out[b].total && out.F.total ? out[b].total.median - out.F.total.median : null;
  }
  return out;
}

function contextReport(rows, meta) {
  const s = contextSummary(rows);
  const k = (n) => (n === null || n === undefined ? '-' : Math.abs(n) >= 1000 ? `${+(n / 1000).toFixed(1)}k` : String(n));
  const complete = ['K', 'St', 'F'].every((b) => s[b].readings === RUNS) && !meta.stopped;
  const names = [...new Set(['K', 'St', 'F'].flatMap((b) => Object.keys(s[b].categories)))];
  const cell = (b, n) => { const c = s[b].categories[n]; return c ? `${k(c.median)}${c.min !== c.max ? ` (${k(c.min)}-${k(c.max)})` : ''}` : '-'; };
  const reach = meta.reach || {};
  const plugins = (b) => Object.entries(s[b].plugins).sort((x, y) => y[1].tokens - x[1].tokens).map(([p, v]) => `${p} ${k(v.tokens)} (${v.rows} rows${reach[p] ? ` of ${reach[p]}` : ''})`).join(', ') || 'none';
  // The packs reach the session through a hook as well as the listing; a stack whose messages are no longer than the
  // floor's is one whose hook did not run (superpowers' hook ends silently when it finds no bash).
  const silent = ['K', 'St'].filter((b) => s[b].readings && !(s[b].over.Messages > 0));
  return [
    '# Fixed context at session start · the kit (K), the stack (St), the floor (F)', '',
    `Model ${[...new Set(rows.map((r) => r.reading.model))].join(', ')} · host ${meta.host || '?'} · kit ${meta.kit ? JSON.stringify(meta.kit) : '?'} · readings K ${s.K.readings}, St ${s.St.readings}, F ${s.F.readings}`, '',
    complete ? `**At session start the kit adds ${k(s.K.added)} tokens; the stack adds ${k(s.St.added)}.** By the difference of the host's own totals: ${k(s.K.addedByTotal)} and ${k(s.St.addedByTotal)}.` : `**INCOMPLETE: ${RUNS} readings per branch were registered, so no figure is given.**`, '',
    ...(meta.stopped ? [`**STOPPED: ${meta.stopped}**`, ''] : []),
    ...(silent.length ? [`**CHECK: ${silent.join(' and ')} shows no message text above the floor, so its session-start hook probably did not run and its figure is too low.**`, ''] : []),
    'The host prints estimates, most of them rounded to 100 tokens; a difference below that is not a finding.', '',
    '| Category | K | St | F | K over F | St over F |', '|---|---|---|---|---|---|',
    ...names.map((n) => `| ${n} | ${cell('K', n)} | ${cell('St', n)} | ${cell('F', n)} | ${k(s.K.over[n])} | ${k(s.St.over[n])} |`), '',
    `Skill and agent rows by plugin, first reading, against the skills, commands and agents its files offer the model: K: ${plugins('K')}. St: ${plugins('St')}.`, '',
  ].join('\n');
}

// ---- collecting ----------------------------------------------------------------------------------------------------

// Everything that must stop a measurement before a session starts, or null.
// The five-hour window as a person read it in the host. A host that does not list it is recorded as such, with the time
// of the reading, never as a number.
const NOT_SHOWN = 'not-shown';
const READING_AGE = 60;
function fiveHourReading(args, now = Date.now()) {
  const given = typeof args['five-hour-used'] === 'string' ? args['five-hour-used'].trim() : '';
  if (given === NOT_SHOWN) {
    const at = typeof args['read-at'] === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(args['read-at']) ? Date.parse(args['read-at']) : NaN;
    if (Number.isNaN(at)) return { problem: `--five-hour-used ${NOT_SHOWN} needs --read-at: the time the host was asked, as 2026-12-24T06:35Z` };
    if (at > now + 60e3 || now - at > READING_AGE * 60e3) return { problem: `refusing: the reading of ${args['read-at']} is not from the last ${READING_AGE} minutes; read the host again` };
    return { fiveHour: 'not shown by the host', readAt: new Date(at).toISOString() };
  }
  const used = given ? Number(given) : NaN;
  if (!(used >= 0)) return { problem: `no --five-hour-used: read the five-hour window's use in the host and pass it in percent, or ${NOT_SHOWN} when the host does not list it\n${USAGE}` };
  if (used >= CAPS.fiveHour * 100) return { problem: `refusing: the five-hour window is at ${used}%, and no measurement starts at or above ${CAPS.fiveHour * 100}%` };
  return { fiveHour: used };
}

function preStop(kind, args, { root = ROOT, status, held = (step) => stackStop(['St'], { root, step, dryRun: Boolean(args['dry-run']) }), dirty = () => kitState().dirty, env = process.env, daily = path.join(os.homedir(), '.claude') } = {}) {
  const unknown = Object.keys(args).filter((k) => k !== '_' && !OPTIONS.has(k));
  if (unknown.length) return `unknown option ${unknown.map((u) => `--${u}`).join(', ')}\n${USAGE}`;
  const batch = args.batch === undefined ? BATCH : Number(args.batch);
  if (!(Number.isInteger(batch) && batch >= 2 && batch <= BATCH)) return `--batch takes 2 to ${BATCH} sessions`;
  const h = held(STEP[kind]);
  if (h) return h;
  if (args['dry-run']) return null;
  // The stack is held to its pins; the kit is held to a commit in the same way.
  const edits = dirty();
  if (edits) return `refusing: the kit is not as committed: ${edits}`;
  if (env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN) return 'refusing: an API key is set in the environment; these sessions run on the profile\'s own subscription';
  if (kind === 'activation' && status !== 'REGISTERED') return `refusing: the mapping table (scripts/lib/stack-classes.json) is ${status}; the owner approves it before any session, and its status then becomes REGISTERED`;
  if (kind === 'activation' && typeof args.out !== 'string') return `no --out: name the folder that every batch of this run shares\n${USAGE}`;
  if (typeof args['config-dir'] !== 'string') return `no --config-dir: name the isolated profile\n${USAGE}`;
  const dir = path.resolve(args['config-dir']);
  if (path.relative(path.resolve(daily), dir) === '') return 'refusing: that is the daily profile, whose plugins and memory would decide the branches';
  if (!fs.existsSync(dir)) return `the profile ${dir} is not there`;
  // The streams of the current host carry only the weekly window, so the five-hour one is read by a person.
  return fiveHourReading(args).problem || null;
}

// One heavy job at a time on the machine (docs/specs/2026-10-06-autopilot-design.md). An old lock is left to a person.
// `finally` does not run when the process is ended from outside, so the usual signals give the lock back as well.
async function withLock(what, job, file = LOCK) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try { fs.writeFileSync(file, JSON.stringify({ at: new Date().toISOString(), folder: ROOT.replace(/\\/g, '/'), job: what, pid: process.pid }), { flag: 'wx' }); } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    throw new Error(`the machine lock is held: ${fs.readFileSync(file, 'utf8')} (${file})`);
  }
  const free = () => fs.rmSync(file, { force: true });
  const quit = () => { free(); process.exit(130); };
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'];
  for (const s of signals) process.once(s, quit);
  try { return await job(); } finally { for (const s of signals) process.removeListener(s, quit); free(); }
}

// What a session on K loads or runs, and what every session is given to do, as git trees: the same trees are the same
// measurement, whatever else was committed since.
const KIT = ['.claude-plugin', 'skills', 'agents', 'hooks', 'scripts', 'evals/activation/phase-1.jsonl', 'evals/fixtures/sample-app'];
function kitState(root = ROOT) {
  const git = (...a) => { const r = spawnSync('git', a, { cwd: root, encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : null; };
  const dirty = git('status', '--porcelain', '--', ...KIT);
  return { commit: git('rev-parse', 'HEAD'), trees: KIT.map((d) => String(git('rev-parse', `HEAD:${d}`)).slice(0, 12)).join(' '), dirty: dirty === null ? 'git cannot tell' : dirty.split('\n').slice(0, 5).join(', ') };
}

// A folder holds one measurement: resumed with another kit, table, model or limit, it would mix two.
function openFolder(opts) {
  const file = path.join(opts.out, 'meta.json');
  const { commit, ...stamp } = opts.stamp;
  const now = { ...stamp, profile: opts.configDir, model: opts.model, turns: opts.turns, seconds: opts.seconds };
  if (!fs.existsSync(file)) { fs.mkdirSync(opts.out, { recursive: true }); fs.writeFileSync(file, `${JSON.stringify({ ...now, commit }, null, 1)}\n`); }
  const old = JSON.parse(fs.readFileSync(file, 'utf8'));
  const changed = Object.keys(now).filter((k) => JSON.stringify(now[k]) !== JSON.stringify(old[k]));
  if (changed.length) throw new Error(`${opts.out} was started with another ${changed.join(', ')}; it cannot be resumed with this one`);
  // One line for each batch, so the record shows what was known of the five-hour window when it started.
  if (opts.reading) fs.appendFileSync(path.join(opts.out, 'readings.jsonl'), `${JSON.stringify({ startedAt: new Date().toISOString(), ...opts.reading })}\n`);
}

const streamFile = (dir, id, branch) => path.join(dir, `${id}-${branch}.raw.jsonl`);
const cutFile = (dir, id, branch) => path.join(dir, `${id}-${branch}.cut`);
function readRow(dir, prompt, branch, table) {
  const file = streamFile(dir, prompt.id, branch);
  if (!fs.existsSync(file)) return null;
  const raw = fs.readFileSync(file, 'utf8');
  const cut = fs.existsSync(cutFile(dir, prompt.id, branch));
  return { ...scoreSession(prompt, raw, table), branch, cut, lost: lostReason(raw, cut) };
}
const rescoreActivation = (dir, prompts, table) => prompts.flatMap((p) => ['K', 'St'].map((b) => readRow(dir, p, b, table)).filter(Boolean));

// Moves a stream aside under a numbered name: what was thrown away stays visible.
function setAside(dir, id, branch, why) {
  let n = 1;
  while (fs.existsSync(path.join(dir, `${id}-${branch}.${why}${n}.jsonl`))) n++;
  fs.renameSync(streamFile(dir, id, branch), path.join(dir, `${id}-${branch}.${why}${n}.jsonl`));
  fs.rmSync(cutFile(dir, id, branch), { force: true });
}

// A prompt lost three times on one side would be lost for ever and hold back every reading, so it stops the run by name.
const LOSSES = 3;
async function collectActivation(prompts, opts) {
  const table = classTable(opts.classes || JSON.parse(fs.readFileSync(CLASSES, 'utf8')));
  openFolder(opts);
  const run = opts.runSession || runSession;
  const rows = () => rescoreActivation(opts.out, prompts, table);
  const open = (p) => ['K', 'St'].filter((b) => { const r = readRow(opts.out, p, b, table); return !r || r.lost; });
  const kept = rows().find((r) => !r.lost && r.version);
  let version = kept ? kept.version : null;
  let stopped = null;
  // Asked before a session is spent: the host updates itself, and M2 is one measurement on one version.
  const host = version && opts.hostVersion && prompts.some((p) => open(p).length) ? opts.hostVersion() : version;
  if (host !== version) stopped = `the host is ${host} and this run was made on ${version}; go back to that version, or start again in a new folder`;
  let ran = 0;
  let lost = 0;
  outer: for (const p of stopped ? [] : prompts) {
    const todo = open(p);
    if (ran + todo.length > (opts.batch || Infinity)) break;
    for (const branch of todo) {
      const base = `${p.id}-${branch}`;
      if (fs.existsSync(streamFile(opts.out, p.id, branch))) setAside(opts.out, p.id, branch, 'lost');
      if (fs.existsSync(path.join(opts.out, `${base}.lost${LOSSES}.jsonl`))) { stopped = `session ${base} was lost ${LOSSES} times; decide what to do with this prompt before reading any result`; break outer; }
      opts.reset();
      ran++;
      const s = await run(p.prompt, opts.setups[branch], { model: opts.model, configDir: opts.configDir, seconds: opts.seconds, turns: opts.turns, cwd: opts.cwd });
      fs.writeFileSync(streamFile(opts.out, p.id, branch), s.raw);
      if (s.cut) fs.writeFileSync(cutFile(opts.out, p.id, branch), '');
      const row = readRow(opts.out, p, branch, table);
      opts.log(`${base}: ${row.lost ? `LOST, ${row.lost}` : row.opened.join(', ') || 'none'}`);
      if (s.orphan) { setAside(opts.out, p.id, branch, 'invalid'); stopped = `session ${base} outlived its kill (pid ${s.pid}); end that process before the next batch, which rebuilds the sample application it may still be writing`; break outer; }
      const wrong = row.lost ? [] : startProblems(s.raw, opts.inventories[branch], version);
      if (wrong.length) { setAside(opts.out, p.id, branch, 'invalid'); stopped = `session ${base} is not this measurement's: ${wrong.join('; ')}`; break outer; }
      if (!row.lost) version = row.version;
      stopped = hostStop(s.raw);
      // The plan or the login refused it, which says nothing about the prompt and is no loss of its own.
      if (stopped && row.lost) setAside(opts.out, p.id, branch, 'refused');
      if (stopped) break outer;
      lost = row.lost ? lost + 1 : 0;
      if (lost === 2) { stopped = `two sessions in a row were lost, the last one ${base}: ${row.lost}`; break outer; }
    }
  }
  noteStop(opts.out, stopped);
  return { rows: rows(), stopped, ran, left: prompts.reduce((n, p) => n + open(p).length, 0) };
}

// The reason of the last stop stays with the results, so that scoring them again cannot lose it.
const stopFile = (dir) => path.join(dir, 'stopped.txt');
function noteStop(dir, why) { if (why) fs.writeFileSync(stopFile(dir), why); else fs.rmSync(stopFile(dir), { force: true }); }
const readStop = (dir) => (fs.existsSync(stopFile(dir)) ? fs.readFileSync(stopFile(dir), 'utf8') : null);

const contextFile = (dir, branch, run) => path.join(dir, `${branch}${run}.context.txt`);
function rereadContext(dir) {
  const rows = [];
  for (let run = 1; run <= RUNS; run++) for (const branch of ['K', 'St', 'F']) {
    const f = contextFile(dir, branch, run);
    const reading = fs.existsSync(f) ? parseContext(fs.readFileSync(f, 'utf8')) : null;
    if (reading) rows.push({ branch, run, reading });
  }
  return rows;
}

// Nine readings take minutes, so a stopped run is started again in a new folder instead of being resumed.
async function collectContext(opts) {
  if (fs.existsSync(path.join(opts.out, 'meta.json'))) throw new Error(`${opts.out} already holds a run; name a new folder with --out`);
  openFolder(opts);
  const run = opts.runSession || runSession;
  let stopped = null;
  outer: for (let n = 1; n <= RUNS; n++) for (const branch of ['K', 'St', 'F']) {
    opts.reset();
    const s = await run('/context all', opts.setups[branch], { model: opts.model, configDir: opts.configDir, seconds: opts.seconds, turns: 1, cwd: opts.cwd, format: 'text' });
    const reading = parseContext(s.raw);
    const wrong = s.orphan ? ['the session outlived its kill'] : contextProblems(reading, opts.inventories[branch]);
    fs.writeFileSync(wrong.length ? path.join(opts.out, `${branch}${n}.invalid.txt`) : contextFile(opts.out, branch, n), s.raw);
    if (wrong.length) { stopped = `reading ${branch}${n}: ${wrong.join('; ')}`; break outer; }
    opts.log(`${branch}${n}: ${reading.total} tokens`);
  }
  // The text of /context does not carry the host's version, so it is asked before and after.
  const after = opts.hostVersion ? opts.hostVersion() : null;
  if (!stopped && after && after !== opts.stamp.host) stopped = `the host changed from ${opts.stamp.host} to ${after} during the readings; take them again in a new folder`;
  noteStop(opts.out, stopped);
  return { rows: rereadContext(opts.out), stopped };
}

// Asks the binary for its version, no session; `2.1.332 (Claude Code)` gives the number the init event carries.
const hostVersion = () => String(spawnSync('claude --version', { shell: true, encoding: 'utf8' }).stdout || '').trim().split(/\s/)[0] || 'unknown';

async function cli(argv) {
  const [kind, ...rest] = argv;
  const args = parseArgs(rest);
  const say = (t) => process.stdout.write(`${t}\n`);
  const data = JSON.parse(fs.readFileSync(CLASSES, 'utf8'));
  if (kind === 'table') return say(renderTable(data));
  const inventories = () => ({ K: [inventory(ROOT)], St: stackDirs().map((d) => inventory(d)), F: [] });
  // What each plugin offers the model, by its files: the reading shows how much of it the host lists.
  const reach = (inv) => Object.fromEntries([...inv.K, ...inv.St].map((i) => [i.plugin, [...i.skills, ...i.commands].filter((s) => s.modelMayOpen).length + i.agents.length]));
  const write = (dir) => {
    const meta = { ...JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8')), scoredWith: tableHash(data), stopped: readStop(dir) };
    if (meta.kit !== kitState().trees) say('note: the kit, the prompts or the sample application changed since this run');
    const text = meta.kind === 'context' ? contextReport(rereadContext(dir), { ...meta, reach: reach(inventories()) }) : activationReport(rescoreActivation(dir, selectPrompts({}), classTable(data)), meta);
    fs.writeFileSync(path.join(dir, 'results.md'), text);
    say(`results: ${path.join(dir, 'results.md')}`);
  };
  if (kind === 'rescore' && args._.length === 1) return write(path.resolve(args._[0]));
  if (!STEP[kind] || args._.length) { process.exitCode = 2; return say(USAGE); }
  const stop = preStop(kind, args, { status: data.status });
  if (stop) { process.exitCode = 2; return say(stop); }
  const prompts = selectPrompts({});
  const batch = Number(args.batch || BATCH);
  say(kind === 'context' ? `${RUNS * 3} readings: K, St, F, ${RUNS} times` : `${prompts.length * 2} sessions in all: each of ${prompts.length} prompts on K, then St; at most ${batch} in this batch`);
  if (args['dry-run']) return undefined;
  const model = typeof args.model === 'string' ? args.model : MODEL;
  const out = typeof args.out === 'string' ? path.resolve(args.out) : path.join(ROOT, 'evals', 'results', `${new Date().toISOString().slice(0, 10)}-stack-${kind}`);
  await withLock(`stack ${kind}`, async () => {
    const fixture = stageFixture(ROOT, null);
    if (fixture.ancestors.length) throw new Error(`memory files above the fixture: ${fixture.ancestors.join(', ')}`);
    const setups = Object.fromEntries(['K', 'St', 'F'].map((b) => [b, branchSetup({}, b)]));
    const { commit, trees } = kitState();
    const stamp = { kind, commit, kit: trees, table: tableHash(data), stack: stackRevision(), ...(kind === 'context' ? { host: hostVersion() } : {}) };
    const opts = { out, model, batch, configDir: path.resolve(args['config-dir']), seconds: 180, turns: 6, cwd: fixture.cwd, reset: fixture.reset, setups, inventories: inventories(), stamp, reading: fiveHourReading(args), log: say, hostVersion };
    const done = kind === 'context' ? await collectContext(opts) : await collectActivation(prompts, opts);
    write(out);
    if (kind === 'activation') say(done.left ? `${done.left} sessions left${done.stopped ? '' : '; give the same command again'}` : 'all sessions are in');
    if (done.stopped) { say(`STOPPED: ${done.stopped}`); process.exitCode = 1; }
  });
  return undefined;
}

module.exports = { STEP, KIT, packsRoot, kitState, readStop, classTable, classesOf, tableHash, renderTable, openings, lostReason, scoreSession, pick, compare, activationReport, parseContext, contextProblems, contextSummary, contextReport, fiveHourReading, preStop, withLock, collectActivation, rescoreActivation, collectContext, rereadContext };
if (require.main === module) cli(process.argv.slice(2)).catch((e) => { process.stderr.write(`${e.message}\n`); process.exitCode = 1; });
