#!/usr/bin/env node
/* Who said the number was validated, and when does it count.

   Two failures, one cause: a field that names a person's act was writable by anyone, and the
   projection that feeds the DGM's Impact page trusted it.

   1. A benefit case posted by someone who is not the finance controller kept whatever
      `validated_by` the request carried, so a record could read "finance validated" before
      any finance controller had looked at it.
   2. The projection counted a case on `validated_by` alone, so a record still sitting at
      "deployed" - not signed at Gate 6 - was already being summed into the number.

   Both are checked here through the API the pages use. */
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
  TDGM: { name: 'G', roles: ['DGM'] },
  TFC: { name: 'F', roles: ['FC'] },
  TMANAGER: { name: 'M', roles: ['TDM'] },
  AUTHOR: { name: 'A', roles: ['other'] }
};

async function boot() {
  if (PORT === null) PORT = await freePort();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'benefit-'));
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

const CASE = {
  value_type: 'cost_reduction', baseline_value: 1200000, target_value: 400000,
  actual_value: 380000, unit: 'USD', baseline_source: 'ledger',
  measurement_method: 'finance', period: 'Q3 2026', adoption: { users: 11 }
};

(async () => {
  const srv = await boot();
  try {
    const created = (await req('POST', '/api/v1/records', {
      title: 'Benefit provenance', problem_statement: 'p', priority_id: 'half-the-cost', categories: ['digital']
    }, 'AUTHOR')).json.record;
    const code = created.code;
    const at = (body, who) => req('PATCH', '/api/v1/records/' + code, body, who);
    const read = () => req('GET', '/api/v1/records/' + code, null, 'TTDM');
    const sumOnGlass = async () => {
      const p = await req('GET', '/api/v1/projections/homepage', null, 'TTDM');
      const j = p.json || {};
      return JSON.stringify(j).match(/"cost_reduction[^}]*"/) ? j : j;
    };

    /* Someone who is not the finance controller posts a case that claims validation. */
    const spoof = await at({ benefit_case: Object.assign({}, CASE, { validated_by: 'fc1', validated_at: '2026-10-01' }) }, 'TMANAGER');
    check('a case can be posted by someone who is not finance', spoof.status < 300, 'status ' + spoof.status);
    const afterSpoof = (await read()).json.record;
    check('but the claimed validator is discarded',
      !(afterSpoof.benefit_case && afterSpoof.benefit_case.validated_by),
      JSON.stringify(afterSpoof.benefit_case && afterSpoof.benefit_case.validated_by));
    check('and the person who prepared it is recorded instead',
      afterSpoof.benefit_case && afterSpoof.benefit_case.prepared_by === 'TMANAGER',
      JSON.stringify(afterSpoof.benefit_case && afterSpoof.benefit_case.prepared_by));
    check('the claimed validation date is discarded too',
      !(afterSpoof.benefit_case && afterSpoof.benefit_case.validated_at));

    /* Walk the record far enough that the projection could count it if it were careless.
       The walk uses the evidence each gate requires; anything less cannot reach the stage. */
    await at({ hypothesis: 'h', derived: { data_access: 'a', environment: 'e', effort: 'f', duration: '6 weeks' },
      kpis: [{ name: 'Time', unit: 'h', baseline: 8, target: 2, direction: 'down' }],
      owner_id: 'OWNER', sponsor_id: 'SPONSOR' }, 'AUTHOR');
    for (const who of ['TTDM', 'TBLM', 'TDA']) {
      await req('POST', '/api/v1/records/' + code + '/scores',
        { value: 5, feasibility: 5, effort: 5, risk: 5, confidence: 5, note: 'assessed' }, who);
    }
    await at({ stage: 'prioritised', gate: 'G1', reason: 'scored' }, 'TDGM');
    await at({ stage: 'sandbox', gate: 'G2', reason: 'admitted' }, 'TBLM');
    const exp = await req('POST', '/api/v1/records/' + code + '/experiments', { hypothesis: 'h' }, 'AUTHOR');
    const xid = exp.json && exp.json.experiment && exp.json.experiment.id;
    await req('POST', '/api/v1/records/' + code + '/experiments/' + xid + '/runs', { params_hash: 'p', outcome: 'passed' }, 'AUTHOR');
    await req('POST', '/api/v1/records/' + code + '/readings', { kpi_id: 'k1', value: 2, unit: 'h' }, 'AUTHOR');
    await req('POST', '/api/v1/records/' + code + '/experiments/' + xid + '/close', { note: 'c' }, 'AUTHOR');
    await at({ stage: 'validated', gate: 'G3', reason: 'ok' }, 'TDGM');
    await at({ stage: 'productising', gate: 'G4', reason: 'ok', productisation: {
      type: 'digital_product',
      business_case: { value_thesis: 't', baseline_value: '8', target_value: '2', unit: 'h' },
      components: ['a'], interfaces: ['b'], architecture_note: 'n', tcc: { classification: 'unrestricted' }
    } }, 'TDGM');
    await at({ stage: 'deployed', gate: 'G5', reason: 'ok',
      deployment: { ops_owner: 'WTang4', rollback_plan: 'r',
        checklist: { monitoring: true, access: true, data: true, support: true, training: true, decommission: true } },
      release: { version: '1.0.0' } }, 'TDGM');

    const atDeployed = (await read()).json.record;
    check('the record is deployed, not realised', atDeployed.stage === 'deployed', atDeployed.stage);
    check('and it still carries no finance validation',
      !(atDeployed.benefit_case && atDeployed.benefit_case.validated_by));

    /* The finance controller stores their validation, exactly as the page does before it
       moves the record. This is the moment the second half of the bug would have counted it:
       a validated case on a record still at "deployed". */
    const fcStores = await at({ benefit_case: CASE }, 'TFC');
    check('the finance controller can record the validation on a deployed record', fcStores.status < 300,
      'status ' + fcStores.status);
    const validatedButDeployed = (await read()).json.record;
    check('it is attributed to them', validatedButDeployed.benefit_case
      && validatedButDeployed.benefit_case.validated_by === 'TFC',
      JSON.stringify(validatedButDeployed.benefit_case && validatedButDeployed.benefit_case.validated_by));
    check('and the record is still only deployed', validatedButDeployed.stage === 'deployed',
      validatedButDeployed.stage);

    /* The projection must still not count it. */
    const glass = (await req('GET', '/api/v1/projections/homepage', null, 'TTDM')).json || {};
    const counted = JSON.stringify(glass).indexOf('380000') >= 0;
    check('a validated case that has not passed Gate 6 is not in the projection', counted === false,
      JSON.stringify(glass).slice(0, 160));

    /* Two signatures: finance first, then the DGM. Neither alone moves the record. */
    const signed = await at({ stage: 'realised', gate: 'G6', reason: 'the number checks out' }, 'TFC');
    check('finance signing first waits for the DGM', signed.status === 202, 'status ' + signed.status);
    check('and the record has not moved yet', (await read()).json.record.stage === 'deployed');
    const second = await at({ stage: 'realised', gate: 'G6', reason: 'signed' }, 'TDGM');
    check('the DGM signature completes Gate 6', second.status < 300, 'status ' + second.status);
    const done = (await read()).json.record;
    check('the record is realised', done.stage === 'realised', done.stage);
    check('and the validation still names the finance controller, not the last signer',
      done.benefit_case && done.benefit_case.validated_by === 'TFC',
      JSON.stringify(done.benefit_case && done.benefit_case.validated_by));
  } finally {
    srv.child.kill();
  }

  console.log('\n' + pass + '/' + (pass + fail) + ' checks passed');
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error('suite error:', e && e.message);
  process.exit(1);
});
