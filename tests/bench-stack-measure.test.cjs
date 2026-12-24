'use strict';
// Fixed context (M1) and activation on plain requests (M2) of the kit against the stack: parsing, scoring, the
// mapping table and the collectors, with a fake session in place of the host. No test here starts a session.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { tmpdir } = require('./fixtures/tmpdir.cjs');
const { spawnSync } = require('node:child_process');
const { STACK, inventory, startProblems } = require('../scripts/lib/stack.cjs');
const { selectPrompts } = require('../scripts/evals.cjs');
const M = require('../scripts/lib/stack-measure.cjs');

const ROOT = path.resolve(__dirname, '..');
const TABLE = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'lib', 'stack-classes.json'), 'utf8'));
const table = M.classTable(TABLE);
const UPSTREAM = M.packsRoot();
const needsPacks = { skip: fs.existsSync(path.join(UPSTREAM, STACK[0].dir)) ? false : 'no _build/upstream here' };
const jsonl = (...xs) => xs.map((x) => JSON.stringify(x)).join('\n') + '\n';
const init = (over = {}) => ({ type: 'system', subtype: 'init', model: 'm-1', claude_code_version: '9.9.9', tools: ['a', 'b'], plugins: [], skills: ['code-review'], slash_commands: [], agents: [], ...over });
const open = (id, skill, parent = null) => ({ type: 'assistant', parent_tool_use_id: parent, message: { content: [{ type: 'tool_use', id, name: 'Skill', input: { skill } }] } });
const back = (id, error = false) => ({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: error, content: error ? 'cannot be used' : 'Launching' }] } });
const end = (over = {}) => ({ type: 'result', subtype: 'success', is_error: false, num_turns: 2, result: 'done', total_cost_usd: 0.1, duration_ms: 1000, modelUsage: { m: { inputTokens: 1, outputTokens: 1 } }, ...over });
const session = (...names) => jsonl(init(), ...names.flatMap((n, i) => [open(`t${i}`, n), back(`t${i}`)]), end());

// ---- the mapping table ---------------------------------------------------------------------------------------------

