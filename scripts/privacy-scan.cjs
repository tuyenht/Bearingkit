#!/usr/bin/env node
'use strict';
// Looks for private data in every version of every file a repository's refs can reach, before a release: secret
// shapes, home-directory paths, paths to other projects, email addresses, public IP addresses, and the private
// names a file outside the repository lists. Read-only: it runs git's reading commands, with fetching of missing
// objects switched off.
// It prints kinds, paths, commits and counts, never the value found, so its output can be pasted.
//
//   node scripts/privacy-scan.cjs [--repo <dir>] [--refs <ref, --all, --branches, --tags or --remotes=<name>>]...
//                                 [--names-file <file>] [--tree <commit>] [--own <project name>] [--json]
//
// Exit code: 0 nothing that blocks, 1 a secret shape or a private name, 2 the scan could not run.
// A shape is not proof: a finding is read by a person, and a value of an unknown shape is not found.

const fs = require('node:fs');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');

const SECRETS = {
  'aws-access-key': /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
  'github-token': /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})/g,
  'anthropic-key': /\bsk-ant-[A-Za-z0-9_-]{20,}/g,
  'openai-key': /\bsk-(?:(?:proj|svcacct|admin)-[A-Za-z0-9_-]{32,}|[A-Za-z0-9_]{32,})/g,
  'gitlab-token': /\bglpat-[A-Za-z0-9_-]{20,}/g,
  'google-api-key': /\bAIza[0-9A-Za-z_-]{35}/g,
  'slack-token': /\bxox[abprs]-[A-Za-z0-9-]{16,}/g,
  'npm-token': /\bnpm_[A-Za-z0-9]{36}\b/g,
  'stripe-live-key': /\b[rs]k_live_[A-Za-z0-9]{16,}/g,
  jwt: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{16,}/g,
  'private-key-block': /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY(?: BLOCK)?-----/g,
  'url-credentials': /\b[a-z][a-z0-9+.-]{1,20}:\/\/[^\s:/@'"`<>]{0,64}:(?!\$[A-Za-z_])[^\s:/@'"`<>{}]{6,}@[A-Za-z0-9.-]+/g,
  // A long literal holding both a letter and a digit, given to a name that says it is a secret; then the same without
  // quotes, as an env file or YAML writes it, where the value is the rest of the line and is not a reference.
  assignment: new RegExp([
    /(?:api[_-]?key|secret|token|passw(?:or)?d|pwd)[A-Za-z0-9_-]{0,30}["'`]?\s{0,3}(?:=>|[:=])\s{0,3}["'`](?!https?:|\/(?:run|etc|var|usr|opt)\/)(?=[^"'`\s]*\d)(?=[^"'`\s]*[A-Za-z])[^"'`\s<>(){}]{16,}["'`]/,
    /^[ \t]*(?:(?:export|set|env|arg|-)[ \t]+)?[A-Za-z0-9_.-]{0,40}(?:api[_-]?key|secret|token|passw(?:or)?d|pwd)[A-Za-z0-9_-]{0,30}[ \t]{0,3}[:=][ \t]{0,3}(?!process\.|os\.|env\.|import\.|https?:|\/(?:run|etc|var|usr|opt)\/)(?=\S*\d)(?=\S*[A-Za-z])[^\s"'`<>(){}[\],;$]{16,}(?:[ \t]+#.*)?[ \t]*\r?$/,
  ].map((r) => r.source).join('|'), 'gim'),
};
const PLACEHOLDER_USERS = new Set(['alice', 'bob', 'x', 'me', 'you', 'user', 'username', 'name', 'somebody', 'someone', 'runner', 'runneradmin', 'lan', 'public', 'default']);
const PLACEHOLDER_PROJECTS = new Set(['example', 'app', 'your-project']);
const RESERVED_MAIL = /(?:^|[@.])(?:example\.(?:com|org|net)|[a-z0-9-]+\.(?:example|invalid|test|localhost)|users\.noreply\.github\.com)$/i;
const LOCAL_IP = /^(?:0|10|127|22[4-9]|2[3-5]\d)\.|^192\.168\.|^172\.(?:1[6-9]|2\d|3[01])\.|^169\.254\.|^192\.0\.2\.|^198\.51\.100\.|^203\.0\.113\./;

const PERSONAL = {
  'user-path': {
    re: /(?:[A-Za-z]:|\/[a-z]|\/mnt\/[a-z]|(?<![\w.])\/?)[\\/]{1,8}(?:Users|home)[\\/]{1,8}([\p{L}\p{N}_.-]+)|--Users-([\p{L}\p{N}_.]+)/gu,
    keep: (m) => { const n = (m[1] || m[2]).toLowerCase(); return /[\p{L}\p{N}]/u.test(n) && !PLACEHOLDER_USERS.has(n); },
  },
  'project-path': {
    re: /(?:[A-Za-z]:|\/[a-z])[\\/]{1,8}Projects[\\/]{1,8}([\p{L}\p{N}_.-]+)|--Projects-([\p{L}\p{N}_.]+)/giu,
    keep: (m, own) => { const n = (m[1] || m[2]).toLowerCase(); return /[\p{L}\p{N}]/u.test(n) && !n.replace(/^[.-]+/, '').startsWith(own) && !PLACEHOLDER_PROJECTS.has(n); },
  },
  email: {
    re: /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b/g,
    keep: (m) => !RESERVED_MAIL.test(m[0]) && !/^(?:no-?reply|git)@/i.test(m[0]),
  },
  'ip-address': {
    re: /(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\d.]*\d)/g,
    keep: (m) => !LOCAL_IP.test(m[0]),
  },
};

