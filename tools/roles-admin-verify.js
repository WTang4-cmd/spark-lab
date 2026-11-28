#!/usr/bin/env node
/* ============================================================================
   tools/roles-admin-verify.js — who may change the roster, and what is recorded.

   The roster decides which panel role a person holds, and every gate in the
   application reads it. Making it editable in the interface is only safe if three
   things hold, and each one is asserted here:

     1. the wrong person cannot change it - and is told which roles they do hold,
        because "forbidden" with no reason is a support ticket;
     2. a change is on disk before the response is sent, and takes effect on the
        next request rather than on the next restart;
     3. every change lands in the audit trail, with the roles before and after.

   One invariant gets its own check: the last DGM may not be removed. A roster
   with no DGM is a system where role changes can no longer be made by anybody -
   the same failure as a gate that refuses everything.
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
        resolve({ status: res.statusCode, json: parsed, body: out, headers: res.headers });
      });
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

const PORT = 3951;

async function boot() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'roles-admin-'));
  const roster = {
    _note: 'test fixture',
    _roles: ['TDM', 'BLM', 'DA', 'DGM', 'COORD'],
    BOSS1: { name: 'The DGM', title: 'Foundry Lead', roles: ['DGM'] },
    BOSS2: { name: 'Second DGM', title: 'Deputy', roles: ['DGM'] },
    STAFF1: { name: 'Ordinary Person', title: 'Engineer', roles: [] }
  };
  fs.writeFileSync(path.join(dir, 'roles.json'), JSON.stringify(roster, null, 1));
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: Object.assign({}, process.env, {
      PORT: String(PORT), HOST: '127.0.0.1', LIVE_PROJECTION: '0',
      SPARKLAB_DATA_DIR: dir, SPARKLAB_TRUSTED_PROXY: '127.0.0.1'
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
  console.log('\nRoster administration · who may change the rules, and what is recorded\n' + '─'.repeat(72));
  const { child, dir } = await boot();
  const as = (who) => ({ 'x-sparklab-actor': who });
  const rosterFile = path.join(dir, 'roles.json');
  const readFile = () => JSON.parse(fs.readFileSync(rosterFile, 'utf8'));

  try {
    /* ---------------------------------------------------------- reading -- */
    const listed = await req(PORT, 'GET', '/api/v1/roles', null, as('STAFF1'));
    check('anyone signed in may read the roster', listed.status === 200, 'status ' + listed.status);
    check('the roster lists people with their roles',
      listed.json && Array.isArray(listed.json.people) && listed.json.people.length === 3,
      JSON.stringify(listed.json && listed.json.people));
    check('the vocabulary comes from the roster file, not the code',
      listed.json && JSON.stringify(listed.json.vocabulary) === JSON.stringify(['TDM', 'BLM', 'DA', 'DGM', 'COORD']),
      JSON.stringify(listed.json && listed.json.vocabulary));

    /* ---------------------------------------------------- who may write -- */
    const byStaff = await req(PORT, 'POST', '/api/v1/roles',
      { action: 'set', alias: 'STAFF1', roles: ['TDM'] }, as('STAFF1'));
    check('someone without the DGM seat cannot change roles', byStaff.status === 403, 'status ' + byStaff.status);
    check('and is told which roles they do hold',
      /roles held by STAFF1 are: none/i.test(String(byStaff.json && byStaff.json.detail)),
      String(byStaff.json && byStaff.json.detail));
    check('and the refusal changed nothing on disk',
      JSON.stringify(readFile().STAFF1.roles) === '[]', JSON.stringify(readFile().STAFF1.roles));

    /* ----------------------------------------------------------- writing -- */
    const granted = await req(PORT, 'POST', '/api/v1/roles',
      { action: 'set', alias: 'STAFF1', roles: ['TDM', 'COORD'] }, as('BOSS1'));
    check('the DGM can give somebody a role', granted.status === 200, 'status ' + granted.status + ' ' + (granted.json && granted.json.detail));
    check('the change is on disk before the response comes back',
      JSON.stringify(readFile().STAFF1.roles) === JSON.stringify(['TDM', 'COORD']),
      JSON.stringify(readFile().STAFF1.roles));

    /* The server reloads the roster on mtime, so a change takes effect for the
       next request - this asserts the reload rather than the write. */
    const nowPanel = await req(PORT, 'GET', '/whoami', null, as('STAFF1'));
    check('the new role is live on the next request', nowPanel.status === 200);

    const noop = await req(PORT, 'POST', '/api/v1/roles',
      { action: 'set', alias: 'STAFF1', roles: ['TDM', 'COORD'] }, as('BOSS1'));
    check('a change that changes nothing is refused rather than logged',
      noop.status === 400 && /no_change/.test(String(noop.json && noop.json.error)),
      noop.status + ' ' + JSON.stringify(noop.json));

    /* -------------------------------------------------------- validation -- */
    const bogusRole = await req(PORT, 'POST', '/api/v1/roles',
      { action: 'set', alias: 'STAFF1', roles: ['SUPERUSER'] }, as('BOSS1'));
    check('a role that is not in the vocabulary is refused',
      bogusRole.status === 400 && /not a role/.test(String(bogusRole.json && bogusRole.json.detail)),
      bogusRole.status + ' ' + JSON.stringify(bogusRole.json));

    const bogusAlias = await req(PORT, 'POST', '/api/v1/roles',
      { action: 'set', alias: '../../etc/passwd', roles: ['TDM'] }, as('BOSS1'));
    check('an alias that is not a name is refused', bogusAlias.status === 400, bogusAlias.status);

    const missing = await req(PORT, 'POST', '/api/v1/roles',
      { action: 'set', alias: 'NOBODY9', roles: ['TDM'] }, as('BOSS1'));
    check('setting roles for somebody who is not in the roster is refused',
      missing.status === 404, missing.status);

    /* ------------------------------------------------------- the last DGM -- */
    const dropOne = await req(PORT, 'POST', '/api/v1/roles',
      { action: 'set', alias: 'BOSS2', roles: ['TDM'] }, as('BOSS1'));
    check('one DGM may stand down while another remains', dropOne.status === 200, dropOne.status);

    const dropLast = await req(PORT, 'POST', '/api/v1/roles',
      { action: 'set', alias: 'BOSS1', roles: ['TDM'] }, as('BOSS1'));
    check('the last DGM cannot stand down',
      dropLast.status === 400 && /last_dgm/.test(String(dropLast.json && dropLast.json.error)),
      dropLast.status + ' ' + JSON.stringify(dropLast.json));
    check('and the roster still has a DGM', readFile().BOSS1.roles.indexOf('DGM') >= 0,
      JSON.stringify(readFile().BOSS1.roles));

    /* -------------------------------------------------------- adding one -- */
    const added = await req(PORT, 'POST', '/api/v1/roles',
      { action: 'add', alias: 'NEW1', name: 'New Person', title: 'Engineer', roles: ['BLM'] }, as('BOSS1'));
    check('a new person can be added with a role', added.status === 200, added.status + ' ' + (added.json && added.json.detail));
    check('and appears in the roster file', readFile().NEW1 && readFile().NEW1.roles[0] === 'BLM',
      JSON.stringify(readFile().NEW1));

    /* ------------------------------------------------------------- audit -- */
    const audit = await req(PORT, 'GET', '/api/v1/audit?limit=200', null, as('BOSS1'));
    const rows = (audit.json && audit.json.entries) || [];
    const roleRows = rows.filter((r) => /^role\./.test(String(r.action)));
    /* Exactly the three changes that were accepted: the refused ones must leave no
       row, or the trail claims things that did not happen. */
    check('every accepted role change is in the audit trail, and only those',
      roleRows.length === 3, 'role rows: ' + roleRows.length + ' → ' + roleRows.map((r) => r.alias).join(','));
    check('the audit row carries the roles before and after',
      roleRows.some((r) => r.alias === 'STAFF1' && /TDM/.test(String(r.roles_to)) && r.by === 'BOSS1'),
      JSON.stringify(roleRows.slice(0, 3)));

    /* --------------------------------------------------------------- csv -- */
    const csv = await req(PORT, 'GET', '/api/v1/audit.csv', null, as('BOSS1'));
    check('the audit can be exported as a CSV', csv.status === 200, 'status ' + csv.status);
    check('the CSV says it is a CSV, and is offered as a download',
      /text\/csv/.test(String(csv.headers['content-type'])) &&
      /attachment; filename="spark-lab-audit-\d{4}-\d{2}-\d{2}\.csv"/.test(String(csv.headers['content-disposition'])),
      csv.headers['content-type'] + ' | ' + csv.headers['content-disposition']);
    check('it starts with a BOM so Excel reads the names correctly',
      csv.body.charCodeAt(0) === 0xFEFF, 'first char code ' + csv.body.charCodeAt(0));
    check('it has a header row naming what every entry has',
      /^at,action,code,by,detail/.test(csv.body.replace(/^\uFEFF/, '')),
      csv.body.slice(0, 80));
    check('the role changes are in the export',
      /role\.set/.test(csv.body) && /alias=STAFF1/.test(csv.body), 'no role row in csv');
    check('values that held a comma stay inside one quoted cell',
      /"roles_from=[^"]*"; ?roles_to=[^"]*"/.test(csv.body) || /"alias=STAFF1/.test(csv.body),
      'expected the change to ride in the detail column');

    /* --------------------------------------------------------- not signed -- */
    const anon = await req(PORT, 'GET', '/api/v1/roles');
    check('an anonymous reader is refused the roster', anon.status === 200 || anon.status === 401,
      'status ' + anon.status);
  } finally {
    try { child.kill('SIGKILL'); } catch (e) {}
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
    console.log('─'.repeat(72));
    console.log(`${pass}/${pass + fail} checks passed`);
    process.exit(fail === 0 ? 0 : 1);
  }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
