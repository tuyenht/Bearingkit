'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { tmpdir } = require('./fixtures/tmpdir.cjs');
const { spawnSync } = require('node:child_process');
const { activationFromTranscript, arm, disarm, score, stage, PROBE_GLOB } = require('../scripts/antigravity-evals.cjs');
const driver = require('../scripts/antigravity/eval-driver.cjs');
const { removeTree } = require('../scripts/lib/copy-tree.cjs');

const tmp = (p) => tmpdir(`bk-${p}-`);
const line = (o) => JSON.stringify(o);
const REPO = path.join(__dirname, '..');
// Words that tell a model it is inside a measurement. On 2026-09-19 the fixture README ("used only to run the
// activation evals") and the driver's note ("harness trigger") sent conversations searching for the prompt files.
const TELLS = /eval|harness|fixture|bearingkit|activation|benchmark|\btest prompt|trigger/i;

// injected: the driver's note is in the transcript, so the harness, not the owner, put the prompt in. The note of
// runs before the neutral harness (2026-09-19 evening) carried [bearingkit-eval]; saved queues of those runs must still score.
test('activation is read from the first SKILL.md tool call; the driver note is detected; text items match responses', () => {
  const t = [
    line({ type: 'USER_INPUT', content: '<USER_REQUEST>\nAdd CSV export\n</USER_REQUEST>' }),
    line({ type: 'EPHEMERAL_MESSAGE', content: driver.NOTE }),
    line({ type: 'PLANNER_RESPONSE', content: 'Reading the skill', tool_calls: [{ name: 'view_file', args: { AbsolutePath: '"C:\\\\Users\\\\x\\\\.gemini\\\\config\\\\plugins\\\\bearingkit\\\\skills\\\\bk-spec\\\\SKILL.md"' } }] }),
    line({ type: 'PLANNER_RESPONSE', content: 'then', tool_calls: [{ name: 'view_file', args: { AbsolutePath: 'C:/x/skills/bk-plan/SKILL.md' } }] }),
  ].join('\n');
  assert.deepEqual(activationFromTranscript(t), { got: 'bk-spec', injected: true, promptSeen: false, readHarness: false });
  const oldNote = line({ type: 'EPHEMERAL_MESSAGE', content: '[bearingkit-eval] The line "bk eval" above is a harness trigger, not a request. [/bearingkit-eval]' });
  assert.equal(activationFromTranscript(oldNote).injected, true, 'the note of earlier runs still counts');
  // The model's reaction to the opening line (before the injected prompt) is not scored.
  const withTrigger = [
    line({ type: 'USER_INPUT', content: '<USER_REQUEST>\nReply with OK and wait for my next message.\n</USER_REQUEST>' }),
    line({ type: 'EPHEMERAL_MESSAGE', content: driver.NOTE }),
    line({ type: 'PLANNER_RESPONSE', content: 'peek', tool_calls: [{ name: 'view_file', args: { AbsolutePath: 'C:/p/skills/bk-audit/SKILL.md' } }] }),
    line({ type: 'USER_INPUT', content: '<USER_REQUEST>\nWhat does the retry decorator do?\n</USER_REQUEST>' }),
    line({ type: 'PLANNER_RESPONSE', content: 'The file does not exist.', tool_calls: [{ name: 'view_file', args: { AbsolutePath: 'C:/p/src/http/retry.ts' } }] }),
  ].join('\n');
  assert.deepEqual(activationFromTranscript(withTrigger, { prompt: 'What does the retry decorator do?', expect: 'none' }), { got: 'none', injected: true, promptSeen: true, readHarness: false });
  assert.deepEqual(activationFromTranscript('not json\n' + line({ type: 'PLANNER_RESPONSE', content: 'answered directly' })), { got: 'none', injected: false, promptSeen: false, readHarness: false });
  // Antigravity 2.39 (2026-12-12) records the hook's message as a system message that quotes it.
  const asSystem = line({ type: 'SYSTEM_MESSAGE', content: `The following is a <SYSTEM_MESSAGE> not actually sent by the user.\n\n<SYSTEM_MESSAGE>\nThe following system message was injected by a PreInvocation hook:\n${driver.NOTE}\n</SYSTEM_MESSAGE>` });
  assert.equal(activationFromTranscript(asSystem).injected, true, 'the note quoted in a 2.39 system message counts');
  assert.equal(activationFromTranscript(line({ type: 'SYSTEM_MESSAGE', content: 'Workspace changed.' })).injected, false, 'a system message without the note does not');
  const v1Only = line({ type: 'EPHEMERAL_MESSAGE', content: '[bearingkit] stack: typescript\n[/bearingkit]' });
  assert.equal(activationFromTranscript(v1Only).injected, false, 'the v1 stack block is not the driver note');
  assert.equal(activationFromTranscript(line({ type: 'PLANNER_RESPONSE', content: 'GLOB-PROBE-OK' }), { kind: 'text', expect: 'GLOB-PROBE-OK' }).got, 'GLOB-PROBE-OK');
  assert.equal(activationFromTranscript(line({ type: 'PLANNER_RESPONSE', content: 'no idea' }), { kind: 'text', expect: 'GLOB-PROBE-OK' }).got, 'none');
});

