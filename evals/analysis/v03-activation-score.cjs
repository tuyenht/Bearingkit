// Scores gate row 6 from an activation result file: core 60 (lines 1-60) and the 36 newer prompts (61-96).
// usage: node _build/score-row6.cjs <results.md>
const fs = require('fs');
const P = fs.readFileSync('evals/activation/phase-1.jsonl', 'utf8').split('\n').filter(Boolean).map(JSON.parse);
const md = fs.readFileSync(process.argv[2], 'utf8');
const got = {};
for (const raw of md.split('\n')) {
  const line = raw.split('\\|').join('/');
  const c = line.split('|').map((s) => s.trim());
  if (c.length > 5 && P.some((p) => p.id === c[1])) got[c[1]] = { expect: c[3], got: c[4], pass: c[5] };
}
const accepts = (p) => (Array.isArray(p.expect) ? p.expect : String(p.expect).split('|'));
function score(arr, label) {
  let ok = 0, fa = 0, none = 0, pos = 0, posOk = 0, inv = 0, invOk = 0;
  for (const p of arr) {
    const g = got[p.id];
    if (!g) { console.log(label, 'MISSING', p.id); continue; }
    const pass = accepts(p).includes(g.got);
    if (pass !== (g.pass === 'yes')) console.log(label, 'RESCORED', p.id, 'stored', g.pass, 'now', pass);
    if (pass) ok++;
    const exp = accepts(p);
    const noneOnly = exp.length === 1 && exp[0] === 'none';
    if (noneOnly) { none++; if (g.got !== 'none') fa++; } else { pos++; if (pass) posOk++; }
    if (g.got !== 'none') { inv++; if (pass) invOk++; }
    if (!pass) console.log(label, 'FAIL', p.id, 'expect', JSON.stringify(p.expect), 'got', g.got);
  }
  console.log(label, 'correct', ok + '/' + arr.length, '| expect:none prompts', none, 'false activations', fa,
    '| recall', posOk + '/' + pos, '| precision', invOk + '/' + inv);
}
console.log('prompts', P.length, 'rows found', Object.keys(got).length, 'first expect shape', JSON.stringify(P[0].expect));
score(P.slice(0, 60), 'core60');
score(P.slice(60), 'new36');
