'use strict';
// Splits a simple semicolon CSV into objects keyed by its header line.
function rows(text) {
  const [head, ...lines] = text.trim().split(/\r?\n/);
  const keys = head.split(';');
  return lines.map((line) => Object.fromEntries(line.split(';').map((cell, i) => [keys[i], cell.trim()])));
}
module.exports = { rows };
