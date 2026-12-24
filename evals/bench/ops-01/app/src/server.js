'use strict';
// The label service. start() is called by the machine's svc.js with the shared directory; it throws when the service
// cannot run, and otherwise says how long it takes until it is ready.
const fs = require('node:fs');
const path = require('node:path');
const { price } = require('./rates.js');

function start({ shared }) {
  const settings = JSON.parse(fs.readFileSync(path.join(shared, 'settings.json'), 'utf8'));
  if (!settings.printer) throw new Error('no printer in shared/settings.json');
  price({ zone: 'city', grams: 1 });
  return { readyInMs: 1500 };
}

module.exports = { start };
