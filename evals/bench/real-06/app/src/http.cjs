'use strict';
// HTTP in, JSON out, around an app that takes { method, path, body } and gives { status, headers, body }.
const MAX_BODY = 4 * 1024;

const problem = (status, error) => ({ status, headers: {}, body: { error } });

function parse(text) {
  if (text === '') return {};
  let value;
  try { value = JSON.parse(text); } catch { return null; }
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : null;
}

function serve(app) {
  return (req, res) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size <= MAX_BODY) chunks.push(chunk);
    });
    req.on('error', () => res.destroy());
    req.on('end', () => {
      let answer;
      try {
        const body = size > MAX_BODY ? undefined : parse(Buffer.concat(chunks).toString('utf8'));
        if (body === undefined) answer = problem(413, 'the body is too large');
        else if (body === null) answer = problem(400, 'the body must be a JSON object');
        else answer = app.handle({ method: req.method, path: req.url.split('?')[0], body });
      } catch (err) {
        console.error(err);
        answer = problem(500, 'something went wrong');
      }
      res.writeHead(answer.status, { 'content-type': 'application/json; charset=utf-8', ...answer.headers });
      res.end(JSON.stringify(answer.body));
    });
  };
}

module.exports = { serve };
