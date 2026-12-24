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

// Removes a file or a folder; a link is removed, never followed. It stands in for fs.rmSync, which on the same Node
// removes nothing, and reports nothing, when the path holds non-ASCII characters (measured 2026-12-24). The names in
// `last` go after everything else in the folder, in that order.
function removeTree(target, last = []) {
  let st;
  try { st = fs.lstatSync(target); } catch (e) { if (e.code === 'ENOENT') return; throw e; }
  if (!st.isDirectory()) { fs.unlinkSync(target); return; }
  const names = fs.readdirSync(target);
  for (const name of [...names.filter((n) => !last.includes(n)), ...last.filter((n) => names.includes(n))]) removeTree(path.join(target, name));
  fs.rmdirSync(target);
}

module.exports = { copyTree, removeTree };
