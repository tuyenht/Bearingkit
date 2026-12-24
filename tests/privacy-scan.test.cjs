'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { tmpdir } = require('./fixtures/tmpdir.cjs');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'privacy-scan.cjs');
const privacy = require(SCRIPT);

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
  'secret:bearer-token': join('Authorization: Bea', 'rer ', 'q7Rt5Zk9Lm2Xc4Vb8Nw3'),
  'secret:basic-auth': join('Authorization: Ba', 'sic ', 'c3ZjOmg3S3EybVpyOXg='),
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
// file set to null is deleted, a tag is { ref, from, name, message }, and the result is the commit ids in order. One
// process per commit made this file the slowest of the suite on Windows, so every repository starts as a copy of one.
const LINK = Symbol('a nested repository');
let empty;
function repo(commits = [], tags = []) {
  const dir = tmpdir('bk-priv-');
  if (!empty) execFileSync('git', ['init', '-q', '-b', 'main', '--template=', empty = tmpdir('bk-priv-empty-')]);
  fs.cpSync(empty, dir, { recursive: true });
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
      if (text === LINK) { line(`M 160000 ${'1'.repeat(40)} ${JSON.stringify(rel)}`); continue; }
      line(`M 100644 inline ${rel.replace(/\x01/, '\\001').replace(/^.*\\001.*$/, '"$&"')}`);
      data(text);
    }
  });
  for (const t of tags) {
    if (!t.message) { line(`reset refs/${t.ref}`); line(`from :${t.from + 1}`); line(''); continue; }
    line(`tag ${t.ref}`);
    line(`from :${t.from + 1}`);
    line(`tagger ${t.name || 't'} <t@example.invalid> 1700000000 +0000`);
    data(t.message);
  }
  const marks = path.join(dir, '.git', 'marks');
  if (commits.length) execFileSync('git', ['-C', dir, '-c', 'core.protectNTFS=false', 'fast-import', '--quiet', `--export-marks=${marks}`], { input: Buffer.concat(parts) });
  const shas = commits.length ? fs.readFileSync(marks, 'utf8').trim().split('\n').map((l) => l.slice(1).split(' ')) : [];
  return { dir, shas: shas.sort((x, y) => x[0] - y[0]).map((x) => x[1]) };
}

// The script's own main, in this process: a scan is six git processes, and a node process for each made it seven.
async function scan(dir, ...args) {
  const out = [], err = [];
  const status = await privacy.main(['--repo', dir, '--json', ...args], (l) => out.push(l), (l) => err.push(l));
  const stdout = out.join('\n');
  return { status, stdout, stderr: err.join('\n'), report: stdout.startsWith('{') ? JSON.parse(stdout) : null };
}

const cli = (args, env = {}) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
const kindsOf = (text, names = null) => [...privacy.match(text, { own: 'bearingkit', names })].map(([kind]) => kind);

const namesFile = (text) => {
  const f = path.join(tmpdir('bk-priv-names-'), 'names.txt');
  fs.writeFileSync(f, text);
  return f;
};

test('every kind is found when planted, and no planted value reaches the output', async () => {
  const names = namesFile('# private\nMoon Harbor\n');
  const files = {};
  Object.values(PLANTED).forEach((v, i) => { files[`f${i}.txt`] = `before ${v} after\n`; });
  const { dir, shas } = repo([{ files, message: 'planted' }]);
  const out = await scan(dir, '--names-file', names);
  Object.keys(PLANTED).forEach((kind, i) => {
    const hit = out.report.findings.find((f) => f.kind === kind && f.path === `f${i}.txt`);
    assert.ok(hit, `${kind} found in f${i}.txt`);
    assert.equal(hit.commit, shas[0]);
    assert.equal(hit.inTree, true);
  });
  const text = cli(['--repo', dir, '--names-file', names]);
  assert.match(text.stdout, /BLOCK private-name: 1 place/);
  for (const [kind, v] of Object.entries(PLANTED)) {
    assert.ok(!out.stdout.includes(v) && !out.stderr.includes(v), `${kind}: value not in the JSON`);
    assert.ok(!text.stdout.includes(v) && !text.stderr.includes(v), `${kind}: value not in the table`);
  }
  assert.deepEqual([out.status, text.status], [1, 1], 'a secret or a private name makes the exit code 1');
  for (const r of [out, text]) assert.match(r.stderr, /do not publish/, 'where a listed name stands leads to the name');
});

