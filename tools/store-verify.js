/**
 * tools/store-verify.js — the write path.
 * Tests the store directly (concurrency, atomicity, validation) and the HTTP API
 * against a running server, using a throwaway data directory.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const results = [];
const check = (n, p, d) => results.push({ n, p, d });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  // ------- store, in-process, against a throwaway directory -----------------
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sparklab-store-'));
  process.env.SPARKLAB_DATA_DIR = dir;
  const S = require('../store.js');

  const a = await S.createRecord({ title: 'First idea', problem_statement: 'p', priority_id: 'half-the-cost' }, 'Alice');
  const b = await S.createRecord({ title: 'Second idea', problem_statement: 'p' }, 'Bob');
  check('a record gets a server-assigned code', /^SLB-WEC-CHG-\d{4}-\d{4}$/.test(a.code), a.code);
  check('codes increment rather than collide', b.code !== a.code, a.code + ' / ' + b.code);
  check('a record gets an immutable uuid', typeof a.id === 'string' && a.id.length === 36);
  check('attribution is recorded from the actor', a.created_by === 'Alice', String(a.created_by));
  check('the record states that identity is self-declared',
    /self-declared/.test(a.identity_note || ''), a.identity_note);
  check('a new record starts at stage idea with status draft',
    a.stage === 'idea' && a.status === 'draft', a.stage + '/' + a.status);
  check('the creation is recorded as a transition',
    Array.isArray(a.transitions) && a.transitions.length === 1 && a.transitions[0].to === 'idea');

  // validation
  const bad1 = await S.createRecord({ title: '' }, 'x');
  check('a record without a title is refused', !!bad1.error, bad1.error);
  const bad2 = await S.createRecord({ title: 't', problem_statement: 'p', stage: 'nonsense' }, 'x');
  check('an unknown stage is refused', !!bad2.error, bad2.error);
  const bad3 = await S.createRecord({ title: 't', problem_statement: 'p', priority_id: 'invented' }, 'x');
  check('an unknown priority is refused', !!bad3.error, bad3.error);
  const bad4 = await S.createRecord({ title: 'x'.repeat(130), problem_statement: 'p' }, 'x');
  check('a title over 120 characters is refused', !!bad4.error, bad4.error);

  // client cannot forge identity or history
  const forged = await S.createRecord({ title: 'Forged', problem_statement: 'p', id: 'HACK', code: 'SLB-WEC-CHG-1999-9999',
    created_at: '1999-01-01', transitions: [{ to: 'deployed' }] }, 'x');
  check('a client cannot choose its own id', forged.id !== 'HACK');
  check('a client cannot choose its own code', forged.code !== 'SLB-WEC-CHG-1999-9999', forged.code);
  check('a client cannot forge created_at', !String(forged.created_at).startsWith('1999'));
  check('a client cannot forge the transition history', forged.transitions.length === 1, String(forged.transitions.length));

  // update + transitions
  const up = await S.updateRecord(a.code, { stage: 'prioritised', reason: 'Gate 1 passed' }, 'Foundry Lead');
  check('a stage change is appended as a transition, not overwritten',
    up.record.transitions.length === 2 && up.record.transitions[1].from === 'idea' && up.record.transitions[1].to === 'prioritised',
    JSON.stringify(up.record.transitions[1]));
  check('the transition records who decided and why',
    up.record.transitions[1].decided_by === 'Foundry Lead' && up.record.transitions[1].reason === 'Gate 1 passed');
  const titleOnly = await S.updateRecord(a.code, { title: 'Renamed' }, 'Alice');
  check('a non-stage edit does not invent a transition', titleOnly.record.transitions.length === 2);
  const noop = await S.updateRecord(a.code, { title: 'Renamed' }, 'Alice');
  check('an unchanged update reports itself as a no-op', noop.unchanged === true);
  const missing = await S.updateRecord('NOPE-0001', { title: 'x' }, 'x');
  check('updating an unknown code is refused', !!missing.error, missing.error);

  // concurrency — the failure this guard exists to prevent
  const many = await Promise.all(Array.from({ length: 25 }, (_, i) =>
    S.createRecord({ title: 'Concurrent ' + i, problem_statement: 'p' }, 'load')));
  const uniq = new Set(many.map((r) => r.code));
  check('25 concurrent submissions all survive with unique codes',
    uniq.size === 25, uniq.size + ' unique of 25');
  /* 2 seeded + 1 forged-fields probe + 25 concurrent. The forged probe is still
     a valid creation — it just could not choose its own identity. */
  check('the stored total matches every successful creation',
    S.stats().total === 28, String(S.stats().total));
  check('the file on disk is valid JSON after concurrent writes', (() => {
    try { JSON.parse(fs.readFileSync(S.RECORDS_FILE, 'utf8')); return true; } catch (e) { return false; }
  })());

  // traversal
  check('a traversal path is not a record', S.getRecord('../../etc/passwd') === null);
  check('the audit trail captured every mutation', S.listAudit(50).length >= 28, String(S.listAudit(50).length));

  // ------- HTTP API against a real server ----------------------------------
  const port = 9750 + Math.floor(Math.random() * 100);
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sparklab-api-'));
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: Object.assign({}, process.env, { PORT: String(port), HOST: '127.0.0.1', SPARKLAB_DATA_DIR: dataDir }),
    stdio: ['ignore', 'ignore', 'pipe']
  });
  srv.stderr.on('data', () => {});
  const base = 'http://127.0.0.1:' + port;
  let healthy = false;
  for (let i = 0; i < 40 && !healthy; i++) {
    try { const r = await fetch(base + '/health'); if (r.ok) healthy = true; } catch (_) { await sleep(250); }
  }
  check('the server starts with the record API', healthy);

  const post = (body, actor) => fetch(base + '/api/v1/records', {
    method: 'POST',
    headers: Object.assign({ 'content-type': 'application/json' }, actor ? { 'x-sparklab-actor': actor } : {}),
    body: JSON.stringify(body)
  });
  const created = await post({ title: 'API idea', problem_statement: 'p', priority_id: 'double-the-value' }, 'WTang4');
  const createdBody = await created.json();
  check('POST /api/v1/records creates a record', created.status === 201 && !!createdBody.record, String(created.status));
  check('the API returns the server-assigned code', /^SLB-WEC-CHG-/.test(createdBody.record.code), createdBody.record.code);
  check('the API records the actor from the header', createdBody.record.created_by === 'WTang4');

  const badRes = await post({ title: '' });
  check('the API refuses an invalid record with 422', badRes.status === 422, String(badRes.status));
  const badJson = await fetch(base + '/api/v1/records', { method: 'POST', headers: { 'content-type': 'application/json' }, body: 'not json' });
  check('the API refuses a malformed body with 400', badJson.status === 400, String(badJson.status));
  const big = await fetch(base + '/api/v1/records', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'x', problem_statement: 'a'.repeat(600000) }) });
  check('an oversized body is answered with 413, not dropped', big.status === 413, String(big.status));
  const del = await fetch(base + '/api/v1/records', { method: 'DELETE' });
  check('an unsupported method is 405', del.status === 405, String(del.status));

  const listed = await (await fetch(base + '/api/v1/records')).json();
  check('GET /api/v1/records lists what was stored', listed.total === 1 && listed.records[0].code === createdBody.record.code,
    JSON.stringify({ total: listed.total }));
  const filtered = await (await fetch(base + '/api/v1/records?q=API')).json();
  check('the list supports a text filter', filtered.returned === 1, String(filtered.returned));
  const none = await (await fetch(base + '/api/v1/records?q=nomatch')).json();
  check('a filter with no match returns nothing rather than everything', none.returned === 0, String(none.returned));

  const one = await fetch(base + '/api/v1/records/' + createdBody.record.code);
  check('GET by code returns the record', one.status === 200);
  const absent = await fetch(base + '/api/v1/records/NOPE-0001');
  check('an unknown code is 404', absent.status === 404, String(absent.status));
  const traversal = await fetch(base + '/api/v1/records/..%2F..%2Fetc%2Fpasswd');
  check('a traversal code is refused, not resolved', traversal.status === 400 || traversal.status === 404, String(traversal.status));

  const patched = await fetch(base + '/api/v1/records/' + createdBody.record.code, {
    method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ stage: 'prioritised' })
  });
  const patchedBody = await patched.json();
  check('PATCH moves the stage', patched.status === 200 && patchedBody.record.stage === 'prioritised', String(patched.status));
  check('the stage move is recorded as a transition',
    patchedBody.record.transitions.length === 2, String(patchedBody.record.transitions.length));

  const stats = await (await fetch(base + '/api/v1/stats')).json();
  check('GET /api/v1/stats reports the collection', stats.total === 1, JSON.stringify(stats));
  const audit = await (await fetch(base + '/api/v1/audit?limit=5')).json();
  check('GET /api/v1/audit returns the trail', Array.isArray(audit.entries) && audit.entries.length >= 2,
    String(audit.entries && audit.entries.length));

  check('the store file is written where configured',
    fs.existsSync(path.join(dataDir, 'records.json')));
  check('the data directory is not under the static root', (() => {
    const root = path.join(__dirname, '..', 'site');
    return !path.resolve(dataDir).startsWith(path.resolve(root));
  })());

  srv.kill('SIGKILL');
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {}
  try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch (_) {}

  // --------------------------------------------------------- gate rules ------
  /* Two rules that are easy to break by accident later, and that only a test keeps
     honest: an indicator with a typo must be removable, and coming back from parked
     must say what changed. Neither needs a browser or a server. */

  const g = await S.createRecord({ title: 'Gate rules', problem_statement: 'p',
    priority_id: 'half-the-cost' }, 'Owner Person');
  await S.updateRecord(g.code, { hypothesis: 'h',
    derived: { data_access: 'a', environment: 'e', effort: 'f', duration: '6 weeks' },
    kpis: [{ name: 'Report time', unit: 'h', baseline: 8, target: 2, direction: 'down' }],
    owner_id: 'Owner Person', sponsor_id: 'Sponsor Person' }, 'Owner Person');
  await S.updateRecord(g.code, { stage: 'prioritised', gate: 'G1', reason: 'Scored' }, 'Panel Person');
  const admitted = await S.updateRecord(g.code, { stage: 'sandbox', gate: 'G2', reason: 'Clear' }, 'BLM Person');
  check('a record with a full proposal is admitted to the sandbox',
    admitted.record && admitted.record.stage === 'sandbox',
    JSON.stringify(admitted.error || (admitted.record && admitted.record.stage)));

  await S.updateRecord(g.code, { kpis: [
    { name: 'Report time', unit: 'h', baseline: 8, target: 2, direction: 'down' },
    { name: 'typo', unit: 'x', baseline: 1 }
  ] }, 'Owner Person');
  const afterTypo = S.getRecord(g.code);
  check('a second indicator with no target is on the record', (afterTypo.kpis || []).length === 2,
    String((afterTypo.kpis || []).length));

  const keptIds = (afterTypo.kpis || []).map((k) => k.id);
  await S.updateRecord(g.code, { kpis: [{ id: keptIds[0], name: 'Report time', unit: 'h',
    baseline: 8, target: 2, direction: 'down' }] }, 'Owner Person');
  const cleaned = S.getRecord(g.code);
  check('an indicator nobody measured can be removed',
    (cleaned.kpis || []).length === 1 && !(cleaned.kpis || []).some((k) => k.name === 'typo'),
    JSON.stringify((cleaned.kpis || []).map((k) => k.name)));

  await S.addReading(g.code, { kpi_id: keptIds[0], value: 5, unit: 'h' }, 'Owner Person');
  await S.updateRecord(g.code, { kpis: [] }, 'Owner Person');
  const stillThere = S.getRecord(g.code);
  check('an indicator a reading points at is kept',
    (stillThere.kpis || []).length === 1, JSON.stringify((stillThere.kpis || []).map((k) => k.name)));

  const parked = await S.updateRecord(g.code, { stage: 'parked', gate: 'G2', reason: 'Evidence thin' }, 'BLM Person');
  check('the record can be parked at Gate 2', parked.record && parked.record.stage === 'parked',
    JSON.stringify(parked.error || (parked.record && parked.record.stage)));

  const noReason = await S.updateRecord(g.code, { stage: 'prioritised' }, 'Panel Person');
  check('a resume without a reason is refused', !!noReason.error, JSON.stringify(noReason.error));
  check('and it says what is missing', /what changed/.test(String(noReason.error || '')), String(noReason.error));

  const resumed = await S.updateRecord(g.code, { stage: 'prioritised', reason: 'Added the baseline' }, 'Panel Person');
  check('a resume with a reason is accepted', !resumed.error && resumed.record.stage === 'prioritised',
    JSON.stringify(resumed.error || (resumed.record && resumed.record.stage)));
  check('a resume is recorded as REOPEN',
    (resumed.record.transitions || []).slice(-1)[0].gate === 'REOPEN',
    JSON.stringify((resumed.record.transitions || []).slice(-1)[0]));
  check('a resume keeps the readings it already had', (resumed.record.readings || []).length === 1,
    String((resumed.record.readings || []).length));

  const wrongWay = await S.updateRecord(g.code, { stage: 'idea', reason: 'start again' }, 'Panel Person');
  check('an idea parked at Gate 2 must return to prioritised, not to idea', !!wrongWay.error,
    JSON.stringify(wrongWay.error));


  // ----------------------------------------------------- experiments ------
  /* An experiment is a hypothesis being tested, and a record may hold several: the
     first attempt coming back partial does not get replaced by the second, because the
     readings of the first are what make the second a different question. Like readings,
     experiments and runs are appended. */

  const x = await S.createRecord({ title: 'Experiment rules', problem_statement: 'p',
    priority_id: 'half-the-cost' }, 'Owner Person');
  await S.updateRecord(x.code, { hypothesis: 'h',
    derived: { data_access: 'a', environment: 'e', effort: 'f', duration: '6 weeks' },
    kpis: [{ name: 'Report time', unit: 'h', baseline: 8, target: 2, direction: 'down' }],
    owner_id: 'Owner Person', sponsor_id: 'Sponsor Person' }, 'Owner Person');
  await S.updateRecord(x.code, { stage: 'prioritised', gate: 'G1', reason: 'Scored' }, 'Panel Person');
  await S.updateRecord(x.code, { stage: 'sandbox', gate: 'G2', reason: 'Clear' }, 'BLM Person');

  const noHyp = await S.startExperiment(x.code, {}, 'Owner Person');
  check('an experiment without a hypothesis is refused', !!noHyp.error, JSON.stringify(noHyp.error));

  const exp1 = await S.startExperiment(x.code, { hypothesis: 'Automation removes the step.' }, 'Owner Person');
  check('an experiment with a hypothesis is accepted', !exp1.error && !!exp1.experiment,
    JSON.stringify(exp1.error));
  check('and it is given an id and the record date',
    exp1.experiment.id === 'x1' && !!exp1.experiment.started_at, JSON.stringify(exp1.experiment && exp1.experiment.id));
  check('and it is measured against the record indicators',
    (exp1.experiment.kpi_ids || []).length === 1, JSON.stringify(exp1.experiment.kpi_ids));

  const noHash = await S.addRun(x.code, 'x1', { outcome: 'passed' }, 'Owner Person');
  check('a run without its parameters is refused', !!noHash.error, JSON.stringify(noHash.error));
  const badOutcome = await S.addRun(x.code, 'x1', { params_hash: 'abc', outcome: 'maybe' }, 'Owner Person');
  check('a run without a known outcome is refused', !!badOutcome.error, JSON.stringify(badOutcome.error));

  const run1 = await S.addRun(x.code, 'x1', { params_hash: 'abc', outcome: 'passed' }, 'Owner Person');
  check('a run with parameters and an outcome is accepted', !run1.error && run1.run.id === 'x1-r1',
    JSON.stringify(run1.error || run1.run && run1.run.id));
  await S.addRun(x.code, 'x1', { params_hash: 'abc', outcome: 'failed', note: 'third case' }, 'Owner Person');
  const withRuns = S.getRecord(x.code);
  check('runs accumulate rather than replace', (withRuns.experiments[0].runs || []).length === 2,
    String((withRuns.experiments[0].runs || []).length));

  const closed = await S.closeExperiment(x.code, 'x1', { note: 'two of three', assessment: 'I think it partly worked' }, 'Owner Person');
  check('an experiment can be closed', !closed.error && !!closed.experiment.closed_at,
    JSON.stringify(closed.error));
  check('closing records the owner\'s own view without calling it a verdict',
    closed.experiment.owner_assessment === 'I think it partly worked' && !closed.experiment.outcome,
    JSON.stringify({ a: closed.experiment.owner_assessment, o: closed.experiment.outcome }));
  const afterClose = await S.addRun(x.code, 'x1', { params_hash: 'abc', outcome: 'passed' }, 'Owner Person');
  check('a closed experiment takes no more runs', !!afterClose.error, JSON.stringify(afterClose.error));

  const exp2 = await S.startExperiment(x.code, { hypothesis: 'A second, narrower question.' }, 'Owner Person');
  check('a second experiment can start on the same record', !exp2.error && exp2.experiment.id === 'x2',
    JSON.stringify(exp2.error || exp2.experiment && exp2.experiment.id));
  const both = S.getRecord(x.code);
  check('the first experiment and its runs are kept',
    (both.experiments || []).length === 2 && (both.experiments[0].runs || []).length === 2,
    JSON.stringify((both.experiments || []).map((e) => (e.runs || []).length)));

  const failed = results.filter((r) => !r.p);
  console.log('\nSpark Lab — record store / write path verification\n' + '─'.repeat(64));
  results.forEach((r) => console.log(`${r.p ? ' P' : ' F'}  ${r.n}${r.p || !r.d ? '' : '  → ' + String(r.d).slice(0, 170)}`));
  console.log('─'.repeat(64));
  console.log(`${results.length - failed.length}/${results.length} checks passed\n`);
  process.exit(failed.length ? 1 : 0);

})().catch((e) => { console.error('FAIL', e.message); process.exit(2); });