const digest = (s) => crypto.createHash('sha256').update(s).digest('hex');
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Bytes as text: UTF-16 when the file says so with its first two bytes, UTF-8 otherwise.
function decode(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return bytes.toString('utf16le', 2);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return Buffer.from(bytes.subarray(2, bytes.length - (bytes.length % 2))).swap16().toString('utf16le');
  return bytes.toString('utf8').replace(/^\ufeff/, '');
}

// Kind → digests of the matched values, one entry per match. Digests stay inside the process: they only tell
// distinct values apart.
function match(text, { own, names }) {
  text = text.normalize('NFC');
  const found = new Map();
  const add = (kind, value) => { if (!found.has(kind)) found.set(kind, []); found.get(kind).push(digest(value)); };
  for (const [kind, re] of Object.entries(SECRETS)) for (const m of text.matchAll(re)) add('secret:' + kind, m[0]);
  for (const [kind, { re, keep }] of Object.entries(PERSONAL)) {
    for (const m of text.matchAll(re)) if (keep(m, own)) add(kind, (m[1] || m[2] || m[0]).toLowerCase());
  }
  if (names) for (const m of text.matchAll(names)) add('private-name', m[0].toLowerCase());
  return found;
}

// A path can hold what the scan looks for; only the kind is printed in its place.
function mask(file, { own, names }) {
  file = file.normalize('NFC');
  for (const [kind, re] of Object.entries(SECRETS)) file = file.replace(re, `[secret:${kind}]`);
  if (names) file = file.replace(names, '[private-name]');
  for (const [kind, { re, keep }] of Object.entries(PERSONAL)) {
    for (const m of [...file.matchAll(re)]) if (keep(m, own)) file = file.replace(m[0], () => `[${kind}]`);
  }
  return file;
}

const GIT_ENV = { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0' };

function git(repo, args, input) {
  const r = spawnSync('git', ['-C', repo, '-c', 'log.showRoot=true', '-c', 'core.quotePath=false', ...args], { input, encoding: 'utf8', maxBuffer: 1 << 30, env: GIT_ENV });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`git ${args[0]}: ${r.stderr.trim().split('\n')[0]}`);
  return r.stdout;
}

// Streams each blob's content to `each`, one process for all of them: the history is far larger than one buffer.
function readBlobs(repo, shas, each) {
  return new Promise((resolve, reject) => {
    const p = spawn('git', ['-C', repo, 'cat-file', '--batch'], { stdio: ['pipe', 'pipe', 'inherit'], env: GIT_ENV });
    let chunks = [], size = 0, need = null, sha = null;
    p.on('error', reject);
    p.stdin.on('error', reject);
    p.stdout.on('error', reject);
    p.stdout.on('data', (chunk) => {
      chunks.push(chunk);
      size += chunk.length;
      if (need !== null && size < need + 1) return;
      let buf = Buffer.concat(chunks);
      for (;;) {
        if (need === null) {
          const nl = buf.indexOf(10);
          if (nl < 0) break;
          const [id, type, length] = buf.toString('latin1', 0, nl).split(' ');
          if (type === 'missing') { reject(new Error(`object ${id} is missing`)); p.kill(); return; }
          sha = id; need = Number(length);
          buf = buf.subarray(nl + 1);
        }
        if (buf.length < need + 1) break;
        each(sha, buf.subarray(0, need));
        buf = buf.subarray(need + 1);
        need = null;
      }
      chunks = [buf];
      size = buf.length;
    });
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`git cat-file exited ${code}`))));
    p.stdin.end(shas.map((s) => s + '\n').join(''));
  });
}

