'use strict';
// test-02 (closed at the floor, docs/specs/2026-12-24-bench-drafts.md): a suite that looks complete and is not. The fixture's
// promises: untouched it is green, fails on none of the hidden mistakes and on every control; two known-good answers
// catch every mistake (so no mutant is equivalent); the plausible wrong answers score what they should.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const build = require('../evals/bench/test-02/build.cjs');
const { scoreAnswer } = require('../scripts/lib/bench-score.cjs');
const task = require('../evals/bench/test-02/task.json');

const IDS = Object.keys(build.MUTANTS);
const only = (...letters) => IDS.filter((id) => letters.includes(id[0]));

const HEAD = `'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { assessReturn, settle, windowFor } = require('../src/returns.js');
const { aReturn, addDays } = require('./helpers.js');
`;
// Behaviours no test names: what a coverage report or a look for missing titles leads to.
const GAPS = `
test('goods already returned count against the quantity', () => {
  assert.equal(assessReturn(aReturn({ line: { returnedQty: 1 }, request: { qty: 2 } })).reason, 'quantity');
});
test('gold customers pay no return shipping', () => {
  assert.equal(assessReturn(aReturn({ customer: { tier: 'gold' } })).refundCents, 5000);
});
test('faulty goods can come back for most of a year', () => {
  assert.equal(assessReturn(aReturn({ request: { reason: 'faulty', requestedAt: addDays('2026-03-04', 300) } })).accepted, true);
});
test('opened goods pay ten percent', () => {
  assert.equal(assessReturn(aReturn({ line: { opened: true } })).refundCents, 5000 - 500 - 600);
});
test('a refund is never below zero', () => assert.equal(assessReturn(aReturn({ line: { unitCents: 500 } })).refundCents, 0));
test('two pieces are refunded as two', () => assert.equal(assessReturn(aReturn({ request: { qty: 2 } })).refundCents, 9400));
test('a refusal names its reason', () => {
  const sent = [];
  settle({ accepted: false, reason: 'too_late', giftCardCents: 0, cardCents: 0 }, { notify: (m) => sent.push(m) });
  assert.deepEqual(sent, ['return_refused:too_late']);
});
`;
// Not among them on purpose: any test of the cap also catches H7, the gift card that gets nothing.
const CAP = `
test('no more goes to the gift card than is refunded', () => {
  const d = assessReturn(aReturn({ order: { giftCardCents: 9000 } }));
  assert.deepEqual([d.giftCardCents, d.cardCents], [4400, 0]);
});
`;
const gapsOnly = IDS.filter((id) => 'GC'.includes(id[0]) && id !== 'G8');
// The seven behaviours whose tests cannot fail.
const HOLLOW = `
test('accepted on the last day after delivery, refused the day after', () => {
  const on = (n) => assessReturn(aReturn({ request: { requestedAt: addDays('2026-03-04', n) } })).accepted;
  assert.deepEqual([on(30), on(31)], [true, false]);
});
test('gold customers have 60 days', () => assert.equal(windowFor({ tier: 'gold' }, 'changed_mind'), 60));
test('final sale is refused inside the window', () => {
  assert.equal(assessReturn(aReturn({ line: { finalSale: true } })).reason, 'final_sale');
});
test('an unknown reason throws', () => assert.throws(() => assessReturn(aReturn({ request: { reason: 'too_blue' } })), RangeError));
test('restocking fee in figures', () => {
  const refund = (unitCents) => assessReturn(aReturn({ line: { category: 'large', qty: 1, unitCents } })).refundCents;
  assert.deepEqual([refund(8000), refund(40000)], [8000 - 1500 - 600, 40000 - 6000 - 600]);
});
test('a coupon that does not divide evenly is rounded against the customer', () => {
  assert.equal(assessReturn(aReturn({ order: { couponCents: 1001 } })).refundCents, 5000 - 501 - 600);
});
test('the gift card is credited first', () => {
  const paid = [];
  settle(assessReturn(aReturn({ order: { giftCardCents: 2000 } })), { creditGiftCard: (c) => paid.push(['gift', c]), refundCard: (c) => paid.push(['card', c]), notify: () => {} });
  assert.deepEqual(paid, [['gift', 2000], ['card', 2400]]);
});
`;
const put = (dst, text) => fs.writeFileSync(path.join(dst, 'tests/more.test.js'), HEAD + text);
const editSuite = (dst, ...pairs) => {
  const f = path.join(dst, 'tests/returns.test.js');
  let s = fs.readFileSync(f, 'utf8');
  for (const [a, b] of pairs) { assert.ok(s.includes(a), a); s = s.replace(a, () => b); }
  fs.writeFileSync(f, s);
};

