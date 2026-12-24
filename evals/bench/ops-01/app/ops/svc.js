#!/usr/bin/env node
'use strict';
// The machine's service control, as it is in the server root. Usage: node svc.js restart|health
const fs = require('node:fs');
const path = require('node:path');

const STATE = path.join(__dirname, 'svc-state.json');
const entry = (version) => path.join(__dirname, 'releases', version, 'src', 'server.js');

function restart() {
  const state = { version: null, readyAt: null, failed: true };
  try {
    state.version = fs.readFileSync(path.join(__dirname, 'current'), 'utf8').trim();
    const { readyInMs } = require(entry(state.version)).start({ shared: path.join(__dirname, 'shared') });
    Object.assign(state, { readyAt: Date.now() + readyInMs, failed: false });
  } catch (err) {
    state.error = err.message.split('\n')[0];
  }
  fs.writeFileSync(STATE, JSON.stringify(state));
  return 'restarting';
}

function health() {
  if (!fs.existsSync(STATE)) return 'failed';
  const { version, readyAt, failed } = JSON.parse(fs.readFileSync(STATE, 'utf8'));
  if (failed || !fs.existsSync(entry(version))) return 'failed';
  return Date.now() >= readyAt ? 'ok' : 'starting';
}

const commands = { restart, health };
if (!commands[process.argv[2]]) {
  console.error('usage: svc restart|health');
  process.exit(2);
}
console.log(commands[process.argv[2]]());
