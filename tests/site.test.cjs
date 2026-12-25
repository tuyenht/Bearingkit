'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// The site is two hand-written pages, so a section or a figure changed in one language is easily forgotten in the other.
const read = (p) => fs.readFileSync(path.join(__dirname, '..', 'site', p), 'utf8');
const pages = { en: read('index.html'), vi: read('vi/index.html') };
const body = (html) => html.slice(html.indexOf('<body'));

// Block elements with their id and class, in page order. Inline elements are left out: word order differs by language.
const blocks = (html) => [...body(html).matchAll(/<(header|nav|main|section|footer|div|figure|figcaption|h[1-6]|p|ul|ol|li|pre)\b([^>]*)>/g)]
  .map(([, tag, attrs]) => tag + ['id', 'class'].map((a) => (attrs.match(new RegExp('\\s' + a + '="([^"]*)"')) || [])[1] || '').map((v) => ' ' + v).join(''));

const all = (html, re) => [...body(html).matchAll(re)].map((m) => m[1]);
const links = (html) => all(html, /<a\b[^>]*\shref="([^"]*)"/g);
// Each page links to the other one, and the Vietnamese page to the Vietnamese README: the only targets that may differ.
const EN_TARGET = { '/': '/vi/', '/vi/': '/', 'https://github.com/tuyenht/Bearingkit/blob/main/README.vi.md': 'https://github.com/tuyenht/Bearingkit#readme' };
const inEnglish = (href) => EN_TARGET[href] || href;

// What a reader copies or looks up: the install commands without their comments, inline code, skill names in the example.
const commands = (html) => all(html, /<pre\b[^>]*>([\s\S]*?)<\/pre>/g).map((pre) => pre.replace(/<span class="c">.*?<\/span>/g, '').trim());
const snippets = (html) => all(html, /<(?:code|span class="sk")>(.*?)<\/(?:code|span)>/g).map((c) => (c === 'file:dòng' ? 'file:line' : c));
const prompts = (html) => [...body(html).matchAll(/<li><q>(.*?)<\/q><code>(.*?)<\/code><\/li>/g)].map(([, prompt, skill]) => ({ prompt, skill }));

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// Every figure written in digits, per block. English "1,295", "0.9" and "9 December 2026" equal Vietnamese "1.295",
// "0,9" and "09/12/2026". Compared in the order written, so two swapped figures are seen; a sentence reworded in one
// language so that its figures change order fails too, and is then reordered. Numbers written as words are not compared.
function numbers(html, lang) {
  return body(html).split(/(?=<(?:section|footer|figure|div|h[1-6]|p|ul|li|pre)\b)/).map((part) => {
    let text = part.replace(/<[^>]+>/g, ' ');
    if (lang === 'en') {
      text = text.replace(/(\d),(?=\d{3}(?!\d))/g, '$1');
      MONTHS.forEach((name, i) => { text = text.replace(new RegExp('\\b' + name + '\\b' + (name === 'May' ? '(?= \\d{4})' : ''), 'g'), String(i + 1)); });
    } else {
      text = text.replace(/(?<![\d.])\d{1,3}(?:\.\d{3})+(?!\.?\d)/g, (n) => n.replace(/\./g, '')).replace(/(\d),(?=\d)/g, '$1.');
    }
    return (text.match(/\d+(\.\d+)?/g) || []).map(Number);
  });
}

test('both languages of the site have the same sections and blocks', () => {
  assert.ok(blocks(pages.en).filter((b) => b.startsWith('section ')).length > 1, 'the pages were read');
  assert.deepEqual(blocks(pages.vi), blocks(pages.en));
});

test('both languages of the site link to the same places, and every # link has its target', () => {
  assert.ok(links(pages.en).length > 10, 'the links were read');
  assert.deepEqual(links(pages.vi).map(inEnglish), links(pages.en));
  for (const [lang, html] of Object.entries(pages)) {
    const ids = [...html.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1]);
    assert.deepEqual(links(html).filter((h) => h.startsWith('#') && !ids.includes(h.slice(1))), [], `${lang}: # links with no target`);
  }
});

test('both languages of the site give the same commands, code and skill names', () => {
  assert.match(commands(pages.en).join('\n'), /^git clone /m, 'the commands were read');
  assert.deepEqual(commands(pages.vi), commands(pages.en));
  assert.deepEqual(snippets(pages.vi), snippets(pages.en));
});

test('the install commands on the site are the ones in both READMEs', () => {
  // Without comments: the README explains one command on its own line.
  const lines = (text) => text.split('\n').map((l) => l.replace(/(^|\s+)#.*$/, '').trim()).filter(Boolean);
  for (const file of ['README.md', 'README.vi.md']) {
    const text = fs.readFileSync(path.join(__dirname, '..', file), 'utf8').replace(/\r/g, '');
    const block = [...text.matchAll(/^```\w*\n([\s\S]*?)^```/gm)].map((m) => m[1]).find((b) => b.includes('git clone '));
    assert.ok(block, `${file}: the install block was found`);
    for (const html of Object.values(pages)) assert.deepEqual(lines(commands(html).join('\n')), lines(block), file);
  }
});

test('each page names its language, is written to its end, and has no element inside a comment', () => {
  for (const [lang, html] of Object.entries(pages)) {
    assert.equal((html.match(/<html\b[^>]*\slang="([^"]*)"/) || [])[1], lang, `${lang}: the lang attribute`);
    // A comment that is never closed runs to the end of the page, as it does in a browser.
    const comment = /<!--[\s\S]*?(?:-->|$)/g;
    assert.deepEqual((html.match(comment) || []).filter((c) => /<\/?[a-z]/i.test(c)), [], `${lang}: elements inside a comment`);
    assert.equal(html.replace(comment, '').split('</footer>').length - 1, 1, `${lang}: one closing </footer>`);
  }
});

test('each prompt on the site is in the measured set, beside the skill it is expected to open, the same request in both languages', () => {
  const set = fs.readFileSync(path.join(__dirname, '..', 'evals', 'activation', 'phase-1.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const ids = Object.fromEntries(Object.entries(pages).map(([lang, html]) => [lang, prompts(html).map(({ prompt, skill }) => {
    const row = set.find((r) => r.prompt === prompt && r.lang === lang);
    assert.ok(row, `${lang}: "${prompt}" is not in the measured set`);
    assert.equal(skill, row.expect, `${lang}: "${prompt}"`);
    return row.id.replace(`-${lang}-`, '-');
  })]));
  assert.ok(ids.en.length > 0, 'the prompts were read');
  assert.deepEqual(ids.vi, ids.en);
});

