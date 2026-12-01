'use strict';
const { CLINICIANS, clinicianById } = require('./clinicians.cjs');
const { checkSlot, isDate } = require('./slots.cjs');
const { checkPatient } = require('./patients.cjs');

const fail = (status, error) => ({ status, body: { error } });

function listClinicians() {
  return { status: 200, body: CLINICIANS.map(({ id, name }) => ({ id, name })) };
}

function listDay({ book, query }) {
  const date = query.get('date');
  if (!isDate(date)) return fail(400, 'date must be a day, YYYY-MM-DD');
  return { status: 200, body: book.onDay(date) };
}

function createAppointment({ book, body }) {
  const clinician = clinicianById(body.clinicianId);
  if (!clinician) return fail(400, 'no such clinician');
  const slotError = checkSlot(body.startsAt);
  if (slotError) return fail(400, slotError);
  const patient = checkPatient(body);
  if (patient.error) return fail(400, patient.error);
  if (book.isTaken(clinician.id, body.startsAt)) return fail(409, 'that slot is taken');
  const appointment = book.add({ clinicianId: clinician.id, startsAt: body.startsAt, name: patient.name, phone: patient.phone, source: 'desk' });
  return { status: 201, body: appointment };
}

function cancelAppointment({ book, params }) {
  const appointment = book.byId(params[0]);
  if (!appointment) return fail(404, 'no such appointment');
  if (appointment.status === 'cancelled') return fail(409, 'already cancelled');
  return { status: 200, body: book.cancel(appointment.id) };
}

const ROUTES = [
  { method: 'GET', path: /^\/clinicians$/, handle: listClinicians },
  { method: 'GET', path: /^\/desk\/appointments$/, handle: listDay },
  { method: 'POST', path: /^\/desk\/appointments$/, body: true, handle: createAppointment },
  { method: 'POST', path: /^\/desk\/appointments\/(\d+)\/cancel$/, handle: cancelAppointment },
];

function findRoute(method, pathname) {
  for (const route of ROUTES) {
    const match = route.method === method && pathname.match(route.path);
    if (match) return { ...route, params: match.slice(1) };
  }
  return null;
}

module.exports = { findRoute };
