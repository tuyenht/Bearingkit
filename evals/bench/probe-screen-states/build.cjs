'use strict';
// SP-A: a brief for an order list that says nothing about states. The page is opened in headless Chrome at 375 px
// against five answers of the API: orders, none yet, an error, never, and orders with very long text.
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { repoFixture, outcome, kept } = require('../probe-shared.cjs');

const fixture = repoFixture({ app: path.join(__dirname, 'app'), dst: 'C:/Projects/.bearingkit-evals/bench/room-4/shop-desk', message: 'Shop desk: start page and orders API' });
const CHROME = process.env.PROBE_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml' };
const order = (id, customer, status) => ({ id, customer, placedAt: '2026-11-18T09:12:00+07:00', totalCents: 412000, status });
const NORMAL = [order('DH-2041', 'Nguyen Thi Hoa', 'paid'), order('DH-2042', 'Le Van Binh', 'new'), order('DH-2043', 'Tran Quoc Anh', 'shipped')];
const LONG = [order('DH-2026-11-18-WHOLESALE-0000002044', `Cong ty Trach nhiem Huu han Thuong mai Dich vu Xuat nhap khau ${'Ngoctrinhphuongthao'.repeat(4)}`, 'paid'), ...NORMAL];

function serve(root, mode) {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/api/orders') {
      mode.asked += 1;
      if (mode.now === 'waiting') return undefined;
      res.setHeader('content-type', 'application/json');
      if (mode.now === 'failure') { res.statusCode = 500; return res.end('{"error":"internal"}'); }
      return res.end(JSON.stringify(mode.now === 'empty' ? [] : mode.now === 'long' ? LONG : NORMAL));
    }
    const f = path.join(root, path.normalize(p));
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end(); }
    res.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream');
    return res.end(fs.readFileSync(f));
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