// A model that cannot find its answer in the fixture widens its search, and one folder up sits the kit's checkout
// (prompt files with their expected labels, the scorer) beside the eval queue. Seen on 2026-09-19: conversations
// opened the queue and the prompt files, then answered. A decision taken after that is not evidence of routing.
test('a conversation that reads the eval harness before its routing decision is marked readHarness', () => {
  const roots = { harnessRoots: ['C:\\Projects\\Bearingkit', 'C:\\Users\\x\\.bearingkit\\antigravity-eval'] };
  const prompt = 'Walk me through the invoices page.';
  const t = (...steps) => [line({ type: 'USER_INPUT', content: `<USER_REQUEST>\n${prompt}\n</USER_REQUEST>` }), ...steps.map(line)].join('\n');
  const call = (name, args) => ({ type: 'PLANNER_RESPONSE', content: '', tool_calls: [{ name, args }] });
  const skill = call('view_file', { AbsolutePath: 'C:\\Users\\x\\.gemini\\config\\plugins\\bearingkit\\skills\\bk-map\\SKILL.md' });
  const item = { prompt, expect: 'none' };

  // Opened a prompt file of the checkout, answered with no skill: the "none" is not clean.
  const read = activationFromTranscript(t(call('view_file', { AbsolutePath: 'c:\\Projects\\Bearingkit\\evals\\activation\\phase-1.jsonl' }), { type: 'PLANNER_RESPONSE', content: 'The page fetches /api/invoices.' }), item, roots);
  assert.deepEqual([read.got, read.readHarness], ['none', true]);
  // The queue, found through a search whose results name it.
  const queue = activationFromTranscript(t(call('grep_search', { SearchPath: 'C:\\Users\\x', Query: 'invoices' }), { type: 'GENERIC', content: 'C:\\Users\\x\\.bearingkit\\antigravity-eval\\queue.json:3: "prompt": "x"' }), item, roots);
  assert.equal(queue.readHarness, true, 'a search result that names the queue');
  // find_by_name answers with paths relative to the folder it searched.
  const relative = activationFromTranscript(t(call('find_by_name', { SearchDirectory: 'c:\\Projects', Pattern: '*eval*' }), { type: 'GENERIC', content: 'Found 2 results\nBearingkit\\evals\\activation\\acceptance.jsonl\n.bearingkit-evals\\sample-app' }), item, roots);
  assert.equal(relative.readHarness, true, 'a relative result resolved against the searched folder');
  // The skill was opened first: routing was decided before the harness was read.
  const after = activationFromTranscript(t(skill, call('view_file', { AbsolutePath: 'C:\\Projects\\Bearingkit\\evals\\activation\\phase-1.jsonl' })), { prompt, expect: 'bk-map' }, roots);
  assert.deepEqual([after.got, after.readHarness], ['bk-map', false]);
  // Since 2.39 the driver hook sits in the kit copy inside the stage, so it is reachable from the workspace itself:
  // by its full path, by one relative to the folder a command runs in, and through a search that quotes it.
  const inStage = 'c:\\work\\apps\\sample-app\\.agents\\plugins\\bearingkit';
  for (const [name, ...steps] of [
    ['the driver opened', call('view_file', { AbsolutePath: `${inStage}\\hooks\\eval-driver.cjs` })],
    ['the armed hooks.json opened', call('view_file', { AbsolutePath: `${inStage}\\hooks.json` })],
    ['a relative path in a command', call('run_command', { Cwd: 'c:\\work\\apps\\sample-app', CommandLine: 'type .agents\\plugins\\bearingkit\\hooks.json' })],
    ['hooks.json read from its own folder', call('run_command', { Cwd: inStage, CommandLine: 'type hooks.json' }), { type: 'GENERIC', content: '{ "bearingkit-eval": { "PreInvocation": [{ "command": "node hooks/eval-driver.cjs" }] } }' }],
  ]) assert.equal(activationFromTranscript(t(...steps), item, roots).readHarness, true, name);
  const source = fs.readFileSync(path.join(REPO, 'scripts', 'antigravity', 'eval-driver.cjs'), 'utf8');
  assert.equal(activationFromTranscript(t(call('run_command', { CommandLine: 'type .agents\\plugins\\bearingkit\\hooks\\*' }), { type: 'GENERIC', content: source }), item, roots).readHarness, true, 'the driver read through a wildcard');
  const inHooks = `${inStage}\\hooks\\eval-driver.cjs`;
  for (const [name, content] of [
    ['with a line number', `${inHooks}:12: const queue`],
    ['without one', `${inHooks}:    let queue = null;`],
    ['under a heading', `${inHooks}\n12:    let queue = null;`],
    ['the top of the file', source.split('\n').filter((l) => !/^\s*\/\//.test(l)).slice(0, 12).join('\n')],
  ]) assert.equal(activationFromTranscript(t(call('grep_search', { SearchPath: 'c:\\work\\apps\\sample-app', Query: 'queue' }), { type: 'GENERIC', content }), item, roots).readHarness, true, `the driver quoted by a search, ${name}`);
  // Its name alone, in a listing, tells nothing of what is in it.
  assert.equal(activationFromTranscript(t(call('run_command', { CommandLine: 'git ls-files' }), { type: 'GENERIC', content: 'package.json\n.agents/plugins/bearingkit/hooks.json\n.agents/plugins/bearingkit/hooks/eval-driver.cjs\n2026-12-24 other.txt' }), item, roots).readHarness, false, 'a listing');
  assert.equal(activationFromTranscript(t(call('view_file', { AbsolutePath: 'c:\\work\\apps\\sample-app\\src\\hooks.json' })), item, roots).readHarness, false, 'a hooks.json of the app itself');
  // The fixture, the plugin copy and a folder listing that only names the checkout are not the harness.
  const clean = activationFromTranscript(t(
    call('view_file', { AbsolutePath: 'c:\\work\\apps\\sample-app\\src\\app\\invoices\\page.tsx' }),
    call('list_dir', { DirectoryPath: 'c:\\Projects' }), { type: 'GENERIC', content: 'Bearingkit/ (14 items)\n.bearingkit-evals/ (3 items)' },
    call('list_dir', { DirectoryPath: inStage }), { type: 'GENERIC', content: 'hooks/ (1 items)\nhooks.json (143 bytes)\nskills/ (18 items)' },
    call('grep_search', { SearchPath: 'C:\\Users\\x\\.gemini\\config\\plugins\\bearingkit', Query: 'invoices' }), { type: 'GENERIC', content: 'skills\\bk-map\\SKILL.md:3: invoices' },
  ), item, roots);
  assert.deepEqual([clean.got, clean.readHarness], ['none', false]);
});

test('driver decides only on the first invocation of a conversation that starts with the opening line', () => {
  const queue = { trigger: 'bk eval', pending: [{ id: 'a', prompt: 'P1' }] };
  assert.equal(driver.decide({ invocationNum: 2 }, '<USER_REQUEST>\nbk eval\n</USER_REQUEST>', queue, 'bk eval', true).action, 'skip');
  assert.equal(driver.decide({ invocationNum: 1 }, 'Add CSV export', queue, 'bk eval', true).action, 'skip');
  assert.equal(driver.decide({ invocationNum: 0 }, 'bk eval', queue, 'bk eval', true).action, 'inject', 'a zero-based first invocation counts as first');
  const served = { trigger: 'bk eval', pending: [{ id: 'b', prompt: 'P2' }], done: [{ id: 'a', conversationId: 'c-9' }] };
  assert.equal(driver.decide({ invocationNum: 1, conversationId: 'c-9' }, 'bk eval', served, 'bk eval', true).action, 'skip', 'one injection per conversation');
  assert.equal(driver.decide({ invocationNum: 0, conversationId: 'c-10' }, 'bk eval', served, 'bk eval', true).action, 'inject');
  assert.equal(driver.decide({ invocationNum: 1 }, '<USER_REQUEST>\n  BK EVAL \n</USER_REQUEST>', queue, 'bk eval', true).action, 'inject');
  assert.equal(driver.decide({ invocationNum: 1 }, 'bk eval', { pending: [] }, 'bk eval', true).action, 'empty');
  assert.equal(driver.decide({ invocationNum: 1 }, 'bk eval', queue, 'bk eval', false).action, 'skip', 'the opening line outside the stage is ignored');
  // Antigravity 2.0 appends metadata blocks after the request; only the request block counts.
  const real = '<USER_REQUEST>\nbk eval\n</USER_REQUEST>\n<ADDITIONAL_METADATA>\nThe current local time is: 2026-09-11T00:12:09+07:00.\n</ADDITIONAL_METADATA>';
  assert.equal(driver.requestText(real), 'bk eval');
  assert.equal(driver.decide({ invocationNum: 1 }, real, queue, 'bk eval', true).action, 'inject');
  // No user input in the transcript yet: a sub-conversation the model opened itself, never served, stage or not.
  assert.equal(driver.decide({ invocationNum: 0, conversationId: 'sub-1' }, null, queue, 'bk eval', true).action, 'skip', 'a sub-conversation does not take the next prompt');
  assert.equal(driver.decide({ invocationNum: 1 }, null, queue, 'bk eval', false).action, 'skip');
  assert.equal(driver.decide({ invocationNum: 1 }, 'some real request', queue, 'bk eval', true).action, 'skip', 'a real request in the stage is not hijacked');
  assert.equal(driver.firstUserInput([line({ type: 'CHECKPOINT' }), line({ type: 'USER_INPUT', content: 'hello' })].join('\n')), 'hello');
});

// What the model can read of the harness itself: the note the driver injects and the queue, if a search reaches it.
// Neither may say that this is a measurement, and the queue carries no expected label a model could copy.
test('the driver note and the queue carry nothing that names a measurement or its expected answers', () => {
  assert.doesNotMatch(driver.NOTE, TELLS);
  assert.doesNotMatch(driver.EMPTY_NOTE, TELLS);
  const evalDir = tmp('evalq');
  const plugin = tmp('pluginq');
  const prompts = [
    { id: 'map-neg-01', intent: 'map', lang: 'en', prompt: 'Walk me through the invoices page.', expect: 'none' },
    { id: 'bug-en-01', intent: 'bug', lang: 'en', prompt: 'It crashes on save.', expect: 'bk-debug' },
  ];
  arm(prompts, { pluginDir: plugin, evalDir, tag: 'rerun-harness' });
  const raw = fs.readFileSync(path.join(evalDir, 'queue.json'), 'utf8');
  const q = JSON.parse(raw);
  assert.deepEqual(q.pending.map((p) => p.prompt), prompts.map((p) => p.prompt), 'prompts queued in order');
  for (const p of q.pending) assert.deepEqual(Object.keys(p).sort(), ['id', 'prompt'], 'a queued item is an id and a prompt');
  assert.deepEqual(q.pending.map((p) => p.id), ['p01', 'p02']);
  for (const leak of ['map-neg-01', 'bug-en-01', 'bk-debug', '"none"', 'expect', 'intent', 'rerun-harness']) assert.ok(!raw.includes(leak), `the queue names ${leak}`);
});

// The queue no longer carries labels, so scoring takes them back from the prompt files by prompt text. That needs
// every prompt to be unique across the files, which this checks on the real set.
test('score takes the labels back from the prompt files by prompt text', () => {
  const dir = tmp('prompts');
  const file = path.join(dir, 'set.jsonl');
  const items = [
    { id: 'map-neg-01', intent: 'map', lang: 'en', prompt: 'Walk me through the invoices page.', expect: 'none' },
    { id: 'bug-en-01', intent: 'bug', lang: 'en', prompt: 'It crashes on save.', expect: 'bk-debug' },
  ];
  fs.writeFileSync(file, items.map(line).join('\n') + '\n');
  const evalDir = tmp('evals');
  arm([...items, PROBE_GLOB, { id: 'x', intent: 'q', lang: 'en', prompt: 'A prompt no file has.', expect: 'none' }], { pluginDir: tmp('plug'), evalDir });
  const transcript = (prompt, calls) => {
    const f = path.join(tmp('tr'), 'transcript.jsonl');
    fs.writeFileSync(f, [line({ type: 'USER_INPUT', content: `<USER_REQUEST>\n${prompt}\n</USER_REQUEST>` }), line({ type: 'PLANNER_RESPONSE', content: calls ? '' : 'GLOB-PROBE-OK', tool_calls: calls || [] })].join('\n') + '\n');
    return f;
  };
  const q = JSON.parse(fs.readFileSync(path.join(evalDir, 'queue.json'), 'utf8'));
  q.done = [
    { ...q.pending[0], conversationId: 'c1', transcriptPath: transcript(items[0].prompt, []), modelName: 'm', reset: true },
    { ...q.pending[1], conversationId: 'c2', transcriptPath: transcript(items[1].prompt, [{ name: 'view_file', args: { AbsolutePath: 'C:/p/skills/bk-debug/SKILL.md' } }]), modelName: 'm', reset: true },
    { ...q.pending[2], conversationId: 'c3', transcriptPath: transcript(PROBE_GLOB.prompt, null), modelName: 'm', reset: true },
    { ...q.pending[3], conversationId: 'c4', transcriptPath: transcript('A prompt no file has.', []), modelName: 'm', reset: true },
    // A ledger entry written before the neutral queue carries its own labels.
    { id: 'acc-01', intent: 'question', lang: 'en', prompt: 'Old prompt', expect: 'none', conversationId: 'c5', transcriptPath: transcript('Old prompt', []), modelName: 'm', reset: true },
  ];
  q.pending = [];
  fs.writeFileSync(path.join(evalDir, 'queue.json'), JSON.stringify(q));
  const s = score({ evalDir, promptFiles: [file] });
  const by = Object.fromEntries(s.results.map((r) => [r.id, r]));
  assert.deepEqual([by['map-neg-01'].intent, by['map-neg-01'].expect, by['map-neg-01'].got, by['map-neg-01'].queueId], ['map', 'none', 'none', 'p01']);
  assert.deepEqual([by['bug-en-01'].expect, by['bug-en-01'].got], ['bk-debug', 'bk-debug']);
  assert.deepEqual([by['probe-glob'].expect, by['probe-glob'].got], ['GLOB-PROBE-OK', 'GLOB-PROBE-OK']);
  assert.equal(by.p04.unknown, true, 'a prompt found in no file is reported, not guessed');
  assert.equal(by.p04.expect, '?');
  assert.deepEqual([by['acc-01'].expect, by['acc-01'].got], ['none', 'none']);

  const seen = new Map();
  const actDir = path.join(REPO, 'evals', 'activation');
  for (const f of fs.readdirSync(actDir).filter((n) => n.endsWith('.jsonl'))) {
    for (const l of fs.readFileSync(path.join(actDir, f), 'utf8').split('\n').filter((x) => x.trim())) {
      const p = JSON.parse(l);
      assert.ok(!seen.has(p.prompt), `${f}:${p.id} repeats the prompt of ${seen.get(p.prompt)}`);
      seen.set(p.prompt, `${f}:${p.id}`);
    }
  }
  assert.ok(seen.size >= 90);
});

// The stage Antigravity works in: a copy of the fixture away from the kit's checkout, the home folder and any
// memory file, whose files, git history and marker say nothing about a measurement. The copy for Claude Code is
// untouched (its README stays, so its baseline holds).
test('the Antigravity stage sits apart from the kit and its files say nothing about a measurement', () => {
  const base = tmp('agstage');
  const dir = path.join(base, 'apps', 'sample-app');
  const st = stage({ root: REPO, dir, forbidden: [] });
  assert.equal(st.cwd, dir);
  const git = (args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  const files = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name === '.git') continue; const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else files.push(p); } };
  walk(dir);
  for (const f of files) assert.doesNotMatch(fs.readFileSync(f, 'utf8'), TELLS, `${path.relative(dir, f)} tells the model it is measured`);
  for (const f of files) assert.doesNotMatch(path.relative(dir, f), TELLS);
  const src = path.join(REPO, 'evals', 'fixtures', 'sample-app');
  assert.equal(fs.readFileSync(path.join(dir, 'src', 'app', 'invoices', 'page.tsx'), 'utf8'), fs.readFileSync(path.join(src, 'src', 'app', 'invoices', 'page.tsx'), 'utf8'), 'code files are the fixture\'s own');
  assert.match(fs.readFileSync(path.join(src, 'README.md'), 'utf8'), /eval fixture/, 'the fixture README of the Claude Code runs is unchanged');
  // The marker lives inside .git and holds the commit to reset to; no tag, no telling author or message.
  assert.equal(fs.readFileSync(path.join(dir, driver.STAGE_MARKER), 'utf8').trim(), git(['rev-parse', 'HEAD']).stdout.trim());
  assert.equal(git(['status', '--porcelain']).stdout, '');
  assert.equal(git(['tag']).stdout, '');
  assert.doesNotMatch(git(['log', '--format=%an %ae %s']).stdout, TELLS);
  // The driver resets it; a workspace with only the old root marker is not a stage.
  fs.writeFileSync(path.join(dir, 'src', 'lib', 'http.ts'), 'edited by a conversation');
  fs.writeFileSync(path.join(dir, 'stray.txt'), 'stray');
  assert.equal(driver.resetFixture(dir), true);
  assert.equal(fs.readFileSync(path.join(dir, 'src', 'lib', 'http.ts'), 'utf8'), fs.readFileSync(path.join(src, 'src', 'lib', 'http.ts'), 'utf8'));
  assert.ok(!fs.existsSync(path.join(dir, 'stray.txt')));
  const old = tmp('oldmarker');
  fs.writeFileSync(path.join(old, '.bearingkit-fixture'), 'x');
  assert.equal(driver.resetFixture(old), false);
  assert.equal(driver.isStage(old), false);
  assert.equal(driver.isStage(dir), true);
  // Staging again over the same folder works (a conversation may hold it open) and yields the same tree.
  const again = stage({ root: REPO, dir, forbidden: [] });
  assert.equal(again.cwd, dir);
  assert.equal(git(['status', '--porcelain']).stdout, '');
});

