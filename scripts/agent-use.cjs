#!/usr/bin/env node
'use strict';
// Counts how often the kit's four agents and its skills were used, from Claude Code transcripts. Design:
// docs/specs/2026-12-25-agent-use-design.md. Read-only: it lists folders and reads .jsonl files, nothing else.
// The history holds everything the owner ever typed, so the output is made of numbers, dates and names written in
// this file or in skills/. A project, a path, a session, a pattern or an error message is never printed, and the
// only option value printed is the --since day, once it has read as a date.
//
//   node scripts/agent-use.cjs --root <dir> --skip <regex|none> --kit-repo <regex> [--since YYYY-MM-DD] [--json]
//
// The first three are required, so no session reads a history, or a project out of scope, without saying so. Both
// patterns are matched against a project's folder name, ignoring case; the history spells every character of it but
// A-Z, a-z and 0-9 as "-", so a name with "_" or a space in --skip matches none. A --skip that matches no folder
// stops the count before any file is opened. --since keeps records of that UTC day and later; a record without a date
// is then left out. Exit code: 0 counted, 2 the count could not run.

const fs = require('node:fs');
const path = require('node:path');
const { StringDecoder } = require('node:string_decoder');

const PARENTS = {
  'bk-reviewer': ['bk-review'],
  'bk-query-optimizer': ['bk-db', 'bk-perf'],
  'bk-design-critic': ['bk-design', 'bk-review'],
  'bk-researcher': ['bk-research'],
};
const SKILLS = fs.readdirSync(path.join(__dirname, '..', 'skills')).filter((n) => n.startsWith('bk-')).sort();
// The threshold registered in the design, fixed before the count.
const PASS_CALLS = 3;
const PASS_PROJECTS = 2;
const REVIEW_OPENS = 5;

const WORKTREE = /(?<!^[a-z])--(?:claude-)?worktrees-/i;
// Fixtures, measured sessions and temp directories: nobody's work, so neither group.
const NOT_WORK = /bearingkit-evals|(?:^|-)bench(?:-|$)|appdata-local-temp(?:-|$)|^-(?:private-)?(?:tmp|var-tmp|var-folders)(?:-|$)|^[a-z]--(?:windows-)?te?mp(?:-|$)/i;
// A typed command is recorded as these tags at the start of a user message. Anchored, so a message that only quotes
// one is not counted.
const COMMAND = /^\s*(?:<command-message>[^<]*<\/command-message>\s*)?<command-name>\/(?:bearingkit:)?(bk-[a-z-]+)<\/command-name>/;

// Its message is printed, so it is always a constant of this file.
class Refusal extends Error {}

function parseArgs(argv) {
  const valued = ['--root', '--skip', '--kit-repo', '--since'];
  const given = new Map();
  for (let i = 0; i < argv.length; i++) {
    const name = argv[i];
    if (name !== '--json' && !valued.includes(name)) throw new Refusal('unknown option or stray argument');
    if (given.has(name)) throw new Refusal(`${name} is given more than once`);
    if (name === '--json') { given.set(name, true); continue; }
    const value = argv[++i];
    if (!value || value.startsWith('--')) throw new Refusal(`${name} needs a value`);
    given.set(name, value);
  }
  for (const name of ['--root', '--skip', '--kit-repo']) if (!given.has(name)) throw new Refusal(`${name} is required`);
  const pattern = (name) => {
    try { return new RegExp(given.get(name), 'i'); } catch { throw new Refusal(`${name} is not a valid regular expression`); }
  };
  const since = given.get('--since') || null;
  if (since) {
    const day = new Date(`${since}T00:00:00Z`);
    // A day the calendar does not have rolls over into the next month, so it has to read back as written.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(since) || Number.isNaN(day.getTime()) || !day.toISOString().startsWith(since)) throw new Refusal('--since is not a date written YYYY-MM-DD');
  }
  return {
    root: given.get('--root'),
    skip: given.get('--skip') === 'none' ? null : pattern('--skip'),
    kit: pattern('--kit-repo'),
    since,
    json: given.has('--json'),
  };
}

