#!/usr/bin/env node
/* ============================================================================
   tools/settings-verify.js — the gate configuration actually reaches the gates.

   The failure this file exists for: the administration page used to write weights
   and thresholds into the browser's session storage. It looked applied, survived
   navigation within the tab, and disappeared on reload - while the audit trail
   said a change had been made. A setting that is shown but not used is worse than
   no setting at all.

   So the assertions are about reach, not storage:
     - the server holds it, and a page is served it in its own HTML;
     - the people who may write are the DGM, and nobody else;
     - an invalid configuration is refused with the reason, not accepted and
       repaired silently.

   The last one matters because a weight set that does not sum to 1 is not a
   preference; it is a scoring engine that cannot produce a comparable number.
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

const PORT = 3961;

async function boot() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'settings-'));
  fs.writeFileSync(path.join(dir, 'roles.json'), JSON.stringify({
    _note: 'test fixture',
    _roles: ['TDM', 'BLM', 'DA', 'DGM'],
    BOSS1: { name: 'The DGM', roles: ['DGM'] },
    STAFF1: { name: 'Ordinary Person', roles: [] }
  }, null, 1));
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: Object.assign({}, process.env, {
      PORT: String(PORT), HOST: '127.0.0.1', LIVE_PROJECTION: '0',
      SPARKLAB_DATA_DIR: dir, SPARKLAB_TRUSTED_PROXY: '127.0.0.1',
      /* With sign-in on, "nobody signed in" is a real state to refuse. With it
         off the application has no identities, and the write is allowed and
         unattributed - that difference is the point of the two checks below. */
      SPARKLAB_REQUIRE_AUTH: '1'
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
  console.log('\nGate configuration · does a saved setting reach the engines\n' + '─'.repeat(66));
  const { child, dir } = await boot();
  const as = (who) => ({ 'x-sparklab-actor': who });
  const configFile = path.join(dir, 'config.json');

  try {
    /* ------------------------------------------------------------ defaults -- */
    const initial = await req(PORT, 'GET', '/api/v1/settings', null, as('STAFF1'));
    check('the effective configuration can be read', initial.status === 200, 'status ' + initial.status);
    check('it starts on the published defaults',
      initial.json.settings.gate.gate2.sla_days === 10 &&
      initial.json.settings.gate.gate1_review.required_scores === 3,
      JSON.stringify(initial.json.settings.gate.gate2));
    check('the Gate 1 weights sum to 100%',
      Math.abs(initial.json.settings.gate.gate1_weights.reduce((s, w) => s + w.weight, 0) - 1) < 0.001,
      String(initial.json.settings.gate.gate1_weights.reduce((s, w) => s + w.weight, 0)));
    check('and it says who may edit it: not this person',
      initial.json.can_edit === false, String(initial.json.can_edit));

    const asDgm = await req(PORT, 'GET', '/api/v1/settings', null, as('BOSS1'));
    check('the DGM is allowed to edit it', asDgm.json.can_edit === true, String(asDgm.json.can_edit));

    /* --------------------------------------------------------------- guards -- */
    const anon = await req(PORT, 'POST', '/api/v1/settings', { settings: { gate: { gate2: { sla_days: 15 } } } });
    check('a write with nobody signed in is refused', anon.status === 401, 'status ' + anon.status);

    const staff = await req(PORT, 'POST', '/api/v1/settings',
      { settings: { gate: { gate2: { sla_days: 15 } } } }, as('STAFF1'));
    check('a write by somebody without the DGM seat is refused', staff.status === 403, 'status ' + staff.status);
    check('and nothing was written', !fs.existsSync(configFile), 'config.json exists');

    /* ---------------------------------------------------------- validation -- */
    const bad = await req(PORT, 'POST', '/api/v1/settings',
      { settings: { gate: { gate1_weights: [{ key: 'strategic_alignment', weight: 0.9 }] } } }, as('BOSS1'));
    check('weights that do not sum to 100% are refused', bad.status === 400, 'status ' + bad.status);
    check('and the refusal says which dimensions are wrong',
      Array.isArray(bad.json.problems) && bad.json.problems.length >= 4 &&
      /must sum to 100%/.test(bad.json.problems.join(' ')),
      JSON.stringify(bad.json.problems));

    const badWindow = await req(PORT, 'POST', '/api/v1/settings',
      { settings: { gate: { gate2: { admission_window_weeks: 12, marginal_overrun_weeks: 8 } } } }, as('BOSS1'));
    check('a marginal window shorter than the admission window is refused', badWindow.status === 400,
      'status ' + badWindow.status);

    /* ----------------------------------------------------------- a real save -- */
    const saved = await req(PORT, 'POST', '/api/v1/settings',
      { settings: { gate: { gate2: { sla_days: 15 } } } }, as('BOSS1'));
    check('the DGM can change a threshold', saved.status === 200, 'status ' + saved.status + ' ' + (saved.json && saved.json.error));
    check('the response says exactly what changed',
      Array.isArray(saved.json.applied) && saved.json.applied.length === 1 &&
      saved.json.applied[0].field === 'gate2.sla_days' && saved.json.applied[0].to === 15,
      JSON.stringify(saved.json.applied));
    check('it is on disk', fs.existsSync(configFile) &&
      JSON.parse(fs.readFileSync(configFile, 'utf8')).gate.gate2.sla_days === 15,
      'config.json missing or unchanged');

    const after = await req(PORT, 'GET', '/api/v1/settings', null, as('STAFF1'));
    check('the next read returns the new value', after.json.settings.gate.gate2.sla_days === 15,
      String(after.json.settings.gate.gate2.sla_days));

    /* ------------------------------------------------------- the page gets it -- */
    /* This is the point of the whole change: the page does not fetch the rule, it
       is served it. If the injection is broken the browser scores and gates on
       defaults while the server uses something else. */
    const page = await req(PORT, 'GET', '/gate2.html', null, as('STAFF1'));
    const match = /__SPARKLAB_SETTINGS__=(\{.*?\});<\/script>/.exec(page.body);
    let injected = null;
    try { injected = match ? JSON.parse(match[1]) : null; } catch (e) {}
    check('every page is served the configuration', !!injected && !!injected.gate,
      match ? 'could not parse' : 'no injected settings tag');
    check('and the value on the page is the value in force',
      injected && injected.gate.gate2.sla_days === 15,
      injected ? String(injected.gate.gate2.sla_days) : 'none');

    /* --------------------------------------------------------------- audit -- */
    const audit = await req(PORT, 'GET', '/api/v1/audit?limit=100', null, as('BOSS1'));
    const rows = ((audit.json && audit.json.entries) || []).filter((r) => r.action === 'settings.gate');
    check('the change is in the audit trail with the field, before and by whom',
      rows.some((r) => r.field === 'gate2.sla_days' && String(r.from) === '10' && String(r.to) === '15' && r.by === 'BOSS1'),
      JSON.stringify(rows.slice(0, 2)));
    check('a refused configuration left no audit row',
      rows.length === 1, 'rows: ' + rows.length);

    /* --------------------------------------------- a hand-edited bad value -- */
    /* config.json is a file people will edit. A weight set that no longer sums to
       1 must fall back to the defaults rather than produce an incomparable score. */
    fs.writeFileSync(configFile, JSON.stringify({
      gate: { gate1_weights: [{ key: 'strategic_alignment', weight: 0.5 }] }
    }, null, 2));
    const handEdited = await req(PORT, 'GET', '/api/v1/settings', null, as('STAFF1'));
    const sum = handEdited.json.settings.gate.gate1_weights.reduce((s, w) => s + w.weight, 0);
    check('a hand-edited weight set that does not sum to 100% falls back to defaults',
      Math.abs(sum - 1) < 0.001, 'sum ' + sum);
  } finally {
    try { child.kill('SIGKILL'); } catch (e) {}
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
    console.log('─'.repeat(66));
    console.log(`${pass}/${pass + fail} checks passed`);
    process.exit(fail === 0 ? 0 : 1);
  }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