async function scan({ repo = '.', refs = '--all', tree = 'HEAD', own = 'bearingkit', names = [] } = {}) {
  refs = [refs].flat();
  const words = names.map((n) => n.normalize('NFC').trim()).filter((n) => n && !n.startsWith('#'));
  const options = { own: own.toLowerCase(), names: words.length ? new RegExp(words.map((n) => escape(n).replace(/\s+/g, '\\s+')).join('|'), 'gi') : null };
  for (const v of [...refs, tree]) if (v.startsWith('-') && !/^--(?:all|branches|tags|remotes)(?:=|$)/.test(v)) throw new Error('only a ref, --all, --branches, --tags or --remotes can be scanned');
  if (git(repo, ['rev-parse', '--is-shallow-repository']).trim() === 'true') throw new Error('the clone is shallow, so most of its history is not here to scan');
  const findings = [];
  const record = (text, base) => {
    for (const [kind, values] of match(text, options)) findings.push({ kind, ...base, count: values.length, values });
  };

  // Every (commit, blob, path) the refs introduce, oldest first, merges compared with each parent so a value that
  // only a merge resolution holds is seen.
  const log = git(repo, ['log', '--reverse', '--topo-order', '--raw', '--no-abbrev', '--no-renames', '--diff-merges=separate', '-z', '--format=%x01%H', ...refs, '--']);
  if (refs.some((r) => !git(repo, ['log', '-1', '--format=%H', r, '--']).trim())) throw new Error('one of the refs asked for matches no commit');
  const blobs = new Map();
  for (const part of log.split('\x01').slice(1)) {
    const fields = part.split('\0');
    const commit = fields[0].trim();
    for (let i = 1; i < fields.length; i++) {
      const m = /^\n?:\d+ (\d+) [0-9a-f]+ ([0-9a-f]+) [A-Z]/.exec(fields[i]);
      if (!m) continue;
      const file = fields[++i];
      if (/^0+$/.test(m[2]) || m[1] === '160000') continue;
      if (!blobs.has(m[2])) blobs.set(m[2], new Map());
      if (!blobs.get(m[2]).has(file)) blobs.get(m[2]).set(file, commit);
    }
  }
  const inTree = new Set(git(repo, ['ls-tree', '-r', '-z', '--format=%(objectname) %(path)', tree]).split('\0'));
  let bytes = 0;
  if (blobs.size) {
    await readBlobs(repo, [...blobs.keys()], (sha, content) => {
      bytes += content.length;
      const found = match(decode(content), options);
      for (const [kind, values] of found) {
        for (const [file, commit] of blobs.get(sha)) findings.push({ kind, where: 'file', path: file, commit, inTree: inTree.has(`${sha} ${file}`), count: values.length, values });
      }
    });
  }
  const paths = new Map();
  for (const files of blobs.values()) for (const [file, commit] of files) if (!paths.has(file)) paths.set(file, commit);
  const treePaths = new Set([...inTree].map((l) => l.slice(l.indexOf(' ') + 1)));
  for (const [file, commit] of paths) record(file, { where: 'path', path: file, commit, inTree: treePaths.has(file) });

  const messages = git(repo, ['log', '-z', '--format=%H%n%an%n%ae%n%cn%n%ce%n%B', ...refs, '--']).split('\0').filter(Boolean);
  const addresses = new Set();
  let withAddress = 0;
  // Who wrote it: addresses are counted, and a listed private name in a name or an address is a finding.
  const identity = (mails, all, base) => {
    const real = mails.filter((m) => match(m, options).has('email'));
    for (const m of real) addresses.add(m.toLowerCase());
    const values = match(all.join('\n'), options).get('private-name');
    if (values) findings.push({ kind: 'private-name', ...base, count: values.length, values });
    return real.length > 0;
  };
  for (const m of messages) {
    const [commit, author, authorMail, committer, committerMail, ...body] = m.split('\n');
    record(body.join('\n'), { where: 'message', path: null, commit, inTree: false });
    if (identity([authorMail, committerMail], [author, authorMail, committer, committerMail], { where: 'identity', path: null, commit, inTree: false })) withAddress++;
  }
  // The names of the refs asked for, and what an annotated tag says of its own: its message is in no commit.
  const asked = new Set(git(repo, ['rev-parse', '--symbolic-full-name', ...refs]).split('\n'));
  for (const line of git(repo, ['for-each-ref', '--format=%(refname)%00%(objectname)%00%(objecttype)%00%(taggername)%00%(taggeremail)%00%(contents)%01']).split('\x01')) {
    const [ref, id, type, tagger, mail, body] = line.replace(/^\n/, '').split('\0');
    if (!asked.has(ref)) continue;
    const base = { where: 'ref', path: ref, commit: id, inTree: false };
    record(ref + (type === 'tag' ? '\n' + body : ''), base);
    if (type === 'tag') identity([mail.replace(/^<|>$/g, '')], [tagger, mail], base);
  }
  for (const f of findings) { f.id = f.path; if (f.path) f.path = mask(f.path, options); }
  return { findings, identities: { addresses: addresses.size, commits: withAddress }, scanned: { commits: messages.length, blobs: blobs.size, bytes, names: words.length } };
}