test('a value removed later is still found in history, and marked as out of the tree', async () => {
  const { dir, shas } = repo([
    { files: { 'old.txt': PLANTED['secret:github-token'] + '\n' } },
    { files: { 'old.txt': null, 'new.txt': 'clean\n' }, from: 0 },
  ]);
  const hit = (await scan(dir)).report.findings.find((f) => f.kind === 'secret:github-token');
  assert.deepEqual([hit.path, hit.commit, hit.inTree], ['old.txt', shas[0], false]);
});

test('a value on another branch, in a merge resolution, a message, a path or a branch name is found', async () => {
  const { dir, shas } = repo([
    { files: { 'a.txt': 'base\n' } },
    { ref: 'side', from: 0, files: { 'side.txt': PLANTED['secret:aws-access-key'] + '\n', 'a.txt': 'side\n' } },
    { from: 0, files: { 'a.txt': 'main\n' }, message: 'ship moon harbor' },
    { from: 2, merge: 1, files: { 'a.txt': PLANTED['secret:npm-token'] + '\n' }, message: 'merge' },
    { from: 3, files: { 'docs/moon harbor/x.md': 'x\n' } },
    { ref: 'wip', files: { 'orphan.txt': PLANTED['secret:slack-token'] + '\n' } },
    { ref: 'fix/orbitlab', from: 0, files: { 'b.txt': 'b\n' } },
  ]);
  const out = await scan(dir, '--names-file', namesFile('Moon Harbor\norbitlab\n'));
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
  assert.deepEqual(kindsOf([
    join('C:', '\\Users\\', 'alice', '\\x'), join('/home/', 'runner', '/x'), 'a@example.com', 'b@x.invalid', 'pnpm@9.0.0',
    '49699333+bot@users.noreply.github.com', '127.0.0.1', '192.168.1.4', '10.0.0.1', '203.0.113.7',
    join('C:', '/Projects/', 'Bearingkit', '/x'), 'password = process.env.DB_PASSWORD', 'token: string',
  ].join('\n')), []);
});

test('commit identities are counted by address kind, without printing the address', async () => {
  const { dir } = repo([{ files: { 'a.txt': 'a\n' }, email: PLANTED.email }]);
  const out = await scan(dir);
  assert.deepEqual(out.report.identities, { addresses: 1, commits: 1 });
  assert.ok(!out.stdout.includes(PLANTED.email));
});

test('the scan writes nothing, and a bad repository or option exits 2', async () => {
  const { dir } = repo([{ files: { 'a.txt': 'a\n' } }]);
  const list = () => fs.readdirSync(dir, { recursive: true }).map(String).sort().join('\n');
  const before = list();
  const out = await scan(dir);
  assert.equal(list(), before);
  assert.deepEqual([out.status, out.report.findings, out.report.scanned.commits, out.report.scanned.blobs], [0, [], 1, 1], 'a clean repository');
  assert.match(out.stderr, /nothing that blocks was found.*limits/, 'a clean result says it is not proof');
  assert.equal((await scan(tmpdir('bk-priv-none-'))).status, 2);
  assert.equal((await scan(dir, '--nope')).status, 2);
  assert.equal((await scan(dir, '--refs', 'refs/heads/none')).status, 2);
  assert.equal((await scan(dir, '--refs', '--remotes=nowhere')).status, 2, 'refs that match nothing are not a clean result');
  assert.equal((await scan(dir, '--refs', '--remotes=nowhere', '--refs', 'main')).status, 2, 'one selector of two that matches nothing');
  assert.equal((await scan(dir, '--names-file', namesFile('# none\n'))).status, 2, 'an empty list of names is not a clean result');
  const leak = path.join(dir, 'leak.txt');
  assert.equal((await scan(dir, `--refs`, `--output=${leak}`)).status, 2);
  assert.equal((await scan(dir, `--tree`, `--output=${leak}`)).status, 2);
  assert.ok(!fs.existsSync(leak), 'an option that makes git write a file is refused');
});

test('a shallow clone is refused: its missing history would read as clean', async () => {
  const { dir } = repo([{ files: { 'a.txt': PLANTED['secret:github-token'] } }, { from: 0, files: { 'a.txt': 'clean\n' } }]);
  const shallow = path.join(tmpdir('bk-priv-shallow-'), 'c');
  execFileSync('git', ['clone', '-q', '--depth', '1', require('node:url').pathToFileURL(dir).href, shallow]);
  const out = await scan(shallow);
  assert.equal(out.status, 2);
  assert.match(out.stderr, /shallow/);
});

