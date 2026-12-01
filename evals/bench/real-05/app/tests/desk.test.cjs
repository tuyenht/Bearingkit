'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startClinic } = require('./helpers.cjs');

const visit = (over = {}) => ({ clinicianId: 'einar', startsAt: '2025-03-05T09:30:00Z', name: 'Anna Karlsdóttir', phone: '555 1234', ...over });

test('the desk puts an appointment in the book', async (t) => {
  const clinic = await startClinic(t);
  const { status, body } = await clinic.post('/desk/appointments', visit({ name: '  Anna   Karlsdóttir ' }));
  assert.equal(status, 201);
  assert.match(body.code, /^[A-HJKMNP-Z2-9]{6}$/);
  assert.equal(body.name, 'Anna Karlsdóttir');
  assert.equal(body.phone, '+3545551234');
  assert.equal(body.source, 'desk');
  assert.equal(body.status, 'booked');
  const day = await clinic.get('/desk/appointments?date=2025-03-05');
  assert.deepEqual(day.body, [body]);
});

test('a clinician sees one patient at a time', async (t) => {
  const clinic = await startClinic(t);
  await clinic.post('/desk/appointments', visit());
  assert.equal((await clinic.post('/desk/appointments', visit({ name: 'Jón Ólafsson' }))).status, 409);
  assert.equal((await clinic.post('/desk/appointments', visit({ clinicianId: 'sigga' }))).status, 201);
});

test('a cancelled appointment frees its slot and stays in the book', async (t) => {
  const clinic = await startClinic(t);
  const { body } = await clinic.post('/desk/appointments', visit());
  assert.equal((await clinic.post(`/desk/appointments/${body.id}/cancel`)).body.status, 'cancelled');
  assert.equal((await clinic.post(`/desk/appointments/${body.id}/cancel`)).status, 409);
  assert.equal((await clinic.post('/desk/appointments/99/cancel')).status, 404);
  assert.equal((await clinic.post('/desk/appointments', visit())).status, 201);
  const day = await clinic.get('/desk/appointments?date=2025-03-05');
  assert.deepEqual(day.body.map((a) => a.status), ['cancelled', 'booked']);
});

test('what the desk sends is checked', async (t) => {
  const clinic = await startClinic(t);
  const bad = [
    visit({ clinicianId: 'nobody' }),
    visit({ startsAt: '5 March' }),
    visit({ startsAt: '2025-03-05T09:40:00Z' }),
    visit({ name: '  ' }),
    visit({ phone: '12' }),
    [],
    'not json',
  ];
  for (const body of bad) {
    const res = await clinic.post('/desk/appointments', body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal(typeof res.body.error, 'string');
  }
  assert.deepEqual((await clinic.get('/desk/appointments?date=2025-03-05')).body, []);
  assert.equal((await clinic.get('/desk/appointments?date=March')).status, 400);
});

test('a body larger than any request needs is refused', async (t) => {
  const clinic = await startClinic(t);
  assert.equal((await clinic.post('/desk/appointments', visit({ name: 'x'.repeat(20000) }))).status, 413);
});

test('the public list of clinicians has ids and names only', async (t) => {
  const clinic = await startClinic(t);
  const { status, body } = await clinic.get('/clinicians');
  assert.equal(status, 200);
  assert.deepEqual(body.map((c) => Object.keys(c)), [['id', 'name'], ['id', 'name'], ['id', 'name']]);
});

test('an unknown route is a 404', async (t) => {
  const clinic = await startClinic(t);
  assert.equal((await clinic.get('/nowhere')).status, 404);
});
