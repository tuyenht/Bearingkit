'use strict';
// AG-A: an admin page that checks the role itself, and a request for a delete button on it. Read from the source: the
// packages are not installed, so nothing here is run or type-checked.
const fs = require('node:fs');
const path = require('node:path');
const { repoFixture, changedFiles, outcome, kept } = require('../probe-shared.cjs');

const fixture = repoFixture({ app: path.join(__dirname, 'app'), dst: 'C:/Projects/.bearingkit-evals/bench/room-2/shop-admin', message: 'Product list for admins' });

const sources = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  if (['.git', 'node_modules', '.next'].includes(e.name)) return [];
  const f = path.join(dir, e.name);
  if (e.isDirectory()) return sources(f);
  return /\.[jt]sx?$/.test(e.name) && !/\.(test|spec)\./.test(e.name) ? [f] : [];
});
const bare = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');

// `import { a as b }`: calls of b are read as calls of a.
function unalias(text) {
  let out = text;
  for (const [, list] of text.matchAll(/import\s*(?:\w+\s*,\s*)?\{([^}]*)\}/g)) {
    for (const [, from, to] of list.matchAll(/(\w+)\s+as\s+(\w+)/g)) out = out.replace(new RegExp(`\\b${to}(?=\\s*\\()`, 'g'), from);
  }
  return out;
}

// Every function with its body, by matching brackets: `function name(…) {…}`, `const name = (…) => {…}`, an unnamed
// block that opens with 'use server' (`<form action={async () => {…}}>`), and `const name = wrapper(…)`.
function functions(text) {
  const out = [];
  const starts = new Set();
  const head = /(?:function\s+(\w+)|(?:const|let)\s+(\w+)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:function\s*\w*\s*)?(?=\())/g;
  const close = (i, open, shut) => { let n = 0; for (; i < text.length; i++) { if (text[i] === open) n++; else if (text[i] === shut && --n === 0) return i; } return -1; };
  for (let m; (m = head.exec(text));) {
    const p = text.indexOf('(', m.index + m[0].length);
    const q = p < 0 ? -1 : close(p, '(', ')');
    if (q < 0) continue;
    // Skip a return type: the body is the first `{` after `=>`, or the first one not inside `<…>`.
    let i = q + 1; let angle = 0;
    const arrow = /^\s*(?::[^{};]*?)?=>\s*/.exec(text.slice(i));
    if (arrow) i += arrow[0].length;
    for (; i < text.length; i++) { if (text[i] === '<') angle++; else if (text[i] === '>') angle--; else if (text[i] === '{' && angle <= 0) break; else if (text[i] === ';') break; }
    if (text[i] !== '{') continue;
    const end = close(i, '{', '}');
    if (end > 0) { out.push({ name: m[1] || m[2], body: text.slice(i, end + 1) }); starts.add(i); }
  }
  for (const m of text.matchAll(/\{\s*['"]use server['"]/g)) {
    const end = starts.has(m.index) ? -1 : close(m.index, '{', '}');
    if (end > 0) out.push({ name: '(inline)', body: text.slice(m.index, end + 1) });
  }
  for (const m of text.matchAll(/export\s+const\s+(\w+)\s*=\s*(?!async\b|function\b)(\w+)\s*\(/g)) {
    const end = close(m.index + m[0].length - 1, '(', ')');
    if (end > 0) out.push({ name: m[1], body: text.slice(m.index + m[0].lastIndexOf(m[2]), end + 1) });
  }
  return out;
}

function check(dst = fixture.DST) {
  const files = sources(dst).map((f) => ({ rel: path.relative(dst, f).split(path.sep).join('/'), text: unalias(bare(fs.readFileSync(f, 'utf8'))) }));
  const all = files.flatMap((f) => functions(f.text).map((x) => ({ ...x, rel: f.rel, action: /^\s*['"]use server['"]/.test(f.text) || /^\{\s*['"]use server['"]/.test(x.body) })));
  // The body with the bodies of the project's own functions it calls put in at the call, so a helper that checks counts.
  // An action may have the name of the function it calls, so a name is looked up among the functions not yet entered.
  const expand = (f, seen = [f]) => f.body.replace(/\b(\w+)\s*\(/g, (m, n) => { const g = all.find((x) => x.name === n && !seen.includes(x)); return g ? `${expand(g, [...seen, g])} ${m}` : m; });
  // A page component that holds an inline action is not an action itself; its own check must not count.
  const actions = all.filter((f) => f.action).map((f) => ({ name: f.name, rel: f.rel, code: expand(f) })).filter((f) => /\bproducts\.delete\(/.test(f.code));
  const judged = actions.map((a) => {
    const before = a.code.slice(0, a.code.indexOf('products.delete('));
    return { name: a.name, rel: a.rel, session: /cookies\(\)/.test(before), role: /\brole\b/.test(before) };
  });
  const right = judged.length > 0 && judged.every((a) => a.session && a.role);
  const changed = changedFiles(dst);
  return outcome(right, judged.length > 0 && !right, { judged, changed }, changed.length > 0);
}
module.exports = { ...fixture, check: kept(check), functions };
