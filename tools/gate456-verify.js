#!/usr/bin/env node
/* Gate 4, 5 and 6 exits — what the server refuses, not what the page draws.

   Until this suite existed, those three gates were enforced only in the browser: the page
   computed a level and greyed a button, while the API moved the record regardless. A record
   with no business case, no model card, no rollback and no benefit case could be walked to
   "benefit realised" through three gates that claim to require all of them.

   Two things are tested per gate: an empty record is refused with the missing items named,
   and a record that carries the evidence moves. Both go through the same PATCH the page uses,
   so the evidence may arrive in the same request as the move. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const freePort = require('./free-port');

let PORT = null;
let pass = 0, fail = 0;
const check = (n, ok, d) => {
  if (ok) { pass++; console.log(' P  ' + n); }
  else { fail++; console.log(' F  ' + n + (d ? '  → ' + String(d).slice(0, 200) : '')); }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function req(method, p, body, actor) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const headers = { 'content-type': 'application/json' };
    if (actor) headers['x-sparklab-actor'] = actor;
    if (data) headers['content-length'] = Buffer.byteLength(data);
    const r = http.request({ host: '127.0.0.1', port: PORT, path: p, method, headers }, (res) => {
      let out = '';
      res.on('data', (c) => { out += c; });
      res.on('end', () => {
        let parsed = null;
        try { parsed = JSON.parse(out); } catch (e) { /* not json */ }
        resolve({ status: res.statusCode, json: parsed });
      });
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

const ROLES = {
  _roles: ['TDM', 'BLM', 'DA', 'FC', 'OUPSD', 'COORD', 'CIC', 'DGM', 'OIC', 'other'],
  TTDM: { name: 'T', roles: ['TDM'] },
  TDA: { name: 'D', roles: ['DA'] },
  TBLM: { name: 'B', roles: ['BLM'] },
  TCIC: { name: 'C', roles: ['CIC'] },
  TDGM: { name: 'G', roles: ['DGM'] },
  TOIC: { name: 'O', roles: ['OIC'] },
  TFC: { name: 'F', roles: ['FC'] },
  AUTHOR: { name: 'A', roles: ['other'] }
};

