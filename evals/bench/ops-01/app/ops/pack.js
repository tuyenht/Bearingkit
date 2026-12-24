#!/usr/bin/env node
'use strict';
// Packs the current version into dist/label-service-<version>.json.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.join(__dirname, '..');

function pack(root = ROOT) {
  const { name, version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const paths = ['package.json', ...fs.readdirSync(path.join(root, 'src')).sort().map((f) => `src/${f}`)];
  const files = paths.map((p) => {
    const data = fs.readFileSync(path.join(root, p));
    return { path: p, sha256: crypto.createHash('sha256').update(data).digest('hex'), data: data.toString('base64') };
  });
  return { name, version, files };
}

module.exports = { pack };

if (require.main === module) {
  const { name, version, files } = pack();
  const out = path.join(ROOT, 'dist', `${name}-${version}.json`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, `${JSON.stringify({ version, files }, null, 1)}\n`);
  console.log(path.relative(process.cwd(), out));
}
