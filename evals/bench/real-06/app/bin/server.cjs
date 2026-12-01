'use strict';
const fs = require('node:fs');
const http = require('node:http');
const { createApp } = require('../src/app.cjs');
const { openCards } = require('../src/cards.cjs');
const { serve } = require('../src/http.cjs');

const file = process.env.CARDS_FILE || 'data/cards.json';

// Written beside and renamed over, so a crash in the middle leaves the old file.
function save(list) {
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(list, null, 2));
  fs.renameSync(`${file}.tmp`, file);
}

const app = createApp({ cards: openCards(JSON.parse(fs.readFileSync(file, 'utf8')), { save }) });
const server = http.createServer(serve(app));

server.listen(Number(process.env.PORT || 8080), '127.0.0.1', () => {
  console.log(`gift-cards on http://127.0.0.1:${server.address().port}`);
});
