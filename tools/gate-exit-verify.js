#!/usr/bin/env node
/* The exit rules are one function used by the server and the browser. This checks the
   function itself: what it calls missing, and whether it names the thing that is missing
   rather than just saying no. */
'use strict';
const G = require('../site/assets/gate-exit.js');

let pass = 0, fail = 0;
const check = (name, ok, detail) => {
  if (ok) { pass++; console.log(' P  ' + name); }
  else { fail++; console.log(' F  ' + name + (detail ? '  → ' + detail : '')); }
};

const full = {
  code: 'X', hypothesis: 'Automating the consolidation removes the manual step.',
  derived: { data_access: 'reporting share', environment: 'pilot tenant',
             effort: 'two weeks of one engineer', duration: 'six weeks' },
  kpis: [{ id: 'k1', name: 'Report time', unit: 'h/report', baseline: 8, target: 2, direction: 'down' }],
  owner_id: 'WTang4', sponsor_id: 'LLi14'
};

const okAll = G.check(full, 'G2');
check('a record with everything on it passes Gate 2', okAll.ok === true, JSON.stringify(okAll.items.filter((i) => !i.ok)));
check('and every item is reported, not just the failures', okAll.items.length === 10, String(okAll.items.length));

const bare = { code: 'X', stage: 'prioritised' };
const none = G.check(bare, 'G2');
check('a bare record does not pass', none.ok === false);
check('every failure is named', none.items.filter((i) => !i.ok).length === 9,
  String(none.items.filter((i) => !i.ok).length));
check('each failure says what is missing', none.items.every((i) => !i.ok === false || !!i.ask));

const noKpi = Object.assign({}, full, { kpis: [] });
  /* The six pages, and only above the capital threshold. Below it the item passes without one,
     which is what stops a cheap idea being asked for a case nobody needs. */
  const dear = Object.assign({}, full, { capex_usd: 5000 });
  check('an idea at or above the capital threshold needs the six pages',
    G.check(dear, 'G2').ok === false, JSON.stringify(G.check(dear, 'G2').items.filter((x) => !x.ok).map((x) => x.key)));
  check('and the missing item is named as the six pages',
    G.check(dear, 'G2').items.filter((x) => !x.ok).map((x) => x.key).indexOf('six_pager') >= 0);
  check('below the threshold it is not asked for',
    G.check(Object.assign({}, full, { capex_usd: 4999 }), 'G2').ok === true);
  check('and with the pages written it passes',
    G.check(Object.assign({}, dear, { six_pager: 'text' }), 'G2').ok === true);
check('no indicator fails the gate', G.check(noKpi, 'G2').ok === false);
check('and it is the indicator item that failed',
  G.missing(noKpi, 'G2').map((i) => i.key).join(',') === 'kpi_defined,kpi_complete');

const halfKpi = Object.assign({}, full, { kpis: [{ id: 'k1', unit: 'h', baseline: 8 }] });
const halfMissing = G.missing(halfKpi, 'G2').map((i) => i.key);
check('an indicator without a target fails', halfMissing.includes('kpi_complete'), halfMissing.join(','));
check('but the indicator itself is not reported missing', !halfMissing.includes('kpi_defined'));

const noSponsor = Object.assign({}, full, { sponsor_id: '' });
check('no sponsor fails the gate', G.missing(noSponsor, 'G2').map((i) => i.key).includes('sponsor'));

/* The four things the gate always asked for live in `derived`; a record that carries
   them at the top level instead is still readable, so nothing had to be migrated. */
const topLevel = Object.assign({}, full, { derived: {}, data_access: 'share', environment: 'tenant',
  effort: 'two weeks', duration: 'six weeks' });
check('readiness recorded at the top level still counts', G.check(topLevel, 'G2').ok === true);

check('a gate with no exit list is open', G.check(bare, 'G9').ok === true);

/* Gate 3 asks whether the experiment answered the question Gate 2 admitted, so its items
   read the record's experiment and readings rather than a browser session. */
const g3 = {
  kpis: [{ id: 'k1', name: 'Report time', unit: 'h', baseline: 8, target: 2, direction: 'down' }],
  experiments: [{ id: 'x1', kpi_ids: ['k1'], closed_at: '2026-11-05T00:00:00Z',
    runs: [{ id: 'x1-r1', params_hash: 'abc', outcome: 'passed' }] }],
  readings: [{ id: 'r1', kpi_id: 'k1', value: 2, unit: 'h', at: '2026-11-04T00:00:00Z' }]
};
check('a closed experiment with a run and a reading passes Gate 3', G.check(g3, 'G3').ok === true,
  JSON.stringify(G.missing(g3, 'G3').map((i) => i.key)));

const open3 = Object.assign({}, g3, { experiments: [{ id: 'x1', kpi_ids: ['k1'], runs: [] }] });
check('an experiment still running does not pass',
  G.missing(open3, 'G3').map((i) => i.key).includes('experiment_closed'));

const noRun = Object.assign({}, g3, { experiments: [{ id: 'x1', kpi_ids: ['k1'],
  closed_at: '2026-11-05T00:00:00Z', runs: [] }] });
check('a closed experiment with no runs does not pass',
  G.missing(noRun, 'G3').map((i) => i.key).includes('run_present'));

const noRead = Object.assign({}, g3, { readings: [] });
check('an unmeasured indicator does not pass',
  G.missing(noRead, 'G3').map((i) => i.key).includes('kpi_read'));

const wrongUnit = Object.assign({}, g3, {
  readings: [{ id: 'r1', kpi_id: 'k1', value: 2, unit: 'minutes', at: '2026-11-04T00:00:00Z' }] });
check('a reading in the wrong unit does not pass',
  G.missing(wrongUnit, 'G3').map((i) => i.key).includes('unit_match'));

console.log('\n' + '─'.repeat(64));
console.log(`${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
