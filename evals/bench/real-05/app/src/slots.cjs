'use strict';
// The slots of the book: half an hour, on the hour or the half hour, Monday to Friday from 08:00, the last at 16:30.
const FIRST = 8 * 60;
const LAST = 16 * 60 + 30;
const LENGTH = 30;

const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

// `new Date` rolls 30 February over to March, so the text must come back as it went in.
function parseInstant(text) {
  if (typeof text !== 'string' || !INSTANT.test(text)) return null;
  const date = new Date(text);
  if (Number.isNaN(date.getTime()) || date.toISOString() !== text.replace('Z', '.000Z')) return null;
  return date;
}

const isDate = (text) => typeof text === 'string' && DAY.test(text) && parseInstant(`${text}T00:00:00Z`) !== null;

// The reason a time cannot be an appointment, or null when it can.
function checkSlot(startsAt) {
  const start = parseInstant(startsAt);
  if (!start) return 'startsAt must be a time, YYYY-MM-DDTHH:MM:SSZ';
  const day = start.getUTCDay();
  if (day === 0 || day === 6) return 'the clinic is closed at weekends';
  const minutes = start.getUTCHours() * 60 + start.getUTCMinutes();
  if (start.getUTCSeconds() !== 0 || minutes % LENGTH !== 0) return 'appointments start on the hour or the half hour';
  if (minutes < FIRST || minutes > LAST) return 'the clinic is open from 08:00 to 17:00';
  return null;
}

module.exports = { checkSlot, isDate };
