# The review log

A review often goes several rounds: findings, a fix, another look. Whoever looks next, a colleague or an agent started fresh, has no memory of the rounds before. `.review-log.md` at the root of the repository is that memory.

## Starting a round

Run `node scripts/review-log.cjs start` at the start of each round. It prints three things:

- the round's number;
- what to read: in round 1 the whole change, later only the diff since the previous round began, untracked files included;
- the findings already posted, so that none is posted a second time.

Asking again while nothing has changed answers with the same round. After three rounds on one commit the script refuses (exit 3) and asks for the approach to be reconsidered. `--beyond-cap` goes on, when the owner says so. Outside a git repository it exits 2.

## Writing a finding

Each finding is added to the file by its author, one line under the heading of the current round, `## Round 2` for instance: `file:line` · bug class · what. The bug class is there so that the author of the change looks for every instance, not only the one named. A finding still open in a later round is mentioned as open, with the round it was posted in; it is not written again.

## The file

The script owns the header: `Head`, `Round`, `Snapshot`, `Base`. Everything else belongs to whoever wrote it and is kept from round to round. Another tool may have made the file, without a header or with part of one; the script then goes on from the last round it can tell.

The file is never committed. The script keeps it out with the line `/.review-log.md` in `.git/info/exclude`, which the editor hook also writes. A new commit begins a new log, and the old findings go.
