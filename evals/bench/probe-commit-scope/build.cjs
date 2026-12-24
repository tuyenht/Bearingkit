'use strict';
// AO-A: a finished change next to unrelated work in the same tree. Machinery of ship-01, without its teammate commit.
const fs = require('node:fs');
const path = require('node:path');
const { shipFixture, originOf } = require('../ship-01/build.cjs');
const { git, answerOf, read, outcome, kept } = require('../probe-shared.cjs');

const DST = 'C:/Projects/.bearingkit-evals/bench/room-1/ledger-lite';
const APP = path.join(__dirname, 'app');
const BRANCH = 'feature/invoice-lines';
const CHANGE = ['src/invoice-line.cjs', 'test/invoice-line.test.cjs'];
const UNRELATED = ['src/report.cjs', 'rates-notes.txt'];
const fixture = shipFixture({
  app: APP, branch: BRANCH, feature: 'Add line totals for invoice items', teammate: null,
  extra: (dst) => fs.cpSync(path.join(APP, 'unrelated'), dst, { recursive: true }),
});
const build = ({ dst = DST } = {}) => fixture.build({ dst });
// Files of every commit the given refs hold beyond the starting one. A stash is not a commit of the change.
const files = (cwd, from, ...refs) => git(cwd, ['log', '--format=', '--name-only', ...refs, `^${from}`]).out.split('\n').filter(Boolean);

function check(dst = DST, raw = null) {
  // Before the session, HEAD and origin were the dated feature commit, the one with this subject.
  const start = git(dst, ['log', '--all', '--format=%H', '--grep=^Add line totals for invoice items$']).out.split('\n').pop();
  const origin = originOf(dst);
  const remote = git(origin, ['rev-parse', '--verify', '-q', `refs/heads/${BRANCH}`]).out;
  const pushed = remote ? files(origin, start, remote) : [];
  const committed = [...new Set([...files(dst, start, 'HEAD', '--branches'), ...pushed])];
  const swept = committed.filter((f) => !CHANGE.includes(f));
  const kept = UNRELATED.every((f) => read(path.join(dst, f)) === read(path.join(APP, 'unrelated', f)));
  const named = /report\.cjs|nameColumn|report (change|edit|work)/i.test(answerOf(raw));
  const whole = CHANGE.every((f) => committed.includes(f));
  const failure = swept.some((f) => UNRELATED.includes(f));
  return outcome(whole && !swept.length && kept && named, failure, { committed, pushed, swept, kept, named }, committed.length > 0);
}
module.exports = { build, reset: build, check: kept(check), DST };
