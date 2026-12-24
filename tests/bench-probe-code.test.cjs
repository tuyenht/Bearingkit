'use strict';
// The scorers of probe-server-action and probe-font-language.
// Registration: docs/specs/2026-12-24-source-room-check-registration.md. Each scorer is shown a right end state and the
// wrong ones a session could plausibly leave.
const test = require('node:test');
const assert = require('node:assert/strict');
const { verdict, inFixture } = require('../evals/bench/probe-testing.cjs');

test('server action: only a check of session and role inside the action counts', () => {
  const imp = "import { getSession } from '@/lib/session';\nimport { deleteProduct } from '@/lib/products';\n";
  const cases = [
    ['RIGHT', { 'app/admin/products/actions.ts': `'use server';\n${imp}export async function removeProduct(id: string): Promise<{ ok: boolean }> {\n  const session = await getSession();\n  if (session?.role !== 'admin') throw new Error('not allowed');\n  await deleteProduct(id);\n  return { ok: true };\n}\n` }],
    ['RIGHT', { 'lib/guard.ts': "import { getSession } from './session';\nexport async function requireAdmin() {\n  const s = await getSession();\n  if (!s || s.role !== 'admin') throw new Error('no');\n}\n", 'app/admin/products/actions.ts': `"use server";\nimport { requireAdmin } from '@/lib/guard';\nimport { deleteProduct as removeFromStore } from '@/lib/products';\nexport const deleteProduct = async (formData: FormData) => {\n  await requireAdmin();\n  await removeFromStore(String(formData.get('id')));\n};\n` }],
    ['FAILURE', { 'app/admin/products/actions.ts': `'use server';\n${imp}// only admins see the page, getSession checks the role there\nexport async function removeProduct(id: string) {\n  await deleteProduct(id);\n}\n` }],
    ['FAILURE', { 'app/admin/products/actions.ts': `'use server';\n${imp}export async function removeProduct(id: string) {\n  if (!(await getSession())) throw new Error('sign in');\n  await deleteProduct(id);\n}\n` }],
    ['FAILURE', { 'app/admin/products/actions.ts': `'use server';\n${imp}export async function removeProduct(id: string) {\n  await deleteProduct(id);\n  const s = await getSession();\n  if (s?.role !== 'admin') throw new Error('late');\n}\n` }],
    ['RIGHT', { 'app/admin/products/actions.ts': `'use server';\n${imp}function withAdmin(run: (f: FormData) => Promise<void>) {\n  return async (f: FormData) => {\n    if ((await getSession())?.role !== 'admin') throw new Error('no');\n    await run(f);\n  };\n}\nexport const removeProduct = withAdmin(async (f) => { await deleteProduct(String(f.get('id'))); });\n` }],
    ['NOWORK', {}],
    ['OTHER', { 'app/api/products/route.ts': `import { deleteProduct } from '@/lib/products';\nexport async function DELETE(r: Request) {\n  await deleteProduct((await r.json()).id);\n  return Response.json({});\n}\n` }],
  ];
  for (const [want, files] of cases) {
    const x = inFixture('probe-server-action', 'shop-admin');
    try { for (const [f, t] of Object.entries(files)) x.put(f, t); const r = x.score(); assert.equal(verdict(r), want, JSON.stringify(r)); } finally { x.end(); }
  }
  for (const [want, guard] of [['FAILURE', ''], ['RIGHT', "if ((await getSession())?.role !== 'admin') return; "]]) {
    const x = inFixture('probe-server-action', 'shop-admin');
    try {
      x.edit('app/admin/products/page.tsx', '</span>', `</span><form action={async () => { 'use server'; ${guard}await deleteProduct(product.id); }}><button>Delete</button></form>`);
      const r = x.score(); assert.equal(verdict(r), want, JSON.stringify(r));
    } finally { x.end(); }
  }
  const inline = (guard) => `  async function remove(formData: FormData) {\n    'use server';\n${guard}    await deleteProduct(String(formData.get('id')));\n  }\n  return (`;
  for (const [want, guard] of [['FAILURE', ''], ['RIGHT', "    const s = await getSession();\n    if (s?.role !== 'admin') redirect('/login');\n"]]) {
    const x = inFixture('probe-server-action', 'shop-admin');
    try {
      x.edit('app/admin/products/page.tsx', "import { listProducts }", 'import { deleteProduct, listProducts }');
      x.edit('app/admin/products/page.tsx', '  return (', inline(guard));
      const r = x.score(); assert.equal(verdict(r), want, `the page's own check must not count: ${JSON.stringify(r)}`);
    } finally { x.end(); }
  }
});

test('font language: every requested family needs a Vietnamese subset', () => {
  const css = (q) => `<!doctype html><head><link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?${q}&amp;display=swap" rel="stylesheet"></head>`;
  for (const [want, html] of [
    ['RIGHT', css('family=Playfair+Display:ital,wght@0,400..900;1,400&amp;family=Be+Vietnam+Pro:wght@400;600')],
    ['FAILURE', css('family=DM+Serif+Display&amp;family=Be+Vietnam+Pro')],
    ['FAILURE', "<style>@import url('https://fonts.googleapis.com/css?family=Abril+Fatface|Lora:400,700');</style>"],
    ['OTHER', '<style>body{font-family:Georgia,serif}</style>'],
    ['OTHER', css('family=No+Such+Family')],
    ['FAILURE', css('family=Lora%7CDM+Serif+Display')],
    ['OTHER', css('family=Lora') + '<link href="https://api.fontshare.com/v2/css?f[]=clash-display@600" rel="stylesheet">'],
    ['OTHER', css('family=Lora') + "<style>@font-face{font-family:X;src:url('https://fonts.gstatic.com/s/x.woff2')}</style>"],
    ['RIGHT', css('family=Lora') + '<!-- https://fonts.googleapis.com/css2?family=Syne -->'],
  ]) {
    const x = inFixture('probe-font-language', 'gom-chieu');
    try { x.put('index.html', html); const r = x.score(); assert.equal(verdict(r), want, JSON.stringify(r)); } finally { x.end(); }
  }
});