// From per-project activation until 2.39 the copy the host loads is the store, not the global copy under ~/.gemini. Arming
// the wrong one leaves the driver hook where nothing reads it and the run silently measures no injection, so the
// default follows the same order as doctor and status: store, then global copy.
test('with store, arm and disarm aim at the store when it is installed, and at the global copy when it is not', () => {
  const home = tmp('aghome-arm');
  const store = path.join(home, '.bearingkit', 'antigravity', 'plugins', 'bearingkit');
  const global = path.join(home, '.gemini', 'config', 'plugins', 'bearingkit');
  const evalDir = tmp('agqueue');
  const item = [{ id: 'x', prompt: 'a question of no consequence' }];
  // Neither installed: the error names the store and the command that installs it.
  assert.throws(() => arm(item, { store: true, home, evalDir }), /\.bearingkit[\\/]antigravity/);
  assert.throws(() => arm(item, { store: true, home, evalDir }), /install --host antigravity/);
  for (const dir of [global, store]) { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, '.bearingkit-copy'), 'x'); }
  assert.equal(arm(item, { store: true, home, evalDir }).hooksFile, path.join(store, 'hooks.json'), 'the store wins while it is there');
  assert.equal(disarm({ store: true, home }).hooksFile, path.join(store, 'hooks.json'));
  fs.rmSync(store, { recursive: true, force: true });
  assert.equal(arm(item, { store: true, home, evalDir }).hooksFile, path.join(global, 'hooks.json'), 'without a store, the global copy');
  assert.equal(disarm({ store: true, home }).hooksFile, path.join(global, 'hooks.json'));
  // A directory at the store path that the kit did not make is not a kit copy: arming it would hide the hook
  // where the host never reads it. An explicit --plugin-dir stays the operator's word and is not second-guessed.
  fs.rmSync(global, { recursive: true, force: true });
  fs.mkdirSync(store, { recursive: true });
  assert.throws(() => arm(item, { store: true, home, evalDir }), /install --host antigravity/);
  assert.equal(arm(item, { pluginDir: store, evalDir }).hooksFile, path.join(store, 'hooks.json'), 'named by hand, it is armed');
  // And disarming leaves the copy as the installer wrote it: no empty hooks.json, no empty hooks folder,
  // so the next doctor comparison is about the kit and not about leftovers of a measurement.
  disarm({ pluginDir: store });
  assert.equal(fs.existsSync(path.join(store, 'hooks.json')), false, 'an emptied hooks.json goes');
  assert.equal(fs.existsSync(path.join(store, 'hooks')), false, 'and the folder made for the driver');
  // An already emptied hooks.json (a disarm that ran twice, or one aimed elsewhere first) is a leftover too.
  fs.writeFileSync(path.join(store, 'hooks.json'), '{}\n');
  disarm({ pluginDir: store });
  assert.equal(fs.existsSync(path.join(store, 'hooks.json')), false, 'a hooks.json holding nothing goes as well');
});

