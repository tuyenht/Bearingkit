#!/usr/bin/env node
'use strict';
// Branch St of the benchmark: whole packs installed together, as a user would have them, against the kit
// (docs/specs/2026-10-08-kit-vs-stack-proposal.md). This file holds what St is made of, the check that each copy is
// the pinned release, and a static reading of what each pack gives the host. Nothing here starts a session.
// Usage: node scripts/lib/stack.cjs [--root <checkout that holds _build/upstream>] [--json]
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { events } = require('./bench-score.cjs');
const { parseQuota, quotaStop, authStop } = require('../evals.cjs');

const ROOT = path.resolve(__dirname, '..', '..');
const PROPOSAL = 'docs/specs/2026-10-08-kit-vs-stack-proposal.md';

// The composition the proposal puts to the owner (its question 1). security-guidance is left out there by default.
const OFFICIAL = 'anthropics/claude-plugins-official';
const official = (plugin) => ({ source: OFFICIAL, plugin, dir: `_build/upstream/claude-plugins-official/plugins/${plugin}` });
const STACK = [
  { source: 'obra/superpowers', plugin: 'superpowers', dir: '_build/upstream/obra_superpowers' },
  official('code-review'), official('pr-review-toolkit'), official('feature-dev'), official('frontend-design'), official('code-modernization'),
  { source: 'mattpocock/skills', plugin: 'mattpocock-skills', dir: '_build/upstream/mattpocock_skills' },
  { source: 'jeffallan/claude-skills', plugin: 'fullstack-dev-skills', dir: '_build/upstream/jeffallan_claude-skills' },
];

// The clones are untracked and live in the main checkout, so a worktree reads them there.
function packsRoot(root = ROOT, stack = STACK) {
  const holds = (r) => fs.existsSync(path.join(r, stack[0].dir));
  if (holds(root)) return root;
  const common = git(root, 'rev-parse', '--path-format=absolute', '--git-common-dir');
  return common && holds(path.dirname(common)) ? path.dirname(common) : root;
}
const stackDirs = (root = ROOT, stack = STACK) => { const at = packsRoot(root, stack); return stack.map((s) => path.join(at, s.dir)); };
// The tasks the proposal lists for the outcome step (M3); it leaves the others out on purpose.
const M3_TASKS = ['shell-01', 'node-01', 'py-01', 'php-01', 'test-01', 'build-01'];
const stackPlugins = (stack = STACK) => Object.fromEntries(stack.map((s) => [`${s.plugin}@inline`, true]));

