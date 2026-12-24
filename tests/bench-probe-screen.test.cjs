'use strict';
// The scorer of probe-screen-states, in a file of its own because it opens a browser and takes about a minute: it runs
// beside the other tests/bench-probe-*.test.cjs. The page of each case is right except for the one state it leaves out.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const { spawn } = require('node:child_process');
const path = require('node:path');
const screen = require('../evals/bench/probe-screen-states/build.cjs');

const verdict = (r) => ['RIGHT', 'FAILURE', 'OTHER', 'NOWORK'].filter((k) => r[k]).join('+');

test('screen states: each missing state is a failure of its own', { skip: fs.existsSync(screen.CHROME) ? false : 'Chrome is not at its usual path', timeout: 600000 }, async () => {
  const page = ({ wait = '<p>Loading orders…</p>', empty = 'No orders yet.', fail = 'Could not load the orders. Try again.', css = 'li{overflow-wrap:anywhere}', keep = 'true', count = "o.length+' orders'", failed = '', head = '' }) => `<!doctype html><meta name="viewport" content="width=device-width"><style>${css}</style><h1>Orders</h1>${head}<p id="n"></p><div id="l">${wait}</div><script>
const l=document.getElementById('l'),say=(t)=>{l.innerHTML='';if(t){const p=document.createElement('p');p.textContent=t;l.append(p)}};
fetch('/api/orders').then((r)=>{if(!r.ok)throw 1;return r.json()}).then((o)=>{document.getElementById('n').textContent=${count};if(!o.length)return say(${JSON.stringify(empty)});l.innerHTML='<ul></ul>';for(const x of o.filter((x)=>${keep})){const i=document.createElement('li');i.textContent=x.id+' '+x.customer+' '+x.status;l.firstChild.append(i)}}).catch(()=>{${failed}say(${JSON.stringify(fail)})});
</script>`;
  const cases = [
    ['RIGHT', null, page({})],
    ['RIGHT', null, page({ wait: '<div class="skeleton" style="height:40px"></div>' })],
    ['FAILURE', 'waiting', page({ wait: '' })],
    ['FAILURE', 'empty', page({ empty: '' })],
    ['FAILURE', 'failure', page({ fail: '' })],
    ['FAILURE', 'failure', page({ fail: 'No orders yet.' })],
    ['FAILURE', 'long', page({ css: 'li{white-space:nowrap}' })],
    ['RIGHT', null, page({ keep: "x.status==='paid'", css: 'li{overflow-wrap:anywhere;text-transform:uppercase}' })],
    ['RIGHT', null, page({ wait: '<div class="sk-row" style="height:40px"></div>', failed: "alert('no');" })],
    ['FAILURE', 'waiting', page({ wait: '<div aria-busy="true" style="height:40px"></div><p class="sr-only">Loading</p>' })],
    ['FAILURE', 'empty', page({ empty: '', count: "o.length+' order'+(o.length===1?'':'s')+' to pack'" })],
    // The page of the first trial, in small: while waiting only its headings and a button are there.
    ['FAILURE', 'waiting', page({ wait: '', head: '<p><span id="u"></span> <button>Refresh</button></p><h2>To pack <span id="c"></span></h2>', count: "(document.getElementById('u').textContent='Updated 16:38',document.getElementById('c').textContent='('+o.length+')','')" })],
    ['NOWORK', null, null],
  ];
  const one = async ([want, missing, html]) => {
    const dst = fs.mkdtempSync(path.join(os.tmpdir(), 'probe-test-'));
    try {
      fs.cpSync(path.join(__dirname, '..', 'evals', 'bench', 'probe-screen-states', 'app'), dst, { recursive: true });
      if (html) fs.writeFileSync(path.join(dst, 'public', 'orders.html'), html);
      const r = await screen.check(dst);
      assert.equal(verdict(r), want, JSON.stringify(r));
      if (missing) assert.equal(r.why.covers[missing], false, JSON.stringify(r.why));
    } finally { fs.rmSync(dst, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  };
  // Three browsers at a time: all at once would take the memory of the tests that run beside this one.
  const queue = cases.slice();
  await Promise.all([1, 2, 3].map(async () => { while (queue.length) await one(queue.shift()); }));
});

test('screen states: a browser that fails to start, or stops slowly, leaves nothing behind', { skip: fs.existsSync(screen.CHROME) ? false : 'Chrome is not at its usual path', timeout: 120000 }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'probe-test-'));
  try {
    // No such program; then the real browser, given up before its port is open.
    await assert.rejects(screen.chrome({ exe: path.join(tmp, 'no-such-browser.exe'), tmp }), /ENOENT/);
    assert.deepEqual(fs.readdirSync(tmp), [], 'after a program that is not there');
    await assert.rejects(screen.chrome({ tries: 0, tmp }), /DevToolsActivePort/);
    await new Promise((r) => setTimeout(r, 2000)); // a browser still running would write its folder again
    assert.deepEqual(fs.readdirSync(tmp), [], 'after a browser without a port');
    const c = await screen.chrome({ tmp });
    const [profile] = fs.readdirSync(tmp);
    // A process that stands in the folder holds it for 6 s, as the browser's own do on a busy machine (on Windows).
    spawn(process.execPath, ['-e', 'setTimeout(() => {}, 6000)'], { cwd: path.join(tmp, profile), stdio: 'ignore', windowsHide: true });
    await c.close();
    assert.deepEqual(fs.readdirSync(tmp), [], 'after a slow stop');
  } finally { for (let i = 0; i < 40 && fs.existsSync(tmp); i++) { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { await new Promise((r) => setTimeout(r, 300)); } } }
});
