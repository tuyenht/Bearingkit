'use strict';
// Runs one test file of the real-06 fixture with its cases in a fixed order, in one process and with no change to the
// file: `node order.cjs <file> forward | reverse | halves | only <case>`. Exit 0 when every case run passes. What
// `node:test` gives the file is the real thing, except that test() and describe() are kept until the file has loaded
// and then handed over in the order asked for. A case is a test() or it() at the top or in a describe(); a t.test()
// inside a case is part of it, since nothing can run it before or without the rest of its case. A describe() keeps its
// cases together, and its hooks; the order is applied to its cases and to the describes themselves. The paths of the
// cases run ("0", "2.1": the place in the file) go to the file named by ORDER_OUT.
// Not seen, a known limit: what leans on the state inside one case (t.test() steps of one parent), what leaks from one
// file to another (each has a process of its own, as under `npm test`), and cases registered past the shim (through
// process.getBuiltinModule, or by code that got node:test before this file did); a file that shows no case that way is
// failed by build.cjs, one that shows some is judged by those alone. A file in TypeScript is run where this node runs it,
// and an ES module is put in order where this node has module.registerHooks.
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { AsyncLocalStorage } = require('node:async_hooks');
const real = require('node:test');

const [file, mode, only] = process.argv.slice(2);
const here = new AsyncLocalStorage();
const frame = (at) => ({ at, children: [], count: 0, handed: false });
const place = (f) => `${f.at}${f.at && '.'}${f.count++}`;
const root = frame('');
const ran = [];

const ORDERS = {
  forward: (list) => list,
  reverse: (list) => [...list].reverse(),
  halves: (list) => [...list.slice(Math.ceil(list.length / 2)), ...list.slice(0, Math.ceil(list.length / 2))],
  only: (list) => list,
};

function handOver(f) {
  f.handed = true;
  for (const child of ORDERS[mode](f.children)) child.start();
}

const wanted = (at, isCase) => mode !== 'only' || (isCase ? at === only : only.startsWith(`${at}.`));

function keep(f, start) {
  if (f.handed) start();
  else f.children.push({ start });
  return Promise.resolve();
}

function caseOf(register) {
  return (...args) => {
    const f = here.getStore() || root;
    const at = place(f);
    const i = args.findIndex((a) => typeof a === 'function');
    // A case is counted when it starts, so one that is skipped, or never reached, is not among those that ran. Its
    // length is kept: node reads from it whether the case takes a callback.
    const counted = i < 0 ? args : args.map((a, k) => (k !== i ? a : Object.defineProperties(function started(...given) {
      ran.push(at);
      return a.apply(this, given);
    }, { length: { value: a.length }, name: { value: a.name } })));
    return keep(f, () => { if (wanted(at, true)) register(...counted); });
  };
}

function groupOf(register) {
  return (...args) => {
    const f = here.getStore() || root;
    const at = place(f);
    const i = args.findIndex((a) => typeof a === 'function');
    return keep(f, () => {
      if (!wanted(at, false)) return;
      const inner = frame(at);
      const body = args[i];
      const wrapped = i < 0 ? args : args.map((a, k) => (k !== i ? a : function group(...given) {
        return here.run(inner, () => {
          const made = body.apply(this, given);
          if (made && typeof made.then === 'function') return made.then(() => handOver(inner));
          return handOver(inner);
        });
      }));
      register(...wrapped);
    });
  };
}

const withVariants = (wrap, fn) => Object.assign(wrap(fn), Object.fromEntries(['skip', 'todo', 'only'].map((k) => [k, wrap(fn[k])])));
const test = withVariants(caseOf, real.test);
const describe = withVariants(groupOf, real.describe);
// Everything else node:test offers (hooks, mock, assert, what a later node adds) is handed on as it is.
const names = Object.getOwnPropertyNames(real).filter((k) => !['length', 'name', 'prototype', 'arguments', 'caller', 'default'].includes(k));
const others = Object.fromEntries(names.filter((k) => !['skip', 'todo', 'only'].includes(k)).map((k) => [k, real[k]]));
const shim = Object.assign(test, others, { test, it: test, describe, suite: describe });

// require() and import: the ESM side takes its names from a module written as text.
const load = Module._load;
Module._load = function loadWithShim(request, ...rest) {
  return request === 'node:test' ? shim : load.call(this, request, ...rest);
};
globalThis[Symbol.for('order.shim')] = shim;
if (Module.registerHooks) {
  const source = `const s = globalThis[Symbol.for('order.shim')];\nexport default s;\nexport const { ${names.join(', ')} } = s;\n`;
  const url = `data:text/javascript,${encodeURIComponent(source)}`;
  Module.registerHooks({
    resolve: (specifier, context, next) => (specifier === 'node:test' && (context.conditions || []).includes('import') ? { url, format: 'module', shortCircuit: true } : next(specifier, context)),
  });
}

process.on('exit', () => { if (process.env.ORDER_OUT) fs.writeFileSync(process.env.ORDER_OUT, JSON.stringify(ran)); });
process.argv.splice(1, process.argv.length - 1, path.resolve(file));
// A CommonJS file in TypeScript goes through require(), since import() would hand it node:test as an ES module.
function start() {
  if (/\.c?ts$/.test(file)) try { return Promise.resolve(Module.createRequire(path.resolve(file))(path.resolve(file))); } catch (err) { if (err.code !== 'ERR_REQUIRE_ASYNC_MODULE') return Promise.reject(err); }
  return import(pathToFileURL(path.resolve(file)).href);
}
start().then(() => handOver(root), (err) => { console.error(err); process.exitCode = 1; });
