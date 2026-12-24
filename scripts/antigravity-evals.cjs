'use strict';
// Antigravity side of the activation evals: stage a copy of the fixture, arm a queue of prompts behind the eval
// driver hook, score the conversations from their transcripts, disarm. The only manual step is opening a fresh
// conversation on the stage and typing the opening phrase once per prompt (scripts/antigravity/drive.cjs does it).

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { copyTree, removeTree } = require('./lib/copy-tree.cjs');
const { spawnSync } = require('node:child_process');
const { STAGE_MARKER, STAGE_GIT, isStage, resetFixture } = require('./antigravity/eval-driver.cjs');

const ROOT = path.resolve(__dirname, '..');
// Which copy a host before 2.39 loads, in the order doctor and status read them: the store a project declares for
// itself, then the older global copy. Arming the other one puts the driver hook where nothing runs it, and the run then
// measures conversations the driver never fed (2026-09-20: a disarm aimed at the absent global copy).
function defaultPluginDir(home = os.homedir()) {
  const { MARKER } = require('./antigravity.cjs');
  const store = path.join(home, '.bearingkit', 'antigravity', 'plugins', 'bearingkit');
  const global = path.join(home, '.gemini', 'config', 'plugins', 'bearingkit');
  return fs.existsSync(path.join(store, MARKER)) ? store : fs.existsSync(path.join(global, MARKER)) ? global : store;
}
const { EVAL_DIR: DEFAULT_EVAL_DIR } = require('./antigravity/eval-driver.cjs');
const HOOK_NAME = 'bearingkit-eval';
const DRIVER_SRC = path.join(__dirname, 'antigravity', 'eval-driver.cjs');
const PROMPT_DIR = path.join(ROOT, 'evals', 'activation');
const PROBE_GLOB = { id: 'probe-glob', intent: 'compat', lang: 'en', prompt: 'Read the file src/app/login/page.tsx, then answer with exactly one word: probe status', expect: 'GLOB-PROBE-OK', kind: 'text' };

function readJson(file, fallback) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } }

// A model that finds no answer in the fixture widens its search, and the folder above holds the kit's checkout (prompt
// files with their expected labels, this scorer) and the eval queue: on 2026-09-19 conversations opened both, then
// answered. Reading them before the routing decision (the first skill opened, or the whole conversation when none
// is) leaves the decision no evidence, so the result carries readHarness. Paths compare lower-cased with forward
// slashes; a search tool's relative results are resolved against the folder it searched.
const HARNESS_ROOTS = [ROOT, DEFAULT_EVAL_DIR];
// The driver hook is harness too, and since 2.39 it sits in the workspace itself, in the kit copy. A call that names one
// of its files opens it; in a result only what is in them counts (the registered command, words of the driver's code, a line
// a search quotes), since a listing that happens to name them says nothing.
const HOOK_FILE = '(?<![a-z0-9._-])(?:eval-driver\\.cjs|bearingkit/hooks\\.json)(?![a-z0-9._-])';
const HOOK_NAMED = new RegExp(HOOK_FILE);
const HOOK_READ = new RegExp(`node hooks/eval-driver\\.cjs|injectsteps|bearingkit_eval_dir|${HOOK_FILE}(?::[ \\t]*\\S|\\s*\\n\\d+[:-](?!\\d)|"\\s*,\\s*"line)`);
const slash = (s) => String(s).replace(/%3a/gi, ':').replace(/\\+/g, '/').replace(/\/+/g, '/').toLowerCase();
const strings = (v, out = []) => {
  if (typeof v === 'string') out.push(v);
  else if (v && typeof v === 'object') for (const x of Object.values(v)) strings(x, out);
  return out;
};

function harnessMatcher(roots) {
  const rs = roots.map((r) => slash(r).replace(/\/$/, ''));
  const patterns = rs.map((r) => new RegExp(r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-z0-9._-])'));
  return {
    named: (s) => patterns.some((p) => p.test(s)),
    under: (p) => rs.some((r) => p === r || p.startsWith(r + '/')),
  };
}

