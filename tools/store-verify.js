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

  const failed = results.filter((r) => !r.p);
  console.log('\nSpark Lab — record store / write path verification\n' + '─'.repeat(64));
  results.forEach((r) => console.log(`${r.p ? ' P' : ' F'}  ${r.n}${r.p || !r.d ? '' : '  → ' + String(r.d).slice(0, 170)}`));
  console.log('─'.repeat(64));
  console.log(`${results.length - failed.length}/${results.length} checks passed\n`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(2); });
