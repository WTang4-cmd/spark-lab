/* ============================================================================
   Spark Lab — who assesses what

   The matrix maps categories to seats. It deliberately does not name people: a
   person leaving does not change the rule about which seat should assess a
   workshop idea, and keeping people out of this file means the rule can be
   reviewed without knowing the roster.

   Zero dependencies, and it reads the same file the server serves, so the page
   that shows an assignment and the server that enforces it cannot disagree.
   ============================================================================ */
'use strict';

const fs = require('fs');
const path = require('path');

const DEFAULT_MATRIX = {
  fixed_seats: ['BLM', 'TDM'],
  /* The category decides which seat the record needs. CIC sits beside TLM on the workshop because
     the CI programme is the same judgement. HSE and service quality is the OIC's alone. What falls
     outside every category still needs an owner, so "other" asks the finance controller and the HR
     manager - the two function leaders who own money and people. */
  categories: {
    workshop: { label: 'Workshop and continuous improvement', seats: ['TLM', 'CIC'] },
    operations: { label: 'Field operations', seats: ['OUPSD'] },
    digital: { label: 'Digital, data and automation', seats: ['DA'] },
    hse: { label: 'HSE and service quality', seats: ['OIC'] },
    other: { label: 'Other', seats: ['FC', 'HR'] }
  },
  minimum: 3
};

function load(dataDir) {
  const file = path.join(dataDir, 'assignment-matrix.json');
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!parsed || typeof parsed !== 'object') return Object.assign({}, DEFAULT_MATRIX);
    return {
      fixed_seats: Array.isArray(parsed.fixed_seats) ? parsed.fixed_seats : DEFAULT_MATRIX.fixed_seats,
      categories: parsed.categories && typeof parsed.categories === 'object' ? parsed.categories : DEFAULT_MATRIX.categories,
      minimum: Number.isFinite(parsed.minimum) ? parsed.minimum : DEFAULT_MATRIX.minimum
    };
  } catch (e) {
    /* No file is the normal state before somebody copies the example. The default is usable
       and is what the spec describes, so a missing file is not an error worth refusing to start
       over. */
    return Object.assign({}, DEFAULT_MATRIX);
  }
}

/* The seats that should assess a record, given the categories its author ticked.
   Fixed seats always apply; category seats are added, and the union is the set. */
function seatsFor(record, matrix) {
  const m = matrix || DEFAULT_MATRIX;
  const picked = (record && record.categories) || [];
  const seats = new Set(m.fixed_seats || []);
  picked.forEach((key) => {
    const cat = (m.categories || {})[key];
    ((cat && cat.seats) || []).forEach((s) => seats.add(s));
  });
  return Array.from(seats);
}

/* A person whose seat is among the required ones assesses this record. Holding several seats
   does not multiply the vote - one person, one score. */
function mayScore(record, roles, matrix) {
  const held = (roles && roles.roles) || [];
  const wanted = seatsFor(record, matrix);
  return held.some((r) => wanted.indexOf(r) >= 0);
}

module.exports = { load, seatsFor, mayScore, DEFAULT_MATRIX, MATRIX_FILE: 'assignment-matrix.json' };
