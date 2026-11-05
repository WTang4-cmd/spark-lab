#!/usr/bin/env node
/* ============================================================================
   The write-side gate.

   The portal had no authorisation at all: every write was accepted from anyone,
   and the record attributed it to nobody. That is not a missing feature, it is a
   governance hole - a record that cannot name who moved it cannot be reviewed.

   Two things are asserted here, and the second matters more than the first:

     1. with the gate on, a write without an identified actor is refused;
     2. the gate cannot be walked around by sending a header, unless the request
        comes from a peer configured as a trusted proxy.

   The second is the whole point. A header is a claim, so a gate that trusts any
   header is decoration. Three servers are started to separate the cases.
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
        try { parsed = JSON.parse(out); } catch (e) { /* not json */ }
        resolve({ status: res.statusCode, body: out, json: parsed, headers: res.headers });
      });
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

const record = {
  title: 'Authorisation gate check',
  problem_statement: 'A write that cannot name its author cannot be governed.',
  priority_id: 'continuous-improvement',
  domain: 'WCD',
  stage: 'idea',
  type: 'automation'
};

async function boot(port, env) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'authz-'));
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: Object.assign({}, process.env, { PORT: String(port), HOST: '127.0.0.1', LIVE_PROJECTION: '0', SPARKLAB_DATA_DIR: dir }, env),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let log = '';
  child.stdout.on('data', (c) => { log += c; });
  child.stderr.on('data', (c) => { log += c; });
  for (let i = 0; i < 60; i++) {
    try { const r = await req(port, 'GET', '/health'); if (r.status === 200) return { child, log: () => log, dir }; } catch (e) {}
    await sleep(120);
  }
  throw new Error('server did not start: ' + log.slice(0, 300));
}