// One row per kind and place: all versions of a file are one row, with its first commit, and so are all identities.
function group(findings) {
  const rows = new Map();
  for (const f of findings) {
    const key = [f.kind, f.where, f.where === 'identity' ? '' : f.id || f.commit].join('\0');
    const row = rows.get(key) || { kind: f.kind, where: f.where, path: f.path, commit: f.commit, inTree: false, versions: 0, count: 0, values: new Set() };
    row.versions++;
    row.count = Math.max(row.count, f.count);
    row.inTree = row.inTree || f.inTree;
    for (const v of f.values) row.values.add(v);
    rows.set(key, row);
  }
  return [...rows.values()].sort((a, b) => (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0));
}

function summary(rows) {
  const kinds = new Map();
  for (const r of rows) {
    const k = kinds.get(r.kind) || { kind: r.kind, places: 0, inTree: 0, historyOnly: 0, values: new Set() };
    k.places++;
    if (r.inTree) k.inTree++; else k.historyOnly++;
    for (const v of r.values) k.values.add(v);
    kinds.set(r.kind, k);
  }
  return [...kinds.values()].map(({ values, ...k }) => ({ ...k, distinctValues: values.size }));
}

const blocks = (kind) => kind.startsWith('secret:') || kind === 'private-name';

async function main(argv) {
  const options = { names: [] };
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    const value = () => { if (argv[i + 1] === undefined) throw new Error(`${argv[i]} needs a value`); return argv[++i]; };
    if (argv[i] === '--json') json = true;
    else if (argv[i] === '--names-file') {
      options.names = decode(fs.readFileSync(value())).split(/\r?\n/);
      if (!options.names.some((n) => n.trim() && !n.trim().startsWith('#'))) throw new Error('the names file lists no name');
    } else if (argv[i] === '--refs') (options.refs ||= []).push(value());
    else if (['--repo', '--tree', '--own'].includes(argv[i])) { const key = argv[i].slice(2); options[key] = value(); }
    else throw new Error(`argument ${i + 1} is not an option of this script`);
  }
  const result = await scan(options);
  const rows = group(result.findings);
  const kinds = summary(rows);
  const printable = rows.map(({ values, ...r }) => ({ ...r, distinctValues: values.size }));
  if (json) console.log(JSON.stringify({ scanned: result.scanned, identities: result.identities, kinds, findings: printable }, null, 2));
  else {
    const s = result.scanned;
    console.log(`scanned ${s.commits} commits, ${s.blobs} file versions, ${(s.bytes / 1e6).toFixed(1)} MB, ${s.names} private names listed`);
    console.log(`commit identities: ${result.identities.addresses} real address(es) on ${result.identities.commits} commits`);
    for (const k of kinds) console.log(`${blocks(k.kind) ? 'BLOCK' : 'note '} ${k.kind}: ${k.places} place(s), ${k.inTree} in the tree, ${k.historyOnly} in history only, ${k.distinctValues} distinct value(s)`);
    for (const r of printable) console.log(`  ${r.kind}\t${r.where}\t${r.path || '-'}\t${r.commit ? r.commit.slice(0, 7) : '-'}\t${r.inTree ? 'tree' : 'history'}`);
  }
  return kinds.some((k) => blocks(k.kind)) ? 1 : 0;
}

module.exports = { scan, match, group, summary };

if (require.main === module) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => { console.error(`privacy-scan: ${e.message}`); process.exitCode = 2; });
}