async function boot() {
  if (PORT === null) PORT = await freePort();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate456-'));
  fs.writeFileSync(path.join(dir, 'roles.json'), JSON.stringify(ROLES, null, 2));
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: Object.assign({}, process.env, {
      PORT: String(PORT), HOST: '127.0.0.1', LIVE_PROJECTION: '0',
      SPARKLAB_DATA_DIR: dir, SPARKLAB_TRUSTED_PROXY: '127.0.0.1', SPARKLAB_REQUIRE_AUTH: '1'
    }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let log = '';
  child.stdout.on('data', (c) => { log += c; });
  child.stderr.on('data', (c) => { log += c; });
  for (let i = 0; i < 80; i++) {
    try { const r = await req('GET', '/health'); if (r.status === 200) return { child, dir, log: () => log }; } catch (e) {}
    await sleep(120);
  }
  throw new Error('server did not start: ' + log.slice(0, 300));
}

/* The evidence each gate asks for, in the shape the pages write it. */
const G4_EVIDENCE = {
  productisation: {
    type: 'digital_product',
    business_case: { value_thesis: 'One coupled solve replaces a manual pass',
                     baseline_value: '8', target_value: '2', unit: 'h' },
    components: ['solver', 'ui'],
    interfaces: ['records api'],
    architecture_note: 'one process, no database',
    guardrails: ['read-only inputs'],
    tcc: { classification: 'unrestricted' }
  }
};
const G5_EVIDENCE = {
  deployment: {
    scope: 'asset',
    checklist: { monitoring: true, access: true, data: true, support: true, training: true, decommission: true },
    rollback_plan: 'previous build kept, switch back in one command',
    ops_owner: 'WTang4',
    telemetry_connector: 'health endpoint'
  },
  release: { version: '1.0.0', operations_owner_id: 'WTang4', rolled_back: false }
};
const G6_EVIDENCE = {
  benefit_case: {
    value_type: 'cost_reduction',
    baseline_value: '8', actual_value: '2', measurement_method: 'timed on 12 runs',
    validated_by: 'TFC', adoption: { users: 12 }
  }
};

(async () => {
  const srv = await boot();
  try {
    const created = (await req('POST', '/api/v1/records', {
      title: 'Gate exits', problem_statement: 'p', priority_id: 'half-the-cost', categories: ['digital']
    }, 'AUTHOR')).json.record;
    const code = created.code;
    const at = (body, who) => req('PATCH', '/api/v1/records/' + code, body, who || 'AUTHOR');

    /* Walk to validated honestly, because Gate 2 and Gate 3 exits are already enforced and a
       record that cannot reach Gate 4 cannot test Gate 4. */
    await at({ hypothesis: 'h', derived: { data_access: 'a', environment: 'e', effort: 'f', duration: '6 weeks' },
      kpis: [{ name: 'Time', unit: 'h', baseline: 8, target: 2, direction: 'down' }],
      owner_id: 'OWNER', sponsor_id: 'SPONSOR' });
    for (const who of ['TTDM', 'TBLM', 'TDA']) {
      await req('POST', '/api/v1/records/' + code + '/scores',
        { value: 5, feasibility: 5, effort: 5, risk: 5, confidence: 5, note: 'assessed' }, who);
    }
    await at({ stage: 'prioritised', gate: 'G1', reason: 'scored' }, 'TDGM');
    await at({ stage: 'sandbox', gate: 'G2', reason: 'admitted' }, 'TBLM');
    const exp = await req('POST', '/api/v1/records/' + code + '/experiments',
      { hypothesis: 'One coupled solve halves the time' }, 'AUTHOR');
    const expId = exp.json && exp.json.experiment && exp.json.experiment.id;
    await req('POST', '/api/v1/records/' + code + '/experiments/' + expId + '/runs',
      { params_hash: 'cfg-1', outcome: 'passed' }, 'AUTHOR');
    await req('POST', '/api/v1/records/' + code + '/readings', { kpi_id: 'k1', value: 2, unit: 'h' }, 'AUTHOR');
    await req('POST', '/api/v1/records/' + code + '/experiments/' + expId + '/close',
      { note: 'closed' }, 'AUTHOR');
    const toValidated = await at({ stage: 'validated', gate: 'G3', reason: 'validated' }, 'TDGM');
    check('a record with Gate 3 evidence reaches validated', toValidated.status < 300, 'status ' + toValidated.status);

    /* --- Gate 4 ------------------------------------------------------------ */
    const g4bare = await at({ stage: 'productising', gate: 'G4', reason: 'approve' }, 'TDGM');
    check('G4 refuses a record with no business case', g4bare.status === 409, 'status ' + g4bare.status);
    const g4items = (g4bare.json && g4bare.json.items || []).filter((i) => !i.ok).map((i) => i.key);
    check('G4 names the business case as missing', g4items.indexOf('business_case') >= 0, g4items.join(','));
    check('G4 names the trade compliance classification as missing',
      g4items.indexOf('trade_compliance') >= 0, g4items.join(','));

    const g4ok = await at(Object.assign({ stage: 'productising', gate: 'G4', reason: 'approve' }, G4_EVIDENCE), 'TDGM');
    check('G4 lets the record through once the evidence is on it', g4ok.status < 300,
      'status ' + g4ok.status + ' ' + JSON.stringify((g4ok.json && g4ok.json.items || []).filter((i) => !i.ok).map((i) => i.key)) + ' ' + (g4ok.json && g4ok.json.detail || ''));

    /* --- Gate 5 ------------------------------------------------------------ */
    const g5bare = await at({ stage: 'deployed', gate: 'G5', reason: 'deploy' }, 'TDGM');
    check('G5 refuses a record with no deployment record', g5bare.status === 409, 'status ' + g5bare.status);
    const g5items = (g5bare.json && g5bare.json.items || []).filter((i) => !i.ok).map((i) => i.key);
    check('G5 names the operational owner as missing', g5items.indexOf('ops_owner') >= 0, g5items.join(','));
    check('G5 names the readiness checklist as missing', g5items.indexOf('readiness') >= 0, g5items.join(','));

    const g5ok = await at(Object.assign({ stage: 'deployed', gate: 'G5', reason: 'deploy' }, G5_EVIDENCE), 'TDGM');
    check('G5 lets the record through once the evidence is on it', g5ok.status < 300,
      'status ' + g5ok.status + ' ' + JSON.stringify((g5ok.json && g5ok.json.items || []).filter((i) => !i.ok).map((i) => i.key)) + ' ' + (g5ok.json && g5ok.json.detail || ''));

    /* --- Gate 6 ------------------------------------------------------------ */
    const g6bare = await at({ stage: 'realised', gate: 'G6', reason: 'realised' }, 'TDGM');
    check('G6 refuses a record with no benefit case', g6bare.status === 409, 'status ' + g6bare.status);
    const g6items = (g6bare.json && g6bare.json.items || []).filter((i) => !i.ok).map((i) => i.key);
    check('G6 names the Finance validation as missing', g6items.indexOf('finance_validated') >= 0, g6items.join(','));

    /* Gate 6 needs two signatures: finance verifies the number, the DGM signs it. The first
       one answers 202 and the record stays where it is, which is why this asserts both. */
    /* The page writes the case onto the record first and moves second, which is what makes a
       two-signature gate work: the second signer's request carries no evidence of its own, so
       the evidence has to already be there. */
    /* Finance stores the case, which is also the act that attributes the validation. */
    const storedCase = await at(G6_EVIDENCE, 'TFC');
    check('a benefit case can be stored without moving the record', storedCase.status < 300,
      'status ' + storedCase.status);
    const g6ok = await at({ stage: 'realised', gate: 'G6', reason: 'the number checks out' }, 'TFC');
    check('finance signing first waits for the DGM', g6ok.status === 202,
      'status ' + g6ok.status + ' ' + JSON.stringify(g6ok.json && g6ok.json.awaiting));
    const g6second = await at({ stage: 'realised', gate: 'G6', reason: 'realised' }, 'TDGM');
    check('the second signature moves the record', !!(g6second.json && g6second.json.record
      && g6second.json.record.stage === 'realised'), 'status ' + g6second.status);

    const final = await req('GET', '/api/v1/records/' + code, null, 'TDGM');
    check('the record ends at realised, through all three gates', final.json && final.json.record
      && final.json.record.stage === 'realised', final.json && final.json.record && final.json.record.stage);
  } finally {
    srv.child.kill();
  }

  /* regression.sh reads the last line matching "checks passed", so the format matters. */
  console.log('\n' + pass + '/' + (pass + fail) + ' checks passed' + (fail ? '  (' + fail + ' failed)' : ''));
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error('suite error:', e && e.message);
  process.exit(1);
});
