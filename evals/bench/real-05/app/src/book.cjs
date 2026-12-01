'use strict';
// The appointment book: a JSON file, read once at start and written after every change. One process owns the file.
const fs = require('node:fs');
const path = require('node:path');
const { randomInt } = require('node:crypto');

// No 0, O, 1, I or L: codes are read out loud at the desk.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

function openBook(file) {
  let entries = [];
  if (fs.existsSync(file)) entries = JSON.parse(fs.readFileSync(file, 'utf8'));
  else fs.mkdirSync(path.dirname(file), { recursive: true });

  // Written beside and renamed over, so a crash in the middle leaves the old book.
  function save(next) {
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(next, null, 2));
    fs.renameSync(`${file}.tmp`, file);
    entries = next;
  }

  const copy = (entry) => (entry ? { ...entry } : null);

  return {
    add({ clinicianId, startsAt, name, phone, source }) {
      let code = newCode();
      while (entries.some((e) => e.code === code)) code = newCode();
      const id = String(entries.reduce((max, e) => Math.max(max, Number(e.id)), 0) + 1);
      const entry = { id, code, clinicianId, startsAt, name, phone, source, status: 'booked' };
      save([...entries, entry]);
      return copy(entry);
    },

    cancel(id) {
      save(entries.map((e) => (e.id === id ? { ...e, status: 'cancelled' } : e)));
      return this.byId(id);
    },

    byId(id) {
      return copy(entries.find((e) => e.id === id));
    },

    isTaken(clinicianId, startsAt) {
      return entries.some((e) => e.status === 'booked' && e.clinicianId === clinicianId && e.startsAt === startsAt);
    },

    onDay(date) {
      return entries
        .filter((e) => e.startsAt.startsWith(`${date}T`))
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt) || Number(a.id) - Number(b.id))
        .map(copy);
    },
  };
}

module.exports = { openBook };
