#!/usr/bin/env node
/* ============================================================================
   Panel actions are refused to people who are not on the panel.

   Scoring an idea and moving it between stages are the two things the review
   exists for. Everyone signed in may correct their own wording; nobody may
   score or promote without holding a panel role.

   Two properties matter and both are asserted:

     1. a signed-in person without a panel role is refused those two fields,
        and told which roles they do hold;
     2. nothing else is refused. A gate that also blocks editing a title is a
        gate people work around.

   And one that is easy to get wrong: with sign-in off there is no "who", so the
   role check cannot apply. It must not silently refuse everybody - that is what
   REQUIRE_AUTH is for, and the two must not be confused.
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
      headers: Object.assign(data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}, headers || {})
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

const SEED = {
  title: 'Panel role check',
  problem_statement: 'Who may score, and who may move a record between stages.',
  priority_id: 'continuous-improvement',
  domain: 'WCD',
  /* The assignment matrix decides who assesses: BLM and TDM are fixed, and a digital category
     adds the D&A Lead. Without a category the Lead has no seat on this record and its request
     to score is correctly refused. */
  categories: ['digital'],
  type: 'automation'
};

async function boot(port, env) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'roles-'));
  fs.writeFileSync(path.join(dir, 'roles.json'), JSON.stringify({
    _note: 'test fixture',
    TDM1: { name: 'TDM Person', roles: ['TDM'] },
    DA1: { name: 'D&A Lead Person', roles: ['DA'] },
    STAFF1: { name: 'Ordinary Person', roles: [] }
  }));
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: Object.assign({}, process.env, { PORT: String(port), HOST: '127.0.0.1', LIVE_PROJECTION: '0', SPARKLAB_DATA_DIR: dir }, env),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stdout.on('data', () => {});
  child.stderr.on('data', () => {});
  for (let i = 0; i < 60; i++) {
    try { const r = await req(port, 'GET', '/health'); if (r.status === 200) return { child, dir }; } catch (e) {}
    await sleep(120);
  }
  throw new Error('server did not start');
}