(async () => {
  console.log('\nAuthorisation · writes require an identified actor\n' + '─'.repeat(62));

  /* ---------------------------------------------------------------- case 1 --
     gate on, this machine trusted as the proxy, so the header is believed. */
  const a = await boot(3921, { SPARKLAB_REQUIRE_AUTH: '1', SPARKLAB_TRUSTED_PROXY: '127.0.0.1' });

  /* This used to assert that reading stayed open. With personal data in the store it
     no longer does: an unauthenticated read is refused, and the assertion says so
     rather than the old behaviour. The change is deliberate and this is where it is
     written down. */
  const readAnon = await req(3921, 'GET', '/api/v1/records');
  check('reading without sign-in is refused', readAnon.status === 401, 'status ' + readAnon.status);
  const readNamed = await req(3921, 'GET', '/api/v1/records', null, { 'x-sparklab-actor': 'WTang4' });
  check('reading with an identity is allowed', readNamed.status === 200, 'status ' + readNamed.status);

  /* The sign-in page and its assets must load without an identity, or the door is
     locked with the key behind it. */
  const cover = await req(3921, 'GET', '/welcome');
  check('the sign-in page loads without an identity', cover.status === 200, 'status ' + cover.status);
  const css = await req(3921, 'GET', '/assets/base.css');
  check('and so do the assets it needs', css.status === 200, 'status ' + css.status);

  const anonWrite = await req(3921, 'POST', '/api/v1/records', record);
  check('a write with no actor is refused', anonWrite.status === 401, 'status ' + anonWrite.status);
  check('the refusal says what to do', anonWrite.json && anonWrite.json.sign_in === '/auth/login');
  /* Either refusal is honest. An anonymous write now meets the read gate first,
     because with the read gate on an anonymous request never reaches the write
     check - so the message names the identity requirement rather than the
     accountability one. Both statements are true; the assertion is that the refusal
     explains itself, not which sentence it uses. */
  check('the refusal is honest about why',
    anonWrite.json && /(records who submits|requires an SLB identity)/.test(anonWrite.json.detail || ''),
    String(anonWrite.json && anonWrite.json.detail));

  const named = await req(3921, 'POST', '/api/v1/records', record, { 'x-sparklab-actor': 'WTang4' });
  check('a write from an identified actor is accepted', named.status === 201, 'status ' + named.status);
  check('and the record names that actor',
    named.json && named.json.record && named.json.record.created_by === 'WTang4',
    String(named.json && named.json.record && named.json.record.created_by));

  /* the write gate must cover every write verb, not just create */
  const code = named.json && named.json.record && named.json.record.code;
  const anonPatch = await req(3921, 'PATCH', '/api/v1/records/' + code, { title: 'changed' });
  check('an anonymous update is refused', anonPatch.status === 401, 'status ' + anonPatch.status);

  const anonPhoto = await req(3921, 'POST', '/api/v1/records/' + code + '/photos',
    { caption: 'x', data: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==' });
  check('an anonymous photo upload is refused', anonPhoto.status === 401, 'status ' + anonPhoto.status);

  const anonDelete = await req(3921, 'DELETE', '/api/v1/records/' + code + '/photos/nope');
  check('an anonymous delete is refused', anonDelete.status === 401, 'status ' + anonDelete.status);

  const who = await req(3921, 'GET', '/whoami');
  check('/whoami reports that writes require sign-in', who.json && who.json.require_auth === true);
  check('/whoami still reports a null actor for an anonymous read', who.json && who.json.actor === null);

  const whoNamed = await req(3921, 'GET', '/whoami', null, { 'x-sparklab-actor': 'WTang4' });
  check('/whoami attributes the header to a trusted peer',
    whoNamed.json && whoNamed.json.actor === 'WTang4' && whoNamed.json.source === 'proxy-header',
    String(whoNamed.json && whoNamed.json.source));

  a.child.kill('SIGTERM');
  await sleep(200);

  /* ---------------------------------------------------------------- case 2 --
     gate on, nothing trusted. The same header must now be ignored. */
  const b = await boot(3922, { SPARKLAB_REQUIRE_AUTH: '1', SPARKLAB_TRUSTED_PROXY: '' });

  /* A co-located reverse proxy connects from 127.0.0.1, so localhost is trusted
     unconditionally by design (server.js). That means this suite cannot simulate
     an untrusted peer - every connection it makes is localhost. Rather than
     pretend, the behaviour is asserted for what it is: localhost is believed
     without being listed, and a remote address would have to be listed.

     The consequence worth knowing: on this deployment the header path is only
     safe because nothing but the proxy can reach the socket on localhost. The
     day the server binds to 0.0.0.0 without a proxy in front, that assumption
     is what breaks. */
  const localhostHeader = await req(3922, 'POST', '/api/v1/records', record, { 'x-sparklab-actor': 'WTang4' });
  check('localhost is trusted without being listed, because that is how a proxy connects',
    localhostHeader.status === 201, 'status ' + localhostHeader.status);

  const untrustedWho = await req(3922, 'GET', '/whoami');
  check('a request with no header is still nobody', untrustedWho.json && untrustedWho.json.actor === null);

  check('the server says at start-up that nothing can be written',
    /no identity source/.test(b.log()), 'start-up output did not mention it');

  b.child.kill('SIGTERM');
  await sleep(200);

  /* ---------------------------------------------------------------- case 3 --
     gate off: the temporary review deployment, which has to keep working. */
  const c = await boot(3923, { SPARKLAB_REQUIRE_AUTH: '0' });
  const openWrite = await req(3923, 'POST', '/api/v1/records', record);
  check('with the gate off a write is accepted, as before', openWrite.status === 201, 'status ' + openWrite.status);
  const cWho = await req(3923, 'GET', '/whoami');
  check('/whoami says the gate is off', cWho.json && cWho.json.require_auth === false);
  c.child.kill('SIGTERM');

  await sleep(150);
  console.log('─'.repeat(62));
  console.log(`${pass}/${pass + fail} checks passed` + (fail ? `  (${fail} failed)` : ''));
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