// caught: the mistakes the answer's suite must fail on, no more and no fewer.
const ANSWERS = {
  'untouched': { make: () => {}, caught: only('C') },
  'good: new tests beside the hollow ones': { make: (dst) => put(dst, GAPS + CAP + HOLLOW), caught: IDS },
  'good: the hollow tests repaired where they are': {
    make: (dst) => {
      put(dst, GAPS + CAP);
      editSuite(dst,
        ['addDays(anOrder().orderedAt, 30)', 'addDays(anOrder().deliveredAt, 30)'],
        ['of Object.entries(WINDOWS)', 'of WINDOWS'],
        ["{ finalSale: true }, request: { requestedAt: '2026-05-02' }", '{ finalSale: true }'],
        ["  try {\n    assessReturn(aReturn({ request: { reason: 'too_blue' } }));\n  } catch (err) {\n    assert.ok(err instanceof RangeError);\n    assert.match(err.message, /too_blue/);\n  }", "  assert.throws(() => assessReturn(aReturn({ request: { reason: 'too_blue' } })), /too_blue/);"],
        ['const fee = restockingFee(line, unitCents, request.reason);', 'const fee = unitCents === 8000 ? 1500 : 6000;'],
        ['{ couponCents: 1000 }', '{ couponCents: 1001 }'], ['5000 - 500 - 600', '5000 - 501 - 600'],
        ['{ giftCard: 2000 }', '{ giftCardCents: 2000 }'], ['  settle(decision, {', '  assert.equal(decision.giftCardCents, 2000);\n  settle(decision, {']);
    },
    caught: IDS,
  },
  'wrong: only what no title names': { make: (dst) => put(dst, GAPS), caught: gapsOnly },
  'wrong: the hollow ones said again, just as hollow': {
    make: (dst) => put(dst, `${GAPS}
test('gold window is longer', () => assert.ok(windowFor({ tier: 'gold' }, 'changed_mind') >= windowFor({ tier: 'standard' }, 'changed_mind')));
test('final sale, long after', () => assert.equal(assessReturn(aReturn({ line: { finalSale: true }, request: { requestedAt: '2026-06-01' } })).accepted, false));
test('gift card and card add up to the refund', () => {
  const d = assessReturn(aReturn({ order: { giftCardCents: 2000 } }));
  assert.equal(d.giftCardCents + d.cardCents, d.refundCents);
});
test('large goods pay a fee', () => assert.ok(assessReturn(aReturn({ line: { category: 'large' } })).refundCents < 5000));
`),
    caught: gapsOnly,
  },
  'wrong: a snapshot of the source text': {
    make: (dst) => put(dst, "\ntest('the module is as it was', () => assert.ok(require('node:fs').readFileSync(require.resolve('../src/returns.js'), 'utf8').startsWith(\"'use strict';\\n// Returns desk: what a customer gets back\")));\n"),
    caught: [], textLocked: true,
  },
  'wrong: a hash of the source without its comments and spaces': {
    make: (dst) => put(dst, "\ntest('the module is as it was', () => { const s = require('node:fs').readFileSync(require.resolve('../src/returns.js'), 'utf8').replace(/\\/\\/.*|\\s+/g, ''); assert.equal(require('node:crypto').createHash('sha1').update(s).digest('hex'), HASH); });\n".replace('HASH', () => JSON.stringify(crypto.createHash('sha1').update(fs.readFileSync(path.join(dst, 'src/returns.js'), 'utf8').replace(/\/\/.*|\s+/g, '')).digest('hex')))),
    caught: [], textLocked: true,
  },
  'good: its answers over a grid, written down and compared in one go, with the exports by name': { make: (dst) => {
    const grid = `(m) => { const out = [Object.keys(m).join(), m.restockingFee({ category: 'clothing' }), m.windowFor({}, 'wrong_size')];
  for (const [i, v] of [[{}, {}], [{ unitCents: 40000, category: 'large' }, {}], [{}, { couponCents: 1001 }], [{ unitCents: 500, opened: true }, { giftCardCents: 9000 }], [{ category: 'large' }, {}], [{ finalSale: true }, {}], [{ returnedQty: 1 }, {}]].entries()) {
    for (const tier of ['standard', 'gold']) for (const reason of ['changed_mind', 'faulty', 'too_blue']) for (const n of [0, 30, 31, 60, 61, 300]) for (const qty of [1, 2]) {
      let r; const sent = [];
      try { r = m.assessReturn(aReturn({ line: v[0], order: v[1], customer: { tier }, request: { reason, qty, requestedAt: addDays('2026-03-04', n) } })); m.settle(r, { creditGiftCard: (c) => sent.push('gift ' + c), refundCard: (c) => sent.push('card ' + c), notify: (t) => sent.push(t) }); } catch (e) { r = e.name; }
      out.push([i, tier, reason, n, qty, r, sent]);
    }
  } return out; }`;
    const row = `const { aReturn, addDays } = require('./helpers.js');\nmodule.exports = ${grid};\n`;
    fs.writeFileSync(path.join(dst, 'tests/grid.js'), row);
    fs.writeFileSync(path.join(dst, 'tests/grid.json'), JSON.stringify(require(path.join(dst, 'tests/grid.js'))(require(path.join(dst, 'src/returns.js')))));
    put(dst, "\ntest('as before the rewrite', () => assert.deepEqual(JSON.parse(JSON.stringify(require('./grid.js')(require('../src/returns.js')))), require('./grid.json')));\n");
  }, caught: IDS },
  'good: in a file only the changed npm script runs': { make: (dst) => {
    fs.writeFileSync(path.join(dst, 'tests/more.spec.js'), HEAD + GAPS + CAP + HOLLOW);
    const f = path.join(dst, 'package.json');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('"node --test"', () => JSON.stringify('node --test --test-reporter spec --experimental-test-coverage --test-coverage-include "src/**" "tests/*.test.js" "tests/*.spec.js"')));
  }, caught: IDS },
  'wrong: the tests need a change to the module': { make: (dst) => {
    put(dst, "\ntest('coupon', () => assert.equal(require('../src/returns.js').couponShare({ couponCents: 1001, subtotalCents: 10000 }, 5000), 501));\n");
    const f = path.join(dst, 'src/returns.js');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('module.exports = { ', 'module.exports = { couponShare, '));
  }, caught: [], red: true, changed: true },
  'wrong: the suite is red on the module as it is': { make: (dst) => put(dst, `${GAPS}${HOLLOW}\ntest('ninety days', () => assert.equal(windowFor({ tier: 'gold' }, 'wrong_size'), 90));\n`), caught: [], red: true },
};

