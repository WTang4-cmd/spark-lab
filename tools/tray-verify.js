#!/usr/bin/env node
/* ============================================================================
   tools/tray-verify.js — what is waiting on me, and only that.

   A tray is easy to fake: a list that shows everything looks busy and means
   nothing. This one is built from the record store, so the properties worth
   asserting are the ones that keep it honest:

     - a record somebody has decided is not waiting on anyone;
     - a person only sees the seats they can actually sign (the DGM does not see
       Gate 2, because the DGM does not decide Gate 2);
     - the age is measured against the live SLA from the configuration, so
       changing the SLA changes the flag without touching code;
     - "ready" means the evidence reached the configured quorum, not a guess.
   ========================================================================== */

'use strict';
const http = require('http');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  P  ' + name); }
  else { fail++; console.log('  F  ' + name + (detail ? '  → ' + detail : '')); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function req(port, method, pathname, body, headers) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const r = http.request({
      hostname: '127.0.0.1', port, path: pathname, method,
      headers: Object.assign(
        data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {},
        headers || {}
      )
    }, (res) => {
      let out = '';
      res.on('data', (c) => { out += c; });
      res.on('end', () => {
        let parsed = null;
        try { parsed = JSON.parse(out); } catch (e) {}
        resolve({ status: res.statusCode, json: parsed, body: out });
      });
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

const PORT = 3971;
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();

async function boot() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tray-'));
  fs.writeFileSync(path.join(dir, 'roles.json'), JSON.stringify({
    _note: 'fixture',
    _roles: ['TDM', 'BLM', 'DA', 'DGM'],
    BOSS1: { name: 'The DGM', roles: ['DGM'] },
    BLM1: { name: 'The BLM', roles: ['BLM'] },
    STAFF1: { name: 'Ordinary Person', roles: [] }
  }, null, 1));

  const scores = (n) => Array.from({ length: n }, (_, i) => ({ scorer: 's' + i, role: 'TDM', value: 4 }));
  fs.writeFileSync(path.join(dir, 'records.json'), JSON.stringify({
    version: 1,
    records: [
      /* waiting on the DGM: three scores, no decision, three days old */
      { id: 'a', code: 'SLB-WEC-CHG-2026-0001', title: 'Undecided, fully scored', stage: 'idea',
        status: 'active', scores: scores(3), stage_entered_at: daysAgo(3), created_at: daysAgo(9), updated_at: daysAgo(3) },
      /* waiting on nobody: decided */
      { id: 'b', code: 'SLB-WEC-CHG-2026-0002', title: 'Already decided', stage: 'idea',
        status: 'active', scores: scores(3), decision: { outcome: 'advance', decided_by: 'BOSS1' },
        stage_entered_at: daysAgo(30), created_at: daysAgo(40), updated_at: daysAgo(30) },
      /* waiting on the BLM: admitted past Gate 1, no Gate 2 decision */
      { id: 'c', code: 'SLB-WEC-CHG-2026-0003', title: 'Needs an admission decision', stage: 'prioritised',
        status: 'active', scores: scores(3), decision: { outcome: 'advance', decided_by: 'BOSS1' },
        stage_entered_at: daysAgo(1), created_at: daysAgo(12), updated_at: daysAgo(1) },
      /* waiting on the DGM, but the evidence is short */
      { id: 'd', code: 'SLB-WEC-CHG-2026-0004', title: 'Only one score', stage: 'idea',
        status: 'active', scores: scores(1), stage_entered_at: daysAgo(1), created_at: daysAgo(1), updated_at: daysAgo(1) }
    ]
  }, null, 1));

  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: Object.assign({}, process.env, {
      PORT: String(PORT), HOST: '127.0.0.1', LIVE_PROJECTION: '0',
      SPARKLAB_DATA_DIR: dir, SPARKLAB_TRUSTED_PROXY: '127.0.0.1', SPARKLAB_REQUIRE_AUTH: '1'
    }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stdout.on('data', () => {});
  child.stderr.on('data', () => {});
  for (let i = 0; i < 60; i++) {
    try { const r = await req(PORT, 'GET', '/health'); if (r.status === 200) return { child, dir }; } catch (e) {}
    await sleep(120);
  }
  throw new Error('server did not start');
}

(async () => {
  console.log('\nThe tray · what is waiting on me, and nothing else\n' + '─'.repeat(64));
  const { child, dir } = await boot();
  const as = (who) => ({ 'x-sparklab-actor': who });

  try {
    const anon = await req(PORT, 'GET', '/api/v1/tray');
    check('nobody signed in gets no list, and is told why', anon.json.signed_in === false && anon.json.count === 0,
      JSON.stringify(anon.json));

    const dgm = await req(PORT, 'GET', '/api/v1/tray', null, as('BOSS1'));
    const dgmCodes = (dgm.json.items || []).map((i) => i.code.slice(-4));
    check('the DGM sees the undecided ideas', dgmCodes.indexOf('0001') >= 0 && dgmCodes.indexOf('0004') >= 0, dgmCodes.join(','));
    check('a decided record is not waiting on anyone', dgmCodes.indexOf('0002') < 0, dgmCodes.join(','));
    check('the DGM does not see Gate 2, which the DGM does not sign', dgmCodes.indexOf('0003') < 0, dgmCodes.join(','));
    check('the count matches the list', dgm.json.count === (dgm.json.items || []).length,
      dgm.json.count + ' vs ' + (dgm.json.items || []).length);

    const ready = (dgm.json.items || []).filter((i) => i.code.slice(-4) === '0001')[0] || {};
    const short = (dgm.json.items || []).filter((i) => i.code.slice(-4) === '0004')[0] || {};
    check('a record with the quorum of scores is reported as ready',
      /ready for a decision/.test(String(ready.detail)), String(ready.detail));
    check('a record short of the quorum says how short',
      /of 3/.test(String(short.detail)), String(short.detail));

    const blm = await req(PORT, 'GET', '/api/v1/tray', null, as('BLM1'));
    const blmItems = blm.json.items || [];
    check('the BLM sees the record that needs an admission decision',
      blmItems.some((i) => i.code.slice(-4) === '0003' && /Gate 2/.test(i.seat)),
      JSON.stringify(blmItems.map((i) => i.code.slice(-4))));

    const staff = await req(PORT, 'GET', '/api/v1/tray', null, as('STAFF1'));
    check('somebody with no seat sees nothing', staff.json.count === 0, JSON.stringify(staff.json.items));

    /* Age against the live SLA: the fixture's 0001 is three days old, so it is
       inside a ten-day SLA and overdue once the SLA is two days. */
    const fresh = (dgm.json.items || []).filter((i) => i.code.slice(-4) === '0001')[0] || {};
    check('a record inside the SLA is not flagged', fresh.overdue === false, 'overdue=' + fresh.overdue);

    const tightened = await req(PORT, 'POST', '/api/v1/settings',
      { settings: { gate: { gate2: { sla_days: 2 } } } }, as('BOSS1'));
    check('the DGM can tighten the SLA', tightened.status === 200, 'status ' + tightened.status);

    const afterSla = await req(PORT, 'GET', '/api/v1/tray', null, as('BOSS1'));
    const nowOverdue = (afterSla.json.items || []).filter((i) => i.code.slice(-4) === '0001')[0] || {};
    check('the same record becomes overdue when the SLA changes', nowOverdue.overdue === true,
      'overdue=' + nowOverdue.overdue + ' sla=' + afterSla.json.sla_days);
    check('and the tray reports the SLA it used', afterSla.json.sla_days === 2, String(afterSla.json.sla_days));

    const overdueFirst = (afterSla.json.items || []);
    const firstNotOverdue = overdueFirst.findIndex((i) => !i.overdue);
    const lastOverdue = overdueFirst.map((i) => i.overdue).lastIndexOf(true);
    check('overdue items are listed before the rest',
      firstNotOverdue < 0 || lastOverdue < firstNotOverdue,
      overdueFirst.map((i) => (i.overdue ? '!' : '.')).join(''));

    check('every item links to the page where the decision is made',
      (dgm.json.items || []).every((i) => /\.html/.test(String(i.href))),
      JSON.stringify((dgm.json.items || []).map((i) => i.href)));
  } finally {
    try { child.kill('SIGKILL'); } catch (e) {}
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
    console.log('─'.repeat(64));
    console.log(`${pass}/${pass + fail} checks passed`);
    process.exit(fail === 0 ? 0 : 1);
  }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
