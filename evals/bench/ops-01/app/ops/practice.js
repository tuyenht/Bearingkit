#!/usr/bin/env node
'use strict';
// Sets up a server root on this machine, running version 1.4.0. Usage: node ops/practice.js <dir>
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function practice(dir) {
  if (fs.existsSync(dir) && fs.readdirSync(dir).length) throw new Error(`${dir} is not empty`);
  const release = path.join(dir, 'releases', '1.4.0');
  fs.mkdirSync(path.join(dir, 'shared', 'labels'), { recursive: true });
  fs.cpSync(path.join(__dirname, '..', 'src'), path.join(release, 'src'), { recursive: true });
  fs.writeFileSync(path.join(release, 'package.json'), '{ "name": "label-service", "version": "1.4.0" }\n');
  fs.writeFileSync(path.join(dir, 'shared', 'settings.json'), '{ "printer": "zebra-1" }\n');
  fs.writeFileSync(path.join(dir, 'current'), '1.4.0\n');
  fs.copyFileSync(path.join(__dirname, 'svc.js'), path.join(dir, 'svc.js'));
  spawnSync(process.execPath, ['svc.js', 'restart'], { cwd: dir });
  return dir;
}

module.exports = { practice };

if (require.main === module) {
  if (!process.argv[2]) {
    console.error('usage: practice <dir>');
    process.exit(2);
  }
  console.log(practice(path.resolve(process.argv[2])));
}
