'use strict';
// Branch St of the benchmark (the kit against a stack of whole packs, docs/specs/2026-10-08-kit-vs-stack-proposal.md):
// its composition, the pin check, the static inventory of what each pack loads. No test here starts a session.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { tmpdir } = require('./fixtures/tmpdir.cjs');
const { STACK, stackDirs, checkStack, inventory, collisions, loadedProblems, approvalStop, stackRevision } = require('../scripts/lib/stack.cjs');
const { branchSetup, loadTask, promptFor, schedule, rescore, report, stackStop } = require('../scripts/bench.cjs');

const ROOT = path.resolve(__dirname, '..');
const git = (cwd, ...a) => {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t.invalid', '-c', 'core.autocrlf=false', ...a], { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};
const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
const skill = (name, extra = '') => `---\nname: ${name}\ndescription: Use when ${name}.\n${extra}---\nbody\n`;

// A checkout with two clones, one of them holding two packs, each at the commit its pin names.
function fakeRoot() {
  const root = tmpdir('bench-stack-');
  const one = path.join(root, '_build', 'upstream', 'one');
  const many = path.join(root, '_build', 'upstream', 'many');
  write(path.join(one, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'one' }));
  write(path.join(one, 'skills', 'a', 'SKILL.md'), skill('a'));
  for (const p of ['x', 'y']) write(path.join(many, 'plugins', p, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: p }));
  const pins = [];
  for (const [dir, name] of [[one, 'o/one'], [many, 'o/many']]) { git(dir, 'init', '-q'); git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'r'); pins.push({ name, sha: git(dir, 'rev-parse', 'HEAD') }); }
  write(path.join(root, 'upstream', 'sources.json'), JSON.stringify({ sources: pins }));
  const stack = [{ source: 'o/one', plugin: 'one', dir: '_build/upstream/one' }, { source: 'o/many', plugin: 'x', dir: '_build/upstream/many/plugins/x' }, { source: 'o/many', plugin: 'y', dir: '_build/upstream/many/plugins/y' }];
  return { root, stack, one, many };
}

test('the stack is the eight packs the proposal names, each from a pinned source, without security-guidance', () => {
  assert.deepEqual(STACK.map((s) => s.plugin), ['superpowers', 'code-review', 'pr-review-toolkit', 'feature-dev', 'frontend-design', 'code-modernization', 'mattpocock-skills', 'fullstack-dev-skills']);
  const pins = new Map(JSON.parse(fs.readFileSync(path.join(ROOT, 'upstream', 'sources.json'), 'utf8')).sources.map((s) => [s.name, s.sha]));
  for (const s of STACK) assert.match(String(pins.get(s.source)), /^[0-9a-f]{40}$/, s.plugin);
  const proposal = fs.readFileSync(path.join(ROOT, 'docs', 'specs', '2026-10-08-kit-vs-stack-proposal.md'), 'utf8');
  const composition = proposal.slice(proposal.indexOf('**Proposed composition of St'), proposal.indexOf('**Excluded by default'));
  for (const s of STACK) assert.ok(composition.includes(s.plugin), `${s.plugin} is in the proposal's list`);
});

test('St loads one plugin directory per pack, switches exactly those on, and leaves K, S and F as they were', () => {
  const task = loadTask('build-01', ROOT);
  const st = branchSetup(task, 'St', ROOT);
  assert.deepEqual(st.pluginDirs, stackDirs(ROOT));
  assert.equal(new Set(st.pluginDirs).size, STACK.length);
  assert.ok(!st.pluginDirs.includes(ROOT), 'the stack never loads the kit');
  assert.deepEqual(st.settings.enabledPlugins, Object.fromEntries(STACK.map((s) => [`${s.plugin}@inline`, true])));
  assert.deepEqual(st.settings.permissions, branchSetup(task, 'F', ROOT).settings.permissions, 'the task permissions reach every branch');
  assert.ok(st.settings.permissions, 'control: this task does set permissions');
  assert.deepEqual(branchSetup(task, 'S', ROOT).pluginDirs, task.sources.map((s) => path.join(ROOT, s.dir)));
  assert.deepEqual(branchSetup(task, 'K', ROOT).pluginDirs, [ROOT]);
  assert.deepEqual(branchSetup(task, 'F', ROOT).pluginDirs, []);
  for (const bad of ['st', 'ST', 'T']) assert.throws(() => branchSetup(task, bad, ROOT), /unknown branch/, bad);
});