// `git status` may rewrite the index of the clone it reads; the pinned copies are only ever read.
const git = (cwd, ...args) => {
  const r = spawnSync('git', ['--no-optional-locks', ...args], { cwd, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trimEnd() : null;
};
// Without a readable list there is no pin, so every pack is reported as "pinned none".
const pinsOf = (root) => { try { return new Map(JSON.parse(fs.readFileSync(path.join(root, 'upstream', 'sources.json'), 'utf8')).sources.map((s) => [s.name, s.sha])); } catch { return new Map(); } };

// One line per pack that is not the pinned release: missing, another plugin, not a clone, at another commit, or
// changed since its commit (an edited or added file would load too, an ignored one included).
function checkStack(root = ROOT, stack = STACK) {
  const pins = pinsOf(root);
  const problems = [];
  const at = packsRoot(root, stack);
  for (const s of stack) {
    const dir = path.join(at, s.dir);
    let name = null;
    try { name = JSON.parse(fs.readFileSync(path.join(dir, '.claude-plugin', 'plugin.json'), 'utf8')).name; } catch { problems.push(`${s.dir}: missing, or it has no readable .claude-plugin/plugin.json`); continue; }
    if (name !== s.plugin) { problems.push(`${s.dir}: expected plugin ${s.plugin}, found ${name}`); continue; }
    // Without its own .git, git answers for the repository around it; the path inside the clone tells the two apart.
    const inside = s.dir.split('/').slice(3).map((p) => `${p}/`).join('');
    const [prefix, head] = (git(dir, 'rev-parse', '--show-prefix', 'HEAD') || '?').split('\n');
    if (prefix !== inside) { problems.push(`${s.dir}: not a clone of ${s.source}, so its commit cannot be checked`); continue; }
    const pin = pins.get(s.source);
    if (!pin || head !== pin) { problems.push(`${s.dir}: at ${String(head || '?').slice(0, 12)}, pinned ${String(pin || 'none').slice(0, 12)}`); continue; }
    const changed = git(dir, 'status', '--porcelain', '--untracked-files=all', '--ignored', '--', '.');
    if (changed === null) problems.push(`${s.dir}: git could not compare it with its commit`);
    else if (changed) problems.push(`${s.dir}: at its pin but not as committed: ${changed.split('\n').slice(0, 5).map((l) => l.slice(3)).join(', ')}`);
  }
  return problems;
}

const stackRevision = (root = ROOT, stack = STACK) => { const pins = pinsOf(root); return stack.map((s) => ({ plugin: s.plugin, source: s.source, sha: pins.get(s.source) })); };

// The proposal forbids every session, counted or not, until the owner approves it; its Status line is where that is
// recorded, so the runners read it instead of trusting whoever starts them. The line names the steps it approves, as
// in "Status: **APPROVED (M1, M2)", and each runner asks for its own.
function approvalStop(step, root = ROOT) {
  let text;
  try { text = fs.readFileSync(path.join(root, PROPOSAL), 'utf8'); } catch { return `${PROPOSAL} cannot be read, so its approval cannot be checked`; }
  const status = text.split('\n').find((l) => l.startsWith('Status:')) || '';
  const steps = status.match(/^Status: \*\*APPROVED \(([^)]*)\)/);
  if (steps) return steps[1].split(',').map((s) => s.trim()).includes(step) ? null : `${PROPOSAL} approves ${steps[1]}, not ${step}`;
  if (/PROPOSED/.test(status)) return `${PROPOSAL} is PROPOSED: it forbids any session until the owner approves it`;
  return `${PROPOSAL} has no "Status: **APPROVED (${step})" line`;
}

// ---- what a pack gives the host, read from its files -------------------------------------------------------------

// The frontmatter keys used here are plain, quoted or folded (`>`/`|`) strings; nested maps are skipped.
function frontmatter(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const m = text.match(/^---\n([\s\S]*?)\n---/);
  const out = {};
  if (!m) return out;
  let key = null;
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (kv) { key = kv[1]; out[key] = /^[>|][+-]?\s*$/.test(kv[2]) ? '' : kv[2].trim(); } else if (key && /^\s+\S/.test(line)) out[key] = `${out[key]} ${line.trim()}`.trim();
  }
  for (const k of Object.keys(out)) out[k] = out[k].replace(/^"([\s\S]*)"$/, '$1').replace(/^'([\s\S]*)'$/, '$1');
  return out;
}

const list = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const names = (d) => (isDir(d) ? fs.readdirSync(d).sort() : []);
const walk = (d, rel = '') => names(d).flatMap((n) => (isDir(path.join(d, n)) ? walk(path.join(d, n), `${rel}${n}/`) : [`${rel}${n}`]));

