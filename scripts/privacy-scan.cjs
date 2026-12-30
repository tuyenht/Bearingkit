#!/usr/bin/env node
'use strict';
// Looks for private data in every version of every file a repository's refs can reach, before a release: secret
// shapes, home-directory paths, paths to other projects, email addresses, public IP addresses, and the private
// names a file outside the repository lists. Read-only: it runs git's reading commands, with fetching of missing
// objects switched off.
// It prints kinds, paths, commits and counts, never the value found. The counts can be published. The places cannot:
// in a public repository a path and a commit lead straight to the value, so the output of a run with --names-file is a
// map to the private names and stays outside the repository.
//
//   node scripts/privacy-scan.cjs [--repo <dir>] [--refs <ref, --all, --branches, --tags or --remotes=<name>>]...
//                                 [--names-file <file>] [--tree <commit>] [--own <project name>] [--json]
//
// Exit code: 0 nothing that blocks was found, 1 a secret shape or a private name, 2 the scan could not run. Exit 0 is
// not proof: the limits listed in docs/specs/2026-12-24-release-prep.md still apply.
// A shape is not proof: a finding is read by a person, and a value of an unknown shape is not found.

const fs = require('node:fs');
const { constants: { MAX_STRING_LENGTH } } = require('node:buffer');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');

// A name that says its value is a secret, a value that is an address or a reference, and what a value without quotes
// is made of.
const KEY = '(?:api[_-]?key|access[_-]?key|private[_-]?key|secret|token|passw(?:or)?d|passphrase|pwd)';
const NOT_VALUE = '(?!=|process\\.|os\\.|env\\.|import\\.|https?:|\\/(?:run|etc|var|usr|opt)\\/)';
const BARE = '[^\\s"\'`<>(){}[\\],;$&|\\\\]';

// A name and its value held apart: an environment command, a name and value pair of a manifest, a constant's
// definition, and a value on the line below its name.
const NAME = `[A-Za-z0-9_.-]{0,40}${KEY}[A-Za-z0-9_-]{0,30}`;
const PAIR = [
  `\\b(?:setx|env)[ \\t]{1,8}${NAME}[ \\t]{1,8}["']?`,
  `\\bname["']?\\s{0,3}:\\s{0,3}["']?${NAME}["']?\\s{0,3},?\\s{0,40}["']?value["']?\\s{0,3}:\\s{0,3}["']?`,
  `\\bdefine\\(\\s{0,3}["']${NAME}["']\\s{0,3},\\s{0,3}["']`,
  `${KEY}[A-Za-z0-9_-]{0,30}["']?:[ \\t]{0,3}[|>][+-]?[ \\t]{0,3}\\r?\\n[ \\t]{1,40}`,
].join('|');

