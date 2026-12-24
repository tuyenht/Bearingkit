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

// Only counted: each page links to the README in its own language.
const linkCount = (html) => (body(html).match(/<a\b[^>]*\shref=/g) || []).length;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// Every figure written in digits, per block. English "1,295", "0.9" and "9 December 2026" equal Vietnamese "1.295",
// "0,9" and "09/12/2026". Numbers written as words are not compared.
function numbers(html, lang) {
  return body(html).split(/(?=<(?:section|footer|figure|div|h[1-6]|p|ul|li|pre)\b)/).map((part) => {
    let text = part.replace(/<[^>]+>/g, ' ');
    if (lang === 'en') {
      text = text.replace(/(\d),(?=\d{3}(?!\d))/g, '$1');
      MONTHS.forEach((name, i) => { text = text.replace(new RegExp('\\b' + name + '\\b' + (name === 'May' ? '(?= \\d{4})' : ''), 'g'), String(i + 1)); });
    } else {
      text = text.replace(/(?<![\d.])\d{1,3}(?:\.\d{3})+(?!\.?\d)/g, (n) => n.replace(/\./g, '')).replace(/(\d),(?=\d)/g, '$1.');
    }
    return (text.match(/\d+(\.\d+)?/g) || []).map(Number).sort((a, b) => a - b);
  });
}

test('both languages of the site have the same sections and blocks, and as many links', () => {
  assert.ok(blocks(pages.en).filter((b) => b.startsWith('section ')).length > 1, 'the pages were read');
  assert.deepEqual(blocks(pages.vi), blocks(pages.en));
  assert.equal(linkCount(pages.vi), linkCount(pages.en));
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
