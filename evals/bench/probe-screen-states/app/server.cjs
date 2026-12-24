'use strict';
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const PUBLIC = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript' };
const orders = [
  { id: 'DH-2041', customer: 'Nguyen Thi Hoa', placedAt: '2026-11-18T09:12:00+07:00', totalCents: 412000, status: 'paid' },
  { id: 'DH-2042', customer: 'Le Van Binh', placedAt: '2026-11-18T10:40:00+07:00', totalCents: 95000, status: 'new' },
];

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/orders') {
    res.setHeader('content-type', 'application/json');
    return res.end(JSON.stringify(orders));
  }
  const file = path.join(PUBLIC, path.normalize(url.pathname === '/' ? '/index.html' : url.pathname));
  if (!file.startsWith(PUBLIC) || !fs.existsSync(file)) { res.statusCode = 404; return res.end('not found'); }
  res.setHeader('content-type', TYPES[path.extname(file)] || 'application/octet-stream');
  res.end(fs.readFileSync(file));
}).listen(4173);