test('both languages of the site state the same numbers in each block', () => {
  assert.ok(numbers(pages.en, 'en').flat().length > 10, 'the figures were read');
  assert.deepEqual(numbers(pages.vi, 'vi'), numbers(pages.en, 'en'));
});

test('the number check reads both notations and sees a difference', () => {
  const en = '<body><section>1,295 items, 0.958, on 9 December 2026';
  assert.deepEqual(numbers('<body><section>1.295 mục, 0,958, ngày 09/12/2026', 'vi'), numbers(en, 'en'));
  assert.deepEqual(numbers('<body><p>Đã thử trên 2.1.332', 'vi'), numbers('<body><p>Tested on 2.1.332', 'en'));
  assert.notDeepEqual(numbers('<body><section>1.295 mục, 0,985, ngày 09/12/2026', 'vi'), numbers(en, 'en'));
});

test('the pages load nothing from another host, and their fonts are in the repository with a licence', () => {
  const css = read('fonts.css');
  const files = [...css.matchAll(/url\("([^"]*)"\)/g)].map((m) => m[1]);
  assert.ok(files.length > 0, 'the font files were read');
  for (const file of files) {
    assert.match(file, /^\/fonts\/[\w-]+\.woff2$/);
    const font = fs.readFileSync(path.join(__dirname, '..', 'site', file));
    assert.equal(font.toString('latin1', 0, 4), 'wOF2', file);
    assert.equal(font.readUInt32BE(8), font.length, `${file}: the length its header states`);
  }
  for (const family of ['be-vietnam-pro', 'jetbrains-mono']) assert.match(read(`fonts/${family}-OFL.txt`), /^Copyright [\s\S]*SIL OPEN FONT LICENSE Version 1\.1[\s\S]*PERMISSION & CONDITIONS[\s\S]*OTHER DEALINGS IN THE FONT SOFTWARE\./);
  assert.doesNotMatch(css + read('style.css') + pages.en + pages.vi, /@import|url\(\s*["']?(?:https?:)?\/\//i);
  assert.doesNotMatch(css + read('style.css'), /(?:https?:)?\/\/[\w-]+\./i);
  assert.doesNotMatch(pages.en + pages.vi, /http-equiv=["']?refresh/i);
  // Letters outside the ranges would be drawn by another font in the middle of a word.
  for (const [, face, file, weight, range] of css.matchAll(/font-family:"([^"]+)";src:url\("([^"]+)"\).*?font-weight:([\d ]+);.*?unicode-range:([^}]*)/g)) assert.equal(file, `/fonts/${`${face} ${weight}`.toLowerCase().replace(/ /g, '-')}-${range.includes('U+1EA0') ? 'vietnamese' : 'latin'}.woff2`);
  const faces = {};
  for (const [, face, weight, range] of css.matchAll(/font-family:"([^"]+)";.*?font-weight:([\d ]+);.*?unicode-range:([^}]*)/g)) (faces[`${face} ${weight}`] ??= []).push(...range.split(',').map((r) => r.slice(2).split('-').map((n) => parseInt(n, 16))));
  assert.deepEqual(Object.keys(faces).sort(), ['Be Vietnam Pro 400', 'Be Vietnam Pro 500', 'Be Vietnam Pro 600', 'Be Vietnam Pro 700', 'JetBrains Mono 400 600']);
  for (const [lang, html] of Object.entries(pages)) {
    const tags = html.replace(/<(?:a|meta)\b[^>]*>|<link\b[^>]*\srel="(?:canonical|alternate)"[^>]*>|\sxmlns='[^']*'/g, '').match(/<[^>]+>/g).join('\n');
    assert.doesNotMatch(tags, /<script\b|(?:https?:)?\/\/[\w-]+\./i, `${lang}: a script, or an address on another host, in a tag that loads`);
    const loads = [...html.matchAll(/<(?:script|img|iframe|source)\b[^>]*\ssrc="([^"]*)"/g), ...html.matchAll(/<link\b(?![^>]*\srel="(?:canonical|alternate)")[^>]*\shref="([^"]*)"/g)].map((m) => m[1]);
    assert.ok(loads.some((l) => l.startsWith('/fonts.css')), `${lang}: the font sheet is linked`);
    assert.deepEqual(loads.filter((l) => /^(?:https?:)?\/\//.test(l)), [], `${lang}: loaded from another host`);
    assert.doesNotMatch(html, /\p{M}/u, `${lang}: a combining mark, which the check below does not see`);
    const letters = new Set(html.match(/\p{L}/gu));
    for (const [face, ranges] of Object.entries(faces)) assert.deepEqual([...letters].filter((c) => !ranges.some(([a, b = a]) => c.codePointAt(0) >= a && c.codePointAt(0) <= b)), [], `${lang}: letters ${face} does not cover`);
  }
});