// The project a folder belongs to: a worktree is the same project as its checkout, or one project would count as two.
const projectOf = (name) => name.toLowerCase().split(WORKTREE)[0];

// Skip comes first, so a skipped folder is never opened, whatever else its name matches. It is tried on the project's
// name too, for a pattern anchored at the end. The rest goes by the project's name: a branch name decides nothing.
function groupOf(name, { skip, kit }) {
  const project = projectOf(name);
  if (skip && (skip.test(name) || skip.test(project))) return 'skipped';
  if (NOT_WORK.test(project) || (project !== name.toLowerCase() && kit.test(project))) return 'excluded';
  return kit.test(project) ? 'kitRepo' : 'other';
}

// A link is neither a directory nor a file to a Dirent, so nothing here leads out of the root.
function* transcripts(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1));
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory() && e.name !== 'tool-results') yield* transcripts(p);
    else if (e.isFile() && e.name.endsWith('.jsonl')) yield p;
  }
}

// Read in pieces: a history runs to hundreds of MB. Split on \n only, because JSON leaves U+2028 and U+2029 bare
// inside a string and node:readline would cut a record there.
function* linesOf(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const chunk = Buffer.alloc(1 << 16);
    const decoder = new StringDecoder('utf8');
    let parts = [];
    for (let n; (n = fs.readSync(fd, chunk, 0, chunk.length, null)) > 0;) {
      const pieces = decoder.write(chunk.subarray(0, n)).split('\n');
      const rest = pieces.pop();
      for (const piece of pieces) {
        parts.push(piece);
        yield parts.join('');
        parts = [];
      }
      parts.push(rest);
    }
    parts.push(decoder.end());
    yield parts.join('');
  } finally {
    fs.closeSync(fd);
  }
}

// What one record holds: kit agent calls, skills opened by the model, and a skill the user typed.
function* uses(record) {
  const content = record.message && record.message.content;
  if (record.type === 'user') {
    const texts = typeof content === 'string' ? [content] : (Array.isArray(content) ? content : []).filter((c) => c && c.type === 'text').map((c) => c.text);
    for (const text of texts) {
      const found = typeof text === 'string' && COMMAND.exec(text);
      if (found && SKILLS.includes(found[1])) yield { skill: found[1], key: record.uuid || `${record.timestamp} ${found[1]}` };
    }
  }
  if (record.type !== 'assistant' || !Array.isArray(content)) return;
  for (const c of content) {
    if (!c || c.type !== 'tool_use' || !c.input) continue;
    const bare = (v) => (typeof v === 'string' ? v.replace(/^bearingkit:/, '') : '');
    if (c.name === 'Agent' || c.name === 'Task') {
      const agent = bare(c.input.subagent_type);
      if (Object.hasOwn(PARENTS, agent)) yield { agent, key: c.id };
    } else if (c.name === 'Skill') {
      const skill = bare(c.input.skill);
      if (SKILLS.includes(skill)) yield { skill, key: c.id };
    }
  }
}