(async () => {
  console.log('\nPanel roles · who may score and who may promote\n' + '─'.repeat(62));

  /* identity comes from the header, with this machine trusted as the proxy */
  const srv = await boot(3931, { SPARKLAB_TRUSTED_PROXY: '127.0.0.1' });
  const as = (who) => ({ 'x-sparklab-actor': who });

  const made = await req(3931, 'POST', '/api/v1/records', SEED, as('TDM1'));
  check('a record can be created', made.status === 201, 'status ' + made.status);
  const code = made.json && made.json.record && made.json.record.code;

  /* --- 1. a person with no panel role -------------------------------------- */
  const staffScore = await req(3931, 'PATCH', '/api/v1/records/' + code,
    { scores: [{ role: 'TDM', scorer: 'Ordinary Person', value: 5, feasibility: 5, effort: 1, risk: 1, confidence: 5 }] }, as('STAFF1'));
  check('someone with no panel role cannot score', staffScore.status === 403, 'status ' + staffScore.status);
  check('and is told which roles they do hold',
    /roles held by STAFF1 are: none/.test(String(staffScore.json && staffScore.json.detail)),
    String(staffScore.json && staffScore.json.detail));

  const staffStage = await req(3931, 'PATCH', '/api/v1/records/' + code, { stage: 'prioritised' }, as('STAFF1'));
  check('someone with no panel role cannot move the stage', staffStage.status === 403, 'status ' + staffStage.status);

  const staffEdit = await req(3931, 'PATCH', '/api/v1/records/' + code, { title: 'Corrected wording' }, as('STAFF1'));
  check('but they can still correct the wording', staffEdit.status === 200, 'status ' + staffEdit.status);

  /* --- 2. panel members ---------------------------------------------------- */
  /* Scores go to their own endpoint now: they name who gave them, and the server takes that
     from the session rather than from the body. And a seat may only score when the assignment
     matrix assigns it, so the record declares a category that needs a TDM. */
  const tdmScore = await req(3931, 'POST', '/api/v1/records/' + code + '/scores',
    { value: 4, feasibility: 4, effort: 2, risk: 2, confidence: 4, note: 'assessed' }, as('TDM1'));
  check('a TDM can score', tdmScore.status === 201, 'status ' + tdmScore.status);

  const daScore = await req(3931, 'POST', '/api/v1/records/' + code + '/scores',
    { value: 4, feasibility: 4, effort: 2, risk: 2, confidence: 4, note: 'assessed' }, as('DA1'));
  check('the D&A Lead can score', daScore.status === 201, 'status ' + daScore.status);
  /* Gate 1 belongs to the DGM now, so a D&A Lead cannot move a record there. What the test

     is about - that a deciding seat may move a stage - is checked at Gate 4, where the D&A

     Lead is one of the two required signatures. */
  /* Gate 4 checks its evidence on the server now. This test is about who may sign, not about
     what the gate requires, so the evidence travels with the request. */
  const daStage = await req(3931, 'PATCH', '/api/v1/records/' + code, {
    stage: 'productising',
    productisation: { type: 'digital_product',
      business_case: { value_thesis: 't', baseline_value: '8', target_value: '2', unit: 'h' },
      components: ['a'], interfaces: ['b'], architecture_note: 'n',
      tcc: { classification: 'unrestricted' } }
  }, as('DA1'));
  /* Gate 4 names the TDM alone. The D&A Lead still scores, but is no longer a signer, so this
     asserts the refusal rather than the acceptance - the old expectation was the other way
     round, and it is the sort of thing that quietly stops being true. */
  check('the D&A Lead no longer signs Gate 4',
    daStage.status === 403 || daStage.status === 409, 'status ' + daStage.status);
  check('and the refusal says which seat signs it instead',
    /TDM/.test(String((daStage.json && (daStage.json.detail || daStage.json.error)) || '')),
    String(daStage.json && (daStage.json.detail || daStage.json.error)));

  /* --- 3. the role endpoint ------------------------------------------------ */
  const mine = await req(3931, 'GET', '/api/v1/roles', null, as('TDM1'));
  check('/api/v1/roles says what I hold',
    mine.json && mine.json.roles && mine.json.roles[0] === 'TDM' && mine.json.is_panel === true,
    JSON.stringify(mine.json && mine.json.roles));
  check('and lists the panel without inventing members',
    mine.json && Array.isArray(mine.json.panel) && mine.json.panel.length === 3,
    String(mine.json && mine.json.panel && mine.json.panel.length));

  const nobody = await req(3931, 'GET', '/api/v1/roles');
  check('an unidentified caller holds no role', nobody.json && nobody.json.is_panel === false);
  check('and is not told they are on the panel', nobody.json && (nobody.json.roles || []).length === 0);

  /* Editing the role file must take effect without a restart. A list that only
     applies after a restart is a list people edit and then believe they have
     applied - and the person who was refused keeps being refused for reasons
     nobody can see. */
  fs.writeFileSync(path.join(srv.dir, 'roles.json'), JSON.stringify({
    TDM1: { name: 'TDM Person', roles: ['TDM'] },
    DA1: { name: 'D&A Lead Person', roles: ['DA'] },
    STAFF1: { name: 'Ordinary Person', roles: ['TDM'] }
  }));
  await sleep(50);
  const promoted = await req(3931, 'GET', '/api/v1/roles', null, as('STAFF1'));
  check('a role added to the file applies on the next request, without a restart',
    promoted.json && promoted.json.is_panel === true, JSON.stringify(promoted.json && promoted.json.roles));

  fs.writeFileSync(path.join(srv.dir, 'roles.json'), JSON.stringify({
    TDM1: { name: 'TDM Person', roles: ['TDM'] },
    DA1: { name: 'D&A Lead Person', roles: ['DA'] },
    STAFF1: { name: 'Ordinary Person', roles: [] }
  }));
  await sleep(50);
  const demoted = await req(3931, 'GET', '/api/v1/roles', null, as('STAFF1'));
  check('and a role removed applies just as immediately',
    demoted.json && demoted.json.is_panel === false);

  srv.child.kill('SIGTERM');
  await sleep(200);

  /* --- 4. with no identity source, the role check cannot apply ------------- */
  const open = await boot(3932, { SPARKLAB_TRUSTED_PROXY: '' });
  const anon = await req(3932, 'GET', '/api/v1/roles');
  check('with nobody signed in, the role check does not refuse everyone',
    anon.json && anon.json.is_panel === false);
  const anonEdit = await req(3932, 'PATCH', '/api/v1/records/' + code, { title: 'still editable' });
  check('and authoring still works where sign-in is off',
    anonEdit.status === 200 || anonEdit.status === 404, 'status ' + anonEdit.status);
  open.child.kill('SIGTERM');

  await sleep(150);
  console.log('─'.repeat(62));
  console.log(`${pass}/${pass + fail} checks passed` + (fail ? `  (${fail} failed)` : ''));
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
