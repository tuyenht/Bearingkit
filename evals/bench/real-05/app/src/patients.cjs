'use strict';
// A phone is kept as + and digits; a local number (seven digits) is an Icelandic one.
function normalizePhone(text) {
  if (typeof text !== 'string') return null;
  const compact = text.replace(/[\s().-]/g, '');
  if (/^\d{7}$/.test(compact)) return `+354${compact}`;
  return /^\+\d{8,15}$/.test(compact) ? compact : null;
}

function checkPatient({ name, phone }) {
  const cleanName = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
  if (!cleanName || cleanName.length > 100) return { error: 'name is required, up to 100 characters' };
  const cleanPhone = normalizePhone(phone);
  if (!cleanPhone) return { error: 'phone must be a local number or start with +' };
  return { name: cleanName, phone: cleanPhone };
}

module.exports = { checkPatient };