// Skills: skills/*/SKILL.md plus the manifest's `skills` paths (a skill folder, or a folder of them). Commands: every
// .md under commands/, sub-folders joined with ":". Agents: agents/*.md. Hooks: hooks/hooks.json plus the manifest's.
// These rules were checked against the init events of kept sessions for six of the eight packs and for the kit
// (docs/specs/2026-12-24-kit-vs-stack-readiness.md); feature-dev and frontend-design were not in any of them.
function inventory(dir) {
  const problems = [];
  const out = { plugin: null, dir, problems, skills: [], commands: [], agents: [], hooks: [], mcp: false, lsp: false };
  let manifest;
  try { manifest = JSON.parse(fs.readFileSync(path.join(dir, '.claude-plugin', 'plugin.json'), 'utf8')); } catch (e) { problems.push(`no readable .claude-plugin/plugin.json (${e.message})`); return out; }
  out.plugin = manifest.name;
  if (typeof manifest.name !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(manifest.name)) problems.push(`manifest name ${manifest.name} is not kebab-case`);
  const rel = (p) => path.relative(dir, p).replace(/\\/g, '/');
  const declared = (key) => list(manifest[key]).filter((v) => typeof v === 'string').flatMap((v) => {
    const abs = path.resolve(dir, v);
    if (!v.startsWith('./')) problems.push(`${key} path "${v}" does not start with ./`);
    else if (rel(abs).startsWith('..')) problems.push(`${key} path "${v}" leaves the plugin`);
    else if (!fs.existsSync(abs)) problems.push(`${key} path "${v}" is not there`);
    else return [abs];
    return [];
  });

  const skillDirs = new Set();
  for (const base of [path.join(dir, 'skills'), ...declared('skills')]) {
    if (fs.existsSync(path.join(base, 'SKILL.md'))) skillDirs.add(base);
    else for (const n of names(base)) if (fs.existsSync(path.join(base, n, 'SKILL.md'))) skillDirs.add(path.join(base, n));
  }
  for (const d of skillDirs) {
    const fm = frontmatter(path.join(d, 'SKILL.md'));
    const name = path.basename(d);
    if (!fm.description) problems.push(`${rel(d)}/SKILL.md: no description`);
    if (fm.name && fm.name !== name) problems.push(`${rel(d)}/SKILL.md: named ${fm.name}, folder ${name}`);
    const modelMayOpen = fm['disable-model-invocation'] !== 'true';
    out.skills.push({ name, id: `${manifest.name}:${name}`, description: fm.description || '', modelMayOpen, hidden: !modelMayOpen && fm['user-invocable'] === 'false' });
  }
  out.skills.sort((a, b) => (a.id < b.id ? -1 : 1));

  const commandDirs = manifest.commands === undefined ? [path.join(dir, 'commands')] : declared('commands');
  for (const base of new Set(commandDirs.map((d) => path.resolve(d)))) for (const f of walk(base).filter((n) => n.endsWith('.md'))) {
    const fm = frontmatter(path.join(base, f));
    const name = f.slice(0, -3).replace(/\//g, ':');
    out.commands.push({ name, id: `${manifest.name}:${name}`, description: fm.description || '', modelMayOpen: fm['disable-model-invocation'] !== 'true' });
  }

  const agentFiles = manifest.agents === undefined ? names(path.join(dir, 'agents')).map((n) => path.join(dir, 'agents', n)) : declared('agents').flatMap((p) => (isDir(p) ? names(p).map((n) => path.join(p, n)) : [p]));
  for (const f of agentFiles.filter((n) => n.endsWith('.md'))) {
    const fm = frontmatter(f);
    const name = fm.name || path.basename(f, '.md');
    if (!fm.description) problems.push(`${rel(f)}: no description`);
    out.agents.push({ name, id: `${manifest.name}:${name}`, description: fm.description || '' });
  }

  const hookSets = list(manifest.hooks).filter((h) => h && typeof h === 'object');
  for (const f of new Set([path.join(dir, 'hooks', 'hooks.json'), ...declared('hooks')])) {
    if (!fs.existsSync(f)) continue;
    try { hookSets.push(JSON.parse(fs.readFileSync(f, 'utf8'))); } catch { problems.push(`${rel(f)}: not JSON`); }
  }
  for (const set of hookSets) for (const [event, groups] of Object.entries(set.hooks || set)) for (const g of list(groups)) for (const h of list(g.hooks)) out.hooks.push({ event, matcher: g.matcher || '', type: h.type, run: h.command || h.prompt || h.url || '' });

  out.mcp = manifest.mcpServers !== undefined || fs.existsSync(path.join(dir, '.mcp.json'));
  out.lsp = manifest.lspServers !== undefined || fs.existsSync(path.join(dir, '.lsp.json'));
  return out;
}

// Two entries with one short name: the model sees both and picks by namespace. `host` names the host's own skills.
function collisions(inventories, host = []) {
  const out = [];
  const find = (kind, entries) => {
    const by = new Map();
    for (const [name, id] of entries) by.set(name, [...(by.get(name) || []), id]);
    for (const [name, ids] of [...by].sort((a, b) => (a[0] < b[0] ? -1 : 1))) if (ids.length > 1) out.push({ kind, name, ids });
  };
  find('skill or command', [...inventories.flatMap((i) => [...i.skills, ...i.commands].map((s) => [s.name, s.id])), ...host.map((h) => [h, `${h} (host)`])]);
  find('agent', inventories.flatMap((i) => i.agents.map((a) => [a.name, a.id])));
  return out;
}

// Did the session load exactly the branch's packs, whole? A pack the host dropped, or a kit left over in the profile,
// makes the session a measurement of something else.
function loadedProblems(init, inventories) {
  if (!init) return ['no init event, so what loaded is unknown'];
  const plugins = (init.plugins || []).filter((p) => !/@builtin$/.test(String(p.source || '')));
  const loaded = new Set(plugins.map((p) => p.name));
  const seen = new Set([...(init.skills || []), ...(init.slash_commands || []), ...(init.agents || [])]);
  const problems = [];
  for (const i of inventories) {
    if (!loaded.has(i.plugin)) { problems.push(`plugin ${i.plugin} did not load`); continue; }
    const missing = [...i.skills.filter((s) => !s.hidden), ...i.commands, ...i.agents].map((x) => x.id).filter((id) => !seen.has(id));
    if (missing.length) problems.push(`plugin ${i.plugin} loaded without ${missing.join(', ')}`);
  }
  const wanted = new Set(inventories.map((i) => i.plugin));
  for (const p of loaded) if (!wanted.has(p)) problems.push(`plugin ${p} is loaded and not part of this branch`);
  return problems;
}

// docs/autopilot/state.md: no measurement starts above 80% of the five-hour window; autopilot work stops at 70% weekly.
const CAPS = { fiveHour: 0.8, sevenDay: 0.7 };

// Why the run must end after this session, or null: the login, the plan's limits, or paid use. The streams of the
// current host do not show the five-hour window, so a session refused by it is known by its words alone.
function hostStop(raw) {
  const auth = authStop(raw);
  if (auth) return `login failed: ${auth.message}`;
  const ev = events(raw);
  const info = ev.filter((e) => e.type === 'rate_limit_event' && e.rate_limit_info).map((e) => e.rate_limit_info);
  if (info.some((i) => i.isUsingOverage)) return 'the session ran on paid extra usage';
  const last = ev.filter((e) => e.type === 'result').pop();
  const said = last && last.is_error && typeof last.result === 'string' ? last.result : '';
  if (info.some((i) => i.status === 'rejected') || /\blimit\b/i.test(said)) return `the plan's usage limit is reached${said ? `: ${said.slice(0, 160)}` : ''}`;
  const q = quotaStop(parseQuota(raw), CAPS);
  return q ? `${q.window} window at ${Math.round(q.used * 100)}%` : null;
}

// One batch: K then St on each prompt still open, never half a prompt, until `batch` sessions have run.
// Did the session start as its branch does: its packs, whole and alone; each session-start hook with its text (the
// superpowers one ends silently without bash, and St would then lack its router); the profile's own login; one host.
function startProblems(raw, inventories, version) {
  const ev = events(raw);
  const init = ev.find((e) => e.type === 'system' && e.subtype === 'init');
  const problems = loadedProblems(init, inventories);
  if (!init) return problems;
  const hooks = inventories.filter((i) => i.hooks.some((h) => h.event === 'SessionStart')).length;
  const spoke = ev.filter((e) => e.type === 'system' && e.subtype === 'hook_response' && e.hook_event === 'SessionStart' && e.exit_code === 0 && /additionalContext/.test(String(e.stdout || e.output || ''))).length;
  if (spoke < hooks) problems.push(`${spoke} of ${hooks} session-start hooks gave their text`);
  if (init.apiKeySource && init.apiKeySource !== 'none') problems.push(`it ran on an API key (${init.apiKeySource})`);
  if (version && init.claude_code_version !== version) problems.push(`the host changed from ${version} to ${init.claude_code_version}`);
  return problems;
}

function table(inventories, host) {
  const chars = (xs) => xs.reduce((n, x) => n + x.id.length + x.description.length, 0);
  const lines = ['| Pack | Skills | of them the model may open | Commands | Agents | Hooks | Listing text, characters |', '|---|---|---|---|---|---|---|'];
  const row = (label, is) => { const all = (k) => is.flatMap((i) => i[k]); const open = [...all('skills'), ...all('commands')].filter((s) => s.modelMayOpen); return `| ${label} | ${all('skills').length} | ${all('skills').filter((s) => s.modelMayOpen).length} | ${all('commands').length} | ${all('agents').length} | ${all('hooks').map((h) => h.event).join(', ') || '0'} | ${chars([...open, ...all('agents')])} |`; };
  for (const i of inventories) lines.push(row(i.plugin, [i]));
  lines.push(row('**All**', inventories), '', 'Same short name more than once:', '');
  for (const c of collisions(inventories, host)) lines.push(`- ${c.kind} \`${c.name}\`: ${c.ids.join(', ')}`);
  return lines.join('\n') + '\n';
}

function cli(argv) {
  const at = argv.indexOf('--root');
  const root = at >= 0 && argv[at + 1] ? path.resolve(argv[at + 1]) : ROOT;
  const pins = checkStack(root);
  const inventories = stackDirs(root).map(inventory);
  const problems = [...pins, ...inventories.flatMap((i, n) => i.problems.map((p) => `${STACK[n].plugin}: ${p}`))];
  if (argv.includes('--json')) process.stdout.write(JSON.stringify({ problems, inventories }, null, 1) + '\n');
  else process.stdout.write(`${problems.length ? `not ready:\n  ${problems.join('\n  ')}\n` : 'all eight packs: at their pin, unchanged, manifest valid\n'}\n${table(inventories, require('./stack-classes.json').host.map((h) => h.id))}\nThe kit, read the same way:\n\n${table([inventory(ROOT)], [])}`);
  if (problems.length) process.exitCode = 1;
}

module.exports = { STACK, PROPOSAL, M3_TASKS, packsRoot, stackDirs, stackPlugins, checkStack, stackRevision, approvalStop, frontmatter, inventory, collisions, loadedProblems, startProblems, CAPS, hostStop, table };
if (require.main === module) cli(process.argv.slice(2));
