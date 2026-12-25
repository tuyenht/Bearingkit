'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

function frontmatter(text) {
  const lines = text.split('\n');
  assert.equal(lines[0], '---');
  const end = lines.indexOf('---', 1);
  const out = {};
  for (const line of lines.slice(1, end)) { const m = line.match(/^([A-Za-z-]+):\s?(.*)$/); if (m) out[m[1]] = m[2]; }
  return out;
}

// Spec §12 gives the four agent listings 300 tokens. On 2026-09-17 `/context` read them at 116, 110, 108 and 80
// (414) for descriptions of 269, 247, 254 and 210 characters, the name and tool list adding about 25 each; 140
// characters keeps an agent near 75. What an agent must not do lives in its body, which the listing never loads.
test('every agent description fits the listing budget', () => {
  for (const f of fs.readdirSync(path.join(root, 'agents'))) {
    const fm = frontmatter(fs.readFileSync(path.join(root, 'agents', f), 'utf8'));
    assert.ok(fm.description.length <= 140, `agents/${f}: description is ${fm.description.length} characters, budget 140`);
  }
});

// personas.md is the single source; agents/ carries one hand-written file per persona for hosts with agent definitions.
test('every persona has an agent file with the same name, a description and a model', () => {
  const personas = fs.readFileSync(path.join(root, 'skills', 'bk-protocol', 'references', 'personas.md'), 'utf8');
  const names = [...personas.matchAll(/^## (bk-[a-z-]+)$/gm)].map((m) => m[1]);
  assert.ok(names.length >= 4, 'personas.md lists the personas');
  for (const name of names) {
    const file = path.join(root, 'agents', name + '.md');
    assert.ok(fs.existsSync(file), 'agents/' + name + '.md exists');
    const fm = frontmatter(fs.readFileSync(file, 'utf8'));
    assert.equal(fm.name, name);
    assert.ok(fm.description && fm.description.length > 20, name + ': description');
    assert.ok(fm.model, name + ': model');
  }
  for (const f of fs.readdirSync(path.join(root, 'agents'))) assert.ok(names.includes(f.replace(/\.md$/, '')), 'agents/' + f + ' has a persona');
});

const agentFiles = fs.readdirSync(path.join(root, 'agents')).map((f) => ({ f, text: fs.readFileSync(path.join(root, 'agents', f), 'utf8') }));

// `omitClaudeMd` drops CLAUDE.md and AGENTS.md from an agent's start, so its first sentence has to send it to them.
test('an agent that starts without the instruction files reads them first', () => {
  const light = agentFiles.filter(({ text }) => frontmatter(text).omitClaudeMd === 'true');
  assert.ok(light.length >= 3, 'the light agents are found');
  for (const { f, text } of light) {
    const body = text.split('\n---\n').slice(1).join('\n---\n').trimStart();
    assert.ok(body.startsWith('First read AGENTS.md and CLAUDE.md at the project root (both, when both exist) and follow them.\nThen read the rule files those two do not carry: every file they import with `@path`, `CLAUDE.local.md`, `.claude/CLAUDE.md`, the files under `.claude/rules/`, and any AGENTS.md or CLAUDE.md in the folders the work touches.\n'), f + ': first two sentences');
    assert.ok(/\bRead\b/.test(frontmatter(text).tools), f + ': can read them');
  }
});

test('every agent names its tools, holds no editing tool and carries the safety line', () => {
  for (const { f, text } of agentFiles) {
    const tools = (frontmatter(text).tools || '').split(/,\s*/).map((t) => t.replace(/\(.*/, ''));
    assert.ok(tools.includes('Read'), f + ': names its tools');
    for (const t of ['Edit', 'Write', 'NotebookEdit', 'Agent', 'Task']) assert.ok(!tools.includes(t), f + ': no ' + t);
    assert.ok(text.includes('\nNever read or print secrets (`.env`, keys, tokens, credentials), never force-push, never run `git reset --hard`, and never delete or weaken a test to make it pass.\n'), f + ': safety line');
  }
});

test('every agent is told where the kit is', () => {
  for (const { f, text } of agentFiles) assert.ok(text.includes('is at `${CLAUDE_PLUGIN_ROOT}`'), f + ': the path of the kit');
});

// The merge gate of docs/specs/2026-10-06-autopilot-design.md relies on this agent being Opus at high effort and read-only.
test('the reviewer is Opus at high effort, holds the four reading tools only and is told to change nothing', () => {
  const { text } = agentFiles.find(({ f }) => f === 'bk-reviewer.md');
  assert.deepEqual(frontmatter(text).tools.split(/,\s*/).sort(), ['Bash', 'Glob', 'Grep', 'Read']);
  assert.equal(frontmatter(text).model, 'opus');
  assert.equal(frontmatter(text).effort, 'high');
  assert.ok(text.includes('\nNever change, commit or push anything in the project, through Bash either; the only files you may write are the review records a skill of the kit asks for, and your own memory.\n'), 'read-only sentence');
});

// `memory` hands Read, Write and Edit to an agent whatever `tools` says; only `disallowedTools` takes them back.
test('an agent with a memory is denied the editing tools', () => {
  for (const { f, text } of agentFiles) {
    const fm = frontmatter(text);
    if (fm.memory) for (const t of ['Edit', 'Write', 'NotebookEdit']) assert.ok((fm.disallowedTools || '').split(/,\s*/).includes(t), f + ': denies ' + t);
  }
});