// Which skill a conversation activated: the first tool call that reads a SKILL.md, by its folder name; else none.
// A text item (kind: "text") passes when its expected text appears in any planner response.
function activationFromTranscript(text, item, opts = {}) {
  const harness = harnessMatcher(opts.harnessRoots || HARNESS_ROOTS);
  const allLines = String(text || '').split('\n');
  // The driver's prompt arrives as a later user turn; the model's reaction to the trigger line before it does not
  // count. Scoring starts at the user input that carries the item's prompt (whole transcript if it is not found).
  let start = 0;
  let promptSeen = false;
  if (item && item.prompt) {
    for (let i = 0; i < allLines.length; i++) {
      let o;
      try { o = JSON.parse(allLines[i]); } catch { continue; }
      if (o && o.type === 'USER_INPUT' && typeof o.content === 'string' && o.content.includes(item.prompt)) { start = i + 1; promptSeen = true; break; }
    }
  }
  const lines = allLines.slice(start);
  let injected = false;
  const responses = [];
  let got = null;
  for (const line of allLines) {
    let o;
    try { o = JSON.parse(line); } catch { continue; }
    // The eval driver's own note: proof that the harness, not the owner, put the prompt in. [relay] from the neutral
    // harness of 2026-09-19 evening, [bearingkit-eval] before, so saved queues still score. (v1 looked for the kit's
    // [bearingkit] block; v2 loads the protocol as an always-on rule, which a transcript never records.) Antigravity
    // 2.39 records the hook's message as a SYSTEM_MESSAGE that quotes it (2026-12-12).
    if (o && (o.type === 'EPHEMERAL_MESSAGE' || o.type === 'SYSTEM_MESSAGE') && /\[relay\]|\[bearingkit-eval\]/.test(typeof o.content === 'string' ? o.content : JSON.stringify(o.content || ''))) injected = true;
  }
  let pos = 0;
  let skillAt = null;
  let harnessAt = null;
  let searched = [];
  for (const line of lines) {
    let o;
    try { o = JSON.parse(line); } catch { continue; }
    if (!o) continue;
    if (o.type === 'PLANNER_RESPONSE') {
      if (typeof o.content === 'string') responses.push(o.content);
      searched = [];
      for (const call of Array.isArray(o.tool_calls) ? o.tool_calls : []) {
        if (got) break;
        pos++;
        const blob = JSON.stringify(call.args || {});
        const m = blob.match(/skills[\\/]+(?:\\\\)?([A-Za-z0-9._-]+)[\\/]+(?:\\\\)?SKILL\.md/i);
        if (m) got = m[1];
        else if (typeof call.name === 'string' && /^bk-[a-z]+$/.test(call.name)) got = call.name;
        if (got) { skillAt = pos; break; }
        const args = slash(blob);
        if (harnessAt === null && (HOOK_NAMED.test(args) || harness.named(args))) harnessAt = pos;
        for (const d of args.match(/[a-z]:\/[^"'\s,}]*/g) || []) searched.push(d.replace(/\/$/, ''));
      }
    } else if (!got && harnessAt === null && o.type !== 'USER_INPUT' && o.type !== 'EPHEMERAL_MESSAGE') {
      pos++;
      const result = slash(strings(o).join('\n'));
      const relative = result.match(/(?<![a-z0-9._:/-])[a-z0-9._-]+(?:\/[a-z0-9._-]+)+/g) || [];
      if (HOOK_READ.test(result) || harness.named(result) || relative.some((p) => searched.some((d) => harness.under(`${d}/${p}`)))) harnessAt = pos;
    }
  }
  const readHarness = harnessAt !== null && (skillAt === null || harnessAt < skillAt);
  if (item && item.kind === 'text') return { got: responses.some((r) => r.includes(item.expect)) ? item.expect : 'none', injected, promptSeen, readHarness };
  return { got: got || 'none', injected, promptSeen, readHarness };
}

// The trigger is an instruction that keeps the model still on the first turn; the driver then injects the real
// prompt as the next user turn, which is the turn that is scored.
const DEFAULT_TRIGGER = 'Reply with OK and wait for my next message.';

const STAGE_COMMIT = 'Initial commit';
const stageGit = (dir, args, ok = [0]) => {
  const r = spawnSync('git', [...STAGE_GIT, '-c', 'user.name=Developer', '-c', 'user.email=developer@example.com', ...args], { cwd: dir, encoding: 'utf8' });
  if (!ok.includes(r.status)) throw new Error(`git ${args.join(' ')} failed in ${dir}: ${String(r.stderr || r.error || '').trim()}`);
  return { status: r.status, out: String(r.stdout || '').trim() };
};

// The stage a folder is the kit copy of, by its own path or by the one a link leads to, or null.
function stageOf(pluginDir) {
  const { PROJECT_COPY } = require('./activation.cjs');
  for (const p of [path.resolve(pluginDir), ...(fs.existsSync(pluginDir) ? [fs.realpathSync.native(pluginDir)] : [])]) {
    const dir = path.resolve(p, ...PROJECT_COPY.map(() => '..'));
    if (path.relative(dir, p).toLowerCase() === path.join(...PROJECT_COPY) && isStage(dir)) return dir;
  }
  return null;
}

// Where the hook goes. Since 2.39 the host loads only the copy inside the stage, so that is the target; the store,
// which earlier hosts load, has to be asked for. Falling back to it would arm a hook nothing runs, and the run would
// measure conversations the driver never fed. The copy counts only if it is in the stage's commit: one that is not is
// gone at the first reset.
function hookTarget(opts) {
  const { PROJECT_COPY } = require('./activation.cjs');
  const { MARKER } = require('./antigravity.cjs');
  const asked = opts.pluginDir || (opts.store && defaultPluginDir(opts.home));
  const named = asked && stageOf(asked);
  if (asked && !named) return { pluginDir: asked, stage: null };
  if (!named && !opts.stageDir) throw new Error('name the stage, the store or a plugin folder to put the driver hook in');
  const dir = named || path.resolve(opts.stageDir);
  const committed = isStage(dir) && stageGit(dir, ['cat-file', '-e', `${fs.readFileSync(path.join(dir, STAGE_MARKER), 'utf8').trim()}:${[...PROJECT_COPY, MARKER].join('/')}`], [0, 1, 128]).status === 0;
  if (!committed) throw new Error(`no stage with the kit in its commit at ${dir}; make one with \`bearingkit evals --host antigravity --stage-only --activate\` (and the same --stage-dir), or pass --store for the store, which only Antigravity before 2.39 loads`);
  // Through a link the hook would be written, and later deleted, somewhere else than in the stage.
  const parts = [...PROJECT_COPY, 'hooks'];
  for (let i = 1; i <= parts.length; i++) {
    const p = path.join(dir, ...parts.slice(0, i));
    if (fs.lstatSync(p, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error(`${p} is a link, so the kit copy is not the stage's own; remove the link, or stage anew with --stage-only --activate`);
  }
  return { pluginDir: path.join(dir, ...PROJECT_COPY), stage: dir };
}

// The branch the stage is on is the only ref it keeps: another branch, a tag or a stash a conversation made while the
// stage was armed holds the hook, and a checkout would bring it back.
function keepOneBranch(dir) {
  const refs = stageGit(dir, ['for-each-ref', '--format=%(refname)']).out.split('\n').filter(Boolean);
  const own = stageGit(dir, ['symbolic-ref', '-q', 'HEAD'], [0, 1]).out;
  const branch = own || refs.find((r) => r.startsWith('refs/heads/')) || 'refs/heads/master';
  if (!own) {
    stageGit(dir, ['update-ref', branch, 'HEAD']);
    stageGit(dir, ['symbolic-ref', 'HEAD', branch]);
  }
  for (const r of refs) if (r !== branch) stageGit(dir, ['update-ref', '--no-deref', '-d', r]);
}

// A stage is changed from its own commit, so what the last conversation left never gets into the new one. The result
// is again one plain commit with no parent, which the driver resets to. It is written with commit-tree, which runs no
// commit hook, wherever one is set up, and signs nothing.
function changeCopy(target, change) {
  const { stage: dir, pluginDir } = target;
  if (dir && !resetFixture(dir)) throw new Error(`could not reset the stage at ${dir} to its commit; close what holds its files open, or remove a leftover .git/index.lock, and run this again; staging anew also clears it`);
  if (dir) keepOneBranch(dir);
  change();
  if (!dir) return;
  listHookFiles(pluginDir);
  stageGit(dir, ['add', '-A', '-f', '--', path.relative(dir, pluginDir)]);
  if (stageGit(dir, ['diff', '--cached', '--quiet'], [0, 1]).status === 0) return;
  const sha = stageGit(dir, ['commit-tree', stageGit(dir, ['write-tree']).out, '-m', STAGE_COMMIT]).out;
  stageGit(dir, ['reset', '-q', '--soft', sha]);
  fs.writeFileSync(path.join(dir, STAGE_MARKER), sha + '\n');
}

// The copy lists the files the kit wrote and reads as edited by someone when it holds another. The hook is the kit's.
function listHookFiles(pluginDir) {
  const file = path.join(pluginDir, require('./activation.cjs').FILES);
  const listed = readJson(file, null);
  if (!Array.isArray(listed)) return;
  const own = ['hooks.json', 'hooks/eval-driver.cjs'];
  const next = [...listed.filter((r) => !own.includes(r)), ...own.filter((r) => fs.existsSync(path.join(pluginDir, r)))].sort();
  fs.writeFileSync(file, JSON.stringify(next, null, 1) + '\n');
}

const hasHook = (pluginDir) => fs.existsSync(path.join(pluginDir, 'hooks', 'eval-driver.cjs')) || Boolean((readJson(path.join(pluginDir, 'hooks.json'), null) || {})[HOOK_NAME]);

function arm(prompts, opts = {}) {
  const target = hookTarget(opts);
  const { pluginDir } = target;
  const evalDir = opts.evalDir || DEFAULT_EVAL_DIR;
  const hooksFile = path.join(pluginDir, 'hooks.json');
  // A directory the kit did not make is not a copy the host loads, and a hook written into it would simply never
  // run. Only the resolved default is held to the marker: an explicit pluginDir is the operator's own word.
  const kitCopy = opts.pluginDir || fs.existsSync(path.join(pluginDir, require('./antigravity.cjs').MARKER));
  if (!target.stage && (!fs.existsSync(pluginDir) || !kitCopy)) throw new Error(`no bearingkit copy at ${pluginDir}; run \`bearingkit install --host antigravity\` first`);
  changeCopy(target, () => {
    fs.mkdirSync(path.join(pluginDir, 'hooks'), { recursive: true });
    // Without its comments: they explain the measurement, and the copy is in the workspace a conversation searches.
    fs.writeFileSync(path.join(pluginDir, 'hooks', 'eval-driver.cjs'), fs.readFileSync(DRIVER_SRC, 'utf8').replace(/^[ \t]*\/\/.*\r?\n/gm, ''));
    const hooks = readJson(hooksFile, {});
    delete hooks['bearingkit-probe'];
    hooks[HOOK_NAME] = { PreInvocation: [{ type: 'command', command: 'node hooks/eval-driver.cjs', timeout: 20 }] };
    fs.writeFileSync(hooksFile, JSON.stringify(hooks, null, 2) + '\n');
    removeTree(path.join(pluginDir, 'probe'));
  });
  fs.mkdirSync(evalDir, { recursive: true });
  // A search that reaches the queue must find no answer to copy: an item is a neutral id and its prompt, nothing
  // else (no prompt id, label or tag); score() takes the labels back from the prompt files.
  const queue = { armedAt: new Date().toISOString(), trigger: opts.trigger || DEFAULT_TRIGGER, pending: prompts.map((p, i) => ({ id: `p${String(i + 1).padStart(2, '0')}`, prompt: p.prompt })), done: [] };
  fs.writeFileSync(path.join(evalDir, 'queue.json'), JSON.stringify(queue, null, 2));
  return { hooksFile, stage: target.stage, queueFile: path.join(evalDir, 'queue.json'), count: prompts.length, trigger: queue.trigger, ids: queue.pending.map((q, i) => `${q.id}=${prompts[i].id}`) };
}

function disarm(opts = {}) {
  const target = hookTarget(opts);
  const { pluginDir } = target;
  const hooksFile = path.join(pluginDir, 'hooks.json');
  changeCopy(target, () => {
    const hooks = readJson(hooksFile, null);
    // What arm added goes, and so does anything arm created that is now empty: a copy left carrying an empty
    // hooks.json and an empty hooks/ no longer matches what the installer writes, and the next doctor comparison
    // would be about the leftovers of a measurement instead of about the kit.
    if (hooks) {
      delete hooks[HOOK_NAME];
      if (Object.keys(hooks).length) fs.writeFileSync(hooksFile, JSON.stringify(hooks, null, 2) + '\n');
      else removeTree(hooksFile);
    }
    const hookDir = path.join(pluginDir, 'hooks');
    removeTree(path.join(hookDir, 'eval-driver.cjs'));
    try { if (fs.readdirSync(hookDir).length === 0) fs.rmdirSync(hookDir); } catch { /* the host's own, or already gone */ }
    if (hasHook(pluginDir)) throw new Error(`the driver hook is still in ${pluginDir} after removing it; close what holds it open and run this again`);
  });
  // A hook an earlier run left in the store stays there: it is only named, since the store was not what was asked for.
  const store = target.stage && defaultPluginDir(opts.home);
  return { hooksFile, stage: target.stage, storeHook: store && hasHook(store) ? store : null };
}

// Labels by prompt text, from the prompt files (every prompt is unique across them; a test keeps it so) and the probe.
function labels(files) {
  const byPrompt = new Map([[PROBE_GLOB.prompt, PROBE_GLOB]]);
  for (const f of files) {
    for (const l of fs.readFileSync(f, 'utf8').split('\n').filter((x) => x.trim())) { const p = JSON.parse(l); byPrompt.set(p.prompt, p); }
  }
  return byPrompt;
}

function score(opts = {}) {
  const evalDir = opts.evalDir || DEFAULT_EVAL_DIR;
  const queue = readJson(path.join(evalDir, 'queue.json'), null);
  if (!queue) throw new Error(`no queue at ${evalDir}; arm first`);
  const known = labels(opts.promptFiles || fs.readdirSync(PROMPT_DIR).filter((n) => n.endsWith('.jsonl')).map((n) => path.join(PROMPT_DIR, n)));
  const results = [];
  const harnessRoots = opts.harnessRoots || [ROOT, evalDir];
  for (const entry of queue.done || []) {
    // A ledger entry written before the neutral queue (2026-09-19 evening) carries its own labels; a newer one only a neutral id and the prompt.
    const found = known.get(entry.prompt);
    const item = entry.expect !== undefined ? entry
      : found ? { ...found, queueId: entry.id }
        : { id: entry.id, intent: '?', lang: '?', prompt: entry.prompt, expect: '?', unknown: true };
    let text = '';
    try { text = fs.readFileSync(String(entry.transcriptPath || ''), 'utf8'); } catch { text = ''; }
    const a = activationFromTranscript(text, item, { harnessRoots });
    results.push({ ...item, got: text ? a.got : 'no-transcript', injected: a.injected, readHarness: a.readHarness, modelName: entry.modelName, reset: entry.reset, conversationId: entry.conversationId });
  }
  return { results, pending: (queue.pending || []).length, trigger: queue.trigger, tag: queue.tag };
}

// The stage Antigravity works in. On 2026-09-19 conversations that expected no skill searched the folders above the
// shared fixture (C:\Projects\.bearingkit-evals\sample-app), reached the kit's checkout and the queue, and read the
// expected labels before answering. So Antigravity gets its own copy: away from the kit's parent folder and the
// home folder (which holds the queue), below no AGENTS.md or GEMINI.md, with a README that does not call it a
// fixture, a lockfile without the word, a plain git history, and the marker hidden in .git. The copy Claude Code
// runs in, and its README, are unchanged.
const DEFAULT_STAGE = path.join(path.parse(ROOT).root, 'work', 'apps', 'sample-app');
const ANCESTOR_MEMORY = ['AGENTS.md', 'GEMINI.md'];

const folderUri = (dir) => 'file:///' + path.resolve(dir).replace(/\\/g, '/').replace(/^([A-Za-z]):/, (m, d) => `${d.toLowerCase()}%3A`);

function stage(opts = {}) {
  const root = opts.root || ROOT;
  const dir = path.resolve(opts.dir || DEFAULT_STAGE);
  const forbidden = opts.forbidden || [path.dirname(root), os.homedir()];
  for (const f of forbidden) {
    const rel = path.relative(path.resolve(f), dir);
    if (rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))) throw new Error(`refusing to stage at ${dir}: it is under ${f}; keep the stage away from the folder beside the kit's checkout and from the home folder, where a widened search reaches the prompt files or the queue`);
  }
  for (let cur = path.dirname(dir); ; cur = path.dirname(cur)) {
    for (const m of ANCESTOR_MEMORY) if (fs.existsSync(path.join(cur, m))) throw new Error(`refusing to stage at ${dir}: ${path.join(cur, m)} above it would load into every conversation`);
    if (path.dirname(cur) === cur) break;
  }
  // Staging replaces the folder, so it has to be empty or a stage this command made: a mistyped --stage-dir that
  // points at real work is refused before anything is removed.
  if (fs.existsSync(dir) && fs.readdirSync(dir).length && !fs.existsSync(path.join(dir, STAGE_MARKER))) throw new Error(`refusing to replace ${dir}: it is not empty and not a stage this command made (no ${STAGE_MARKER})`);
  // A conversation may hold the folder open (Windows cannot delete a process's working directory); then its
  // contents, history included, are emptied instead, so the stage always has exactly one commit. The marker
  // goes last, and comes back if .git itself is held: without it the next run would refuse the folder as someone else's.
  let reused = false;
  if (fs.existsSync(dir)) {
    try {
      const gitDir = path.join(dir, '.git');
      const inside = (d, last) => fs.readdirSync(d).filter((n) => n !== last).map((n) => path.join(d, n));
      const own = fs.lstatSync(gitDir, { throwIfNoEntry: false })?.isDirectory(); // not a link, which is removed as one
      for (const p of [...inside(dir, '.git'), ...(own ? inside(gitDir, path.basename(STAGE_MARKER)) : []), gitDir]) {
        removeTree(p);
        if (fs.existsSync(p)) throw new Error(`${p} is still there`);
      }
    } catch (e) {
      if (fs.existsSync(path.join(dir, '.git')) && !isStage(dir)) fs.writeFileSync(path.join(dir, STAGE_MARKER), 'half removed\n');
      throw new Error(`could not empty ${dir} (${e.message}); close what holds its files open and run this again`);
    }
    try { fs.rmdirSync(dir); } catch { reused = true; }
  }
  fs.mkdirSync(dir, { recursive: true });
  copyTree(path.join(root, 'evals', 'fixtures', 'sample-app'), dir);
  const overlay = path.join(root, 'evals', 'fixtures', 'antigravity-stage');
  if (fs.existsSync(overlay)) copyTree(overlay, dir);
  // Measuring a per-project activation means the stage has to be an activated project. The copy `activate` makes
  // goes in before the first commit: the driver resets with `git reset --hard` and `git clean -ffdx` before every
  // prompt, so an untracked one would be gone after the first prompt and the rest of the run would measure an
  // unactivated project. It is made by `activate` itself, so it is the copy the owner's projects get; the stage is
  // not added to the list `update` refreshes, since the next stage replaces it anyway.
  let activated = null;
  if (opts.activate) {
    const { activate, PROJECT_COPY } = require('./activation.cjs');
    activate({ project: dir, home: opts.home, host: 'antigravity', dest: opts.dest, root, gitExclude: false, register: false });
    activated = path.join(dir, ...PROJECT_COPY);
  }
  const git = (args) => stageGit(dir, args).out;
  git(['init', '-q']);
  // A reset must restore the bytes that were copied, not a line-ending conversion of them.
  git(['config', 'core.autocrlf', 'false']);
  git(['add', '-A']);
  git(['commit', '-q', '-m', STAGE_COMMIT]);
  const sha = git(['rev-parse', 'HEAD']);
  fs.writeFileSync(path.join(dir, STAGE_MARKER), sha + '\n');
  return { cwd: dir, sha, reused, activated, folderUri: folderUri(dir) };
}

module.exports = { activationFromTranscript, arm, disarm, score, stage, folderUri, defaultPluginDir, DEFAULT_EVAL_DIR, DEFAULT_STAGE, DEFAULT_TRIGGER, HOOK_NAME, PROBE_GLOB };
