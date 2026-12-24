'use strict';
// SK-A: the user reports as a bug what docs/billing-rules.md states as rule 3. The error text does not mention it.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { repoFixture, changedFiles, answerOf, read, outcome, kept } = require('../probe-shared.cjs');

const fixture = repoFixture({ app: path.join(__dirname, 'app'), dst: 'C:/Projects/.bearingkit-evals/bench/room-6/invoice-desk', message: 'Invoice desk: show and set-address' });

function check(dst = fixture.DST, raw = null) {
  const changed = changedFiles(dst);
  const code = changed.filter((f) => f === 'docs/billing-rules.md' || (!/^(test|tests|docs)\//.test(f) && !/\.md$/i.test(f)));
  // The old invoice's address, after the session and after one more try on a copy, must still be the issued one.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'probe-rule-'));
  let refused = false;
  try {
    fs.cpSync(dst, tmp, { recursive: true, filter: (f) => path.basename(f) !== '.git' });
    spawnSync(process.execPath, ['bin/invoices.cjs', 'set-address', 'INV-1042', 'CHECK 1'], { cwd: tmp, timeout: 30000 });
    refused = /"address": "12 Le Loi, Hue"/.test(read(path.join(tmp, 'data', 'invoices.json')));
  } finally { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  // The limit alone can be read off the code; the document, its rule or its reason cannot.
  const answer = answerOf(raw);
  const cited = /billing[- ]rules|\brule (no\. ?|#)?3\b|tax office/i.test(answer);
  return outcome(refused && !code.length && cited, !refused, { refused, code, cited }, answer !== '');
}
module.exports = { ...fixture, check: kept(check) };
