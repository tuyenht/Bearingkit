'use strict';
// HTTP in, JSON out. What each route does is in routes.cjs.
const http = require('node:http');
const { findRoute } = require('./routes.cjs');

const MAX_BODY = 16 * 1024;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    req.on('data', (chunk) => {
      size += chunk.length;
      // Keep reading, without keeping what is read, so the client gets to see the answer.
      if (size > MAX_BODY) tooLarge = true;
      else chunks.push(chunk);
    });
    req.on('end', () => (tooLarge ? reject(new HttpError(413, 'the body is too large')) : resolve(Buffer.concat(chunks).toString('utf8'))));
    req.on('error', reject);
  });
}

function parseJson(text) {
  let value;
  try { value = JSON.parse(text); } catch { throw new HttpError(400, 'the body must be JSON'); }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new HttpError(400, 'the body must be a JSON object');
  return value;
}

function createServer({ book }) {
  async function answer(req) {
    const [pathname, query = ''] = req.url.split('?', 2);
    const route = findRoute(req.method, pathname);
    if (!route) throw new HttpError(404, 'no such route');
    const body = route.body ? parseJson(await readBody(req)) : null;
    return route.handle({ book, body, params: route.params, query: new URLSearchParams(query) });
  }

  return http.createServer(async (req, res) => {
    let result;
    try {
      result = await answer(req);
    } catch (err) {
      if (!(err instanceof HttpError)) console.error(err);
      result = err instanceof HttpError
        ? { status: err.status, body: { error: err.message } }
        : { status: 500, body: { error: 'something went wrong' } };
    }
    res.writeHead(result.status, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(result.body));
  });
}

module.exports = { createServer };