test('the mapping table names only the classes the kit has, each entry once, ambiguous exactly when it has several', () => {
  assert.match(TABLE.status, /^(DRAFT|REGISTERED)$/);
  const known = new Set([...inventory(ROOT).skills.filter((s) => !s.hidden).map((s) => s.name), 'other', 'meta']);
  for (const e of [...TABLE.packs, ...TABLE.host]) {
    assert.ok(e.classes.length && e.classes.every((c) => known.has(c)), `${e.id}: ${e.classes}`);
    assert.equal(new Set(e.classes).size, e.classes.length, e.id);
    assert.equal(e.ambiguous, e.classes.length > 1, e.id);
    assert.ok(e.why, e.id);
  }
  const ids = [...TABLE.packs, ...TABLE.host].map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('the table holds every skill and command of the real packs and nothing else, and each expected class has an entry the model may open', needsPacks, () => {
  const real = STACK.flatMap((s) => { const i = inventory(path.join(UPSTREAM, s.dir)); return [...i.skills, ...i.commands]; });
  assert.deepEqual(TABLE.packs.map((e) => e.id).sort(), real.map((x) => x.id).sort());
  // A class the stack could not reach would make whatever it opens on that prompt off-intent by construction.
  const openable = new Set(real.filter((x) => x.modelMayOpen).map((x) => x.id));
  const reach = new Set(TABLE.packs.filter((e) => openable.has(e.id)).flatMap((e) => e.classes));
  for (const p of selectPrompts({})) for (const c of p.expect.split('|')) if (c !== 'none') assert.ok(reach.has(c), `${p.id}: ${c}`);
});

test('the readiness file prints the table as the script reads it', () => {
  const doc = fs.readFileSync(path.join(ROOT, 'docs', 'specs', '2026-12-24-kit-vs-stack-readiness.md'), 'utf8').replace(/\r\n/g, '\n');
  const [from, to] = ['<!-- table:start -->', '<!-- table:end -->'].map((m) => doc.indexOf(m));
  assert.ok(from > 0 && to > from);
  assert.equal(doc.slice(from + '<!-- table:start -->'.length, to).trim(), M.renderTable(TABLE).trim());
});

test('the registered prompts are 96, 15 of them expecting no skill', () => {
  const all = selectPrompts({});
  assert.deepEqual([all.length, all.filter((p) => p.expect === 'none').length], [96, 15]);
});

// ---- M2 scoring ----------------------------------------------------------------------------------------------------

test('openings are the main loop\'s Skill calls the host accepted, each name once, in order', () => {
  const raw = jsonl(init(), open('1', '/p:a'), back('1'), open('2', 'p:b'), back('2', true), open('3', 'p:c', 'agent-1'), back('3'), open('4', 'p:a'), back('4'), open('5', 'p:d'), end());
  assert.deepEqual(M.openings(raw), { opened: ['p:a', 'p:d'], refused: ['p:b'], denied: [] });
  assert.deepEqual(M.openings(jsonl(init(), end())), { opened: [], refused: [], denied: [] });
});

test('a skill the host\'s permission prompt turned down was still chosen, so it counts', () => {
  // The event as host 2.1.281 wrote it for `code-review:code-review`, whose file declares allowed-tools.
  const ask = { type: 'system', subtype: 'permission_denied', tool_name: 'Skill', tool_use_id: '1', message: 'Execute skill: code-review:code-review' };
  const raw = jsonl(init(), open('1', 'code-review:code-review'), ask, back('1', true), end());
  assert.deepEqual(M.openings(raw), { opened: ['code-review:code-review'], refused: [], denied: ['code-review:code-review'] });
  assert.equal(M.scoreSession({ id: 'p', expect: 'none' }, raw, table).a, true);
  assert.deepEqual(M.openings(jsonl(init(), open('1', 'p:x'), { ...ask, tool_name: 'Bash', tool_use_id: '2' }, back('1', true), end())).refused, ['p:x'], 'control: another tool\'s denial says nothing about the skill');
});

test('a name finds its class by its full id, then by a short name only one owner has', () => {
  assert.deepEqual(M.classesOf('bearingkit:bk-review', table), ['bk-review']);
  assert.deepEqual(M.classesOf('bk-review', table), ['bk-review']);
  assert.deepEqual(M.classesOf('bearingkit:bk-protocol', table), ['meta']);
  assert.equal(M.classesOf('superpowers:systematic-debugging', table)[0], 'bk-debug');
  assert.equal(M.classesOf('systematic-debugging', table)[0], 'bk-debug');
  assert.deepEqual(M.classesOf('code-review', table), ['bk-review'], 'the host\'s own skill keeps its bare name');
  assert.equal(M.classesOf('somebody:unknown', table), null);
  assert.equal(M.classesOf('bearingkit:bk-nothing', table), null, 'a kit name that is no skill is not waved through');
  const two = M.classTable({ packs: [{ id: 'p:x', classes: ['bk-plan'] }, { id: 'q:x', classes: ['bk-test'] }], host: [] });
  assert.equal(M.classesOf('x', two), null, 'two owners: not guessed');
});

const score = (expect, ...names) => M.scoreSession({ id: 'p', expect }, session(...names), table);

test('(a), (b) and (c) are read by the letter of the proposal', () => {
  const got = (...a) => M.pick(score(...a));
  assert.deepEqual(got('none'), { a: false, b: false, c: false, strict: false });
  assert.deepEqual(got('none', 'bearingkit:bk-spec'), { a: true, b: false, c: true, strict: true });
  assert.deepEqual(got('bk-spec', 'bearingkit:bk-spec'), { a: false, b: false, c: false, strict: false });
  assert.deepEqual(got('bk-build', 'bearingkit:bk-spec'), { a: false, b: false, c: true, strict: true });
  assert.deepEqual(got('bk-build|bk-spec', 'bearingkit:bk-spec'), { a: false, b: false, c: false, strict: false });
  assert.deepEqual(got('bk-spec', 'bearingkit:bk-spec', 'bearingkit:bk-plan'), { a: false, b: true, c: true, strict: true }, 'a later opening counts too');
  // An alternative "none" means either is right: opening the named class is fine, opening another is off intent.
  assert.deepEqual(got('bk-ops|none', 'bearingkit:bk-ops'), { a: false, b: false, c: false, strict: false });
  assert.deepEqual(got('bk-ops|none', 'bearingkit:bk-ship'), { a: false, b: false, c: true, strict: true });
});

test('an ambiguous pack skill is on-intent under any of its classes, and only under the first one when read strictly', () => {
  const s = score('bk-build', 'superpowers:test-driven-development');
  assert.deepEqual([s.c, s.strict], [false, true]);
  // A chain is judged step by step in (c), and by its first step alone in `first`.
  const chain = score('bk-spec', 'bearingkit:bk-spec', 'bearingkit:bk-plan');
  assert.deepEqual([chain.c, chain.first, score('bk-spec', 'bearingkit:bk-plan').first], [true, false, true]);
  assert.equal(score('bk-review', 'superpowers:test-driven-development').c, true, 'control: a class it does not have');
});

test('a router counts as an opening and is never off the intent of a prompt that expects a skill; the reading without routers drops it', () => {
  const idle = score('none', 'superpowers:using-superpowers');
  assert.deepEqual([idle.a, idle.c, idle.real], [true, true, { a: false, b: false, c: false }]);
  assert.equal(score('bk-debug', 'superpowers:using-superpowers', 'superpowers:systematic-debugging').real.b, false);
  assert.equal(score('none', 'superpowers:using-superpowers', 'superpowers:brainstorming').real.a, true, 'control');
  assert.deepEqual(M.pick(score('bk-debug', 'superpowers:using-superpowers', 'superpowers:systematic-debugging')), { a: false, b: true, c: false, strict: false });
  const u = score('bk-debug', 'new:thing', 'superpowers:systematic-debugging');
  assert.deepEqual([u.c, u.unmapped], [false, ['new:thing']]);
});

test('a session without an answer from the model is lost, not scored as silence', () => {
  assert.match(M.lostReason(jsonl(init()), false), /no result/);
  assert.match(M.lostReason(jsonl(init()), true), /cut/);
  // Run again until it is short enough, the slower side would keep its short sessions only.
  assert.equal(M.lostReason(jsonl(init(), open('1', 'p:a'), back('1')), true), null, 'cut, but what it opened is on record');
  assert.match(M.lostReason(jsonl(init(), end({ result: '', num_turns: 1 })), false), /empty/);
  assert.match(M.lostReason(jsonl(init(), end({ is_error: true, subtype: 'error_during_execution' })), false), /error_during_execution/);
  assert.equal(M.lostReason(session(), false), null);
  assert.equal(M.lostReason(jsonl(init(), open('1', 'p:a'), back('1'), end({ subtype: 'error_max_turns', is_error: true, result: undefined })), false), null, 'the turn cap is the same on both sides and leaves the openings readable');
});

const rowsOf = (n, branch, bad) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, branch, expect: i < 15 ? 'none' : 'bk-spec', lost: null, opened: [], refused: [], unmapped: [], a: i < bad, b: false, c: i < bad, strict: i < bad, first: i < bad, real: { a: i < bad, b: false, c: i < bad }, denied: [], cost: 0.1, tools: 31 }));

