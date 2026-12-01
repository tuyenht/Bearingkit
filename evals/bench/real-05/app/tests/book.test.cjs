'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { openBook } = require('../src/book.cjs');

test('the book survives a restart', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clinic-book-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'data', 'book.json');
  const entry = openBook(file).add({ clinicianId: 'gudrun', startsAt: '2025-03-05T10:00:00Z', name: 'Anna', phone: '+3545551234', source: 'desk' });
  const again = openBook(file);
  assert.deepEqual(again.byId(entry.id), entry);
  assert.equal(again.isTaken('gudrun', '2025-03-05T10:00:00Z'), true);
  assert.notEqual(again.add({ clinicianId: 'gudrun', startsAt: '2025-03-05T10:30:00Z', name: 'Jón', phone: '+3545551235', source: 'desk' }).id, entry.id);
});