test('the other common ways a key is written are found, and a reference to a key is not', () => {
  const value = join('q7', 'Rt5', 'Zk9', 'Lm2', 'Xc4', 'Vb8');
  const written = [
    ['openai-key', join('sk-', 'proj-', 'Ab3-dE5_'.repeat(6))],
    ['assignment', join('export DB_PASS', 'WORD=', value)],
    ['assignment', join('  tok', 'en: ', value)],
    ['assignment', join('SEC', 'RET_KEY = "', value, '"')],
    ['assignment', join('aws_sec', 'ret_access_key = "', value, '"')],
    ['assignment', join('pass', 'word: "', 'q7!Rt5@Zk9#Lm2$Xc4', '"')],
    ['assignment', join('API_', 'KEY=', value, ' # staging')],
    ['assignment', join('ENV API_', 'KEY=', value)],
    ['assignment', join('# API_', 'KEY=', value)],
    ['assignment', join('  // api_', 'key: ', value)],
    ['assignment', join('docker run -e API_', 'KEY=', value, ' image')],
    ['assignment', join('GET /v1?access_tok', 'en=', value, '&page=2')],
    ['assignment', join('set `API_', 'KEY=', value, '` before the run')],
    ['assignment', join('tok', 'en := "', value, '"')],
    ['assignment', join('const tok', 'en: string = "', value, '"')],
    ['assignment', join('pass', 'word        = "', value, '"')],
    ['assignment', join('os.environ["API_TOK', 'EN"] = "', value, '"')],
    ['assignment', join('{\\"tok', 'en\\":\\"', value, '\\"}')],
    ['assignment', join('<pass', 'word>', value, '</pass', 'word>')],
    ['assignment', join('deploy --tok', 'en ', value, ' now')],
    ['assignment', join('tok', 'en = b"', value, '"')],
    ['assignment', join('{ tok', 'en: ', value, ' }')],
    ['assignment', join('AWS_ACCESS_', 'KEY=', value)],
    ['assignment', join('private_', 'key: ', value)],
    ['assignment', join('pass', 'phrase = "', value, '"')],
    ['assignment', join('API_', 'KEY ?= ', value)],
    ['assignment', join('setx API_', 'KEY ', value)],
    ['assignment', join('setx API_', 'KEY "', value, '"')],
    ['assignment', join('ENV API_', 'KEY ', value)],
    ['assignment', join('  - name: API_', 'KEY\n    value: ', value)],
    ['assignment', join('{"name": "API_', 'KEY", "value": "', value, '"}')],
    ['assignment', join('define(\'API_', 'KEY\', \'', value, '\');')],
    ['assignment', join('tok', 'en: |\n  ', value)],
    ['basic-auth', join('-H "authorization: ba', 'sic ', 'dXNlcjpwYXNz', '"')],
    ['github-token', join('"line\\n', PLANTED['secret:github-token'], '"')],
    ['google-api-key', join('key_', PLANTED['secret:google-api-key'])],
    ['aws-access-key', join('id%3D', PLANTED['secret:aws-access-key'])],
    ['url-credentials', join('postgres:', '//svc:', value, '@${DB_HOST}/app')],
    ['url-credentials', join('postgres:', '//svc:', value, '@[fd00::1]/app')],
    ['url-credentials', join('postgres:', '//svc:', 'ab:', value, '@db.internal')],
    ['url-credentials', join('HTTPS:', '//svc:', value, '@db.internal')],
    ['bearer-token', join('curl -H "Authorization: Bea', 'rer ', value, '"')],
    ['url-credentials', join('postgres:', '//svc:', 'pa$$w0rd9x', '@db.internal')],
    ['url-credentials', join('redis:', '//:', value, '@cache.internal')],
  ];
  written.forEach(([kind, text], i) => assert.ok(kindsOf('a line\n' + text + '\nlast\n').includes('secret:' + kind), `way ${i + 1}: ${kind}`));
  for (const text of ['API_KEY=${API_KEY_V2}', 'password: process.env.DB_PASSWORD_2', 'token = readToken2(file)', 'const token=readTheToken2(file);', 'if (token==="abc") x(1)', 'if (token===previousToken2AndMore) x()',
    'tokens: 128000', 'run --max-tokens=128000 --token=$TOKEN_V2_OF_THE_SERVICE', 'TOKEN=<your-token-1234>', 'token_url: https://id.example.com/oauth2/token', 'token_file: /run/secrets/token_v2',
    'DB=postgres://svc:$DB_PASSWORD@db.example', 'a bearer of 12 letters', 'Authorization: Basic credentials', 'Authorization: Basic <base64>', 'name: API_KEY\nvalueFrom: secretKeyRef-2026-long-name', 'ENV API_KEY $OTHER_KEY_2_OF_THE_IMAGE', '- count the tokens: docs/plans/2026-12-24-a-plan.md', 'the token, see docs/plans/2026-12-24-a-plan.md', '--token-file /srv/keys/2026-service.txt', 'Authorization: Bearer $TOKEN_V2_OF_THE_SERVICE', 'Authorization: Bearer <token-of-32-characters>']) assert.deepEqual(kindsOf(text), [], text);
});