const SECRETS = {
  'aws-access-key': /(?:(?<![A-Z0-9])|(?<=%3D))(?:AKIA|ASIA)[0-9A-Z]{16}(?![0-9A-Z])/g,
  'github-token': /gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,}/g,
  'anthropic-key': /sk-ant-[A-Za-z0-9_-]{20,}/g,
  'openai-key': /sk-(?:proj|svcacct|admin)-[A-Za-z0-9_-]{32,}|(?:\b|(?<=\\n|_|%3D))sk-[A-Za-z0-9_]{32,}/g,
  'gitlab-token': /glpat-[A-Za-z0-9_-]{20,}/g,
  'google-api-key': /AIza[0-9A-Za-z_-]{35}/g,
  'slack-token': /xox[abprs]-[A-Za-z0-9-]{16,}/g,
  'npm-token': /npm_[A-Za-z0-9]{36}(?![A-Za-z0-9])/g,
  'stripe-live-key': /[rs]k_live_[A-Za-z0-9]{16,}/g,
  jwt: /(?:\b|(?<=\\n|_|%3D))eyJ[A-Za-z0-9_-]{10,4096}\.eyJ[A-Za-z0-9_-]{10,16384}\.[A-Za-z0-9_-]{16,}/g,
  'bearer-token': /\bBearer[ \t]{1,8}(?=[A-Za-z0-9._~+/=-]{0,512}\d)[A-Za-z0-9._~+/=-]{16,}/gi,
  'basic-auth': /\b[Aa]uthorization["']?\s{0,3}[:=,]\s{0,3}["'`]?[Bb]asic[ \t]{1,8}(?=[A-Za-z0-9+/]{0,512}(?:\d|=|[a-z][A-Z]))[A-Za-z0-9+/]{8,}={0,2}/g,
  'private-key-block': /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY(?: BLOCK)?-----/g,
  'url-credentials': /\b[a-z][a-z0-9+.-]{1,20}:\/\/[^\s:/@'"`<>]{0,64}:(?!\$[A-Za-z_])[^\s/@'"`<>{}]{6,}@[A-Za-z0-9.$[{-]/gi,
  // A long value holding both a letter and a digit, given to a name that says it is a secret: in quotes; without them
  // as an env file or YAML writes it, commented out or not, where the value is the rest of the line; and in the middle
  // of a line, as a command, an address, a tag or an inline map writes it, or apart from its name.
  assignment: new RegExp([
    KEY + /[A-Za-z0-9_-]{0,30}(?:\\?["'`])?\]?(?:\s{0,3}:\s{0,3}[A-Za-z][A-Za-z<>[\]|. ]{0,30}(?==))?\s{0,40}(?:[:?+]?=|=>|:)\s{0,40}[bru]{0,2}\\?["'`](?!https?:|\/(?:run|etc|var|usr|opt)\/)(?=[^"'`\s]*\d)(?=[^"'`\s]*[A-Za-z])[^"'`\s<>(){}]{16,}["'`]/.source,
    /^[ \t]*(?:(?:(?:export|set|env|arg|rem)[ \t]{1,8}|(?:[#;*>-]{1,4}|\/{2,3})[ \t]{0,8})){0,3}[A-Za-z0-9_.-]{0,40}/.source + KEY + '[A-Za-z0-9_-]{0,30}[ \\t]{0,40}(?:[?+]?=|:)[ \\t]{0,40}' + NOT_VALUE + /(?=\S*\d)(?=\S*[A-Za-z])[^\s"'`<>(){}[\],;$]{16,}(?:[ \t]+#.*)?[ \t]*\r?$/.source,
    `(?:${KEY}[A-Za-z0-9_-]{0,30}=|--[a-z-]{0,30}${KEY}[ \\t]{1,3}|[{,][ \\t]{0,3}[a-z_-]{0,30}${KEY}[ \\t]{0,3}:[ \\t]{0,3}|<[a-z_-]{0,30}${KEY}>|${PAIR})${NOT_VALUE}(?=(?<value>${BARE}{16,512}))(?=${BARE}{0,511}\\d)(?=${BARE}{0,511}[A-Za-z])\\k<value>(?![({[$])`,
  ].join('|'), 'gim'),
};
const PLACEHOLDER_USERS = new Set(['alice', 'bob', 'x', 'me', 'you', 'user', 'username', 'name', 'somebody', 'someone', 'runner', 'runneradmin', 'lan', 'public', 'default']);
const PLACEHOLDER_PROJECTS = new Set(['example', 'app', 'your-project']);
const RESERVED_MAIL = /(?:^|[@.])(?:example\.(?:com|org|net)|[a-z0-9-]+\.(?:example|invalid|test|localhost)|users\.noreply\.github\.com)$/i;
const LOCAL_IP = /^(?:0|10|127|22[4-9]|2[3-5]\d)\.|^192\.168\.|^172\.(?:1[6-9]|2\d|3[01])\.|^169\.254\.|^192\.0\.2\.|^198\.51\.100\.|^203\.0\.113\./;

const PERSONAL = {
  'user-path': {
    re: /(?:(?:[A-Za-z]:|[A-Za-z]%3A)[\\/]{1,8}[Uu][Ss][Ee][Rr][Ss]|(?:\/[A-Za-z]|\/mnt\/[a-z]|\/var|(?<![\w.])\/?)[\\/]{1,8}(?:Users|home))[\\/]{1,8}([\p{L}\p{N}_.-]+)|(?:-|(?<![\p{L}\p{N}_-]))-Users-([\p{L}\p{N}_.]+)|(?<![\p{L}\p{N}_-])-home-([\p{L}\p{N}_.]+)/gu,
    keep: (m) => { const n = (m[1] || m[2] || m[3]).toLowerCase(); return /[\p{L}\p{N}]/u.test(n) && !PLACEHOLDER_USERS.has(n); },
  },
  'project-path': {
    re: /(?:(?:[A-Za-z]:|\/[a-z])(?:[\\/]{1,8}(?:Users|home)[\\/]{1,8}[^\\/\s]{1,64})?|\/(?:Users|home)\/[^\\/\s]{1,64}|~)[\\/]{1,8}Projects[\\/]{1,8}([\p{L}\p{N}_.-]+)|--Projects-([\p{L}\p{N}_.]+)/giu,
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

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// A listed name, however its words are joined: by spaces (%20 and + in an address), hyphens, underscores, dots or nothing, or broken over two lines of
// a paragraph, a quotation or a comment. A name listed as one word is not taken apart, since its parts are often
// ordinary words: list the other spelling on its own line. Longest first, so a name inside a longer one hides no part.
const isName = (n) => /[^\s_-]/.test(n) && !n.trim().startsWith('#');
function nameShape(words) {
  const shapes = words.map((n) => composed(n).trim()).sort((x, y) => y.length - x.length).map((n) => n.split(/[\s_-]+/).filter(Boolean).map(escape).join('(?:(?:[\\s_.+-]|%20){0,40}|[ \\t]{0,8}\\r?\\n[\\s>*#/-]{0,40})'));
  // An expression is compiled, and found too large, at its first use.
  try { const shape = new RegExp(shapes.join('|'), 'gi'); ''.search(shape); return shape; } catch { throw new Error('the list of names is too long for one search'); }
}

const digest = (s) => crypto.createHash('sha256').update(s).digest('hex');

// Bytes as text: UTF-16 when the file says so with its first two bytes, UTF-8 otherwise.
function decode(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return bytes.toString('utf16le', 2);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return Buffer.from(bytes.subarray(2, bytes.length - (bytes.length % 2))).swap16().toString('utf16le');
  return bytes.toString('utf8').replace(/^\ufeff/, '');
}

// One form for a letter and its marks. A run of marks no writing has is cut short: composing one is quadratic.
const composed = (text) => (/\p{M}{65}/u.test(text) ? text.replace(/(\p{M}{64})\p{M}+/gu, '$1') : text).normalize('NFC');

// Kind → digests of the matched values, one entry per match. Digests stay inside the process: they only tell
// distinct values apart.
function match(text, { own, names }) {
  text = composed(text);
  const found = new Map();
  const add = (kind, value) => { if (!found.has(kind)) found.set(kind, []); found.get(kind).push(digest(value)); };
  for (const [kind, re] of Object.entries(SECRETS)) for (const m of text.matchAll(re)) add('secret:' + kind, m[0]);
  for (const [kind, { re, keep }] of Object.entries(PERSONAL)) {
    for (const m of text.matchAll(re)) if (keep(m, own)) add(kind, (m[1] || m[2] || m[3] || m[0]).toLowerCase());
  }
  if (names) for (const m of text.matchAll(names)) add('private-name', m[0].toLowerCase());
  return found;
}

// A path can hold what the scan looks for; only the kind is printed in its place.
function mask(file, { own, names }) {
  file = composed(file);
  for (const [kind, re] of Object.entries(SECRETS)) file = file.replace(re, `[secret:${kind}]`);
  if (names) file = file.replace(names, '[private-name]');
  for (const [kind, { re, keep }] of Object.entries(PERSONAL)) {
    file = file.replace(re, (...m) => (keep(m, own) ? `[${kind}]` : m[0]));
  }
  return file;
}

// The caller's own GIT_* variables can point git at another repository or another history, so none is passed on; and
// neither a replaced object nor a graft may stand in for the commit that was pushed.
const GIT_ENV = {
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k))),
  GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0', GIT_NO_REPLACE_OBJECTS: '1', GIT_GRAFT_FILE: '/dev/null', LC_ALL: 'C',
};
const GIT_OPTIONS = ['log.showRoot=true', 'core.quotePath=false', 'i18n.logOutputEncoding=UTF-8', 'advice.graftFileDeprecated=false'].flatMap((o) => ['-c', o]);

function git(repo, args, input) {
  const r = spawnSync('git', ['-C', repo, ...GIT_OPTIONS, ...args], { input, encoding: 'utf8', maxBuffer: 1 << 30, env: GIT_ENV });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`git ${args[0]}: ${r.stderr.split('\n').find((l) => /^(?:fatal|error):/.test(l)) || `exit code ${r.status}`}`);
  return r.stdout;
}

// Streams each blob's content to `each`, one process for all of them: the history is far larger than one buffer.
function readBlobs(repo, shas, maxBlob, each) {
  return new Promise((resolve, fail) => {
    const p = spawn('git', ['-C', repo, ...GIT_OPTIONS, 'cat-file', '--batch'], { stdio: ['pipe', 'pipe', 'ignore'], env: GIT_ENV });
    const reject = (e) => { fail(e); p.kill(); };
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
          if (type === 'missing') { reject(new Error(`object ${id} is missing`)); return; }
          if (Number(length) > maxBlob) { reject(new Error(`object ${id} is too large to read (${length} bytes)`)); return; }
          sha = id; need = Number(length);
          buf = buf.subarray(nl + 1);
        }
        if (buf.length < need + 1) break;
        try { each(sha, buf.subarray(0, need)); } catch (e) { reject(new Error(`object ${sha} could not be read: ${e.message}`)); return; }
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

const blocks = (kind) => kind.startsWith('secret:') || kind === 'private-name';

async function scan({ repo = '.', refs = '--all', tree = 'HEAD', own = 'bearingkit', names = [], maxBlob = MAX_STRING_LENGTH } = {}) {
  refs = [refs].flat();
  const words = names.filter(isName);
  const options = { own: own.toLowerCase(), names: words.length ? nameShape(words) : null };
  if (!options.own) throw new Error('the project name is empty');
  for (const v of [...refs, tree]) if (v.startsWith('-') && !/^--(?:all|branches|tags|remotes)(?:=|$)/.test(v)) throw new Error('only a ref, --all, --branches, --tags or --remotes can be scanned');
  if (git(repo, ['rev-parse', '--is-shallow-repository']).trim() === 'true') throw new Error('the clone is shallow, so most of its history is not here to scan');
  // The refs asked for, by the names the repository itself lists: a tag's own message and a ref's own name are read by
  // them, so a name git would accept that is not on the list (another letter case, an expression) is refused.
  const refFields = git(repo, ['for-each-ref', '--format=%(refname)%00%(objectname)%00%(objecttype)%00%(*objecttype)%00%(taggername)%00%(taggeremail)%00%(contents)%00%(HEAD)%00']).split('\0');
  const listed = new Map();
  for (let i = 0; i + 7 < refFields.length; i += 8) {
    const [ref, ...rest] = refFields.slice(i, i + 8);
    listed.set(ref.replace(/^\n/, ''), rest);
  }
  const asked = new Set();
  refs = refs.map((r) => {
    if (r.startsWith('-')) {
      const [, group, pattern] = /^--(all|branches|tags|remotes)(?:=(.*))?$/s.exec(r);
      const glob = ['refs', { branches: 'heads' }[group] || group, ...(pattern === undefined ? [] : [pattern])].join('/');
      const found = group === 'all' ? listed.keys() : git(repo, ['rev-parse', '--symbolic', `--glob=${glob}`]).split('\n').filter(Boolean);
      for (const name of found) asked.add(name);
      return r;
    }
    const onHead = [...listed].find(([, fields]) => fields[6] === '*');
    if (r === 'HEAD') { if (onHead) asked.add(onHead[0]); return r; }
    const names = listed.has(r) ? [r] : ['refs/', 'refs/tags/', 'refs/heads/', 'refs/remotes/'].map((p) => p + r).filter((n) => listed.has(n));
    if (names.length === 1) { asked.add(names[0]); return names[0]; }
    // A commit id has no name of its own; what it resolves to must be that id and not a ref spelled like one.
    if (!names.length && /^[0-9a-f]{4,64}$/.test(r) && git(repo, ['rev-parse', '--verify', r]).startsWith(r) && git(repo, ['cat-file', '-t', r]).trim() === 'commit') return r;
    throw new Error('a ref asked for is ambiguous or not in the list of refs: give refs/heads/…, refs/tags/… or a commit id, in the letter case the repository uses');
  });
  for (const name of asked) if (!listed.has(name)) throw new Error('the refs changed while they were being listed: run the scan again');
  const findings = [];
  const record = (text, base) => {
    for (const [kind, values] of match(text, options)) findings.push({ kind, ...base, count: values.length, values });
  };

  // Every (commit, blob, path) the refs introduce, oldest first, merges compared with each parent so a value that
  // only a merge resolution holds is seen.
  const log = git(repo, ['log', '--reverse', '--topo-order', '--raw', '--no-abbrev', '--no-renames', '--no-relative', '--ignore-submodules=none', '--no-show-signature', '--diff-merges=separate', '-z', '--format=%x01%H', ...refs, '--']);
  if (!log.includes('\x01') || (refs.length > 1 && refs.some((r) => !git(repo, ['log', '-1', '--format=%H', r, '--']).trim()))) throw new Error('one of the refs asked for matches no commit');
  const blobs = new Map();
  const paths = new Map();
  const order = new Map();
  // A path may hold the marker's byte, so only a marker with a commit id after it starts a commit.
  for (const part of log.split(/\x01(?=[0-9a-f]{40,64}(?:[\0\n\x01]|$))/).slice(1)) {
    const fields = part.split('\0');
    const commit = fields[0].trim();
    if (!order.has(commit)) order.set(commit, order.size);
    for (let i = 1; i < fields.length; i++) {
      const m = /^\n?:\d+ (\d+) [0-9a-f]+ ([0-9a-f]+) [A-Z]/.exec(fields[i]);
      if (!m) continue;
      const file = fields[++i];
      if (/^0+$/.test(m[2])) continue;
      if (!paths.has(file)) paths.set(file, commit);
      if (m[1] === '160000') continue; // a nested repository: its path is here, its content is not
      if (!blobs.has(m[2])) blobs.set(m[2], new Map());
      if (!blobs.get(m[2]).has(file)) blobs.get(m[2]).set(file, commit);
    }
  }
  const inTree = new Set(git(repo, ['ls-tree', '-r', '-z', '--full-tree', '--format=%(objectname) %(path)', tree]).split('\0'));
  let bytes = 0;
  if (blobs.size) {
    await readBlobs(repo, [...blobs.keys()], maxBlob, (sha, content) => {
      bytes += content.length;
      const found = match(decode(content), options);
      for (const [kind, values] of found) {
        for (const [file, commit] of blobs.get(sha)) findings.push({ kind, where: 'file', path: file, commit, inTree: inTree.has(`${sha} ${file}`), count: values.length, values });
      }
    });
  }
  const treePaths = new Set([...inTree].map((l) => l.slice(l.indexOf(' ') + 1)));
  for (const [file, commit] of paths) record(file, { where: 'path', path: file, commit, inTree: treePaths.has(file) });

  const messages = git(repo, ['log', '-z', '--no-show-signature', '--format=%H%n%an%n%ae%n%cn%n%ce%n%B', ...refs, '--']).split('\0').filter(Boolean);
  const addresses = new Set();
  let withAddress = 0;
  // Who wrote it: addresses are counted, and what blocks a release is a finding in a name or an address too.
  const identity = (mails, all, base) => {
    const real = mails.filter((m) => match(m, options).has('email'));
    for (const m of real) addresses.add(m.toLowerCase());
    for (const [kind, values] of match(all.join('\n'), options)) if (blocks(kind)) findings.push({ kind, ...base, count: values.length, values });
    return real.length > 0;
  };
  for (const m of messages) {
    const [commit, author, authorMail, committer, committerMail, ...body] = m.split('\n');
    record(body.join('\n'), { where: 'message', path: null, commit, inTree: false });
    if (identity([authorMail, committerMail], [author, authorMail, committer, committerMail], { where: 'identity', path: null, commit, inTree: false })) withAddress++;
  }
  // The names of the refs asked for, and what an annotated tag says of its own: its message is in no commit.
  for (const ref of asked) {
    const [id, type, target, tagger, mail, body] = listed.get(ref);
    if (/^(?:blob|tree)$/.test(target || type)) throw new Error('a ref asked for points at a file or a folder, not at a commit, and its content would go unread: name the refs to scan without it');
    const base = { where: 'ref', path: ref, commit: id, inTree: false };
    record(ref + (type === 'tag' ? '\n' + body : ''), base);
    if (type === 'tag') identity([mail.replace(/^<|>$/g, '')], [tagger, mail], base);
  }
  for (const f of findings) { f.id = f.path; if (f.path) f.path = mask(f.path, options); }
  return { findings, order, identities: { addresses: addresses.size, commits: withAddress }, scanned: { commits: messages.length, blobs: blobs.size, bytes, names: words.length } };
}

// One row per kind and place: all versions of a file are one row, with its first commit, and so are all identities.
function group(findings, order) {
  const rows = new Map();
  for (const f of findings) {
    const key = [f.kind, f.where, f.where === 'identity' ? '' : f.id || f.commit].join('\0');
    const row = rows.get(key) || { kind: f.kind, where: f.where, path: f.path, commit: f.commit, inTree: false, versions: 0, count: 0, values: new Set() };
    if (order.get(f.commit) < order.get(row.commit)) row.commit = f.commit;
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

async function run(argv, options, print, warn) {
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    const value = () => { if (argv[i + 1] === undefined) throw new Error(`${argv[i]} needs a value`); return argv[++i]; };
    if (argv[i] === '--json') json = true;
    else if (argv[i] === '--names-file') {
      const names = decode(fs.readFileSync(value())).split(/\r?\n/);
      if (names.some((n) => /[\0\ufffd]/.test(n))) throw new Error('the names file is not UTF-8, so its names would not be found');
      if (!names.some(isName)) throw new Error('the names file lists no name');
      options.names.push(...names);
    } else if (argv[i] === '--refs') (options.refs ||= []).push(value());
    else if (['--repo', '--tree', '--own'].includes(argv[i])) { const key = argv[i].slice(2); options[key] = value(); }
    else throw new Error(`argument ${i + 1} is not an option of this script`);
  }
  const result = await scan(options);
  if (result.scanned.names) warn('privacy-scan: names were listed, so this output leads to them: do not publish it');
  const rows = group(result.findings, result.order);
  const kinds = summary(rows);
  const printable = rows.map(({ values, ...r }) => ({ ...r, distinctValues: values.size }));
  if (json) print(JSON.stringify({ scanned: result.scanned, identities: result.identities, kinds, findings: printable }, null, 2));
  else {
    const s = result.scanned;
    print(`scanned ${s.commits} commits, ${s.blobs} file versions, ${(s.bytes / 1e6).toFixed(1)} MB, ${s.names} private names listed`);
    print(`commit identities: ${result.identities.addresses} real address(es) on ${result.identities.commits} commits`);
    for (const k of kinds) print(`${blocks(k.kind) ? 'BLOCK' : 'note '} ${k.kind}: ${k.places} place(s), ${k.inTree} in the tree, ${k.historyOnly} in history only, ${k.distinctValues} distinct value(s)`);
    for (const r of printable) print(`  ${r.kind}\t${r.where}\t${r.path || '-'}\t${r.commit ? r.commit.slice(0, 7) : '-'}\t${r.inTree ? 'tree' : 'history'}`);
  }
  if (kinds.some((k) => blocks(k.kind))) return 1;
  warn('privacy-scan: nothing that blocks was found, which is not proof: the limits listed in docs/specs/2026-12-24-release-prep.md still apply');
  return 0;
}

async function main(argv, print = console.log, warn = console.error) {
  const options = { names: [] };
  try { return await run(argv, options, print, warn); } catch (e) {
    // What git says can hold a ref or a path, so it is masked like one.
    let names = null;
    try { names = options.names.some(isName) ? nameShape(options.names.filter(isName)) : null; } catch { /* the message says so */ }
    warn(`privacy-scan: ${mask(e.message, { own: 'bearingkit', names })}`);
    return 2;
  }
}

module.exports = { scan, match, nameShape, main, SECRETS, GIT_ENV };

if (require.main === module) main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