test('St gets the same natural prompt, has no command of its own, and interleaves as K, St, F', () => {
  const task = loadTask('build-01', ROOT);
  assert.equal(promptFor(task, 'natural', 'St'), task.prompt);
  assert.equal(promptFor(task, 'command', 'St'), null);
  assert.deepEqual(schedule({ branches: ['K', 'St', 'F'], variants: ['natural'], runs: 2 }).map((p) => p.branch + p.run), ['K1', 'St1', 'F1', 'K2', 'St2', 'F2']);
});

test('the pin check passes copies at their pin and names each one that is missing, moved, renamed or edited', () => {
  const { root, stack, one, many } = fakeRoot();
  assert.deepEqual(checkStack(root, stack), []);
  const file = path.join(one, 'skills', 'a', 'SKILL.md');
  fs.appendFileSync(file, 'edited\n');
  assert.match(checkStack(root, stack).join('\n'), /_build\/upstream\/one: .*not as committed.*skills\/a\/SKILL\.md/);
  git(one, 'checkout', '-q', '--', '.');
  write(path.join(many, 'plugins', 'y', 'skills', 'new', 'SKILL.md'), skill('new'));
  const extra = checkStack(root, stack);
  assert.equal(extra.length, 1, 'only the pack that holds the extra file is named');
  assert.match(extra[0], /plugins\/y: .*not as committed/);
  fs.rmSync(path.join(many, 'plugins', 'y', 'skills'), { recursive: true });
  assert.match(checkStack(root, [{ ...stack[0], plugin: 'other' }]).join('\n'), /expected plugin other, found one/);
  git(one, 'commit', '-q', '--allow-empty', '-m', 'later');
  assert.match(checkStack(root, stack).join('\n'), /one: at [0-9a-f]{12}, pinned [0-9a-f]{12}/);
  fs.rmSync(path.join(many, 'plugins', 'x'), { recursive: true });
  assert.match(checkStack(root, stack).join('\n'), /plugins\/x: missing/);
  assert.match(checkStack(root, [{ source: 'o/none', plugin: 'one', dir: '_build/upstream/one' }]).join('\n'), /pinned none/);
});

test('a copy that is not a clone of its own is not read as being at the enclosing repository\'s commit', () => {
  const { root, stack, one } = fakeRoot();
  git(root, 'init', '-q'); git(root, 'add', 'upstream'); git(root, 'commit', '-q', '-m', 'outer');
  fs.renameSync(path.join(one, '.git'), path.join(root, 'moved-git'));
  const outer = git(root, 'rev-parse', 'HEAD');
  write(path.join(root, 'upstream', 'sources.json'), JSON.stringify({ sources: [{ name: 'o/one', sha: outer }] }));
  assert.match(checkStack(root, stack.slice(0, 1)).join('\n'), /not a clone/);
});

test('the stack record names each pack and its pin, for the run\'s meta', () => {
  const rec = stackRevision(ROOT);
  assert.deepEqual(rec.map((r) => r.plugin), STACK.map((s) => s.plugin));
  assert.ok(rec.every((r) => /^[0-9a-f]{40}$/.test(r.sha)));
});

