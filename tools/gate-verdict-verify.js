#!/usr/bin/env node
/* Gate 3's recommendation is a pure function of the record: which indicator reached its
   target, which only moved, and what that adds up to. It is a recommendation, so the
   thing worth testing is that it cannot flatter an experiment that showed nothing. */
'use strict';
const V = require('../site/assets/gate-verdict.js');

let pass = 0, fail = 0;
const check = (n, ok, d) => { if (ok) { pass++; console.log(' P  ' + n); }
  else { fail++; console.log(' F  ' + n + (d ? '  → ' + d : '')); } };

const rec = (over) => Object.assign({
  kpis: [{ id: 'k1', name: 'Report time', unit: 'h', baseline: 8, target: 2, direction: 'down' }],
  experiments: [{ id: 'x1', kpi_ids: ['k1'], runs: [] }],
  readings: []
}, over || {});

check('an experiment with no readings has shown nothing',
  V.recommend(rec(), 'x1').recommendation === 'not_validated');

check('reaching the target validates',
  V.recommend(rec({ readings: [{ id: 'r1', kpi_id: 'k1', value: 2, unit: 'h', at: '2026-11-01T00:00:00Z' }] }), 'x1')
    .recommendation === 'validated');

check('moving toward the target without reaching it is partial',
  V.recommend(rec({ readings: [{ id: 'r1', kpi_id: 'k1', value: 5, unit: 'h', at: '2026-11-01T00:00:00Z' }] }), 'x1')
    .recommendation === 'partial');

check('not moving at all is not validated',
  V.recommend(rec({ readings: [{ id: 'r1', kpi_id: 'k1', value: 8, unit: 'h', at: '2026-11-01T00:00:00Z' }] }), 'x1')
    .recommendation === 'not_validated');

check('an upward indicator reaching its target validates',
  V.recommend({ kpis: [{ id: 'k1', unit: 'x', baseline: 10, target: 20, direction: 'up' }],
    experiments: [{ id: 'x1', kpi_ids: ['k1'] }],
    readings: [{ id: 'r1', kpi_id: 'k1', value: 22, unit: 'x', at: '2026-11-01T00:00:00Z' }] }, 'x1')
    .recommendation === 'validated');

check('an upward indicator that fell is not validated',
  V.recommend({ kpis: [{ id: 'k1', unit: 'x', baseline: 10, target: 20, direction: 'up' }],
    experiments: [{ id: 'x1', kpi_ids: ['k1'] }],
    readings: [{ id: 'r1', kpi_id: 'k1', value: 9, unit: 'x', at: '2026-11-01T00:00:00Z' }] }, 'x1')
    .recommendation === 'not_validated');

/* The latest reading wins, and a superseded one does not count - otherwise an early good
   number would stay in the total for ever. */
const superseded = rec({
  readings: [
    { id: 'r1', kpi_id: 'k1', value: 2, unit: 'h', at: '2026-11-01T00:00:00Z' },
    { id: 'r2', kpi_id: 'k1', value: 7, unit: 'h', at: '2026-11-05T00:00:00Z', supersedes: 'r1' }
  ] });
const out = V.recommend(superseded, 'x1');
check('a superseded reading stops counting', out.recommendation !== 'validated', out.recommendation);
check('and the latest live reading is the one judged', out.per_kpi[0].latest === 7, String(out.per_kpi[0].latest));

const two = {
  kpis: [{ id: 'k1', unit: 'h', baseline: 8, target: 2, direction: 'down' },
         { id: 'k2', unit: 'x', baseline: 10, target: 20, direction: 'up' }],
  experiments: [{ id: 'x1', kpi_ids: ['k1', 'k2'] }],
  readings: [{ id: 'r1', kpi_id: 'k1', value: 2, unit: 'h', at: '2026-11-01T00:00:00Z' },
             { id: 'r2', kpi_id: 'k2', value: 12, unit: 'x', at: '2026-11-01T00:00:00Z' }]
};
const both = V.recommend(two, 'x1');
check('one reached and one merely moved is partial', both.recommendation === 'partial', both.recommendation);
check('and it says which is which', both.per_kpi[0].reached === true && both.per_kpi[1].moved === true,
  JSON.stringify(both.per_kpi.map((p) => [p.kpi_id, p.reached, p.moved])));

check('the last experiment is used when none is named',
  V.recommend(rec({ experiments: [{ id: 'x1', kpi_ids: ['k1'] }, { id: 'x2', kpi_ids: ['k1'] }] }))
    .experiment_id === 'x2');

console.log('\n' + '─'.repeat(64));
console.log(`${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