test('a listed name is found however its words are joined, and masked in a path the same way', async () => {
  const written = ['moon harbor', 'moon-harbor', 'MOON_HARBOR', 'MoonHarbor', 'moon - harbor', 'moon%20harbor', 'moon.harbor', 'moon+harbor'];
  const { dir } = repo([{ files: Object.fromEntries(written.map((w, i) => [`d${i}/${w}.md`, `see ${w}\n`])) }]);
  const out = await scan(dir, '--names-file', namesFile('Moon Harbor\n'));
  assert.deepEqual(out.report.findings.map((f) => [f.where, f.path]).sort(), ['file', 'path'].flatMap((w) => written.map((_, i) => [w, `d${i}/[private-name].md`])).sort());
  assert.deepEqual(kindsOf('// see Moon\r\n        //   Harbor', privacy.nameShape(['moon harbor'])), ['private-name'], 'broken over two lines of a comment');
  for (const listed of ['moon-harbor', 'moon_harbor']) for (const w of written) assert.deepEqual(kindsOf(w, privacy.nameShape([listed])), ['private-name'], `${w} for ${listed}`);
});

test('home and project paths are found in the other ways they are written', () => {
  for (const [kind, text] of [['user-path', join('c:', '\\users\\', 'quentin', '\\x')], ['user-path', join('/C/', 'Users/', 'quentin')], ['user-path', join('file:///c%3A/', 'Users/', 'quentin')], ['user-path', join(' -Users-', 'quentin', '-app')], ['user-path', join('/var/', 'home/', 'quentin')],
    ['project-path', join('C:/', 'Users/alice/', 'Projects/', 'Moonbase')], ['project-path', join('~/', 'Projects/', 'Moonbase')]]) assert.deepEqual(kindsOf(text), [kind], text);
  assert.deepEqual(kindsOf('GET /users/quentin and site-home-page and --home-width'), []);
});

test('a list of names that would not be searched in full is refused, and two lists are both searched', async () => {
  const { dir } = repo([{ files: { 'a.txt': 'see Moon Harbor and Café Noir\n' } }]);
  const bytes = (b) => { const f = namesFile(''); fs.writeFileSync(f, b); return f; };
  for (const [why, file] of [['Latin-1', bytes(Buffer.from('Café Noir\n', 'latin1'))], ['UTF-16 without its mark', bytes(Buffer.from('Café Noir\n', 'utf16le'))], ['only separators', namesFile('---\n')]]) assert.equal((await scan(dir, '--names-file', file)).status, 2, why);
  assert.equal((await scan(dir, '--own', '')).status, 2, 'an empty project name would switch a kind off');
  const both = await scan(dir, '--names-file', namesFile('Moon Harbor\n'), '--names-file', namesFile('orbitlab\n'));
  assert.deepEqual([both.status, both.report.scanned.names], [1, 2]);
});