test('the verdict says "fewer" only under the registered bar, on whichever side', () => {
  const of = (k, st) => M.compare(rowsOf(96, 'K', k), rowsOf(96, 'St', st), 'a');
  assert.deepEqual([of(1, 12), of(12, 1), of(5, 9), of(5, 5)].map((c) => c.verdict), ['fewer on K', 'fewer on St', 'no clear difference', 'no clear difference']);
  assert.ok(of(1, 12).p < 0.05 && of(5, 9).p > 0.05);
  assert.deepEqual([of(1, 12).k, of(1, 12).st], [{ x: 1, n: 96 }, { x: 12, n: 96 }]);
});

test('the report shows both branches, the other readings, lost and unmapped sessions, and never says better or equal', () => {
  const k = rowsOf(96, 'K', 1);
  const st = rowsOf(96, 'St', 12);
  st[95] = { ...st[95], cut: true };
  st[94] = { ...st[94], opened: ['new:thing'], unmapped: ['new:thing'] };
  const text = M.activationReport([...k, ...st], { model: 'm-1', table: 'aa' });
  assert.match(text, /\| \(a\) a skill opened where none[^|]*\| 1\/96 \| 12\/96 \| 0\.\d+ \| fewer on K \|/);
  assert.match(text, /\| \(c\) with every unmapped skill[^|]*\| 1\/96 \| 13\/96 \|/);
  assert.match(text, /without a class in the table: new:thing/);
  assert.match(text, /Cut at the time limit and scored[^\n]*K 0, St 1/);
  assert.doesNotMatch(text, /INCOMPLETE/);
  // One prompt lost on one side alone would tilt the count, so there is no reading until it has run again.
  const lost = M.activationReport([...k, ...st.map((r, i) => (i === 95 ? { ...r, lost: 'no result in the stream' } : r))], { model: 'm-1' });
  assert.match(lost, /INCOMPLETE: 96 K and 95 St/);
  assert.match(lost, /Lost, not scored: p95 St \(no result/);
  assert.doesNotMatch(lost, /fewer on/);
  assert.match(M.activationReport([...k, ...st], { model: 'm-1', stopped: 'why' }), /STOPPED: why/);
  assert.doesNotMatch(text, /\bbetter\b|\bequal\b|at least as good/i);
  assert.doesNotMatch(text, /not the table/);
  assert.match(M.activationReport([...k, ...st], { model: 'm-1', table: 'aa', scoredWith: 'bb' }), /scored again with bb, which is not the table/);
  // Half a measurement gives no verdict: 96 prompts were registered.
  const half = M.activationReport([...k.slice(0, 40), ...st.slice(0, 40)], { model: 'm-1' });
  assert.match(half, /INCOMPLETE/);
  assert.doesNotMatch(half, /fewer on|no clear difference \|/);
});

// ---- M1 ------------------------------------------------------------------------------------------------------------

const ctx = ({ skills = '1.2k', messages = '100', total = '30k', rows = [], agents = [] } = {}) => ['## Context Usage', '', '**Model:** claude-x-1  ', `**Tokens:** ${total} / 1m (4%)`, '', '### Estimated usage by category', '', '| Category | Tokens | Percentage |', '|----------|--------|------------|', '| System prompt | 3k | 0.3% |', `| System tools (deferred) | ${rows.length}k | 2% |`, `| Skills | ${skills} | 0.4% |`, `| Messages | ${messages} | 0.4% |`, '| Free space | 926.8k | 92.7% |', '', '### Custom Agents', '', '| Agent Type | Source | Tokens |', '|---|---|---|', ...agents.map((a) => `| ${a} | Plugin | 60 |`), '', '### Skills', '', '| Skill | Source | Tokens |', '|---|---|---|', ...rows.map((r) => `| ${r} | ${r.includes(':') ? `Plugin (${r.split(':')[0]})` : 'Built-in'} | ~80 |`), ''].join('\n');

test('a /context reading is parsed from plain text and from a stream, and anything else is refused', () => {
  const text = ctx({ rows: ['p:a', 'init'], agents: ['p:rev'] });
  const r = M.parseContext(text);
  assert.deepEqual([r.model, r.total, r.window, r.categories.Skills, r.categories.Messages], ['claude-x-1', 30000, 1000000, 1200, 100]);
  assert.deepEqual(r.skills, [{ name: 'p:a', source: 'Plugin (p)', tokens: 80 }, { name: 'init', source: 'Built-in', tokens: 80 }]);
  assert.deepEqual(r.agents, [{ name: 'p:rev', source: 'Plugin', tokens: 60 }]);
  assert.deepEqual(M.parseContext(jsonl(init(), end({ result: text }))), r);
  assert.deepEqual(M.parseContext(text.replace(/\n/g, '\r\n')), r);
  for (const bad of ['', 'Unknown command: /context', jsonl(init(), end()), '## Context Usage\n\n**Tokens:** 3k / 1m\n', ctx({ skills: 'n/a' })]) assert.equal(M.parseContext(bad), null, bad.slice(0, 30));
});

test('a reading whose plugins are not the branch\'s own is refused', () => {
  const inv = [{ plugin: 'p', skills: [{ id: 'p:a', modelMayOpen: true }], commands: [], agents: [] }, { plugin: 'q', skills: [], commands: [], agents: [{ id: 'q:rev' }] }];
  const good = M.parseContext(ctx({ rows: ['p:a', 'init'], agents: ['q:rev'] }));
  assert.deepEqual(M.contextProblems(good, inv), []);
  assert.match(M.contextProblems(good, inv.slice(0, 1)).join(), /q .*not part of this branch/);
  assert.match(M.contextProblems(M.parseContext(ctx({ rows: ['p:a'] })), inv).join(), /q .*no row/);
  assert.match(M.contextProblems(good, []).join(), /p .*not part/);
  assert.match(M.contextProblems(null, inv).join(), /no \/context reading/);
});

test('the context report gives each branch over the floor, and the share of each pack', () => {
  const read = (o) => M.parseContext(ctx(o));
  const rows = [1, 2, 3].flatMap((run) => [
    { branch: 'K', run, reading: read({ skills: '4.4k', messages: '3.8k', total: '40k', rows: ['p:a'] }) },
    { branch: 'St', run, reading: read({ skills: run === 3 ? '9k' : '8k', messages: '1.8k', total: '45k', rows: ['q:a', 'q:b', 'r:c'] }) },
    { branch: 'F', run, reading: read({ skills: '2.4k', messages: '300', total: '34k' }) }]);
  const s = M.contextSummary(rows);
  assert.deepEqual([s.K.over.Skills, s.St.over.Skills, s.St.over.Messages], [2000, 5600, 1500]);
  assert.equal(s.K.added, 5500, 'deferred tools are listed but not in the context');
  assert.deepEqual([s.St.categories.Skills.min, s.St.categories.Skills.max], [8000, 9000]);
  assert.deepEqual(s.St.plugins, { q: { tokens: 160, rows: 2 }, r: { tokens: 80, rows: 1 } });
  const text = M.contextReport(rows, { host: '9.9.9' });
  assert.match(text, /the kit adds 5\.5k tokens; the stack adds 7\.1k/);
  assert.match(text, /own totals: 6k and 11k/);
  assert.doesNotMatch(text, /CHECK/);
  assert.match(M.contextReport(rows, { reach: { q: 5 } }), /St: q 160 \(2 rows of 5\), r 80 \(1 rows\)/);
  const halted = M.contextReport(rows, { stopped: 'the host changed' });
  assert.match(halted, /STOPPED: the host changed/);
  assert.doesNotMatch(halted, /the kit adds/, 'nine readings of two hosts are no figure');
  const part = M.contextReport(rows.slice(0, 5), {});
  assert.match(part, /INCOMPLETE/);
  assert.doesNotMatch(part, /the kit adds/);
  // superpowers' hook ends silently when it finds no bash; the listing alone would look like a cheaper stack.
  const silent = rows.map((r) => (r.branch === 'St' ? { ...r, reading: read({ skills: '8k', messages: '300', rows: ['q:a'] }) } : r));
  assert.match(M.contextReport(silent, {}), /CHECK: St shows no message text/);
});

// ---- collecting ----------------------------------------------------------------------------------------------------

test('nothing is collected while the table is a draft, the five-hour reading is missing or high, or the profile is the daily one', () => {
  const profile = tmpdir('stack-profile-');
  const base = { 'config-dir': profile, 'five-hour-used': '10', out: 'x' };
  const stop = (args, status = 'REGISTERED', kind = 'activation', over = {}) => M.preStop(kind, { ...base, ...args }, { status, held: () => null, dirty: () => '', env: {}, ...over });
  assert.equal(stop({}), null, 'control: all in place');
  assert.match(stop({}, 'DRAFT'), /DRAFT/);
  assert.equal(stop({}, 'DRAFT', 'context'), null, 'M1 does not use the table');
  assert.match(stop({ 'five-hour-used': undefined }), /--five-hour-used/);
  assert.match(stop({ 'five-hour-used': 'low' }), /--five-hour-used/);
  assert.match(stop({ 'five-hour-used': '' }), /--five-hour-used/, 'an empty value is not zero');
  assert.match(stop({ out: undefined }), /--out/, 'batches of one run share a folder, whatever the day');
  assert.equal(stop({ out: undefined }, 'REGISTERED', 'context'), null);
  // Each runner asks for the approval of its own step.
  const steps = [];
  for (const kind of ['context', 'activation']) stop({}, 'REGISTERED', kind, { held: (step) => { steps.push(step); return null; } });
  assert.deepEqual(steps, ['M1', 'M2']);
  assert.match(stop({ batch: '10' }), /--batch/);
  assert.match(stop({ batch: '1' }), /--batch/, 'a prompt needs its two sessions in one batch');
  assert.equal(stop({ batch: '9' }), null);
  assert.match(stop({}, 'REGISTERED', 'activation', { dirty: () => 'M skills/x' }), /not as committed: M skills\/x/);
  assert.match(stop({}, 'REGISTERED', 'activation', { env: { ANTHROPIC_API_KEY: 'x' } }), /API key/);
  assert.match(stop({ 'five-hour-used': '80' }), /at 80%/);
  assert.match(stop({ 'config-dir': undefined }), /--config-dir/);
  assert.match(stop({ 'config-dir': path.join(profile, 'gone') }), /not there/);
  assert.match(stop({}, 'REGISTERED', 'activation', { daily: profile }), /daily profile/);
  assert.match(stop({}, 'REGISTERED', 'activation', { held: () => 'refusing: it is PROPOSED' }), /PROPOSED/);
  assert.match(stop({ modle: 'x' }), /unknown option --modle/);
  assert.equal(stop({ 'dry-run': true, 'config-dir': undefined }, 'DRAFT'), null, 'a dry run starts nothing');
});

test('a five-hour window the host does not list is recorded as not shown, with a recent time, and never as a number', async () => {
  const now = Date.parse('2026-12-24T07:00:00Z');
  const read = (used, at) => M.fiveHourReading({ 'five-hour-used': used, 'read-at': at }, now);
  assert.deepEqual(read('not-shown', '2026-12-24T13:35+07:00'), { fiveHour: 'not shown by the host', readAt: '2026-12-24T06:35:00.000Z' });
  assert.deepEqual(read('10'), { fiveHour: 10 }, 'control: a number stays a number');
  for (const at of [undefined, true, '', 'today', '2026-12-24', '2026-12-24T06:35']) assert.match(read('not-shown', at).problem, /needs --read-at/, String(at));
  assert.match(read('not-shown', '2026-12-24T05:59Z').problem, /last 60 minutes/);
  assert.match(read('not-shown', '2026-12-24T07:05Z').problem, /last 60 minutes/, 'a time to come is no reading');
  assert.match(read('unknown', '2026-12-24T06:35Z').problem, /no --five-hour-used/);
  // The gate uses the same reading, and each batch leaves its own line.
  const gate = (at) => M.preStop('context', { 'config-dir': tmpdir('stack-profile-'), 'five-hour-used': 'not-shown', 'read-at': at }, { held: () => null, dirty: () => '', env: {} });
  assert.equal(gate(new Date().toISOString()), null);
  assert.match(gate('2026-01-01T00:00Z'), /last 60 minutes/);
  const out = tmpdir('stack-m2-');
  const reading = read('not-shown', '2026-12-24T06:35Z');
  for (let i = 0; i < 2; i++) await M.collectActivation(prompts, collectOpts(out, fakeHost(() => ({ raw: session() })), { batch: 2, reading }));
  const lines = fs.readFileSync(path.join(out, 'readings.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines.length, 2);
  for (const l of lines) { assert.equal(l.fiveHour, 'not shown by the host'); assert.equal(l.readAt, '2026-12-24T06:35:00.000Z'); assert.ok(Date.parse(l.startedAt)); }
});

test('the real gate asks the packs and the proposal, not the caller', needsPacks, () => {
  const args = { 'config-dir': tmpdir('stack-profile-'), 'five-hour-used': '10' };
  assert.match(M.preStop('context', args, { root: tmpdir('stack-empty-'), status: 'REGISTERED' }), /stack not as pinned/);
  const { approvalStop } = require('../scripts/lib/stack.cjs');
  const text = fs.readFileSync(path.join(ROOT, 'docs', 'specs', '2026-10-08-kit-vs-stack-proposal.md'), 'utf8');
  const steps = (text.match(/^Status: \*\*APPROVED \(([^)]*)\)/m) || ['', ''])[1];
  for (const step of ['M1', 'M2', 'M3']) assert.equal(approvalStop(step, ROOT) === null, steps.split(/,\s*/).includes(step), step);
});

// A host in miniature: it answers from a function and records what it was asked.
function fakeHost(answer) {
  const calls = [];
  return { calls, runSession: async (prompt, setup, opts) => { calls.push({ prompt, setup, opts }); return { cut: false, orphan: false, ...answer(calls.length) }; } };
}
const setups = { K: { pluginDirs: ['k'], settings: {} }, St: { pluginDirs: ['st'], settings: {} }, F: { pluginDirs: [], settings: {} } };
const collectOpts = (out, host, over = {}) => ({ out, model: 'm-1', configDir: 'cfg', seconds: 5, turns: 6, cwd: out, reset: () => {}, inventories: { K: [], St: [], F: [] }, setups, stamp: { commit: 'x1', kit: 'c1', table: 't1' }, log: () => {}, runSession: host.runSession, ...over });
const prompts = [{ id: 'p1', expect: 'none', prompt: 'one' }, { id: 'p2', expect: 'bk-spec', prompt: 'two' }];

test('activation runs each prompt on K then St, keeps every stream, and resumes without repeating a finished session', async () => {
  const out = tmpdir('stack-m2-');
  const first = fakeHost((n) => (n === 3 ? { raw: jsonl(init()), cut: true } : { raw: session() }));
  const a = await M.collectActivation(prompts, collectOpts(out, first));
  assert.deepEqual(first.calls.map((c) => [c.prompt, c.setup.pluginDirs[0]]), [['one', 'k'], ['one', 'st'], ['two', 'k'], ['two', 'st']]);
  assert.equal(a.stopped, null);
  assert.deepEqual(a.rows.filter((r) => r.lost).map((r) => r.id + r.branch), ['p2K']);
  const again = fakeHost(() => ({ raw: session('bearingkit:bk-spec') }));
  const b = await M.collectActivation(prompts, collectOpts(out, again));
  assert.deepEqual(again.calls.map((c) => [c.prompt, c.setup.pluginDirs[0]]), [['two', 'k']], 'only the lost session runs again');
  assert.deepEqual(b.rows.map((r) => r.lost), [null, null, null, null]);
  assert.ok(fs.existsSync(path.join(out, 'p2-K.lost1.jsonl')), 'the lost stream is kept, not overwritten');
  assert.equal(b.left, 0);
  assert.equal((await M.collectActivation(prompts, collectOpts(out, again, { stamp: { commit: 'x2', kit: 'c1', table: 't1' } }))).ran, 0, 'another commit of the same kit is the same kit');
  await assert.rejects(M.collectActivation(prompts, collectOpts(out, again, { stamp: { kit: 'c2', table: 't1' } })), /started with another kit/);
  await assert.rejects(M.collectActivation(prompts, collectOpts(out, again, { model: 'm-2' })), /started with another model/);
  assert.deepEqual(M.rescoreActivation(out, prompts, table), b.rows, 'the same rows come back from the kept files alone');
});

test('activation stops on a wrong plugin set, another host version, a failed login, a quota at its cap and an orphan', async () => {
  const run = async (answer) => { const h = fakeHost(answer); const out = tmpdir('stack-m2-'); const r = await M.collectActivation(prompts, collectOpts(out, h)); return { why: r.stopped, calls: h.calls.length, out, rows: r.rows }; };
  const stray = await run(() => ({ raw: jsonl(init({ plugins: [{ name: 'stray' }] }), end()) }));
  assert.match(stray.why, /stray/);
  assert.deepEqual([stray.calls, stray.rows.length], [1, 0], 'and the session is not scored');
  const v = await run((n) => ({ raw: jsonl(init({ claude_code_version: n > 1 ? '9.9.10' : '9.9.9' }), end()) }));
  assert.match(v.why, /from 9\.9\.9 to 9\.9\.10/);
  assert.equal(v.calls, 2);
  const login = await run(() => ({ raw: jsonl(init(), end({ is_error: true, result: 'Failed to authenticate. API Error: 401' })) }));
  assert.match(login.why, /login failed/);
  assert.equal(login.calls, 1);
  const limit = await run(() => ({ raw: jsonl(init(), end({ is_error: true, result: "You've hit your limit · resets 3pm" })) }));
  assert.match(limit.why, /usage limit is reached/);
  assert.equal(limit.calls, 1, 'the refused session is not followed by 190 more');
  assert.equal(M.readStop(limit.out), limit.why, 'the reason stays with the files');
  assert.match((await run(() => ({ raw: jsonl(init(), { type: 'rate_limit_event', rate_limit_info: { status: 'allowed', isUsingOverage: true } }, end()) }))).why, /paid extra usage/);
  const dead = await run(() => ({ raw: jsonl(init()) }));
  assert.match(dead.why, /two sessions in a row were lost/);
  assert.equal(dead.calls, 2);
  assert.match((await run(() => ({ raw: jsonl(init({ apiKeySource: 'ANTHROPIC_API_KEY' }), end()) }))).why, /API key/);
  const quota = (sevenDay) => ({ type: 'rate_limit_event', rate_limit_info: { unifiedWindows: { seven_day: { utilization: sevenDay } } } });
  assert.match((await run(() => ({ raw: jsonl(init(), quota(0.7), end()) }))).why, /seven-day/);
  assert.equal((await run(() => ({ raw: jsonl(init(), quota(0.69), end()) }))).why, null, 'control: under the cap it goes on');
  assert.match((await run(() => ({ raw: jsonl(init(), { type: 'rate_limit_event', rate_limit_info: { status: 'rejected' } }, end()) }))).why, /limit is reached/);
  // A session that would not die has met no start check, so what it left is never scored.
  const orphan = await run(() => ({ raw: jsonl(init({ plugins: [{ name: 'stray' }] }), open('1', 'stray:x')), cut: true, orphan: true, pid: 7 }));
  assert.match(orphan.why, /outlived its kill \(pid 7\)/);
  assert.deepEqual([orphan.calls, orphan.rows.length], [1, 0]);
});

test('a branch whose session-start hook gave no text is stopped', () => {
  const inv = [{ plugin: 'p', skills: [], commands: [], agents: [], hooks: [{ event: 'SessionStart' }] }];
  const hook = (over) => ({ type: 'system', subtype: 'hook_response', hook_event: 'SessionStart', exit_code: 0, output: '{"hookSpecificOutput":{"additionalContext":"x"}}', ...over });
  const start = init({ plugins: [{ name: 'p' }] });
  assert.deepEqual(startProblems(jsonl(hook(), start, end()), inv), []);
  assert.match(startProblems(jsonl(hook({ output: '' }), start, end()), inv).join(), /0 of 1 session-start hooks/);
  assert.match(startProblems(jsonl(start, end()), inv).join(), /0 of 1/);
});

test('a batch runs whole prompts up to its size, and the next one goes on', async () => {
  const many = ['a', 'b', 'c'].map((id) => ({ id, expect: 'none', prompt: id }));
  const out = tmpdir('stack-m2-');
  const h = fakeHost(() => ({ raw: session() }));
  const one = await M.collectActivation(many, collectOpts(out, h, { batch: 5 }));
  assert.deepEqual([one.ran, one.left, one.stopped], [4, 2, null], 'five would split a prompt');
  const two = await M.collectActivation(many, collectOpts(out, h, { batch: 5 }));
  assert.deepEqual([two.ran, two.left, h.calls.length], [2, 0, 6]);
});

test('a session cut at the time limit keeps its mark and its openings through a resume', async () => {
  const out = tmpdir('stack-m2-');
  const h = fakeHost(() => ({ raw: jsonl(init(), open('1', 'bearingkit:bk-spec'), back('1')), cut: true }));
  const r = await M.collectActivation(prompts, collectOpts(out, h));
  assert.deepEqual(r.rows.map((x) => [x.cut, x.lost, x.opened.length]), Array(4).fill([true, null, 1]));
  assert.equal((await M.collectActivation(prompts, collectOpts(out, h))).ran, 0);
});

test('a changed host is refused before a session is spent, and a stop is forgotten once the run goes on', async () => {
  const out = tmpdir('stack-m2-');
  const first = fakeHost((n) => ({ raw: n === 2 ? jsonl(init(), end({ is_error: true, result: 'usage limit reached' })) : session() }));
  assert.match((await M.collectActivation(prompts, collectOpts(out, first))).stopped, /limit is reached/);
  const h = fakeHost(() => ({ raw: session() }));
  const moved = await M.collectActivation(prompts, collectOpts(out, h, { hostVersion: () => '9.9.10' }));
  assert.match(moved.stopped, /host is 9\.9\.10 and this run was made on 9\.9\.9/);
  assert.equal(h.calls.length, 0);
  const on = await M.collectActivation(prompts, collectOpts(out, h, { hostVersion: () => '9.9.9' }));
  assert.deepEqual([on.stopped, on.left, M.readStop(out)], [null, 0, null]);
  // The version of the first batch also binds a later one that was not asked: the init event is compared with it.
  fs.rmSync(path.join(out, 'p2-St.raw.jsonl'));
  assert.match((await M.collectActivation(prompts, collectOpts(out, fakeHost(() => ({ raw: jsonl(init({ claude_code_version: '9.9.10' }), end()) }))))).stopped, /changed from 9\.9\.9 to 9\.9\.10/);
});

test('one lost session does not stop a run, two in a row do, and a prompt lost three times is named', async () => {
  const gone = jsonl(init());
  const apart = await M.collectActivation(prompts, collectOpts(tmpdir('stack-m2-'), fakeHost((n) => ({ raw: n % 2 ? gone : session() }))));
  assert.deepEqual([apart.stopped, apart.ran, apart.left], [null, 4, 2]);
  const out = tmpdir('stack-m2-');
  const h = fakeHost(() => ({ raw: gone }));
  const one = prompts.slice(0, 1);
  const keepK = fakeHost((n) => ({ raw: n === 1 ? session() : gone }));
  await M.collectActivation(one, collectOpts(out, keepK));
  for (const wanted of [null, null, /p1-St was lost 3 times/, /p1-St was lost 3 times/]) { const r = await M.collectActivation(one, collectOpts(out, h)); if (wanted) assert.match(r.stopped, wanted); else assert.equal(r.stopped, null); }
  assert.equal(h.calls.length, 2, 'three losses in all, and no fourth session');
});

test('a session the plan or the login refused is no loss of its prompt, however often', async () => {
  for (const said of ["You've hit your session limit", 'Failed to authenticate. OAuth token expired']) {
    const out = tmpdir('stack-m2-');
    for (let i = 0; i < 4; i++) assert.ok((await M.collectActivation(prompts, collectOpts(out, fakeHost(() => ({ raw: jsonl(init(), end({ is_error: true, result: said })) }))))).stopped);
    const on = await M.collectActivation(prompts, collectOpts(out, fakeHost(() => ({ raw: session() }))));
    assert.deepEqual([on.stopped, on.ran, on.left], [null, 4, 0], said);
    // A finished run asked again after a host update stays finished.
    const idle = await M.collectActivation(prompts, collectOpts(out, fakeHost(() => ({ raw: session() })), { hostVersion: () => '9.9.10' }));
    assert.deepEqual([idle.stopped, idle.ran], [null, 0]);
  }
});

test('a run is bound to its limits and profile, and to the kit, the prompts and the sample application as committed', async () => {
  const out = tmpdir('stack-m2-');
  const h = fakeHost(() => ({ raw: session() }));
  await M.collectActivation(prompts, collectOpts(out, h));
  for (const [over, name] of [[{ turns: 7 }, 'turns'], [{ seconds: 6 }, 'seconds'], [{ configDir: 'other' }, 'profile']]) await assert.rejects(M.collectActivation(prompts, collectOpts(out, h, over)), new RegExp(`another ${name}`));
  const root = tmpdir('stack-kit-');
  const git = (...a) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t.invalid', ...a], { cwd: root, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
  const put = (f, text) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), text); };
  const files = M.KIT.map((d) => (d.endsWith('.jsonl') ? d : `${d}/x`));
  for (const f of [...files, 'docs/x']) put(f, '1');
  git('init', '-q'); git('add', '-A'); git('commit', '-q', '-m', 'one');
  const first = M.kitState(root);
  assert.equal(first.dirty, '');
  assert.doesNotMatch(first.trees, /null/);
  put('docs/x', '2');
  assert.equal(M.kitState(root).dirty, '', 'control: another folder is not the kit');
  put(files[files.length - 1], '2');
  assert.match(M.kitState(root).dirty, /sample-app/);
  for (const f of files) put(f, '2');
  git('add', '-A'); git('commit', '-q', '-m', 'two');
  const [was, now] = [first, M.kitState(root)].map((s) => s.trees.split(' '));
  assert.equal(now.length, M.KIT.length);
  M.KIT.forEach((d, n) => assert.notEqual(now[n], was[n], d));
  put('docs/x', '3');
  git('add', '-A'); git('commit', '-q', '-m', 'docs');
  assert.deepEqual(M.kitState(root).trees.split(' '), now, 'control: a commit elsewhere changes nothing');
});