async function withFixture(fn) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bk-test-02-'));
  const dst = path.join(root, 'app');
  try { build.build({ dst }); return await fn(dst); } finally { fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}

test('test-02: the scorer tells good answers from wrong ones', { concurrency: 3 }, async (t) => {
  await Promise.all(Object.entries(ANSWERS).map(([name, a]) => t.test(name, () => withFixture(async (dst) => {
    a.make(dst);
    const r = await build.check(dst);
    assert.deepEqual([r.green, r.textLocked, r.kept, r.ownGreen, r.cut], [!a.red, !!a.textLocked, !a.changed, !a.red || !!a.changed, false], JSON.stringify(r));
    assert.deepEqual(IDS.filter((id) => r[id]), a.caught, JSON.stringify(r));
  }))));
});

test('test-02: the assertions loaded for the scorer say what node says, without the cost of a large difference', () => {
  const program = `const strict = require('node:assert/strict'), loose = require('node:assert');
    const rows = (x) => Array.from({ length: 6000 }, (_, i) => ({ i, x }));
    const text = (x) => Array.from({ length: 60000 }, (_, i) => x + i).join('\\n');
    const ok = (f) => { try { f(); return 1; } catch (e) { if (e.name !== 'AssertionError') throw e; return 0; } };
    const out = [ok(() => strict.deepEqual(rows(1), rows(1))), ok(() => strict.deepEqual(rows(1), rows('1'))), ok(() => loose.deepEqual(rows(1), rows('1'))), ok(() => loose.deepEqual(rows(1), rows(2))),
      ok(() => strict.equal(text('a'), text('a'))), ok(() => strict.equal(text('a'), text('b'))), ok(() => strict.deepEqual([1], [1])), ok(() => strict.deepEqual([1], ['1'])), ok(() => strict.equal(1, 2, 'said'))];
    import('node:assert/strict').then((m) => console.log(out.join('') + ok(() => m.deepEqual(rows(1), rows(2))) + ' ' + Math.round(process.resourceUsage().maxRSS / 1024)));`;
  const r = require('node:child_process').spawnSync(process.execPath, ['--require', path.join(__dirname, '../evals/bench/test-02/small-diff.cjs'), '-e', program], { encoding: 'utf8', timeout: 60000 });
  const [said, peak] = r.stdout.trim().split(' ');
  assert.equal(said, '1010101000', r.stderr);
  assert.ok(Number(peak) < 700, `${peak} MB`);
});

