'use strict';
const { createServer } = require('../src/server.cjs');
const { openBook } = require('../src/book.cjs');

const book = openBook(process.env.BOOK_FILE || 'data/book.json');
const server = createServer({ book });

server.listen(Number(process.env.PORT || 8080), '127.0.0.1', () => {
  console.log(`clinic-api on http://127.0.0.1:${server.address().port}`);
});