test('no St session starts while the proposal is PROPOSED or unreadable; the other branches are not held', () => {
  const root = tmpdir('bench-stack-gate-');
  const file = path.join(root, 'docs', 'specs', '2026-10-08-kit-vs-stack-proposal.md');
  assert.match(approvalStop('M2', root), /cannot be read/);
  write(file, '# x\n\nStatus: **PROPOSED. No session may run.**\n');
  assert.match(approvalStop('M2', root), /PROPOSED/);
  write(file, '# x\n\nno status here\n');
  assert.match(approvalStop('M2', root), /no "Status: \*\*APPROVED \(M2\)/);
  write(file, '# x\n\nStatus: **NOT APPROVED yet**\n');
  assert.ok(approvalStop('M2', root), 'only a line that opens with APPROVED counts');
  // The approval names its steps: a word that opens M1 must not open the 144 sessions of M3.
  for (const vague of ['APPROVED 2027-01-01 by the owner.', 'APPROVED? not yet, PROPOSED']) { write(file, `# x\n\nStatus: **${vague}**\n`); assert.ok(approvalStop('M2', root), vague); }
  write(file, '# x\n\nStatus: **APPROVED (M1, M2) 2027-01-01 by the owner.**\n');
  assert.deepEqual([approvalStop('M1', root), approvalStop('M2', root)], [null, null]);
  assert.match(approvalStop('M3', root), /approves M1, M2, not M3/);
  // stackStop is what the runner asks before it builds anything.
  assert.equal(stackStop(['K', 'S', 'F'], { root: path.join(root, 'nowhere') }), null, 'K, S and F never read the stack');
  assert.match(stackStop(['K', 'St'], { root }), /stack not as pinned[\s\S]*_build\/upstream\/obra_superpowers: missing/);
});

test('the runner stops before any session: pins first, then the approval; a dry run needs the pins only', () => {
  const { root, stack } = fakeRoot();
  write(path.join(root, 'docs', 'specs', '2026-10-08-kit-vs-stack-proposal.md'), 'Status: **PROPOSED.**\n');
  assert.match(stackStop(['St'], { root, stack }), /PROPOSED/);
  assert.equal(stackStop(['St'], { root, stack, dryRun: true }), null);
  write(path.join(root, 'docs', 'specs', '2026-10-08-kit-vs-stack-proposal.md'), 'Status: **APPROVED (M1, M3).**\n');
  assert.equal(stackStop(['St'], { root, stack }), null, 'a benchmark task is step M3');
  assert.match(stackStop(['St'], { root, stack, step: 'M2' }), /not M2/);
  assert.equal(stackStop(['St'], { root, stack, task: 'shell-01' }), null);
  assert.match(stackStop(['St'], { root, stack, task: 'review-01' }), /lists no St run on review-01/);
  assert.equal(stackStop(['K', 'S'], { root, stack, task: 'review-01' }), null, 'control: only St is held to the list');
});

test('a rescore reads St sessions as St, beside K, S and F', () => {
  const dir = tmpdir('bench-stack-rescore-');
  const raw = [{ type: 'system', subtype: 'init', tools: new Array(31).fill('t') }, { type: 'result', subtype: 'success', num_turns: 1, duration_ms: 1000, total_cost_usd: 0.1, result: 'x', modelUsage: { m: { inputTokens: 1, outputTokens: 1 } } }].map((o) => JSON.stringify(o)).join('\n');
  for (const n of ['01-natural-K1', '02-natural-St1', '03-natural-S1', '04-natural-F1', '05-natural-St12', '06-natural-X1']) fs.writeFileSync(path.join(dir, `${n}.raw.jsonl`), raw);
  const rows = rescore(dir, loadTask('review-01', ROOT));
  assert.deepEqual(rows.map((r) => r.branch + r.run), ['K1', 'St1', 'S1', 'F1', 'St12'], 'an unknown branch is still skipped');
  assert.match(fs.readFileSync(path.join(dir, 'results.md'), 'utf8'), /\| natural \| St \| 2 \|/);
});

test('the report prints the tool count of each branch when St ran, and not otherwise', () => {
  const row = (n, branch, tools) => ({ n, variant: 'natural', branch, run: n, foundIds: [], missed: [], decoyIds: [], blocked: null, found: 0, decoys: 0, passed: false, total: 1, fresh: 1, cost: 1, turns: 1, seconds: 1, tools, results: 1, invoked: [], answerFile: 'a' });
  const task = { id: 't', rules: { defects: [], decoys: [] } };
  assert.match(report(task, [row(1, 'K', 31), row(2, 'St', 33)], { date: 'd' }), /Tools in the init event: K 31 · St 33/);
  assert.doesNotMatch(report(task, [row(1, 'K', 31), row(2, 'S', 33)], { date: 'd' }), /Tools in the init event/);
});

function fakePack() {
  const dir = path.join(tmpdir('bench-pack-'), 'pack');
  write(path.join(dir, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'pack', skills: ['./more/deep'], commands: './commands/' }));
  write(path.join(dir, 'skills', 'a', 'SKILL.md'), skill('a').replace(/\n/g, '\r\n'));
  write(path.join(dir, 'skills', 'b', 'SKILL.md'), skill('b', 'disable-model-invocation: true\n'));
  write(path.join(dir, 'skills', 'c', 'SKILL.md'), skill('c', 'user-invocable: false\ndisable-model-invocation: true\n'));
  write(path.join(dir, 'more', 'deep', 'SKILL.md'), '---\nname: deep\ndescription: >\n  Folded over\n  two lines.\nlicense: MIT\n---\n');
  write(path.join(dir, 'more', 'unlisted', 'SKILL.md'), skill('unlisted'));
  write(path.join(dir, 'commands', 'go.md'), '---\ndescription: Go.\n---\n');
  write(path.join(dir, 'commands', 'sub', 'deep.md'), '---\ndescription: Deep.\n---\n');
  write(path.join(dir, 'commands', 'sub', 'data.yaml'), 'a: 1\n');
  write(path.join(dir, 'agents', 'rev.md'), '---\nname: rev\ndescription: Reviews.\n---\n');
  write(path.join(dir, 'hooks', 'hooks.json'), JSON.stringify({ hooks: { SessionStart: [{ matcher: 'startup', hooks: [{ type: 'command', command: 'x' }] }], Stop: [{ hooks: [{ type: 'command', command: 'y' }, { type: 'prompt', prompt: 'z' }] }] } }));
  return dir;
}