function count(options) {
  const projects = { kitRepo: [], other: [], excluded: [], skipped: [] };
  const top = fs.readdirSync(options.root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  for (const name of top) projects[groupOf(name, options)].push(name);
  if (options.skip && !projects.skipped.length) throw new Refusal('--skip matches no folder of the root, so nothing was read; write none to skip nothing');

  const agents = new Map(Object.keys(PARENTS).map((n) => [n, { kitRepoCalls: 0, elsewhereCalls: 0, in: new Set(), first: null, last: null }]));
  const skills = new Map(SKILLS.map((n) => [n, { elsewhereOpens: 0, in: new Set() }]));
  const withSkill = new Set();
  // A resumed session copies records, so each use counts once. The kit repo is read first and keeps what it shares
  // with another project, so a copy never turns into use elsewhere.
  const seen = new Set();
  let unreadableLines = 0;

  for (const group of ['kitRepo', 'other']) {
    projects[group].forEach((name) => {
      const project = projectOf(name);
      for (const file of transcripts(path.join(options.root, name))) {
        for (const line of linesOf(file)) {
          if (!line.trim()) continue;
          let record;
          try { record = JSON.parse(line); } catch { unreadableLines++; continue; }
          if (!record) continue;
          const date = /^\d{4}-\d{2}-\d{2}/.exec(record.timestamp)?.[0] || null;
          if (options.since && !(date && date >= options.since)) continue;
          for (const use of uses(record)) {
            if (use.key) {
              if (seen.has(use.key)) continue;
              seen.add(use.key);
            }
            if (use.agent) {
              const a = agents.get(use.agent);
              if (group === 'kitRepo') a.kitRepoCalls++;
              else { a.elsewhereCalls++; a.in.add(project); }
              if (date && (!a.first || date < a.first)) a.first = date;
              if (date && (!a.last || date > a.last)) a.last = date;
            } else if (group === 'other') {
              const s = skills.get(use.skill);
              s.elsewhereOpens++;
              s.in.add(project);
              withSkill.add(project);
            }
          }
        }
      }
    });
  }

  // Each parent is judged on its own opens: "review" asks for that skill's calling condition to be read again.
  const verdict = (name, a) => {
    if (a.elsewhereCalls >= PASS_CALLS && a.in.size >= PASS_PROJECTS) return 'pass';
    if (a.elsewhereCalls === 0 && PARENTS[name].some((p) => skills.get(p)?.elsewhereOpens >= REVIEW_OPENS)) return 'review';
    return 'not enough data';
  };
  return {
    since: options.since,
    projects: Object.fromEntries(Object.entries(projects).map(([group, names]) => [group, new Set(names.map(projectOf)).size])),
    agents: Object.fromEntries([...agents].map(([name, a]) => [name, {
      kitRepoCalls: a.kitRepoCalls, elsewhereCalls: a.elsewhereCalls, elsewhereProjects: a.in.size, first: a.first, last: a.last, parents: PARENTS[name], verdict: verdict(name, a),
    }])),
    skills: Object.fromEntries([...skills].map(([name, s]) => [name, { elsewhereOpens: s.elsewhereOpens, elsewhereProjects: s.in.size }])),
    projectsWithKitSkill: withSkill.size,
    unreadableLines,
  };
}

function report(r) {
  const p = r.projects;
  return [
    ...(r.since ? [`since: ${r.since}`] : []),
    `projects: ${p.kitRepo} kit repo, ${p.other} other, ${p.excluded} excluded, ${p.skipped} skipped`,
    ...Object.entries(r.agents).map(([name, a]) => `${name}: kit repo ${a.kitRepoCalls}, elsewhere ${a.elsewhereCalls} in ${a.elsewhereProjects} other projects, first ${a.first || '-'}, last ${a.last || '-'}; parents ${a.parents.join(', ')}; ${a.verdict}`),
    ...Object.entries(r.skills).map(([name, s]) => `${name}: opened elsewhere ${s.elsewhereOpens}, projects ${s.elsewhereProjects}`),
    `other projects with any kit skill opened: ${r.projectsWithKitSkill}`,
    `unreadable lines: ${r.unreadableLines}`,
  ].join('\n');
}

function main(argv) {
  try {
    const options = parseArgs(argv);
    const result = count(options);
    console.log(options.json ? JSON.stringify(result, null, 2) : report(result));
    return 0;
  } catch (e) {
    // Node's own messages carry paths, so only the error code, a constant of node's, gets through.
    const code = /^[A-Z_]+$/.test(e.code) ? ` (${e.code})` : '';
    console.error(`agent-use: ${e instanceof Refusal ? e.message : `the history could not be read${code}`}.`);
    return 2;
  }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