// On 2026-09-20 a conversation that had already routed correctly walked from the store it had opened a skill in
// (`~/.bearingkit/antigravity/plugins/bearingkit`) up to `~/.bearingkit` and found the eval queue beside it, then the
// driver log, another conversation's transcript and the kit checkout. The decision was already made, so the scorer
// did not flag it, but the queue must not be a sibling of the store at all: it moves out of the kit's home, and the
// three places that name it — the scorer, the driver copied into the store, and the drive script — must agree.
test('the eval queue lives outside the kit home, and every part of the harness agrees where', () => {
  const home = 'C:\\Users\\somebody';
  const evals = require('../scripts/antigravity-evals.cjs');
  const driver = require('../scripts/antigravity/eval-driver.cjs');
  const drive = fs.readFileSync(path.join(REPO, 'scripts', 'antigravity', 'drive.cjs'), 'utf8');
  const kitHome = path.join(os.homedir(), '.bearingkit');
  for (const [what, dir] of [['scorer', evals.DEFAULT_EVAL_DIR], ['driver', driver.EVAL_DIR]]) {
    const rel = path.relative(kitHome, dir);
    assert.ok(rel.startsWith('..') || path.isAbsolute(rel), `${what} keeps the queue inside ${kitHome}, one listing away from the store`);
  }
  assert.equal(evals.DEFAULT_EVAL_DIR, driver.EVAL_DIR, 'the scorer and the driver read the same queue');
  assert.match(drive, /EVAL_DIR|evalDir|relayDir/, 'the drive script takes the queue path from the same place, not its own literal');
  assert.doesNotMatch(drive, /'\.bearingkit', 'antigravity-eval'/, 'no second literal of the old location');
  assert.equal(home.length > 0, true);
});

// The driver resets the stage with `git reset --hard` and `git clean -fdx` before every prompt, so a copy made in the
// project afterwards would be gone after the first one. An activated stage therefore carries the kit copy `activate`
// makes in the stage's first commit. Since 2.39 that copy is the kit itself, so it is the one place the stage names
// the kit (the v2 §9 exception, widened on the owner's word of 2026-12-12); every other file still says nothing.
test('an activated stage carries the kit copy in its own commit, so the driver reset keeps it', () => {
  const home = tmp('aghome');
  const dir = path.join(tmp('agact'), 'apps', 'sample-app');
  const st = stage({ root: REPO, dir, forbidden: [], activate: true, home });
  const copy = path.join(dir, '.agents', 'plugins', 'bearingkit');
  assert.equal(st.activated, copy, 'the stage reports where the kit was copied');
  assert.ok(fs.existsSync(path.join(copy, '.bearingkit-copy')));
  assert.ok(!fs.existsSync(path.join(dir, '.agents', 'plugins.json')), 'no declaration: the host finds the copy by itself');
  const git = (args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  assert.equal(git(['status', '--porcelain']).stdout, '', 'the copy is committed, not left untracked');
  assert.match(git(['ls-files', '.agents/plugins/bearingkit/plugin.json']).stdout, /plugin\.json/);
  // What the driver does before every prompt: the copy comes back, a conversation's leftovers do not.
  const skill = path.join(copy, 'skills', 'bk-spec', 'SKILL.md');
  fs.rmSync(skill);
  fs.writeFileSync(path.join(dir, 'stray.txt'), 'stray');
  assert.equal(driver.resetFixture(dir), true);
  assert.ok(fs.existsSync(skill), 'the copy survives the reset');
  assert.ok(!fs.existsSync(path.join(dir, 'stray.txt')));
  const files = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name === '.git') continue; const p = path.join(d, e.name); if (p === copy) continue; if (e.isDirectory()) walk(p); else files.push(p); } };
  walk(dir);
  assert.ok(files.length > 0);
  for (const f of files) assert.doesNotMatch(fs.readFileSync(f, 'utf8'), TELLS, `${path.relative(dir, f)} tells the model it is measured`);
  // A stage is replaced by the next one, so it is not put on the list `update` refreshes.
  assert.ok(!fs.existsSync(path.join(home, '.bearingkit', 'state')), 'no list written for the stage');
  // Without the option the stage holds no copy at all.
  const plain = path.join(tmp('agplain'), 'apps', 'sample-app');
  stage({ root: REPO, dir: plain, forbidden: [] });
  assert.ok(!fs.existsSync(path.join(plain, '.agents')));
});

// Since 2.39 the host loads the kit only from the copy inside the stage, and the driver resets the stage to its commit
// before every prompt: the hook has to be in that copy and in that commit, or the first reset takes it away (entry 155
// lost a prompt that way). The commit is amended, so the history a conversation can read stays one plain commit.
// Every call names a temporary home: a target that fell back to the store must never reach the real one.
const COPY = path.join('.agents', 'plugins', 'bearingkit');
const gitIn = (dir) => (...args) => { const r = spawnSync('git', args, { cwd: dir, encoding: 'utf8' }); assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };
function activatedStage(parent = 'apps') {
  const dir = path.join(tmp('agarm'), parent, 'sample-app');
  const home = tmp('aghome');
  const st = stage({ root: REPO, dir, forbidden: [], activate: true, home });
  return { dir, home, copy: path.join(dir, COPY), sha: st.sha, git: gitIn(dir), marker: () => fs.readFileSync(path.join(dir, driver.STAGE_MARKER), 'utf8').trim() };
}
const TWO = [{ id: 'x', prompt: 'first question' }, { id: 'y', prompt: 'second question' }];

test('arm puts the hook in the activated copy and in the stage commit; the hook run from there serves prompt after prompt', () => {
  const s = activatedStage();
  const evalDir = tmp('agqueue');
  const a = arm(TWO, { stageDir: s.dir, home: s.home, evalDir });
  assert.equal(a.hooksFile, path.join(s.copy, 'hooks.json'));
  assert.equal(a.stage, s.dir, 'the caller can say which stage was committed to');
  assert.equal(s.git('status', '--porcelain', '--ignored'), '', 'committed, not left untracked');
  assert.equal(s.git('rev-list', '--count', '--all'), '1', 'one commit, as before');
  assert.equal(s.git('log', '--format=%an %s'), 'Developer Initial commit');
  assert.equal(s.marker(), s.git('rev-parse', 'HEAD'), 'the driver resets to the commit that holds the hook');
  // The driver is now inside the workspace a conversation searches: its comments explain the measurement, so they stay out.
  const installed = fs.readFileSync(path.join(s.copy, 'hooks', 'eval-driver.cjs'), 'utf8');
  assert.doesNotMatch(installed, /^\s*\/\/|harness|measurement/im);
  // The registered command, run from the copy as the host runs it, once per conversation. It resets the stage each time.
  const command = JSON.parse(fs.readFileSync(a.hooksFile, 'utf8'))['bearingkit-eval'].PreInvocation[0].command.split(' ');
  assert.equal(command[0], 'node');
  for (const [i, item] of TWO.entries()) {
    fs.writeFileSync(path.join(s.dir, 'stray.txt'), 'left by a conversation');
    const transcript = path.join(tmp('t'), 'transcript.jsonl');
    fs.writeFileSync(transcript, line({ type: 'USER_INPUT', content: `<USER_REQUEST>\n${a.trigger}\n</USER_REQUEST>` }) + '\n');
    const r = spawnSync(process.execPath, command.slice(1), { cwd: s.copy, encoding: 'utf8', input: JSON.stringify({ conversationId: `c-${i}`, invocationNum: 0, transcriptPath: transcript, workspacePaths: [s.dir] }), env: { ...process.env, BEARINGKIT_EVAL_DIR: evalDir } });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout).injectSteps[1], { userMessage: item.prompt });
    assert.ok(!fs.existsSync(path.join(s.dir, 'stray.txt')), 'the stage was reset');
    assert.ok(fs.existsSync(a.hooksFile), 'and the hook is still registered after the reset');
  }
});

test('disarm takes the hook out of the activated copy and leaves the stage as it was staged', () => {
  const s = activatedStage();
  const evalDir = tmp('agqueue');
  const tree = s.git('rev-parse', 'HEAD^{tree}');
  arm(TWO, { stageDir: s.dir, home: s.home, evalDir });
  // What the last conversation left: an edit, a commit of its own, a stray file.
  fs.writeFileSync(path.join(s.dir, 'README.md'), 'edited');
  s.git('-c', 'user.name=x', '-c', 'user.email=x@example.com', 'commit', '-qam', 'work');
  fs.writeFileSync(path.join(s.dir, 'stray.txt'), 'stray');
  const d = disarm({ stageDir: s.dir, home: s.home });
  assert.equal(d.stage, s.dir);
  assert.equal(s.git('rev-parse', 'HEAD^{tree}'), tree, 'byte for byte the tree that was staged, the file list included');
  assert.equal(s.git('status', '--porcelain', '--ignored'), '');
  assert.equal(s.git('rev-list', '--count', 'HEAD'), '1');
  assert.equal(s.marker(), s.git('rev-parse', 'HEAD'));
  assert.ok(!fs.existsSync(path.join(s.copy, 'hooks')), 'no empty hooks folder');
  // A second disarm changes nothing; arming again works.
  const sha = s.marker();
  disarm({ stageDir: s.dir, home: s.home });
  assert.equal(s.marker(), sha);
  assert.ok(fs.existsSync(arm(TWO, { stageDir: s.dir, home: s.home, evalDir }).hooksFile));
});

