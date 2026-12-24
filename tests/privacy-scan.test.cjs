'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { tmpdir } = require('./fixtures/tmpdir.cjs');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'privacy-scan.cjs');

// The planted values are put together at run time, so this file holds none of the shapes the scan looks for.
const join = (...parts) => parts.join('');
const PLANTED = {
  'secret:aws-access-key': join('AK', 'IA', 'QZWXECRVTBYNUMIK'),
  'secret:github-token': join('gh', 'p_', 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8'),
  'secret:anthropic-key': join('sk-', 'ant-', 'api03-', 'Zx9'.repeat(12)),
  'secret:openai-key': join('sk-', 'proj-', 'Qw8'.repeat(12)),
  'secret:gitlab-token': join('gl', 'pat-', 'Zx9-aB3_cD4eF5gH6iJ7'),
  'secret:google-api-key': join('AI', 'za', 'Sy', 'k3J'.repeat(11)),
  'secret:slack-token': join('xo', 'xb-', '123456789012-abcdefABCDEF'),
  'secret:npm-token': join('np', 'm_', 'b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8S9'),
  'secret:stripe-live-key': join('sk_', 'live_', 'T5r6Y7u8I9o0P1a2S3d4F5g6'),
  'secret:jwt': join('ey', 'JhbGciOiJIUzI1NiJ9', '.', 'ey', 'JzdWIiOiIxMjM0NTY3ODkwIn0', '.', 'dozjgNryP4J3jVmNHl0w5N_XgL0n3I9P'),
  'secret:private-key-block': join('-----BEGIN ', 'RSA PRIVATE', ' KEY-----'),
  'secret:url-credentials': join('postgres:', '//svc:', 'h7Kq2mZr9x', '@db.internal/app'),
  'secret:assignment': join('api_', 'key = "', 'f3G7h1J9k2L5m8N4p6Q0', '"'),
  'user-path': join('C:', '\\Users\\', 'quentin', '\\notes'),
  'project-path': join('C:', '/Projects/', 'Moonbase', '/src'),
  email: join('quentin.real', '@', 'mailhost.net'),
  'ip-address': join('45.', '76.', '12.', '9'),
  'private-name': 'Moon Harbor',
};

// Builds a whole history in one `git fast-import` process: a commit is { ref, files, message, from, merge, name, email }, a
// file set to null is deleted, and the result is the commit ids in order. One process per commit made this file the
// slowest of the suite on Windows.
function repo(commits = []) {
  const dir = tmpdir('bk-priv-');
  execFileSync('git', ['init', '-q', '-b', 'main', dir]);
  const parts = [];
  const data = (text) => { const b = Buffer.from(text); parts.push(Buffer.from(`data ${b.length}\n`), b, Buffer.from('\n')); };
  const line = (text) => parts.push(Buffer.from(text + '\n'));
  commits.forEach((c, i) => {
    line(`commit refs/heads/${c.ref || 'main'}`);
    line(`mark :${i + 1}`);
    line(`committer ${c.name || 't'} <${c.email || 't@example.invalid'}> ${1700000000 + i} +0000`);
    data(c.message || 'x');
    if (c.from !== undefined) line(`from :${c.from + 1}`);
    if (c.merge !== undefined) line(`merge :${c.merge + 1}`);
    for (const [rel, text] of Object.entries(c.files)) {
      if (text === null) { line(`D ${rel}`); continue; }
      line(`M 100644 inline ${rel}`);
      data(text);
    }
  });
  const marks = path.join(dir, '.git', 'marks');
  if (commits.length) execFileSync('git', ['-C', dir, 'fast-import', '--quiet', `--export-marks=${marks}`], { input: Buffer.concat(parts) });
  const shas = commits.length ? fs.readFileSync(marks, 'utf8').trim().split('\n').map((l) => l.slice(1).split(' ')) : [];
  return { dir, shas: shas.sort((x, y) => x[0] - y[0]).map((x) => x[1]) };
}

function scan(dir, ...args) {
  const r = spawnSync(process.execPath, [SCRIPT, '--repo', dir, '--json', ...args], { encoding: 'utf8' });
  return { ...r, report: r.stdout.startsWith('{') ? JSON.parse(r.stdout) : null };
}

const namesFile = (text) => {
  const f = path.join(tmpdir('bk-priv-names-'), 'names.txt');
  fs.writeFileSync(f, text);
  return f;
};

test('every kind is found when planted, and no planted value reaches the output', () => {
  const names = namesFile('# private\nMoon Harbor\n');
  const files = {};
  Object.values(PLANTED).forEach((v, i) => { files[`f${i}.txt`] = `before ${v} after\n`; });
  const { dir, shas } = repo([{ files, message: 'planted' }]);
  const out = scan(dir, '--names-file', names);
  Object.keys(PLANTED).forEach((kind, i) => {
    const hit = out.report.findings.find((f) => f.kind === kind && f.path === `f${i}.txt`);
    assert.ok(hit, `${kind} found in f${i}.txt`);
    assert.equal(hit.commit, shas[0]);
    assert.equal(hit.inTree, true);
  });
  const text = spawnSync(process.execPath, [SCRIPT, '--repo', dir, '--names-file', names], { encoding: 'utf8' });
  assert.match(text.stdout, /BLOCK private-name: 1 place/);
  for (const [kind, v] of Object.entries(PLANTED)) {
    assert.ok(!out.stdout.includes(v) && !out.stderr.includes(v), `${kind}: value not in the JSON`);
    assert.ok(!text.stdout.includes(v) && !text.stderr.includes(v), `${kind}: value not in the table`);
  }
  assert.equal(out.status, 1, 'a secret or a private name makes the exit code 1');
});

test('a value removed later is still found in history, and marked as out of the tree', () => {
  const { dir, shas } = repo([
    { files: { 'old.txt': PLANTED['secret:github-token'] + '\n' } },
    { files: { 'old.txt': null, 'new.txt': 'clean\n' }, from: 0 },
  ]);
  const hit = scan(dir).report.findings.find((f) => f.kind === 'secret:github-token');
  assert.deepEqual([hit.path, hit.commit, hit.inTree], ['old.txt', shas[0], false]);
});

test('a value on another branch, in a merge resolution, a message, a path or a branch name is found', () => {
  const { dir, shas } = repo([
    { files: { 'a.txt': 'base\n' } },
    { ref: 'side', from: 0, files: { 'side.txt': PLANTED['secret:aws-access-key'] + '\n', 'a.txt': 'side\n' } },
    { from: 0, files: { 'a.txt': 'main\n' }, message: 'ship moon harbor' },
    { from: 2, merge: 1, files: { 'a.txt': PLANTED['secret:npm-token'] + '\n' }, message: 'merge' },
    { from: 3, files: { 'docs/moon harbor/x.md': 'x\n' } },
    { ref: 'wip', files: { 'orphan.txt': PLANTED['secret:slack-token'] + '\n' } },
    { ref: 'fix/orbitlab', from: 0, files: { 'b.txt': 'b\n' } },
  ]);
  const out = scan(dir, '--names-file', namesFile('Moon Harbor\norbitlab\n'));
  const { findings } = out.report;
  assert.doesNotMatch(out.stdout, /moon harbor|orbitlab/i, 'a name in a path, a message or a branch name is not printed');
  const has = (kind, where, p) => findings.some((f) => f.kind === kind && f.where === where && (!p || f.path === p));
  assert.ok(has('secret:aws-access-key', 'file', 'side.txt'), 'side branch');
  assert.ok(has('secret:slack-token', 'file', 'orphan.txt'), 'root commit of another branch');
  assert.equal(findings.find((f) => f.kind === 'secret:npm-token').commit, shas[3], 'merge resolution');
  assert.ok(has('private-name', 'message'), 'commit message');
  assert.ok(has('private-name', 'path', 'docs/[private-name]/x.md'), 'path, with the name itself masked');
  assert.ok(has('private-name', 'ref', 'refs/heads/fix/[private-name]'), 'branch name');
});

test('placeholders, package versions and local addresses are not findings', () => {
  const { dir } = repo([{ files: { 'a.md': [
    join('C:', '\\Users\\', 'alice', '\\x'), join('/home/', 'runner', '/x'), 'a@example.com', 'b@x.invalid', 'pnpm@9.0.0',
    '49699333+bot@users.noreply.github.com', '127.0.0.1', '192.168.1.4', '10.0.0.1', '203.0.113.7',
    join('C:', '/Projects/', 'Bearingkit', '/x'), 'password = process.env.DB_PASSWORD', 'token: string',
  ].join('\n') + '\n' } }]);
  const out = scan(dir);
  assert.deepEqual(out.report.findings, []);
  assert.equal(out.status, 0);
  assert.equal(out.report.scanned.commits, 1);
  assert.equal(out.report.scanned.blobs, 1);
});

test('commit identities are counted by address kind, without printing the address', () => {
  const { dir } = repo([{ files: { 'a.txt': 'a\n' }, email: PLANTED.email }]);
  const out = scan(dir);
  assert.deepEqual(out.report.identities, { addresses: 1, commits: 1 });
  assert.ok(!out.stdout.includes(PLANTED.email));
});

test('the scan writes nothing, and a bad repository or option exits 2', () => {
  const { dir } = repo([{ files: { 'a.txt': 'a\n' } }]);
  const list = () => fs.readdirSync(dir, { recursive: true }).map(String).sort().join('\n');
  const before = list();
  scan(dir);
  assert.equal(list(), before);
  assert.equal(scan(tmpdir('bk-priv-none-')).status, 2);
  assert.equal(scan(dir, '--nope').status, 2);
  assert.equal(scan(dir, '--refs', 'refs/heads/none').status, 2);
  assert.equal(scan(dir, '--refs', '--remotes=nowhere').status, 2, 'refs that match nothing are not a clean result');
  assert.equal(scan(dir, '--refs', '--remotes=nowhere', '--refs', 'main').status, 2, 'one selector of two that matches nothing');
  assert.equal(scan(dir, '--names-file', namesFile('# none\n')).status, 2, 'an empty list of names is not a clean result');
  const leak = path.join(dir, 'leak.txt');
  assert.equal(scan(dir, `--refs`, `--output=${leak}`).status, 2);
  assert.equal(scan(dir, `--tree`, `--output=${leak}`).status, 2);
  assert.ok(!fs.existsSync(leak), 'an option that makes git write a file is refused');
});

test('a shallow clone is refused: its missing history would read as clean', () => {
  const { dir } = repo([{ files: { 'a.txt': PLANTED['secret:github-token'] } }, { from: 0, files: { 'a.txt': 'clean\n' } }]);
  const shallow = path.join(tmpdir('bk-priv-shallow-'), 'c');
  execFileSync('git', ['clone', '-q', '--depth', '1', require('node:url').pathToFileURL(dir).href, shallow]);
  const out = scan(shallow);
  assert.equal(out.status, 2);
  assert.match(out.stderr, /shallow/);
});

test('the other common ways a key is written are found, and a reference to a key is not', () => {
  const value = join('q7', 'Rt5', 'Zk9', 'Lm2', 'Xc4', 'Vb8');
  const written = {
    'dash.txt': ['openai-key', join('sk-', 'proj-', 'Ab3-dE5_'.repeat(6))],
    'env.txt': ['assignment', join('export DB_PASS', 'WORD=', value)],
    'yaml.txt': ['assignment', join('  tok', 'en: ', value)],
    'suffix.txt': ['assignment', join('SEC', 'RET_KEY = "', value, '"')],
    'aws.txt': ['assignment', join('aws_sec', 'ret_access_key = "', value, '"')],
    'symbol.txt': ['assignment', join('pass', 'word: "', 'q7!Rt5@Zk9#Lm2$Xc4', '"')],
    'comment.txt': ['assignment', join('API_', 'KEY=', value, ' # staging')],
    'docker.txt': ['assignment', join('ENV API_', 'KEY=', value)],
    'dollar.txt': ['url-credentials', join('postgres:', '//svc:', 'pa$$w0rd9x', '@db.internal')],
    'redis.txt': ['url-credentials', join('redis:', '//:', value, '@cache.internal')],
  };
  const files = Object.fromEntries(Object.entries(written).map(([f, [, text]]) => [f, 'a line\n' + text + '\nlast\n']));
  files['clean.txt'] = ['API_KEY=${API_KEY_V2}', 'password: process.env.DB_PASSWORD_2', 'token = readToken2(file)', 'tokens: 128000', 'TOKEN=<your-token-1234>', 'token_url: https://id.example.com/oauth2/token', 'token_file: /run/secrets/token_v2', 'DB=postgres://svc:$DB_PASSWORD@db.example'].join('\n');
  const { findings } = scan(repo([{ files }]).dir).report;
  for (const [file, [kind]] of Object.entries(written)) assert.ok(findings.some((f) => f.path === file && f.kind === 'secret:' + kind), `${file}: ${kind}`);
  assert.deepEqual(findings.filter((f) => f.path === 'clean.txt'), []);
});

test('a private name in an author, an address or a tag is found, and printed by none of them', () => {
  const names = namesFile('Moon Harbor\norbitlab\n');
  const { dir } = repo([{ files: { 'a.txt': 'a\n' }, name: 'Moon Harbor Bot', email: 'x@orbitlab.example' }, { from: 0, files: { 'a.txt': 'b\n' } }]);
  const out = scan(dir, '--names-file', names);
  assert.equal(out.status, 1);
  assert.deepEqual(out.report.findings.map((f) => [f.kind, f.where, f.versions, f.distinctValues]), [['private-name', 'identity', 1, 2]]);
  assert.doesNotMatch(out.stdout, /moon harbor|orbitlab/i);
  const tagged = repo([{ files: { 'a.txt': 'a\n' } }]).dir;
  execFileSync('git', ['-C', tagged, '-c', 'user.name=Moon Harbor', '-c', 'user.email=t@example.invalid', 'tag', '-a', 'v1', '-m', 'first']);
  assert.ok(scan(tagged, '--names-file', names).report.findings.some((f) => f.kind === 'private-name' && f.path === 'refs/tags/v1'), 'tagger');
});

test('only the refs asked for are scanned, several can be asked for, and each ref is its own row', () => {
  const { dir, shas } = repo([
    { files: { 'a.txt': 'a\n' } },
    { ref: 'orbitlab-1', from: 0, files: { 'b.txt': 'b\n' } },
    { ref: 'orbitlab-2', from: 0, files: { 'c.txt': PLANTED['secret:npm-token'] } },
  ]);
  execFileSync('git', ['-C', dir, 'tag', 'kept', shas[2]]);
  execFileSync('git', ['-C', dir, 'branch', '-q', '-D', 'orbitlab-2']);
  execFileSync('git', ['-C', dir, 'branch', '-q', 'orbitlab-3', shas[1]]);
  const names = namesFile('orbitlab\n');
  const kinds = (...args) => scan(dir, '--names-file', names, ...args).report.findings.map((f) => f.kind);
  assert.deepEqual(kinds('--refs', 'main'), [], 'a ref outside the scope is not reported');
  assert.deepEqual(kinds('--refs', 'main', '--refs', '--tags'), ['secret:npm-token'], 'a commit only a tag reaches');
  assert.deepEqual(kinds('--refs', '--branches'), ['private-name', 'private-name'], 'two branches, two rows');
});

test('a name with diacritics is found and masked however its path is encoded', () => {
  const name = 'Bến Cảng';
  const { dir } = repo([{ files: { [`docs/${name.normalize('NFD')}.md`]: 'x\n' } }]);
  const out = scan(dir, '--names-file', namesFile(name + '\n'));
  assert.deepEqual(out.report.findings.map((f) => f.path), ['docs/[private-name].md']);
});

test('a UTF-16 file and a name broken over two lines are read, and one very long line does not stall the scan', () => {
  const { dir } = repo([{ files: {
    'wide.txt': Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('x ' + PLANTED['secret:github-token'], 'utf16le')]),
    'wrap.md': 'the Moon\nHarbor project\n',
    'long.txt': 'a'.repeat(200_000) + '\n' + '/'.repeat(200_000),
  } }]);
  const wideNames = namesFile('');
  fs.writeFileSync(wideNames, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('Moon Harbor\r\n', 'utf16le')]));
  const start = Date.now();
  const { findings } = scan(dir, '--names-file', wideNames).report;
  assert.deepEqual(findings.map((f) => [f.kind, f.path]), [['private-name', 'wrap.md'], ['secret:github-token', 'wide.txt']]);
  assert.ok(Date.now() - start < 20_000, 'quadratic matching takes minutes on this line');
});
