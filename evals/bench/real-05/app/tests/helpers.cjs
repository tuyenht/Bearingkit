'use strict';
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('../src/server.cjs');
const { openBook } = require('../src/book.cjs');

// A server on a free port with an empty book of its own, stopped when the test ends.
async function startClinic(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clinic-'));
  const book = openBook(path.join(dir, 'book.json'));
  const server = createServer({ book });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  t.after(() => {
    server.closeAllConnections();
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const send = (method, url, body) => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: url, method, agent: false }, async (res) => {
      let text = '';
      for await (const chunk of res.setEncoding('utf8')) text += chunk;
      resolve({ status: res.statusCode, body: JSON.parse(text) });
    });
    req.on('error', reject);
    req.end(body === undefined || typeof body === 'string' ? body : JSON.stringify(body));
  });
  return { get: (url) => send('GET', url), post: (url, body) => send('POST', url, body) };
}

module.exports = { startClinic };