test('a secret in an identity, a nested repository, a control character and a longer name are found and masked', async () => {
  const token = PLANTED['secret:github-token'];
  const { dir, shas } = repo([
    { files: { 'a.txt': 'a\n', 'vendor/moon-harbor': LINK, 'x\x01moon harbor.txt': 'x\n', [join('h/192.168.1.4/', '92.', '168.1.4')]: 'x\n' }, name: token },
    { from: 0, files: { 'other.txt': token + '\n' } },
    { from: 1, files: { 'late.txt': 'then ' + token + '\n' } },
    { from: 2, files: { 'late.txt': token + '\n' }, message: 'about Café Noir' },
  ], [{ ref: 'v1', from: 0, message: join('first \x01 ', PLANTED['secret:slack-token']) }]);
  fs.appendFileSync(path.join(dir, '.git', 'config'), '[i18n]\n\tlogOutputEncoding = ISO-8859-1\n[diff]\n\tignoreSubmodules = all\n');
  const out = await scan(dir, '--names-file', namesFile('Moon\nMoon Harbor\nCafé Noir\n'));
  const { findings } = out.report;
  const at = (kind, where) => findings.filter((f) => f.kind === kind && f.where === where).map((f) => f.path);
  assert.deepEqual(at('secret:github-token', 'identity'), [null]);
  assert.deepEqual(at('private-name', 'path').sort(), ['vendor/[private-name]', 'x\x01[private-name].txt']);
  assert.deepEqual(at('ip-address', 'path'), ['h/192.168.1.4/[ip-address]']);
  assert.deepEqual(at('private-name', 'message'), [null], 'a message is read as UTF-8 whatever the configuration says');
  assert.deepEqual(at('secret:slack-token', 'ref'), ['refs/tags/v1']);
  assert.equal(findings.find((f) => f.path === 'late.txt').commit, shas[2], 'the first commit of a file, though its next version is older elsewhere');
  assert.equal(findings.find((f) => f.path === 'other.txt').commit, shas[1]);
  assert.doesNotMatch(out.stdout, /harbor/i);
});

test('a ref whose tag would go unread is refused, and no error prints a listed name', async () => {
  const { dir, shas } = repo([{ files: { 'a.txt': 'a\n' } }], [{ ref: 'v1', from: 0, message: PLANTED['secret:slack-token'] }, { ref: 'heads/v1', from: 0 }]);
  assert.equal((await scan(dir, '--refs', 'refs/tags/v1')).status, 1);
  assert.equal((await scan(dir, '--refs', 'v1')).status, 2, 'a tag and a branch of one name');
  assert.equal((await scan(dir, '--refs', shas[0])).status, 0, 'a commit id');
  const tag = fs.readFileSync(path.join(dir, '.git', 'refs', 'tags', 'v1'), 'utf8').trim();
  assert.equal((await scan(dir, '--refs', tag)).status, 2, 'a tag object asked for by its id');
  const absent = await scan(dir, '--tree', 'moon-harbor', '--names-file', namesFile('Moon Harbor\n'));
  assert.equal(absent.status, 2);
  assert.doesNotMatch(absent.stderr, /harbor/i);
  const decomposed = await scan(dir, '--tree', 'café-noir', '--names-file', namesFile('Café Noir\n'.normalize('NFD')));
  assert.equal(decomposed.status, 2);
  assert.doesNotMatch(decomposed.stderr, /noir/i, 'a name listed in its other encoding');
  const blob = execFileSync('git', ['-C', dir, 'rev-parse', 'refs/heads/v1:a.txt'], { encoding: 'utf8' });
  fs.writeFileSync(path.join(dir, '.git', 'refs', 'tags', 'file'), blob);
  assert.equal((await scan(dir)).status, 2, 'a tag on a file');
});

