#!/usr/bin/env node
/* Two gates need two people, and the DGM may overrule any of them. Both rules are about
   who, so they belong together in a suite that owns its own roster - the other authorisation
   suite runs against a bare temp directory and has no seats to sign with. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const freePort = require('./free-port');
/* A port from the operating system, so a leftover server from an earlier run cannot make this
   suite fail for a reason that has nothing to do with what it tests. */
let PORT = null;
let pass = 0, fail = 0;
const check = (n, ok, d) => { if (ok) { pass++; console.log(' P  ' + n); }
  else { fail++; console.log(' F  ' + n + (d ? '  → ' + String(d).slice(0, 160) : '')); } };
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
  TBOTH: { name: 'Both', roles: ['TDM', 'DA'] }
};

async function boot() {
  if (PORT === null) PORT = await freePort();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'approvals-'));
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

(async () => {
  const srv = await boot();
  try {

    /* Gate 3 now checks the evidence, so a suite that wants a validated record has to make one:
       an experiment, a run, a reading against an approved indicator, and a close. Anything less and
       the gate is right to refuse - which is the behaviour the fixtures are here to exercise. */
    /* Gate 3 now checks the evidence, so a suite that wants a validated record has to make one:
       an experiment, a run, a reading against an approved indicator, and a close. Anything less
       and the gate is right to refuse - which is the behaviour under test. */
    const satisfyG3 = async (code, who) => {
      const base = '/api/v1/records/' + code;
      const at = (p, b) => req('PATCH', p, b, who);
      const post = (p, b) => req('POST', p, b, who);
      await at(base, { kpis: [{ id: 'k1', name: 'Calibration time', unit: 'h', baseline: 8, target: 2 }] });
      const e = await post(base + '/experiments', { hypothesis: 'One coupled solve halves the time' });
      const id = e.json && e.json.experiment && e.json.experiment.id;
      if (!id) return;
      await post(base + '/experiments/' + id + '/runs', { params_hash: 'cfg-1', outcome: 'passed' });
      await post(base + '/readings', { kpi_id: 'k1', value: 2, unit: 'h' });
      await post(base + '/experiments/' + id + '/close', { note: 'closed by the fixture' });
    };



    /* Gates 4, 5 and 6 check their evidence on the server now, so a suite that wants to
       exercise their signature rules has to put the evidence on the record first. These
       helpers do exactly that and nothing else. */
    const g4ev = {
      productisation: {
        type: 'digital_product',
        business_case: { value_thesis: 't', baseline_value: '8', target_value: '2', unit: 'h' },
        components: ['a'], interfaces: ['b'], architecture_note: 'n',
        tcc: { classification: 'unrestricted' }
      }
    };
    const g5ev = {
      deployment: { ops_owner: 'WTang4', rollback_plan: 'r',
        checklist: { monitoring: true, access: true, data: true, support: true, training: true, decommission: true } },
      release: { version: '1.0.0' }
    };
    const g6ev = {
      benefit_case: { baseline_value: '8', actual_value: '2', measurement_method: 'm',
        validated_by: 'TFC', adoption: { users: 12 } }
    };
    const withEv = (body, ev) => Object.assign({}, body, ev);

    /* Walk a record to the point where a two-signature gate applies. The sandbox exit is
       enforced, so the proposal has to be on the record first. */
    const created = (await req('POST', '/api/v1/records', {
      title: 'Two signatures', problem_statement: 'p', priority_id: 'half-the-cost', categories: ['digital']
    }, 'AUTHOR')).json.record;
    const code = created.code;
    const at = (body) => req('PATCH', '/api/v1/records/' + code, body, 'AUTHOR');
    await at({ hypothesis: 'h', derived: { data_access: 'a', environment: 'e', effort: 'f', duration: '6 weeks' },
      kpis: [{ name: 'Time', unit: 'h', baseline: 8, target: 2, direction: 'down' }],
      owner_id: 'OWNER', sponsor_id: 'SPONSOR' });
    /* Gate 1 asks for three assessments now and computes the band from them. Three high scores
       make the panel's advice 'approve', so the DGM's decision agrees with it and no reason is
       needed - the ordinary path, not the escalation one. */
    for (const who of ['TTDM', 'TBLM', 'TDA']) {
      await req('POST', '/api/v1/records/' + code + '/scores',
        { value: 5, feasibility: 5, effort: 5, risk: 5, confidence: 5, note: 'assessed' }, who);
    }
    await req('PATCH', '/api/v1/records/' + code, { stage: 'prioritised', gate: 'G1', reason: 'scored' }, 'TDGM');

    /* Into the sandbox, so the stop tests below are about a record the coordinator judges. The
       line that did this was lost when the two tests were inserted over it. */
    const intoSandbox = await req('PATCH', '/api/v1/records/' + code,
      { stage: 'sandbox', gate: 'G2', reason: 'admitted' }, 'TBLM');

    /* Stopping a record is a decision, and it was the unguarded side: the decider check keyed
       on the target stage, and parked corresponds to no gate, so any panel member could stop a
       sandbox record and the transition was given whichever gate the client typed. */
    const stopByTdm = await req('PATCH', '/api/v1/records/' + code,
      { stage: 'parked', gate: 'G3', reason: 'not now' }, 'TTDM');
    check('a TDM cannot stop a record that only the coordinator may judge',
      stopByTdm.status === 403, 'status ' + stopByTdm.status);
    check('and is told which gate it is',
      /G3/.test(String(stopByTdm.json && stopByTdm.json.detail)), String(stopByTdm.json && stopByTdm.json.detail));

    const stopNoReason = await req('PATCH', '/api/v1/records/' + code,
      { stage: 'parked' }, 'TCIC');
    check('stopping without a reason is refused even when the evidence supports advancing',
      stopNoReason.status === 422, 'status ' + stopNoReason.status);
    check('and the refusal says what is missing',
      /learned|reason/i.test(String(stopNoReason.json && (stopNoReason.json.detail || stopNoReason.json.error))),
      String(stopNoReason.json && stopNoReason.json.error));

    await satisfyG3(code, 'OWNER');
    await req('PATCH', '/api/v1/records/' + code, { stage: 'validated', gate: 'G3', reason: 'shown' }, 'TCIC');

    /* Attacks, on a record that is still in the sandbox's exit state. Each one is a request
       a person could actually send, and each used to work. */

    /* 1. Forge the escalation. A single holder of one required role sent escalated and the
       two-signature check asked "needs two AND not escalated", so the client decided it.
       The record could then claim a DGM override that never happened. */
    const forged = await req('PATCH', '/api/v1/records/' + code,
      withEv({ stage: 'productising', gate: 'G4', reason: 'trust me', escalated: true }, g4ev), 'TTDM');
    check('a forged escalation still waits for the second signature', forged.status === 202,
      'status ' + forged.status);
    if (forged.status !== 202) console.log('    debug:', JSON.stringify(forged.json).slice(0, 300));
    const afterForged = await req('GET', '/api/v1/records/' + code, null, 'TTDM');
    check('and the record has not moved', afterForged.json.record.stage === 'validated',
      afterForged.json.record.stage);
    const forgedT = (afterForged.json.record.transitions || []).slice(-1)[0] || {};
    check('and nothing was recorded as an escalation', forgedT.escalated !== true, String(forgedT.escalated));

    /* The forged request left a real signature behind - the server did the right thing and
       recorded it. Clear it, or the next signer would complete the gate by accident, which
       is how this test failed the first time it was written. */
    await req('PATCH', '/api/v1/records/' + code,
      withEv({ stage: 'productising', gate: 'G4', approval_action: 'withdraw', reason: 'the forged signature' }, g4ev), 'TTDM');

    /* 2. Claim a different gate than the one the target stage belongs to. */
    const wrongGate = await req('PATCH', '/api/v1/records/' + code,
      withEv(withEv({ stage: 'deployed', gate: 'G6', reason: 'x' }, g6ev), g5ev), 'TFC');
    check('the gate is taken from the target stage, not from the request',
      wrongGate.status === 403, 'status ' + wrongGate.status);
    check('and the refusal names the gate the server derived',
      /G5/.test(String(wrongGate.json && wrongGate.json.detail)), String(wrongGate.json && wrongGate.json.detail));

    /* 3. Name somebody else as the decider. */
    const forgedDecider = await req('PATCH', '/api/v1/records/' + code,
      withEv({ stage: 'productising', gate: 'G4', reason: 'x', decided_by: 'The DGM' }, g4ev), 'TDA');
    const decT = (((forgedDecider.json || {}).record || {}).transitions || []).slice(-1)[0] || {};
    check('the decider is the session, not the request',
      !/The DGM/.test(String(decT.decided_by || '')), String(decT.decided_by));

    /* Same trap again: that request recorded a real DA signature. A signature left pending
       completes the gate on somebody else's next one, which is exactly what the two-signature
       rule is supposed to prevent - so the test has to clean up after itself. */
    await req('PATCH', '/api/v1/records/' + code,
      withEv({ stage: 'productising', gate: 'G4', approval_action: 'withdraw', reason: 'the forged decider' }, g4ev), 'TDA');


    /* One person holding both required roles is still one vote: they sign once, the gate
       says DA is still needed, and signing again as themselves is refused. */
    const bothSign = await req('PATCH', '/api/v1/records/' + code,
      withEv({ stage: 'productising', gate: 'G4', reason: 'both hats' }, g4ev), 'TBOTH');
    check('someone holding both required roles casts one vote, not two',
      bothSign.status === 202 && bothSign.json.awaiting.indexOf('DA') >= 0,
      JSON.stringify({ s: bothSign.status, a: bothSign.json && bothSign.json.awaiting }));

    const bothAgain = await req('PATCH', '/api/v1/records/' + code,
      withEv({ stage: 'productising', gate: 'G4', reason: 'second hat' }, g4ev), 'TBOTH');
    check('and cannot sign twice', bothAgain.status === 409, 'status ' + bothAgain.status);

    const withdrawNoWhy = await req('PATCH', '/api/v1/records/' + code,
      withEv({ stage: 'productising', gate: 'G4', approval_action: 'withdraw' }, g4ev), 'TBOTH');
    check('a withdrawal without a reason is refused', withdrawNoWhy.status === 422, 'status ' + withdrawNoWhy.status);

    const withdraw = await req('PATCH', '/api/v1/records/' + code,
      withEv({ stage: 'productising', gate: 'G4', approval_action: 'withdraw', reason: 'The case changed.' }, g4ev), 'TBOTH');
    check('a withdrawal with a reason is accepted', withdraw.status === 200, 'status ' + withdraw.status);
    const afterWithdraw = await req('GET', '/api/v1/records/' + code, null, 'TTDM');
    check('and the record has not moved',
      afterWithdraw.json.record.stage === 'validated', afterWithdraw.json.record.stage);
    check('and nothing is pending any more', !afterWithdraw.json.record.pending_approvals,
      JSON.stringify(afterWithdraw.json.record.pending_approvals));

    /* Now two different people, one role each. */
    const sig1 = await req('PATCH', '/api/v1/records/' + code,
      withEv({ stage: 'productising', gate: 'G4', reason: 'technical case' }, g4ev), 'TTDM');
    check('one signature does not move a two-signature gate',
      sig1.status === 202 && sig1.json.record.stage === 'validated',
      JSON.stringify({ s: sig1.status, st: sig1.json && sig1.json.record && sig1.json.record.stage }));
    check('and the answer names the seat still needed',
      Array.isArray(sig1.json.awaiting) && sig1.json.awaiting.indexOf('DA') >= 0,
      JSON.stringify(sig1.json.awaiting));

    const sig2 = await req('PATCH', '/api/v1/records/' + code,
      withEv({ stage: 'productising', gate: 'G4', reason: 'digital case' }, g4ev), 'TDA');
    check('the second signature moves the record',
      !!(sig2.json && sig2.json.record && sig2.json.record.stage === 'productising'), 'status ' + sig2.status);
    const trans = (((sig2.json || {}).record || {}).transitions || []).slice(-1)[0] || {};
    check('and both names are on the transition',
      /TTDM/.test(String(trans.decided_by)) && /TDA/.test(String(trans.decided_by)), String(trans.decided_by));
    check('a two-signature transition is not marked escalated', trans.escalated !== true, String(trans.escalated));

    /* The DGM may decide any gate, with a reason, and the record says it was escalated. */
    const noWhy = await req('PATCH', '/api/v1/records/' + code,
      withEv({ stage: 'deployed', gate: 'G5', reason: '' }, g5ev), 'TDGM');
    check('an escalation without a reason is refused', noWhy.status === 422, 'status ' + noWhy.status);

    const esc = await req('PATCH', '/api/v1/records/' + code,
      withEv({ stage: 'deployed', gate: 'G5', reason: 'Reviewed with the team; proceed.' }, g5ev), 'TDGM');

    check('the DGM may decide a gate with a reason',
      !!(esc.json && esc.json.record && esc.json.record.stage === 'deployed'), 'status ' + esc.status);
    const escT = (((esc.json || {}).record || {}).transitions || []).slice(-1)[0] || {};
    check('and the transition says it was escalated', escT.escalated === true, String(escT.escalated));

    /* Gate 6 asks the finance controller to verify the number and the DGM to sign it. The DGM
       arriving first must be one vote, not an override - otherwise the finance check
       disappears and the record shows a gate that was satisfied by the person who was
       supposed to sign last. */
    /* Gate 6 refuses the move without a finance validation on the record, so the case is
       recorded by the finance controller before anyone signs. The DGM still signs first,
       which is what this test is about. */
    await req('PATCH', '/api/v1/records/' + code, g6ev, 'TFC');
    const g6dgmFirst = await req('PATCH', '/api/v1/records/' + code,
      withEv({ stage: 'realised', gate: 'G6', reason: 'benefit confirmed' }, g6ev), 'TDGM');
    check('the DGM signing Gate 6 first still waits for finance', g6dgmFirst.status === 202,
      'status ' + g6dgmFirst.status);
    const stillDeployed = await req('GET', '/api/v1/records/' + code, null, 'TTDM');
    check('and the record has not moved', stillDeployed.json.record.stage === 'deployed',
      stillDeployed.json.record.stage);

    const g6fc = await req('PATCH', '/api/v1/records/' + code,
      withEv({ stage: 'realised', gate: 'G6', reason: 'the number checks out' }, g6ev), 'TFC');
    check('finance signing completes Gate 6', !!(g6fc.json && g6fc.json.record
      && g6fc.json.record.stage === 'realised'), 'status ' + g6fc.status);
    const g6t = (((g6fc.json || {}).record || {}).transitions || []).slice(-1)[0] || {};
    check('and the transition names both finance and the DGM',
      /TFC/.test(String(g6t.decided_by)) && /TDGM/.test(String(g6t.decided_by)),
      String(g6t.decided_by));
    check('and it is not marked as an escalation', g6t.escalated !== true, String(g6t.escalated));
    /* A decision role is not an assessing seat, so its score must not count toward I2. */
    const scored = await req('PATCH', '/api/v1/records/' + code, {
      scores: [{ scorer: 'A Person', role: 'DGM', value: 3, feasibility: 3, effort: 'M', risk: 2, confidence: 3, note: 'n' }]
    }, 'TDGM');
    check('a score from a decision role is refused', scored.status === 422, 'status ' + scored.status);

    /* Nobody decides their own idea, and the DGM is nobody's exception. */
    const own = (await req('POST', '/api/v1/records', {
      title: 'The DGM own idea', problem_statement: 'p', priority_id: 'half-the-cost'
    }, 'TDGM')).json.record;
    /* The sandbox exit is checked before identity, so the record needs a proposal before
       the conflict rule is the thing that refuses it. */
    await req('PATCH', '/api/v1/records/' + own.code, {
      hypothesis: 'h', derived: { data_access: 'a', environment: 'e', effort: 'f', duration: '6 weeks' },
      kpis: [{ name: 'Time', unit: 'h', baseline: 8, target: 2, direction: 'down' }],
      owner_id: 'TDGM', sponsor_id: 'SPONSOR'
    }, 'TDGM');
    await req('PATCH', '/api/v1/records/' + own.code,
      { stage: 'prioritised', gate: 'G1', reason: 'scored' }, 'TTDM');
    /* A gate, not a stop: parking your own idea is stopping it, which is not a decision
       anybody needs protecting from. Admitting it to the sandbox is. */
    const selfDecide = await req('PATCH', '/api/v1/records/' + own.code,
      { stage: 'sandbox', gate: 'G2', reason: 'mine' }, 'TDGM');
    check('the DGM cannot decide their own record', selfDecide.status === 403, 'status ' + selfDecide.status);
  } finally {
    srv.child.kill('SIGKILL');
    try { fs.rmSync(srv.dir, { recursive: true, force: true }); } catch (e) {}
  }

  console.log('\n' + '─'.repeat(64));
  console.log(`${pass}/${pass + fail} checks passed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(2); });
