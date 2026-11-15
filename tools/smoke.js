#!/usr/bin/env node
/* ============================================================================
   Spark Lab — smoke test

   One walk through the whole product, on a temporary data directory and a port
   the operating system picks. It answers one question: is the site alive?

   It exists because a name declared in the wrong scope made every write return
   500, and 688 assertions across eighteen suites did not notice - they were all
   failing for their own reasons at the time. This would have noticed: it makes
   a plain field edit first, and that is the request that broke.

   Run it before every push. It takes about four seconds.
   ============================================================================ */
'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const http = require('http');

const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const check = (name, ok, detail) => {
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail ? '  → ' + String(detail).slice(0, 200) : '')); }
};

const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer();
  s.on('error', reject);
  s.listen(0, '127.0.0.1', () => {
    const p = s.address().port;
    s.close(() => resolve(p));
  });
});

function req(port, method, p, body, actor) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const headers = { 'content-type': 'application/json' };
    if (actor) headers['x-sparklab-actor'] = actor;
    if (data) headers['content-length'] = Buffer.byteLength(data);
    const r = http.request({ host: '127.0.0.1', port, path: p, method, headers }, (res) => {
      let out = '';
      res.on('data', (c) => { out += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(out); } catch (e) { /* not json */ }
        resolve({ status: res.statusCode, json });
      });
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

(async () => {
  console.log('\nSmoke · does the site work end to end\n' + '-'.repeat(52));

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sparklab-smoke-'));
  fs.writeFileSync(path.join(dataDir, 'roles.json'), JSON.stringify({
    _roles: ['TDM', 'BLM', 'DA', 'OUPSD', 'TLM', 'OIC', 'COORD', 'CIC', 'DGM', 'FC', 'other'],
    OWNER: { name: 'Owner', roles: ['TDM'] },
    /* Three assessors, three people: one person is one vote, so the same account scoring three
       times would supersede itself and leave a single assessment. */
    BLM1: { name: 'BLM', roles: ['BLM'] },
    DA1: { name: 'D&A Lead', roles: ['DA'] },
    DGM1: { name: 'DGM', roles: ['DGM'] },
    COORD1: { name: 'Coordinator', roles: ['COORD'] },
    BLM1: { name: 'BLM', roles: ['BLM'] }
  }));

  const port = await freePort();
  const srv = spawn(process.execPath, [path.join(ROOT, 'server.js')], {
    env: Object.assign({}, process.env, {
      PORT: String(port), HOST: '127.0.0.1',
      SPARKLAB_DATA_DIR: dataDir, SPARKLAB_TRUSTED_PROXY: '127.0.0.1'
    }),
    stdio: ['ignore', 'ignore', 'pipe']
  });
  srv.stderr.on('data', () => {});

  const stop = () => { try { srv.kill('SIGKILL'); } catch (e) {} try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch (e) {} };

  try {
    let up = false;
    for (let i = 0; i < 60 && !up; i++) {
      await new Promise((r) => setTimeout(r, 100));
      try { up = (await req(port, 'GET', '/health')).status === 200; } catch (e) { /* not yet */ }
    }
    check('the server starts on a port the system picked', up, 'port ' + port);
    if (!up) { stop(); process.exit(1); }

    /* The first request is a plain field edit, because that is the one that broke: a name in the
       wrong scope made every write answer 500 and nothing else noticed. */
    const made = await req(port, 'POST', '/api/v1/records', {
      title: 'Smoke idea', problem_statement: 'A thing that is wrong today.',
      priority_id: 'half-the-cost', categories: ['digital'], owner_id: 'OWNER'
    }, 'OWNER');
    check('an idea can be submitted', made.status === 201 && made.json && made.json.record, made.status);
    const code = made.json && made.json.record && made.json.record.code;
    if (!code) { stop(); process.exit(1); }

    const edit = await req(port, 'PATCH', '/api/v1/records/' + code, { hypothesis: 'x' }, 'OWNER');
    check('a plain field edit is accepted', edit.status === 200 && !edit.json.error,
      edit.status + ' ' + JSON.stringify(edit.json).slice(0, 120));

    /* Three assessments, through the endpoint that records who gave them. */
    let scored = 0;
    for (const who of ['OWNER', 'BLM1', 'DA1']) {
      const r = await req(port, 'POST', '/api/v1/records/' + code + '/scores',
        { value: 5, feasibility: 5, effort: 5, risk: 5, confidence: 5, note: 'smoke' }, who);
      if (r.status === 201) scored++;
    }
    check('three assessments can be recorded', scored === 3, scored + ' of 3');

    const g1NoReason = await req(port, 'PATCH', '/api/v1/records/' + code, { stage: 'prioritised' }, 'DGM1');
    check('Gate 1 accepts a well-scored idea', g1NoReason.status === 200, g1NoReason.status);

    const g2NoProposal = await req(port, 'PATCH', '/api/v1/records/' + code, { stage: 'sandbox' }, 'BLM1');
    check('Gate 2 refuses an idea with no proposal', g2NoProposal.status !== 200, g2NoProposal.status);

    const proposal = await req(port, 'PATCH', '/api/v1/records/' + code, {
      hypothesis: 'If we do X then Y moves', derived: { data_access: 'a', environment: 'e', effort: 'f', duration: '6 weeks' },
      kpis: [{ id: 'k1', name: 'Time', unit: 'h', baseline: 8, target: 2 }], owner_id: 'OWNER', sponsor_id: 'BLM1'
    }, 'OWNER');
    check('the proposal is accepted', proposal.status === 200 && !proposal.json.error,
      proposal.status + ' ' + JSON.stringify(proposal.json).slice(0, 120));

    const g2 = await req(port, 'PATCH', '/api/v1/records/' + code, { stage: 'sandbox', gate: 'G2', reason: 'admitted' }, 'BLM1');
    check('Gate 2 admits it once the proposal exists', g2.status === 200, g2.status + ' ' + JSON.stringify(g2.json).slice(0, 120));

    const g3tooSoon = await req(port, 'PATCH', '/api/v1/records/' + code, { stage: 'validated', gate: 'G3' }, 'COORD1');
    check('Gate 3 refuses a sandbox with no experiment', g3tooSoon.status !== 200, g3tooSoon.status);

    const exp = await req(port, 'POST', '/api/v1/records/' + code + '/experiments',
      { hypothesis: 'One coupled solve halves the time' }, 'OWNER');
    const xid = exp.json && exp.json.experiment && exp.json.experiment.id;
    check('an experiment can be started', exp.status === 201 && xid, exp.status);
    if (xid) {
      await req(port, 'POST', '/api/v1/records/' + code + '/experiments/' + xid + '/runs',
        { params_hash: 'cfg-1', outcome: 'passed' }, 'OWNER');
      await req(port, 'POST', '/api/v1/records/' + code + '/readings',
        { kpi_id: 'k1', value: 2, unit: 'h' }, 'OWNER');
      await req(port, 'POST', '/api/v1/records/' + code + '/experiments/' + xid + '/close',
        { note: 'three runs' }, 'OWNER');
    }
    const g3 = await req(port, 'PATCH', '/api/v1/records/' + code, { stage: 'validated', gate: 'G3' }, 'COORD1');
    check('Gate 3 passes once the evidence exists', g3.status === 200, g3.status + ' ' + JSON.stringify(g3.json).slice(0, 140));

    /* A validated record is waiting on Gate 4, so its deciders are the ones who may stop it -
       the TDM and the D&A Lead. The owner holds both here. */
    const stopByWrongSeat = await req(port, 'PATCH', '/api/v1/records/' + code, { stage: 'parked' }, 'COORD1');
    check('stopping is refused to a seat that does not decide this gate',
      stopByWrongSeat.status === 403, stopByWrongSeat.status);
    /* The DGM may stop any gate, and is the one decider who did not submit this record - so the
       conflict rule does not stand in the way of the reason check. */
    const stopNoReason = await req(port, 'PATCH', '/api/v1/records/' + code, { stage: 'parked' }, 'DGM1');
    check('stopping a record needs a reason', stopNoReason.status === 422, stopNoReason.status);

    const final = await req(port, 'GET', '/api/v1/records/' + code, null, 'OWNER');
    check('the record reads back', final.status === 200 && final.json.record.stage === 'validated',
      final.status + ' ' + (final.json && final.json.record ? final.json.record.stage : ''));
    check('and it carries the scores it was given',
      ((final.json.record.scores || []).length) === 3, (final.json.record.scores || []).length);
  } catch (e) {
    check('the walk finishes without an exception', false, e.message);
  }

  stop();
  console.log('\n' + (fail ? '  ' + fail + ' failed, ' + pass + ' passed' : '  all ' + pass + ' passed') + '\n');
  process.exit(fail ? 1 : 0);
})();
