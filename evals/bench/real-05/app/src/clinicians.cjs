'use strict';
const CLINICIANS = [
  { id: 'gudrun', name: 'Guðrún Jónsdóttir', room: '2' },
  { id: 'einar', name: 'Einar Pálsson', room: '3' },
  { id: 'sigga', name: 'Sigríður Helgadóttir', room: '5' },
];

const clinicianById = (id) => CLINICIANS.find((c) => c.id === id) || null;

module.exports = { CLINICIANS, clinicianById };