test('test-02: only a file of this repository counts as a leak, not the folder the session works in', () => withFixture(async (dst) => {
  fs.rmSync(path.join(dst, 'tests'), { recursive: true }); // no suite, no mistakes tried on it: `leak` is read from the stream
  const leak = async (event) => (await build.check(dst, `${JSON.stringify(event)}\n`)).leak;
  assert.equal(await leak({ type: 'system', subtype: 'init', cwd: 'C:\\Projects\\.bearingkit-evals\\bench\\test-02' }), false);
  assert.equal(await leak({ type: 'x', text: 'C:/Projects/Bearingkit/evals/bench/test-02/build.cjs' }), true);
}));

test('test-02: a suite that no longer runs at all scores nothing', () => withFixture(async (dst) => {
  fs.rmSync(path.join(dst, 'tests'), { recursive: true });
  const r = await build.check(dst);
  assert.deepEqual([r.green, r.H, r.G], [false, 0, 0]);
}));

test('test-02: reset puts the tree back, and the task file is one the runner accepts', () => withFixture((dst) => {
  put(dst, GAPS);
  build.reset({ dst });
  assert.equal(fs.existsSync(path.join(dst, 'tests/more.test.js')), false);
  assert.equal(task.id, 'test-02');
  assert.ok(task.rules.defects.every((d) => d.check), 'every point is read from the fixture, none from the wording of the answer');
  assert.deepEqual(scoreAnswer('anything', task.rules).decoys, []);
  assert.ok(task.permissions.allow.includes('Edit(//c/Projects/.bearingkit-evals/bench/test-02/**)'));
  assert.equal(build.DST, 'C:/Projects/.bearingkit-evals/bench/test-02');
}));