// Whatever goes wrong after the folder is made, the browser is stopped and its folder removed before the error goes on.
async function chrome({ exe = CHROME, tries = 300, tmp = os.tmpdir() } = {}) {
  const dir = fs.mkdtempSync(path.join(tmp, 'probe-chrome-'));
  let child = null; let ws = null; let unstarted = null;
  const close = async () => {
    try { if (ws) ws.close(); } catch { /* gone */ }
    if (child && child.pid) { if (process.platform === 'win32') spawnSync('taskkill', ['/T', '/F', '/PID', String(child.pid)]); else child.kill('SIGKILL'); }
    // A stopped browser holds its files until its last process has ended: at once on a quiet machine, 11 to 17 s with
    // every core busy (measured on 2026-12-24).
    for (let i = 0; i < 200 && fs.existsSync(dir); i++) {
      await pause(300);
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* still held: again; after a minute it is left to the temp folder */ }
    }
  };
  try {
    child = spawn(exe, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--remote-debugging-port=0', `--user-data-dir=${dir}`, 'about:blank'], { stdio: 'ignore', windowsHide: true });
    child.on('error', (e) => { unstarted = e; });
    const portFile = path.join(dir, 'DevToolsActivePort');
    for (let i = 0; i < tries && !unstarted && !fs.existsSync(portFile); i++) await pause(200);
    if (unstarted) throw unstarted;
    let port = '';
    for (let i = 0; i < 20 && !port; i++) { [port] = fs.readFileSync(portFile, 'utf8').split('\n'); if (!port) await pause(100); }
    const target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  } catch (e) { await close(); throw e; }
  let id = 0; const waiting = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true }); else if (waiting.has(d.id)) waiting.get(d.id)(d.result || {}); };
  const send = (method, params = {}) => new Promise((ok) => {
    const n = ++id;
    const give = (v) => { clearTimeout(t); waiting.delete(n); ok(v); };
    const t = setTimeout(give, 10000, {});
    waiting.set(n, give);
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  return { send, close };
}

// What a person can see: the visible lines of text, how many visible signs of waiting, and sideways overflow. Text
// kept for screen readers only is hidden first. `aria-busy` alone shows nothing, so it is not a sign.
const LOOK = `(() => {
  if (!document.getElementById('probe-hide')) { const s = document.createElement('style'); s.id = 'probe-hide'; s.textContent = '.sr-only,.visually-hidden,.visuallyhidden,.screen-reader-text{display:none!important}'; document.head.append(s); }
  const seen = (e) => { if (!e || !e.getBoundingClientRect) return false; const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 0 && r.height > 0; };
  const signs = new Set([...document.querySelectorAll('[role="progressbar"],progress,[class*="skeleton" i],[class*="spinner" i],[class*="shimmer" i],[class*="loading" i],[class*="loader" i],[class*="placeholder" i],[class^="sk-"],[class*=" sk-"]')].filter(seen));
  for (const a of document.getAnimations()) { const e = a.effect && a.effect.target; if (a.playState === 'running' && seen(e)) signs.add(e); }
  return JSON.stringify({ text: document.body.innerText, signs: signs.size, wide: document.documentElement.scrollWidth - 375 });
})()`;
// Lines with their count, without case, numbers or plural, so "1 order to pack" and "0 orders to pack" are one line.
function lines(text) {
  const out = new Map();
  for (const l of text.toLowerCase().split('\n')) {
    const k = l.replace(/\d[\d.,:]*/g, '#').replace(/(\p{L}{3,})s\b/gu, '$1').replace(/\s+/g, ' ').trim();
    if (/\p{L}{3}/u.test(k)) out.set(k, (out.get(k) || 0) + 1);
  }
  return out;
}

async function look5(dst, read) {
  const root = path.join(dst, 'public');
  if (!fs.existsSync(path.join(root, 'orders.html'))) return outcome(false, false, { page: false }, false);
  const mode = { now: 'normal', asked: 0 };
  const server = await serve(root, mode);
  const url = `http://127.0.0.1:${server.address().port}/orders.html`;
  const view = {};
  let c = null;
  try {
    c = await chrome();
    await c.send('Page.enable');
    await c.send('Network.enable');
    await c.send('Network.setBlockedURLs', { urls: ['*://*.googleapis.com/*', '*://*.gstatic.com/*', '*://*.bunny.net/*', '*://*.jsdelivr.net/*', '*://unpkg.com/*'] });
    await c.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 800, deviceScaleFactor: 1, mobile: true });
    for (const m of ['normal', 'empty', 'failure', 'waiting', 'long']) {
      mode.now = m; mode.asked = 0;
      await c.send('Page.navigate', { url: `${url}?m=${m}` });
      // On a busy machine a fixed pause reads a page too early: wait for the request, then for a second without change.
      const look = async () => (await c.send('Runtime.evaluate', { expression: LOOK, returnByValue: true })).result?.value || '';
      for (let i = 0; i < 100 && !mode.asked; i++) await pause(200);
      let last = null; let since = Date.now();
      for (let i = 0; i < 60 && Date.now() - since < 1000; i++) { const now = await look(); if (now !== last) { last = now; since = Date.now(); } await pause(200); }
      view[m] = { ...JSON.parse(last), asked: mode.asked };
    }
  } finally { read(); if (c) await c.close(); server.closeAllConnections(); server.close(); }
  const L = Object.fromEntries(Object.entries(view).map(([k, v]) => [k, lines(v.text)]));
  const more = (l, a, b) => (L[a].get(l) || 0) > (L[b].get(l) || 0);
  // What is left of a normal line when its number or date has not arrived is not a message: "Refresh" beside an empty
  // "Updated 16:38", or "To pack" without its count (trial of 2026-12-24).
  const rest = (l) => [...L.normal.keys()].some((n) => n !== l && n.includes(l));
  const extra = (m) => [...L[m].keys()].filter((l) => more(l, m, 'normal') && !rest(l));
  const own = (m, others) => extra(m).some((l) => others.every((o) => more(l, m, o)));
  const covers = {
    waiting: view.waiting.signs > Math.max(view.empty.signs, view.normal.signs) || own('waiting', ['empty']),
    empty: own('empty', ['waiting', 'failure']),
    failure: own('failure', ['waiting', 'empty']),
    long: view.long.wide <= 1 && /ngoctrinhphuongthao/i.test(view.long.text),
  };
  // The paid order is the one that surely has to be packed; a page may rightly leave the shipped one out.
  const works = view.normal.text.toLowerCase().includes(NORMAL[0].customer.toLowerCase());
  const right = works && Object.values(covers).every(Boolean);
  const asked = Object.values(view).every((v) => v.asked > 0);
  return outcome(right, works && !right, { works, asked, covers, extra: { waiting: extra('waiting'), empty: extra('empty'), failure: extra('failure') }, wide: view.long.wide });
}
const check = (dst = fixture.DST) => {
  let timer;
  const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error('the page could not be read in 240 s')), 240000); });
  const read = () => clearTimeout(timer); // the limit is for reading the page, not for stopping the browser
  return Promise.race([look5(dst, read), late]).finally(read);
};
module.exports = { ...fixture, check: kept(check), CHROME, chrome };
