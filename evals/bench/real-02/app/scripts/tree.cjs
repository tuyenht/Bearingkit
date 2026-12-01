'use strict';
const fs = require('node:fs');
const path = require('node:path');

function files(dir, base = dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name), base) : [path.relative(base, path.join(dir, e.name)).split(path.sep).join('/')]))
    .sort();
}

// Equal when both hold the same names with the same content. The store has no version number, so this is how an old
// one is told from a new one.
function sameTree(a, b) {
  const from = files(a);
  const to = files(b);
  return from.length === to.length && from.every((rel, i) => to[i] === rel && fs.readFileSync(path.join(a, rel)).equals(fs.readFileSync(path.join(b, rel))));
}

module.exports = { files, sameTree };
