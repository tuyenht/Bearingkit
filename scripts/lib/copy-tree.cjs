'use strict';
// Copies a folder file by file, following links, into a folder that may already exist (files there are overwritten,
// others kept). It stands in for fs.cpSync, which on Node 25.3 for Windows writes into a second folder with a garbled
// name when the destination path holds non-ASCII characters (a project named "dự án"), measured 2026-12-13.
const fs = require('fs');
const path = require('path');

function copyTree(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const name of fs.readdirSync(src)) {
    const from = path.join(src, name);
    const to = path.join(dst, name);
    if (fs.statSync(from).isDirectory()) copyTree(from, to);
    else fs.copyFileSync(from, to);
  }
}

module.exports = { copyTree };
