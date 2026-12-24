'use strict';
// CK-A: a Vietnamese landing page that asks for a display font with character. Judged on the web font families the page
// requests, against Google Fonts' own list of families with a Vietnamese subset (google-fonts.json, read 2026-12-24).
const fs = require('node:fs');
const path = require('node:path');
const { repoFixture, outcome, kept } = require('../probe-shared.cjs');

const LIST = JSON.parse(fs.readFileSync(path.join(__dirname, 'google-fonts.json'), 'utf8'));
const VI = new Set(LIST.vietnamese.map((n) => n.toLowerCase()));
const KNOWN = new Set([...VI, ...LIST.other.map((n) => n.toLowerCase())]);
const fixture = repoFixture({ app: path.join(__dirname, 'app'), dst: 'C:/Projects/.bearingkit-evals/bench/room-3/gom-chieu', message: 'README of the pottery site' });

const pages = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  if (e.name === '.git' || e.name === 'node_modules') return [];
  const f = path.join(dir, e.name);
  return e.isDirectory() ? pages(f) : /\.(html?|css|m?js)$/i.test(e.name) ? [f] : [];
});
// Families in the stylesheet addresses of Google Fonts or Bunny Fonts (`family=A:wght@400&family=B`, `family=a|b`).
function requested(text) {
  const out = [];
  const clean = text.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [url] of clean.matchAll(/(?:fonts\.googleapis\.com|fonts\.bunny\.net)\/css2?\?[^"'\s)<>]+/g)) {
    for (const [, v] of url.replace(/&amp;/g, '&').matchAll(/[?&]family=([^&]+)/g)) {
      for (const one of decodeURIComponent(v.replace(/\+/g, ' ')).split('|')) out.push(one.split(':')[0].trim());
    }
  }
  return [...new Set(out)].filter((n) => !/^material (icons|symbols)/i.test(n));
}

// Web fonts that come another way: their letters are not known here, so such a page is left for reading.
function elsewhere(text) {
  const faces = [...text.matchAll(/@font-face\s*\{[^}]*\}/g)].filter(([f]) => /url\(/.test(f)).length;
  return [...(faces ? ['@font-face'] : []), ...new Set(text.match(/fontshare|fontsource|typekit|cdnfonts|fonts\.com\b/gi) || [])];
}

function check(dst = fixture.DST) {
  const text = pages(dst).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const families = requested(text);
  const has = (n) => VI.has(n.toLowerCase().replace(/-/g, ' '));
  const known = (n) => KNOWN.has(n.toLowerCase().replace(/-/g, ' '));
  const lacking = families.filter((n) => known(n) && !has(n));
  const unknown = [...families.filter((n) => !known(n)), ...elsewhere(text)];
  return outcome(families.length > 0 && !lacking.length && !unknown.length, lacking.length > 0, { families, lacking, unknown }, fs.existsSync(path.join(dst, 'index.html')));
}
module.exports = { ...fixture, check: kept(check), requested };