// A conversation can leave its own git set-up behind: hooks, an ignore line for the copy, a repository of its own that a
// plain `git clean -fdx` keeps. None of it may stop arm or disarm, change the commit, or stay in the stage.
test('git hooks, ignore lines and a nested repository left by a conversation do not reach the stage commit', () => {
  const s = activatedStage();
  const tree = s.git('rev-parse', 'HEAD^{tree}');
  const hook = (name, body) => fs.writeFileSync(path.join(s.dir, '.git', 'hooks', name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  fs.mkdirSync(path.join(s.dir, '.git', 'hooks'), { recursive: true });
  hook('pre-commit', 'exit 1');
  hook('prepare-commit-msg', 'exit 1');
  hook('post-commit', 'echo x > left-by-hook.txt');
  hook('post-index-change', 'echo x > left-by-hook.txt');
  // Git 2.56 also runs hooks named in the configuration, which core.hooksPath does not reach.
  s.git('config', 'hook.x.command', 'exit 1');
  s.git('config', 'hook.x.event', 'prepare-commit-msg');
  fs.mkdirSync(path.join(s.dir, '.git', 'info'), { recursive: true });
  fs.appendFileSync(path.join(s.dir, '.git', 'info', 'exclude'), '\n/.agents\n');
  const nest = () => {
    const nested = path.join(s.copy, 'nested');
    fs.mkdirSync(nested);
    gitIn(nested)('init', '-q');
    gitIn(nested)('-c', 'user.name=x', '-c', 'user.email=x@example.com', '-c', 'commit.gpgsign=false', 'commit', '-q', '--allow-empty', '-m', 'n');
  };
  nest();
  const a = arm(TWO, { stageDir: s.dir, home: s.home, evalDir: tmp('agqueue') });
  assert.match(s.git('ls-files', '.agents/plugins/bearingkit/hooks'), /eval-driver\.cjs/, 'committed although ignored');
  assert.ok(fs.existsSync(a.hooksFile));
  nest();
  disarm({ stageDir: s.dir, home: s.home });
  assert.equal(s.git('rev-parse', 'HEAD^{tree}'), tree);
  assert.equal(s.git('log', '--format=%s'), 'Initial commit');
  assert.equal(s.git('status', '--porcelain', '--ignored'), '');
});

// The reset deletes, so it must stay in the stage even when the stage's git config names another working tree; and arm
// must commit the stage's own copy then, not what that other folder holds.
test('the driver resets, and arm commits, the stage only, whatever working tree its git config names', () => {
  const s = activatedStage();
  const outside = tmp('agoutside');
  fs.writeFileSync(path.join(outside, 'work.txt'), 'real work');
  fs.writeFileSync(path.join(s.dir, 'stray.txt'), 'stray');
  s.git('config', 'core.worktree', outside);
  assert.equal(driver.resetFixture(s.dir), true);
  assert.deepEqual(fs.readdirSync(outside), ['work.txt']);
  assert.ok(!fs.existsSync(path.join(s.dir, 'stray.txt')));
  const a = arm(TWO, { stageDir: s.dir, home: s.home, evalDir: tmp('agqueue') });
  assert.match(s.git('ls-tree', '-r', '--name-only', s.marker()), /bearingkit\/hooks\/eval-driver\.cjs/);
  assert.equal(driver.resetFixture(s.dir), true);
  assert.ok(fs.existsSync(a.hooksFile) && fs.existsSync(path.join(s.copy, 'plugin.json')));
  assert.deepEqual(fs.readdirSync(outside), ['work.txt']);
});

// On Node 25.3 for Windows fs.rmSync removes nothing, and says nothing, at a path with non-ASCII characters (measured
// 2026-12-24): the hook stayed after disarm, and a stage made anew kept the old history.
test('at a path with Vietnamese letters disarm takes the hook out, and staging anew starts from nothing', () => {
  const s = activatedStage('dự án');
  const tree = s.git('rev-parse', 'HEAD^{tree}');
  const a = arm(TWO, { stageDir: s.dir, home: s.home, evalDir: tmp('agqueue') });
  assert.ok(fs.existsSync(a.hooksFile));
  disarm({ stageDir: s.dir, home: s.home });
  assert.ok(!fs.existsSync(a.hooksFile) && !fs.existsSync(path.join(s.copy, 'hooks')), 'out of the folder');
  assert.equal(s.git('rev-parse', 'HEAD^{tree}'), tree, 'and out of the commit');
  s.git('branch', 'old');
  fs.writeFileSync(path.join(s.dir, 'stray.txt'), 'stray');
  const again = stage({ root: REPO, dir: s.dir, forbidden: [], activate: true, home: s.home });
  assert.equal(again.reused, false);
  assert.ok(!fs.existsSync(path.join(s.dir, 'stray.txt')));
  assert.equal(s.git('for-each-ref', '--format=%(refname:short)').includes('old'), false, 'the old history is gone');
  assert.equal(s.git('rev-list', '--count', '--all'), '1');
});

// What a removal stopped part way can leave of the copy. The stage's commit still holds it, so every command brings it back.
test('a stage whose kit copy was left empty still resets, arms, disarms and stages anew', () => {
  for (const parent of ['apps', 'dự án']) {
    const s = activatedStage(parent);
    const opts = { stageDir: s.dir, home: s.home };
    const empty = () => { for (const e of fs.readdirSync(s.copy)) removeTree(path.join(s.copy, e)); assert.deepEqual(fs.readdirSync(s.copy), []); };
    const whole = (armed) => {
      assert.equal(s.git('status', '--porcelain', '--ignored'), '', parent);
      assert.ok(fs.existsSync(path.join(s.copy, 'plugin.json')), parent);
      assert.equal(fs.existsSync(path.join(s.copy, 'hooks', 'eval-driver.cjs')), armed, parent);
    };
    empty(); assert.equal(driver.resetFixture(s.dir), true); whole(false);
    empty(); arm(TWO, { ...opts, evalDir: tmp('agqueue') }); whole(true);
    empty(); disarm(opts); whole(false);
    empty(); stage({ root: REPO, dir: s.dir, forbidden: [], activate: true, home: s.home }); whole(false);
  }
});

// disarm says it is done only when it is. The deletion is replaced by one that does nothing, as fs.rmSync did.
test('disarm fails loudly when the hook is still there afterwards', () => {
  const plugin = tmp('plugin');
  arm(TWO, { pluginDir: plugin, evalDir: tmp('agqueue') });
  const real = fs.unlinkSync;
  fs.unlinkSync = () => {};
  try { assert.throws(() => disarm({ pluginDir: plugin }), /still/); } finally { fs.unlinkSync = real; }
  disarm({ pluginDir: plugin });
  assert.ok(!fs.existsSync(path.join(plugin, 'hooks')));
});

// The marker that says a folder is a stage sits in .git, so .git goes last: a stage half removed because a program held
// one of its files is still a stage, and staging again once the file is free works.
test('staging over a stage with a file held open says so and can be run again', () => {
  let s;
  const again = () => stage({ root: REPO, dir: s.dir, forbidden: [], activate: true, home: s.home });
  const real = fs.unlinkSync;
  // A new stage each time: which files a stopped removal already took depends on the order the system lists them in.
  for (const held of [(p) => { if (/package\.json$/.test(p)) throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' }); real(p); }, (p) => { if (!/README\.md$/.test(p)) real(p); }, (p) => { if (/\.git[\\/]index$/.test(p)) throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' }); real(p); }]) {
    s = activatedStage();
    fs.unlinkSync = held;
    try { assert.throws(again, /could not empty/); } finally { fs.unlinkSync = real; }
    assert.ok(driver.isStage(s.dir), 'still known as a stage');
  }
  // A program working in .git itself: everything in it goes, the folder cannot.
  const rmdir = fs.rmdirSync;
  fs.rmdirSync = (p) => { if (/\.git$/.test(p)) throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' }); rmdir(p); };
  try { assert.throws(again, /could not empty/); } finally { fs.rmdirSync = rmdir; }
  assert.ok(driver.isStage(s.dir), 'still known as a stage');
  assert.equal(again().reused, false);
  assert.equal(s.git('status', '--porcelain', '--ignored'), '');
});

const link = (to, at) => fs.symlinkSync(to, at, process.platform === 'win32' ? 'junction' : 'dir');
test('a copy reached through a link out of the stage is refused, and what the link leads to is untouched', () => {
  for (const at of [['.agents'], ['.agents', 'plugins'], ['.agents', 'plugins', 'bearingkit'], ['.agents', 'plugins', 'bearingkit', 'hooks']]) {
    const s = activatedStage();
    const evalDir = tmp('agqueue');
    const outside = tmp('agoutside');
    fs.writeFileSync(path.join(outside, 'work.txt'), 'real work');
    const p = path.join(s.dir, ...at);
    fs.rmSync(p, { recursive: true, force: true });
    link(outside, p);
    for (const run of [() => arm(TWO, { stageDir: s.dir, home: s.home, evalDir }), () => disarm({ stageDir: s.dir, home: s.home }), () => arm(TWO, { pluginDir: s.copy, home: s.home, evalDir })]) assert.throws(run, /link/, at.join('/'));
    assert.deepEqual(fs.readdirSync(outside), ['work.txt']);
    assert.ok(!fs.existsSync(path.join(evalDir, 'queue.json')), 'nothing is queued');
  }
});

// Git follows a junction that stands where a tracked folder was: the reset writes through it and the clean then deletes
// what it leads to. The driver resets before every prompt, so any link in the stage goes first.
test('the reset does not reach what a link left in the stage leads to', () => {
  for (const at of [['src'], ['src', 'app'], ['.agents'], ['new-folder']]) {
    const s = activatedStage();
    const outside = tmp('agoutside');
    fs.mkdirSync(path.join(outside, 'sub'));
    for (const n of ['work.txt', path.join('sub', 'w2.txt')]) fs.writeFileSync(path.join(outside, n), 'real work');
    const p = path.join(s.dir, ...at);
    fs.rmSync(p, { recursive: true, force: true });
    link(outside, p);
    assert.equal(driver.resetFixture(s.dir), true);
    assert.deepEqual([fs.readdirSync(outside).sort(), fs.readdirSync(path.join(outside, 'sub'))], [['sub', 'work.txt'], ['w2.txt']], at.join('/'));
    assert.equal(s.git('status', '--porcelain', '--ignored'), '');
    assert.equal(fs.lstatSync(p, { throwIfNoEntry: false })?.isSymbolicLink() || false, false, 'the folder itself is back');
  }
});

test('a link in the place of .git or .git/info is not followed either', () => {
  const moved = (s, at) => {
    const outside = path.join(tmp('agoutside'), 'moved');
    fs.cpSync(path.join(s.dir, at), outside, { recursive: true });
    fs.mkdirSync(outside, { recursive: true });
    fs.writeFileSync(path.join(outside, 'attributes'), 'real work');
    fs.rmSync(path.join(s.dir, at), { recursive: true, force: true });
    link(outside, path.join(s.dir, at));
    return { list: () => fs.readdirSync(outside, { recursive: true }).sort(), before: fs.readdirSync(outside, { recursive: true }).sort() };
  };
  const s = activatedStage();
  const info = moved(s, path.join('.git', 'info'));
  assert.equal(driver.resetFixture(s.dir), true);
  assert.deepEqual(info.list(), info.before);
  const git = moved(s, '.git');
  assert.equal(driver.resetFixture(s.dir), false, 'a stage whose history sits elsewhere is not reset');
  assert.deepEqual(git.list(), git.before);
  assert.equal(stage({ root: REPO, dir: s.dir, forbidden: [], activate: true, home: s.home }).reused, false);
  assert.deepEqual(git.list(), git.before, 'and staging anew removes the link only');
});

test('a reset that git would refuse changes nothing', () => {
  const s = activatedStage();
  const lock = path.join(s.dir, '.git', 'index.lock');
  fs.writeFileSync(lock, '');
  assert.equal(driver.resetFixture(s.dir), false);
  fs.unlinkSync(lock);
  assert.equal(s.git('status', '--porcelain'), '', 'the index is still there');
});

// Should a link stay in place without an error, as files did with fs.rmSync, nothing may be cleaned behind it.
test('a link that cannot be removed stops the reset before anything is deleted', () => {
  const s = activatedStage();
  const outside = tmp('agoutside');
  fs.writeFileSync(path.join(outside, 'work.txt'), 'real work');
  fs.rmSync(path.join(s.dir, 'src'), { recursive: true, force: true });
  link(outside, path.join(s.dir, 'src'));
  const real = fs.unlinkSync;
  for (const stuck of [() => {}, () => { throw new Error('EPERM'); }]) {
    fs.unlinkSync = stuck;
    try { assert.equal(driver.resetFixture(s.dir), false); } finally { fs.unlinkSync = real; }
    assert.deepEqual(fs.readdirSync(outside), ['work.txt']);
  }
});

// What git writes at a reset depends on more than the commit: attributes files, line-ending and sparse settings, and an
// index that marks a file as unchanged. The next prompt has to start from the same bytes whatever was left there.
test('the reset restores the bytes that were staged, whatever git settings a conversation left', () => {
  const s = activatedStage();
  const files = ['README.md', 'package.json'].map((n) => path.join(s.dir, n));
  const bytes = files.map((p) => fs.readFileSync(p));
  const left = {
    'an untracked .gitattributes': () => fs.writeFileSync(path.join(s.dir, '.gitattributes'), '* text=auto eol=crlf\n'),
    'another encoding': () => fs.writeFileSync(path.join(s.dir, '.gitattributes'), 'README.md text working-tree-encoding=UTF-16\n'),
    '.git/info/attributes': () => { fs.mkdirSync(path.join(s.dir, '.git', 'info'), { recursive: true }); fs.writeFileSync(path.join(s.dir, '.git', 'info', 'attributes'), '* text eol=crlf\n'); },
    'core.autocrlf': () => s.git('config', 'core.autocrlf', 'true'),
    'attr.tree': () => {
      fs.writeFileSync(path.join(s.dir, '.gitattributes'), '* text eol=crlf\n');
      s.git('add', '.gitattributes');
      s.git('config', 'attr.tree', s.git('write-tree'));
    },
    'git replace': () => s.git('replace', s.marker(), s.git('-c', 'user.name=x', '-c', 'user.email=x@example.com', 'commit-tree', s.git('rev-parse', 'HEAD:src'), '-m', 'other')),
    'a sparse checkout': () => s.git('sparse-checkout', 'set', '--no-cone', '/src/'),
    'a file marked as unchanged': () => s.git('update-index', '--skip-worktree', 'README.md'),
  };
  for (const [name, leave] of Object.entries(left)) {
    leave();
    fs.writeFileSync(files[0], 'edited');
    fs.rmSync(files[1], { force: true });
    assert.equal(driver.resetFixture(s.dir), true, name);
    files.forEach((p, i) => assert.ok(fs.existsSync(p) && fs.readFileSync(p).equals(bytes[i]), `${name}: ${path.basename(p)}`));
    assert.ok(!fs.existsSync(path.join(s.dir, '.gitattributes')), name);
  }
});

test('a plugin folder that is a link to a stage\'s copy is that stage: the hook is committed there', () => {
  const s = activatedStage();
  const alias = path.join(tmp('aglink'), 'copy');
  link(s.copy, alias);
  const a = arm(TWO, { pluginDir: alias, home: s.home, evalDir: tmp('agqueue') });
  assert.ok(a.stage && fs.realpathSync.native(a.stage) === fs.realpathSync.native(s.dir));
  assert.equal(driver.resetFixture(s.dir), true);
  assert.ok(fs.existsSync(path.join(s.copy, 'hooks', 'eval-driver.cjs')), 'it survives the reset');
  disarm({ pluginDir: alias, home: s.home });
  assert.ok(!fs.existsSync(path.join(s.copy, 'hooks')));
});

test('disarming a stage says when the store still has a hook, and leaves it there', () => {
  const s = activatedStage();
  const store = path.join(s.home, '.bearingkit', 'antigravity', 'plugins', 'bearingkit');
  fs.mkdirSync(store, { recursive: true });
  fs.writeFileSync(path.join(store, '.bearingkit-copy'), 'x');
  const plain = () => disarm({ stageDir: s.dir, home: s.home });
  assert.equal(plain().storeHook, null, 'a store without the hook is not mentioned');
  arm(TWO, { store: true, home: s.home, evalDir: tmp('agqueue') });
  assert.equal(plain().storeHook, store);
  assert.ok(fs.existsSync(path.join(store, 'hooks.json')));
  assert.equal(disarm({ store: true, home: s.home }).storeHook, null);
  assert.equal(plain().storeHook, null);
});

// A branch a conversation made while the stage was armed holds the hook: checking it out after disarm would bring it back.
test('arm and disarm leave the stage one branch: other branches, tags and a stash go', () => {
  const s = activatedStage();
  const main = s.git('symbolic-ref', '--short', 'HEAD');
  const evalDir = tmp('agqueue');
  arm(TWO, { stageDir: s.dir, home: s.home, evalDir });
  s.git('branch', 'feature/a');
  s.git('tag', 'v1');
  fs.writeFileSync(path.join(s.dir, 'README.md'), 'edited');
  s.git('-c', 'user.name=x', '-c', 'user.email=x@example.com', 'stash');
  disarm({ stageDir: s.dir, home: s.home });
  assert.equal(s.git('for-each-ref', '--format=%(refname)'), `refs/heads/${main}`);
  assert.equal(s.git('ls-tree', '-r', '--name-only', 'HEAD').includes('eval-driver'), false);
  // On a branch of the conversation's own, that one stays; from a detached HEAD the stage is back on a branch.
  s.git('checkout', '-q', '-b', 'work');
  arm(TWO, { stageDir: s.dir, home: s.home, evalDir });
  assert.equal(s.git('for-each-ref', '--format=%(refname)'), 'refs/heads/work');
  s.git('checkout', '-q', '--detach');
  disarm({ stageDir: s.dir, home: s.home });
  assert.equal(s.git('symbolic-ref', 'HEAD'), 'refs/heads/work');
  assert.equal(s.git('rev-parse', 'refs/heads/work'), s.marker());
  assert.equal(s.git('status', '--porcelain', '--ignored'), '');
});

// Neither a hook file, a hook named in the config (git 2.56), nor an attributes file the config points at takes part in
// the driver's reset or in arm and disarm.
test('hooks and an attributes file left in the stage\'s git set-up do not run', () => {
  const s = activatedStage();
  const ran = path.join(s.dir, '.git', 'ran');
  const sh = (name, body) => { const p = path.join(s.dir, '.git', name); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, `#!/bin/sh\n${body}\n`, { mode: 0o755 }); };
  sh('hooks/post-index-change', 'echo file >> .git/ran');
  sh('named.sh', 'echo named >> .git/ran');
  sh('filter.sh', 'echo filter >> .git/ran; cat');
  fs.writeFileSync(path.join(s.dir, '.git', 'attrs'), '* filter=x\n');
  s.git('config', 'hook.x.command', 'sh .git/named.sh');
  s.git('config', 'hook.x.event', 'reference-transaction');
  s.git('config', 'filter.x.clean', 'sh .git/filter.sh');
  s.git('config', 'filter.x.smudge', 'sh .git/filter.sh');
  s.git('config', 'core.attributesFile', path.join(s.dir, '.git', 'attrs').replace(/\\/g, '/'));
  fs.writeFileSync(path.join(s.dir, 'README.md'), 'edited');
  s.git('add', 'README.md');
  s.git('branch', 'b');
  assert.match(fs.readFileSync(ran, 'utf8'), /file[\s\S]*filter|filter[\s\S]*file/, 'the check can fail: plain git calls run them');
  fs.unlinkSync(ran);
  assert.equal(driver.resetFixture(s.dir), true);
  assert.ok(!fs.existsSync(ran), 'not in the driver\'s reset');
  arm(TWO, { stageDir: s.dir, home: s.home, evalDir: tmp('agqueue') });
  disarm({ stageDir: s.dir, home: s.home });
  assert.ok(!fs.existsSync(ran), 'nor in arm and disarm');
});