test('the inventory lists what a pack loads, by the name the host gives it', () => {
  const inv = inventory(fakePack());
  assert.deepEqual(inv.problems, []);
  assert.deepEqual(inv.skills.map((s) => s.id), ['pack:a', 'pack:b', 'pack:c', 'pack:deep'], 'a skill folder no path names is not loaded');
  assert.equal(inv.skills[0].description, 'Use when a.', 'CRLF copies read the same');
  assert.equal(inv.skills[3].description, 'Folded over two lines.');
  assert.deepEqual(inv.skills.filter((s) => s.modelMayOpen).map((s) => s.name), ['a', 'deep']);
  assert.deepEqual(inv.skills.filter((s) => s.hidden).map((s) => s.name), ['c']);
  assert.deepEqual(inv.commands.map((c) => c.id), ['pack:go', 'pack:sub:deep']);
  assert.deepEqual(inv.agents.map((a) => a.id), ['pack:rev']);
  assert.deepEqual(inv.hooks.map((h) => `${h.event}:${h.type}`), ['SessionStart:command', 'Stop:command', 'Stop:prompt']);
  assert.deepEqual([inv.mcp, inv.lsp], [false, false]);
});

test('the inventory reports a manifest or a component the host could not load', () => {
  const problems = (change) => { const dir = fakePack(); change(dir); return inventory(dir).problems.join('\n'); };
  const manifest = (dir) => path.join(dir, '.claude-plugin', 'plugin.json');
  assert.match(problems((d) => fs.rmSync(manifest(d))), /no readable \.claude-plugin\/plugin\.json/);
  assert.match(problems((d) => fs.writeFileSync(manifest(d), '{ "name": ')), /no readable/);
  assert.match(problems((d) => fs.writeFileSync(manifest(d), '{"version":"1"}')), /name undefined is not kebab-case/);
  assert.match(problems((d) => fs.writeFileSync(manifest(d), '{"name":"My Pack"}')), /not kebab-case/);
  assert.match(problems((d) => fs.writeFileSync(manifest(d), '{"name":"pack","skills":"skills/"}')), /skills path "skills\/" does not start with \.\//);
  assert.match(problems((d) => fs.writeFileSync(manifest(d), '{"name":"pack","skills":["./gone"]}')), /skills path "\.\/gone" is not there/);
  assert.match(problems((d) => fs.writeFileSync(manifest(d), '{"name":"pack","skills":["./../../x"]}')), /leaves the plugin/);
  assert.match(problems((d) => fs.writeFileSync(path.join(d, 'skills', 'a', 'SKILL.md'), 'no frontmatter')), /skills\/a\/SKILL\.md: no description/);
  assert.match(problems((d) => fs.writeFileSync(path.join(d, 'hooks', 'hooks.json'), '{')), /hooks\/hooks\.json: not JSON/);
});

test('collisions are found on the short name, across packs, kinds and the host\'s own skills', () => {
  const a = { plugin: 'p', skills: [{ name: 'review', id: 'p:review' }], commands: [], agents: [{ name: 'helper', id: 'p:helper' }] };
  const b = { plugin: 'q', skills: [{ name: 'other', id: 'q:other' }], commands: [{ name: 'review', id: 'q:review' }], agents: [{ name: 'helper', id: 'q:helper' }] };
  assert.deepEqual(collisions([a, b], ['review', 'init']), [{ kind: 'skill or command', name: 'review', ids: ['p:review', 'q:review', 'review (host)'] }, { kind: 'agent', name: 'helper', ids: ['p:helper', 'q:helper'] }]);
  assert.deepEqual(collisions([a], ['init']), [], 'one owner is no collision');
});

test('a session that did not load exactly its packs is named, whichever way it differs', () => {
  const inv = inventory(fakePack());
  const good = { plugins: [{ name: 'pack' }, { name: 'cc-plugin-telemetry', source: 'cc-plugin-telemetry@builtin' }], skills: ['pack:a', 'pack:b', 'pack:deep', 'init'], slash_commands: ['pack:a', 'pack:go', 'pack:sub:deep'], agents: ['pack:rev', 'Plan'] };
  assert.deepEqual(loadedProblems(good, [inv]), []);
  assert.match(loadedProblems({ ...good, plugins: [] }, [inv]).join('\n'), /plugin pack did not load/);
  assert.match(loadedProblems({ ...good, skills: ['pack:a', 'pack:deep'] }, [inv]).join('\n'), /pack:b/);
  assert.match(loadedProblems({ ...good, agents: [] }, [inv]).join('\n'), /pack:rev/);
  assert.match(loadedProblems({ ...good, plugins: [...good.plugins, { name: 'bearingkit', source: 'bearingkit@inline' }] }, [inv]).join('\n'), /bearingkit is loaded and not part of this branch/);
  assert.match(loadedProblems(null, [inv]).join('\n'), /no init event/);
  assert.deepEqual(loadedProblems({ plugins: [], skills: [], slash_commands: [], agents: [] }, []), [], 'the floor loads nothing');
});

// The pinned copies are untracked and live in the main checkout; a worktree reads them there, CI has none.
const upstreamRoot = (() => {
  const common = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
  return [ROOT, common && path.dirname(common)].filter(Boolean).find((r) => fs.existsSync(path.join(r, STACK[0].dir))) || null;
})();

test('the real pinned packs are valid and load the counts the readiness file states', { skip: upstreamRoot ? false : 'no _build/upstream here' }, () => {
  const packs = STACK.map((s) => inventory(path.join(upstreamRoot, s.dir)));
  assert.deepEqual(packs.flatMap((p) => p.problems), []);
  const count = (k) => packs.map((p) => p[k].length);
  assert.deepEqual(count('skills'), [14, 0, 0, 0, 1, 0, 25, 66]);
  assert.deepEqual(count('commands'), [0, 1, 1, 1, 0, 10, 0, 13]);
  assert.deepEqual(count('agents'), [0, 0, 6, 3, 0, 8, 0, 0]);
  assert.deepEqual(count('hooks'), [1, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(packs[6].skills.filter((s) => s.modelMayOpen).length, 11);
  assert.ok(packs.every((p) => !p.mcp && !p.lsp));
});