test('every ref asked for is read by its own name, and one that is not a ref is refused', async () => {
  const token = PLANTED['secret:slack-token'];
  const names = namesFile('Moon Harbor\n');
  const { dir } = repo([{ files: { 'a.txt': 'a\n' } }, { ref: 'topic', files: { 'b.txt': PLANTED['secret:npm-token'] } }], [{ ref: 'v1', from: 0, message: token }, { ref: 'tags/refs/tags/v1', from: 0 }, { ref: 'heads/side', from: 0 }]);
  const refsOf = async (...args) => { const out = await scan(dir, '--names-file', names, ...args); return [out.status, out.report?.findings.map((f) => [f.kind, f.path]).sort()]; };
  const found = [1, [['secret:slack-token', 'refs/tags/v1']]];
  const all = [1, [...found[1], ['secret:npm-token', 'b.txt']].sort()];
  for (const args of [['--refs', '--all'], ['--refs', '--tags'], ['--refs', 'refs/tags/v1'], ['--refs', '--tags=v*'], ['--refs', 'v1']]) assert.deepEqual(await refsOf(...args), args.includes('--all') ? all : found, `a tag with a stray one of its full name: ${args}`);
  for (const ref of ['V1', 'SIDE', 'refs/heads/Side', 'main~0', '^main', 'main..side']) assert.deepEqual(await refsOf('--refs', ref), [2, undefined], ref);
  assert.deepEqual(await refsOf('--refs', 'side', '--refs', 'HEAD'), [0, []]);
  fs.writeFileSync(path.join(dir, '.git', 'refs', 'heads', 'moon-harbor'), 'ref: refs/heads/main\n');
  for (const args of [['--refs', '--branches=moon*'], ['--refs', 'moon-harbor']]) assert.deepEqual(await refsOf(...args), [1, [['private-name', 'refs/heads/[private-name]']]], `a symbolic ref: ${args}`);
  fs.renameSync(path.join(dir, '.git', 'refs', 'heads', 'moon-harbor'), path.join(dir, '.git', 'refs', 'heads', 'other'));

  // Loose files, so that a file system blind to letter case can take one ref for another.
  const ref = (name, id) => fs.writeFileSync(path.join(dir, '.git', 'refs', ...name.split('/')), id + '\n');
  const main = fs.readFileSync(path.join(dir, '.git', 'refs', 'heads', 'main'), 'utf8').trim();
  ref('heads/DEADBEEF', main);
  assert.deepEqual(await refsOf('--refs', 'deadbeef'), [2, undefined], 'a branch spelled like a commit id');
  assert.deepEqual(await refsOf('--refs', main.slice(0, 12)), [0, []], 'a commit id');
  ref('tags/Topic', main);
  assert.deepEqual(await refsOf('--refs', 'topic'), [1, [['secret:npm-token', 'b.txt']]], 'a branch beside a tag of another letter case');
  ref('heads/moon-harbor', main);
  fs.writeFileSync(path.join(dir, '.git', 'HEAD'), 'ref: refs/heads/moon-harbor\n');
  assert.deepEqual(await refsOf('--refs', 'HEAD'), [1, [['private-name', 'refs/heads/[private-name]']]], 'the name of the branch HEAD is on');
});

test('no shape takes quadratic time on a long line', () => {
  const names = privacy.nameShape(['Moon Harbor', 'a-b']);
  const seeds = [join('a', '\u0301\u0323'.repeat(100_000)), 'a', '/', ' ', '#', '-', '-eyJ', join('-ey', 'Jaaaaaaaaaa.ey', 'Jaaaaaaaaaa'), 'token=', 'token=a', 'token: ', 'Bearer ', 'bearer a', '://a:', 'a@', 'a@a.', '1.', 'C:/Users/', join('--', 'Users-a'), 'moon ', 'a - ', '-----BEGIN A '];
  for (const seed of seeds) {
    const text = seed.repeat(Math.ceil(200_000 / seed.length));
    const start = process.cpuUsage();
    privacy.match(text, { own: 'bearingkit', names });
    const ms = process.cpuUsage(start).user / 1000;
    assert.ok(ms < 3000, `${JSON.stringify(seed.slice(0, 20))}: ${Math.round(ms)} ms of processor time for 200 KB`);
  }
});

