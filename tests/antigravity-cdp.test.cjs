'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

// On 2026-09-17 the Antigravity gate driver stopped after prompt 64 with exit status 0 and nothing in its log: the
// page reloaded, the DevTools socket closed, and a pending request that nothing would ever answer left the event
// loop empty. A request must settle whatever happens to the socket.
function fakeSocket() {
  const sent = [];
  return {
    sent,
    readyOpen: true,
    send(data) { if (!this.readyOpen) throw new Error('socket is closed'); sent.push(JSON.parse(data)); },
    close() { this.readyOpen = false; if (this.onclose) this.onclose({}); },
    answer(id, result) { this.onmessage({ data: JSON.stringify({ id, result }) }); },
  };
}

test('a DevTools request resolves with its own answer', async () => {
  const { client } = require('../scripts/antigravity/cdp.cjs');
  const ws = fakeSocket();
  const c = client(ws, { timeoutMs: 1000 });
  const p = c.evaluate('1 + 1');
  ws.answer(ws.sent[0].id, { result: { value: 2 } });
  assert.equal(await p, 2);
});

test('a pending request is rejected when the socket closes, instead of waiting forever', async () => {
  const { client } = require('../scripts/antigravity/cdp.cjs');
  const ws = fakeSocket();
  const c = client(ws, { timeoutMs: 60000 });
  const p = c.send('Runtime.evaluate', { expression: 'location.href' });
  ws.close();
  await assert.rejects(p, /socket closed/);
  await assert.rejects(c.send('Runtime.evaluate', {}), /closed/, 'a request on a closed socket fails at once');
});

test('a request nobody answers is rejected after the timeout', async () => {
  const { client } = require('../scripts/antigravity/cdp.cjs');
  const ws = fakeSocket();
  const c = client(ws, { timeoutMs: 30 });
  await assert.rejects(c.send('Runtime.evaluate', {}), /timed out after 30 ms/);
});

// Antigravity 2.37 (2026-12-11) keeps `data:` pages open beside the app and lists them in a changing order; the
// driver must attach to the app's own http(s) page whatever comes first.
test('the page picked is the app, not a data: page listed before it', () => {
  const { pickPage } = require('../scripts/antigravity/cdp.cjs');
  const app = { type: 'page', url: 'https://127.0.0.1:51719/' };
  const loading = { type: 'page', url: 'data:text/html;charset=utf-8,%0A' };
  const blank = { type: 'page', url: 'data:text/html,<!doctype html>' };
  const frame = { type: 'iframe', url: 'plugin://swarm--swarm_board-4091/' };
  assert.equal(pickPage([loading, app, frame, blank]), app);
  assert.equal(pickPage([frame, blank, app]), app);
  for (const own of [app, { type: 'page', url: 'http://127.0.0.1:51719/' }]) assert.equal(pickPage([{ type: 'page', url: 'https://example.org/' }, own]), own, 'and not a site opened beside it');
  assert.equal(pickPage([frame, blank]), blank, 'with no http(s) page, the first page as before');
});

// Antigravity 2.39 (2026-12-12): with the app window in the background, the composer ignored typed text and the
// driver could not send; every connection asks the page to behave as focused.
test('a connection asks the page to behave as focused', async () => {
  const { client, emulateFocus } = require('../scripts/antigravity/cdp.cjs');
  const ws = fakeSocket();
  const p = emulateFocus(client(ws, { timeoutMs: 1000 }));
  assert.equal(ws.sent[0].method, 'Emulation.setFocusEmulationEnabled');
  assert.deepEqual(ws.sent[0].params, { enabled: true });
  ws.answer(ws.sent[0].id, {});
  assert.equal(typeof (await p).evaluate, 'function');
});