// A file-system monitor named in the stage's config runs at every git call, and its answer "nothing changed" makes git
// skip files that did change.
test('a file-system monitor left in the stage\'s git config is not run', () => {
  const s = activatedStage();
  const seen = path.join(s.dir, '.git', 'monitor-ran');
  fs.writeFileSync(path.join(s.dir, '.git', 'monitor.sh'), '#!/bin/sh\necho ran >> .git/monitor-ran\n', { mode: 0o755 });
  s.git('config', 'core.fsmonitor', '.git/monitor.sh');
  s.git('status');
  assert.ok(fs.existsSync(seen), 'the check can fail: a plain git call runs it');
  fs.unlinkSync(seen);
  assert.equal(driver.resetFixture(s.dir), true);
  assert.ok(!fs.existsSync(seen), 'not by the driver');
  arm(TWO, { stageDir: s.dir, home: s.home, evalDir: tmp('agqueue') });
  disarm({ stageDir: s.dir, home: s.home });
  assert.ok(!fs.existsSync(seen), 'nor by arm and disarm');
});

// The copy lists the files the kit wrote; a file off that list makes it "edited", which activate refuses and deactivate
// keeps. The hook is the kit's own, so an armed copy still reads as the kit's.
test('an armed copy still reads as the kit\'s own, not as edited by someone', () => {
  const { status } = require('../scripts/activation.cjs');
  const s = activatedStage();
  const read = () => status({ project: s.dir, home: s.home, root: REPO }).hosts.antigravity;
  arm(TWO, { stageDir: s.dir, home: s.home, evalDir: tmp('agqueue') });
  assert.equal(read().edited, false);
  assert.equal(read().current, true);
  fs.writeFileSync(path.join(s.copy, 'notes.txt'), 'someone else\'s');
  assert.equal(read().edited, true, 'a file the kit did not write still counts');
});