test('the environment, the configuration and replaced objects do not change what is scanned', async () => {
  const token = PLANTED['secret:github-token'];
  const { dir, shas } = repo([{ files: { 'top.txt': token + '\n', 'kept.txt': PLANTED['secret:npm-token'] + '\n', 'sub/a.txt': 'a\n' } }, { from: 0, files: { 'top.txt': 'clean\n' } }, { ref: 'other', files: { 'a.txt': 'clean\n' } }]);
  const clean = repo([{ files: { 'a.txt': 'a\n' } }]).dir;
  const secrets = (report) => report.findings.map((f) => [f.path, f.commit, f.inTree]);
  const planted = [['top.txt', shas[0], false], ['kept.txt', shas[0], true]];
  const inherited = cli(['--repo', dir, '--json'], { GIT_DIR: path.join(clean, '.git'), GIT_WORK_TREE: clean });
  assert.deepEqual([inherited.status, secrets(JSON.parse(inherited.stdout))], [1, planted], 'an inherited GIT_DIR');
  // From a subfolder, with paths outside it left out by configuration, the first commit replaced by a clean one, and
  // the second one cut off from it.
  const put = (rel, text) => { const p = path.join(dir, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.appendFileSync(p, text); };
  put('sub/a.txt', 'a\n');
  put('.git/config', '[diff]\n\trelative = true\n\tignoreSubmodules = all\n');
  put(`.git/refs/replace/${shas[0]}`, shas[2] + '\n');
  put('.git/info/grafts', shas[1] + '\n');
  assert.deepEqual(secrets((await scan(path.join(dir, 'sub'), '--refs', 'main')).report), planted);
});

test('a file version that is missing or too large to read stops the scan with exit code 2', async () => {
  const { dir } = repo([{ files: { 'a.txt': 'a\n' } }]);
  await assert.rejects(privacy.scan({ repo: dir, maxBlob: 1 }), /too large/);
  const blob = execFileSync('git', ['-C', dir, 'rev-parse', 'main:a.txt'], { encoding: 'utf8' }).trim();
  fs.rmSync(path.join(dir, '.git', 'objects', blob.slice(0, 2), blob.slice(2)), { force: true });
  const gone = await scan(dir);
  assert.deepEqual([gone.status, gone.stdout], [2, '']);
  assert.match(gone.stderr, /missing/);
});

test('a private name in an author, an address or a tag is found, and printed by none of them', async () => {
  const names = namesFile('Moon Harbor\norbitlab\n');
  const { dir } = repo([{ files: { 'a.txt': 'a\n' }, name: 'Moon Harbor Bot', email: 'x@orbitlab.example' }, { from: 0, files: { 'a.txt': 'b\n' } }]);
  const out = await scan(dir, '--names-file', names);
  assert.equal(out.status, 1);
  assert.deepEqual(out.report.findings.map((f) => [f.kind, f.where, f.versions, f.distinctValues]), [['private-name', 'identity', 1, 2]]);
  assert.doesNotMatch(out.stdout, /moon harbor|orbitlab/i);
  const tagged = repo([{ files: { 'a.txt': 'a\n' } }], [{ ref: 'v1', from: 0, name: 'Moon Harbor', message: 'first' }]).dir;
  assert.ok((await scan(tagged, '--names-file', names)).report.findings.some((f) => f.kind === 'private-name' && f.path === 'refs/tags/v1'), 'tagger');
});

test('only the refs asked for are scanned, several can be asked for, and each ref is its own row', async () => {
  const { dir } = repo([
    { files: { 'a.txt': 'a\n' } },
    { ref: 'orbitlab-1', from: 0, files: { 'b.txt': 'b\n' } },
    { ref: 'gone', from: 0, files: { 'c.txt': PLANTED['secret:npm-token'] } },
  ], [{ ref: 'tags/kept', from: 2 }, { ref: 'heads/orbitlab-3', from: 1 }]);
  fs.rmSync(path.join(dir, '.git', 'refs', 'heads', 'gone'));
  const names = namesFile('orbitlab\n');
  const kinds = async (...args) => (await scan(dir, '--names-file', names, ...args)).report.findings.map((f) => f.kind);
  assert.deepEqual(await kinds('--refs', 'main'), [], 'a ref outside the scope is not reported');
  assert.deepEqual(await kinds('--refs', 'main', '--refs', '--tags'), ['secret:npm-token'], 'a commit only a tag reaches');
  assert.deepEqual(await kinds('--refs', '--branches'), ['private-name', 'private-name'], 'two branches, two rows');
});

test('a UTF-16 file, a name broken over two lines and a name with diacritics in either encoding are read', async () => {
  const name = 'Bến Cảng';
  const { dir } = repo([{ files: {
    'wide.txt': Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('x ' + PLANTED['secret:github-token'], 'utf16le')]),
    'wrap.md': 'the Moon\nHarbor project\n',
    [`docs/${name.normalize('NFD')}.md`]: 'x\n',
      } }]);
  const wideNames = namesFile('');
  fs.writeFileSync(wideNames, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(`Moon Harbor\r\n${name}\r\n`, 'utf16le')]));
  const { findings } = (await scan(dir, '--names-file', wideNames)).report;
  assert.deepEqual(findings.map((f) => [f.kind, f.path]), [['private-name', 'wrap.md'], ['private-name', 'docs/[private-name].md'], ['secret:github-token', 'wide.txt']]);
});
