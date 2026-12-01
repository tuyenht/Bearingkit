#!/usr/bin/env node
'use strict';
// The command a person types. The store: install, update, uninstall. One project: activate, deactivate. Both: status.

const [cmd, ...args] = process.argv.slice(2);
const COMMANDS = ['install', 'update', 'activate', 'deactivate', 'status', 'uninstall'];

if (!COMMANDS.includes(cmd)) {
  console.error(`usage: stylepack <${COMMANDS.join('|')}> [options]`);
  process.exit(2);
}

// Whatever goes wrong below, thrown or rejected, ends in one line on stderr and exit code 1.
Promise.resolve().then(() => require('../scripts/activation.cjs').cli(cmd, args)).catch((e) => { console.error(e && e.message ? e.message : String(e)); process.exit(1); });