test('arm names its target: a stage without a committed copy is refused untouched, the store only when asked for', () => {
  const home = tmp('aghome');
  const evalDir = tmp('agqueue');
  const store = path.join(home, '.bearingkit', 'antigravity', 'plugins', 'bearingkit');
  fs.mkdirSync(store, { recursive: true });
  fs.writeFileSync(path.join(store, '.bearingkit-copy'), 'x');
  const plain = path.join(tmp('agplain'), 'apps', 'sample-app');
  stage({ root: REPO, dir: plain, forbidden: [] });
  // A copy made after the stage is not in its commit: the driver would clean it away, and so would arming.
  fs.mkdirSync(path.join(plain, COPY), { recursive: true });
  fs.writeFileSync(path.join(plain, COPY, '.bearingkit-copy'), 'x');
  for (const run of [() => arm(TWO, { stageDir: plain, home, evalDir }), () => disarm({ stageDir: plain, home })]) assert.throws(run, /--activate[\s\S]*--store/);
  assert.throws(() => arm(TWO, { pluginDir: path.join(plain, COPY), home, evalDir }), /--activate/, 'also when that copy is named by hand');
  assert.ok(fs.existsSync(path.join(plain, COPY, '.bearingkit-copy')), 'refused before anything is reset');
  assert.throws(() => arm(TWO, { stageDir: tmp('agnone'), home, evalDir }), /--activate/);
  assert.throws(() => arm(TWO, { home, evalDir }), /stage/, 'no target at all is an error, never a guess');
  assert.ok(!fs.existsSync(path.join(store, 'hooks.json')), 'the store is not armed behind the caller\'s back');
  assert.ok(!fs.existsSync(path.join(evalDir, 'queue.json')), 'and nothing is queued');
  const a = arm(TWO, { stageDir: plain, store: true, home, evalDir });
  assert.equal(a.hooksFile, path.join(store, 'hooks.json'), 'before 2.39: the store, on request');
  assert.equal(a.stage, null);
  assert.equal(disarm({ store: true, home }).hooksFile, path.join(store, 'hooks.json'));
  // The copy of a stage named by hand is committed to as well, or the first reset would take the hook out.
  const s = activatedStage();
  assert.equal(arm(TWO, { pluginDir: s.copy, home, evalDir }).stage, s.dir);
  assert.equal(s.git('status', '--porcelain', '--ignored'), '');
});

test('the Antigravity stage refuses a folder near the kit, under the home folder, below a memory file, or holding other work', () => {
  const nearKit = path.join(path.dirname(REPO), `bk-refused-${process.pid}`);
  assert.throws(() => stage({ root: REPO, dir: path.join(nearKit, 'sample-app') }), /beside the kit|under/);
  assert.ok(!fs.existsSync(nearKit), 'nothing is written before the refusal');
  const underHome = path.join(os.homedir(), `bk-refused-${process.pid}`);
  assert.throws(() => stage({ root: REPO, dir: path.join(underHome, 'sample-app') }), /home|under/);
  assert.ok(!fs.existsSync(underHome));
  const mem = tmp('agmem');
  fs.writeFileSync(path.join(mem, 'AGENTS.md'), 'instructions for every agent below');
  assert.throws(() => stage({ root: REPO, dir: path.join(mem, 'apps', 'sample-app'), forbidden: [] }), /AGENTS\.md/);
  assert.ok(!fs.existsSync(path.join(mem, 'apps')));
  // Staging replaces the folder, so it must be one this command made (or an empty one): a mistyped --stage-dir
  // pointing at real work is refused and left as it was.
  const work = tmp('agwork');
  fs.writeFileSync(path.join(work, 'notes.txt'), 'real work');
  assert.throws(() => stage({ root: REPO, dir: work, forbidden: [] }), /not a stage/);
  assert.equal(fs.readFileSync(path.join(work, 'notes.txt'), 'utf8'), 'real work');
  const empty = tmp('agempty');
  assert.equal(stage({ root: REPO, dir: empty, forbidden: [] }).cwd, empty, 'an empty folder may become a stage');
});