test('context reads K, St and F in turn three times through /context, and stops at the first reading it cannot use', async () => {
  const out = tmpdir('stack-m1-');
  const h = fakeHost(() => ({ raw: ctx() }));
  const r = await M.collectContext(collectOpts(out, h));
  assert.equal(r.stopped, null);
  assert.deepEqual(h.calls.map((c) => c.setup.pluginDirs[0] || 'F'), ['k', 'st', 'F', 'k', 'st', 'F', 'k', 'st', 'F']);
  assert.ok(h.calls.every((c) => c.prompt === '/context all' && c.opts.format === 'text' && c.opts.turns === 1));
  assert.equal(M.rereadContext(out).length, 9);
  await assert.rejects(M.collectContext(collectOpts(out, h)), /already holds/);
  const moved = await M.collectContext(collectOpts(tmpdir('stack-m1-'), fakeHost(() => ({ raw: ctx() })), { stamp: { host: '1' }, hostVersion: () => '2' }));
  assert.match(moved.stopped, /host changed from 1 to 2/);
  assert.match((await M.collectContext(collectOpts(tmpdir('stack-m1-'), fakeHost(() => ({ raw: ctx(), orphan: true }))))).stopped, /outlived/);
  const bad = fakeHost((n) => ({ raw: n === 2 ? 'Unknown command' : ctx() }));
  const stopped = await M.collectContext(collectOpts(tmpdir('stack-m1-'), bad));
  assert.match(stopped.stopped, /St1: no \/context reading/);
  assert.equal(bad.calls.length, 2);
});

test('the machine lock is taken once, refused while held, and given back even when the job throws', async () => {
  const file = path.join(tmpdir('stack-lock-'), 'state', 'exclusive.lock');
  const got = await M.withLock('job', async () => { const held = JSON.parse(fs.readFileSync(file, 'utf8')); assert.deepEqual([held.job, held.folder, held.pid], ['job', ROOT.replace(/\\/g, '/'), process.pid]); await assert.rejects(M.withLock('two', async () => 1, file), /held/); assert.ok(fs.existsSync(file), 'the refused one leaves the lock alone'); return 7; }, file);
  assert.equal(got, 7);
  assert.ok(!fs.existsSync(file));
  await assert.rejects(M.withLock('job', async () => { throw new Error('boom'); }, file), /boom/);
  assert.ok(!fs.existsSync(file));
});