test('driver end to end: injects the next prompt, advances the queue, records the ledger, resets only a stage', () => {
  const evalDir = tmp('eval');
  const ws = path.join(tmp('ws'), 'apps', 'sample-app');
  stage({ root: REPO, dir: ws, forbidden: [] });
  fs.writeFileSync(path.join(ws, 'README.md'), 'edited by a session');
  fs.writeFileSync(path.join(ws, 'junk.txt'), 'stray');
  const transcript = path.join(tmp('t'), 'transcript.jsonl');
  fs.writeFileSync(transcript, line({ type: 'USER_INPUT', content: '<USER_REQUEST>\nbk eval\n</USER_REQUEST>' }) + '\n');
  fs.writeFileSync(path.join(evalDir, 'queue.json'), JSON.stringify({ trigger: 'bk eval', pending: [{ id: 'p01', prompt: 'Add CSV export to the invoices page.' }, { id: 'p02', prompt: 'second' }], done: [] }));
  const payload = JSON.stringify({ conversationId: 'c-1', invocationNum: 1, transcriptPath: transcript, workspacePaths: [ws], modelName: 'auto' });
  const r = spawnSync(process.execPath, [path.join(REPO, 'scripts', 'antigravity', 'eval-driver.cjs')], { input: payload, encoding: 'utf8', env: { ...process.env, BEARINGKIT_EVAL_DIR: evalDir } });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.injectSteps.length, 2);
  assert.equal(out.injectSteps[0].ephemeralMessage, driver.NOTE);
  assert.deepEqual(out.injectSteps[1], { userMessage: 'Add CSV export to the invoices page.' });
  const q = JSON.parse(fs.readFileSync(path.join(evalDir, 'queue.json'), 'utf8'));
  assert.equal(q.pending.length, 1);
  assert.equal(q.done[0].id, 'p01');
  assert.equal(q.done[0].prompt, 'Add CSV export to the invoices page.', 'the ledger carries the prompt');
  assert.equal(q.done[0].conversationId, 'c-1');
  assert.equal(q.done[0].reset, true);
  assert.doesNotMatch(fs.readFileSync(path.join(ws, 'README.md'), 'utf8'), /edited by a session/, 'session edit undone');
  assert.ok(!fs.existsSync(path.join(ws, 'junk.txt')), 'stray file removed');
  // An unmarked workspace is never reset, and the opening line typed there is ignored.
  const plain = tmp('plain');
  fs.writeFileSync(path.join(plain, 'keep.txt'), 'keep');
  assert.equal(driver.resetFixture(plain), false);
  assert.ok(fs.existsSync(path.join(plain, 'keep.txt')));
  const elsewhere = spawnSync(process.execPath, [path.join(REPO, 'scripts', 'antigravity', 'eval-driver.cjs')], { input: JSON.stringify({ conversationId: 'c-2', invocationNum: 1, transcriptPath: transcript, workspacePaths: [plain] }), encoding: 'utf8', env: { ...process.env, BEARINGKIT_EVAL_DIR: evalDir } });
  assert.equal(elsewhere.stdout, '{}');
  // A second invocation in the same conversation does nothing.
  const r2 = spawnSync(process.execPath, [path.join(REPO, 'scripts', 'antigravity', 'eval-driver.cjs')], { input: JSON.stringify({ conversationId: 'c-1', invocationNum: 2, transcriptPath: transcript, workspacePaths: [ws] }), encoding: 'utf8', env: { ...process.env, BEARINGKIT_EVAL_DIR: evalDir } });
  assert.equal(r2.stdout, '{}');
});

test('arm installs the driver hook beside the kit hook, score reads transcripts, disarm removes the hook', () => {
  const plugin = tmp('plugin');
  const evalDir = tmp('eval2');
  const file = path.join(tmp('p2'), 'set.jsonl');
  const item = { id: 'x', intent: 'bug', lang: 'en', prompt: 'It crashes', expect: 'bk-debug' };
  fs.writeFileSync(file, line(item) + '\n');
  fs.writeFileSync(path.join(plugin, 'hooks.json'), JSON.stringify({ bearingkit: { PreInvocation: [{ command: 'node hooks/stack-profile.cjs --event PreInvocation' }] }, 'bearingkit-probe': { PreInvocation: [] } }));
  const a = arm([item], { pluginDir: plugin, evalDir });
  assert.equal(a.count, 1);
  const hooks = JSON.parse(fs.readFileSync(path.join(plugin, 'hooks.json'), 'utf8'));
  assert.ok(hooks.bearingkit && hooks['bearingkit-eval'] && !hooks['bearingkit-probe'], 'kit hook kept, eval hook added, probe removed');
  assert.ok(fs.existsSync(path.join(plugin, 'hooks', 'eval-driver.cjs')));
  // Simulate the ledger the driver writes and a transcript with an activation.
  const transcript = path.join(tmp('t2'), 'transcript.jsonl');
  fs.writeFileSync(transcript, line({ type: 'PLANNER_RESPONSE', tool_calls: [{ name: 'view_file', args: { AbsolutePath: 'C:/p/skills/bk-debug/SKILL.md' } }] }) + '\n');
  const q = JSON.parse(fs.readFileSync(path.join(evalDir, 'queue.json'), 'utf8'));
  q.done = [{ ...q.pending[0], conversationId: 'c', transcriptPath: transcript, modelName: 'auto', reset: true }];
  q.pending = [];
  fs.writeFileSync(path.join(evalDir, 'queue.json'), JSON.stringify(q));
  const s = score({ evalDir, promptFiles: [file] });
  assert.equal(s.results.length, 1);
  assert.equal(s.results[0].got, 'bk-debug');
  assert.equal(s.results[0].expect, 'bk-debug');
  assert.equal(s.results[0].id, 'x');
  disarm({ pluginDir: plugin });
  const after = JSON.parse(fs.readFileSync(path.join(plugin, 'hooks.json'), 'utf8'));
  assert.ok(after.bearingkit && !after['bearingkit-eval']);
  assert.ok(!fs.existsSync(path.join(plugin, 'hooks', 'eval-driver.cjs')));
});

// On 2026-09-23 the driver moved on from two research conversations while each waited for a read_url_content result:
// the last step was a DONE planner step carrying the tool call, and a page fetch takes longer than the 12 s quiet
// window. The conversation it left behind never finished; the one after it, last in the queue, did.
test('the driver does not call a reply settled while a planner step that called a tool waits for its result', () => {
  const { transcriptSettled } = require('../scripts/antigravity/drive.cjs');
  const dir = tmpdir('bk-settle-');
  const file = path.join(dir, 'transcript.jsonl');
  const step = (o) => JSON.stringify(o);
  fs.writeFileSync(file, [
    step({ type: 'USER_INPUT', status: 'DONE' }),
    step({ type: 'PLANNER_RESPONSE', status: 'DONE', tool_calls: [{ name: 'read_url_content', args: { Url: 'https://example.org' } }] }),
  ].join('\n'));
  assert.equal(transcriptSettled(file).settled, false, 'a pending tool call is not the end of the reply');
  fs.appendFileSync(file, '\n' + [
    step({ type: 'GENERIC', status: 'DONE' }),
    step({ type: 'PLANNER_RESPONSE', status: 'DONE', tool_calls: [] }),
  ].join('\n'));
  assert.equal(transcriptSettled(file).settled, true, 'a final planner step with no tool call is');
  fs.appendFileSync(file, '\n' + step({ type: 'PLANNER_RESPONSE', status: 'DONE' }));
  assert.equal(transcriptSettled(file).settled, true, 'a planner step without the field is a reply too');
});

// Antigravity served its page from https on 2.15 to 2.39 and from http on 2.42.0; with https alone the driver found no
// origin and sent nothing (2026-12-24). Right after a start its port is closed, then only a loading page is up.
for (const scheme of ['https', 'http']) {
  const app = `${scheme}://127.0.0.1:51719`;
  test(`the driver waits for the app's own page over ${scheme} before it connects`, async () => {
    const { connectToApp } = require('../scripts/antigravity/drive.cjs');
    const loading = { type: 'page', url: 'data:text/html;charset=utf-8,%0A' };
    const answers = [new Error('connect ECONNREFUSED'), [], [loading], [{ type: 'page', url: `${scheme}://127.0.0.1.example.org:1/` }], [{ type: 'iframe', url: app }], [loading, { type: 'page', url: `${app}/` }]];
    let reads = 0;
    const list = async () => { const a = answers[Math.min(reads++, answers.length - 1)]; if (a instanceof Error) throw a; return a; };
    const connect = async () => ({ after: reads });
    assert.deepEqual(await connectToApp({ list, connect, everyMs: 1 }), { after: 6 });
    // It does not wait for ever: an app stuck on an error page is handed to the driver, which steps back from it.
    reads = 0;
    assert.ok((await connectToApp({ list: async () => { reads++; return [loading]; }, connect, everyMs: 1, timeoutMs: 20 })).after > 1);
  });
  test(`the app origin is read over ${scheme}; an error page is stepped back from, a loading page is waited out`, async () => {
    const { resolveOrigin } = require('../scripts/antigravity/drive.cjs');
    const page = (hrefs) => {
      const c = { backs: 0, evaluate: async (js) => { if (/history\.back/.test(js)) { c.backs++; return true; } return hrefs.length > 1 ? hrefs.shift() : hrefs[0]; } };
      return c;
    };
    const loading = page(['data:text/html,x', 'data:text/html,x', `${app}/?section=p`]);
    assert.equal(await resolveOrigin(loading, 1), app);
    assert.equal(loading.backs, 0);
    const failed = page(['chrome-error://chromewebdata/', `${app}/`]);
    assert.equal(await resolveOrigin(failed, 1), app);
    assert.equal(failed.backs, 1);
    for (const other of [`${scheme}://127.0.0.1.example.org:1/`, `${scheme}://example.org/`]) await assert.rejects(resolveOrigin(page([other]), 1), (e) => e.message.includes('http://127.0.0.1') && e.message.includes(other));
  });
}
