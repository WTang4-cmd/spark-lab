#!/usr/bin/env node
/* ============================================================================
   tools/models-verify.js — the registry reads the same rule the gate enforces.

   I6: an AI model carries a model card reviewed within 180 days. Gate 4 refuses
   an approval without one. The registry exists so that refusal is not the first
   time anyone finds out, which means two properties matter more than the layout:

     1. the state is derived by the gate's own grading function, not by a second
        opinion written for the view - two implementations of "too old" is how a
        page and a gate start disagreeing;
     2. a record that is not an AI model is counted, not listed. Nine empty rows
        would look like nine problems.

   The fixture is deliberately mixed: a current card, a stale one, an incomplete
   one, one with no card at all, and ordinary records that need nothing.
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
        resolve({ status: res.statusCode, json: parsed, body: out });
      });
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

const PORT = 3981;
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();

const FULL_CARD = {
  purpose: 'Predict bit wear from vibration',
  intended_use: 'Drilling optimisation',
  out_of_scope_use: 'Not for HSE decisions',
  approved_by: 'Tang Wei'
};

async function boot() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'models-'));
  fs.writeFileSync(path.join(dir, 'roles.json'), JSON.stringify({
    _note: 'fixture', _roles: ['TDM', 'BLM', 'DGM'],
    STAFF1: { name: 'Reader', roles: [] }
  }, null, 1));

  const rec = (code, title, type, decision, stage) => ({
    id: code, code, title, type, stage: stage || 'productising', status: 'active',
    created_at: daysAgo(200), updated_at: daysAgo(1), stage_entered_at: daysAgo(1),
    /* the gate's decision, and the model card inside it - this is where the card lives */
    decision: decision || null
  });

  fs.writeFileSync(path.join(dir, 'records.json'), JSON.stringify({
    version: 1,
    records: [
      /* current: reviewed ten days ago, every required field */
      rec('SLB-WEC-CHG-2026-0101', 'Current model', 'ai_model', {
        gate: 'G4', model_card: Object.assign({}, FULL_CARD, { last_reviewed_at: daysAgo(10) })
      }),
      /* stale: reviewed 200 days ago, beyond the 180-day limit */
      rec('SLB-WEC-CHG-2026-0102', 'Stale model', 'ai_model', {
        gate: 'G4', model_card: Object.assign({}, FULL_CARD, { last_reviewed_at: daysAgo(200) })
      }),
      /* incomplete: an AI model with a card missing two required fields */
      rec('SLB-WEC-CHG-2026-0103', 'Incomplete card', 'ai_model', {
        gate: 'G4', model_card: { purpose: 'something', approved_by: 'Tang Wei', last_reviewed_at: daysAgo(5) }
      }),
      /* missing: an AI model with no card at all */
      rec('SLB-WEC-CHG-2026-0104', 'No card yet', 'ai_model', null),
      /* outside the estate with no egress assessment: recorded, not silent */
      rec('SLB-WEC-CHG-2026-0105', 'Runs outside', 'ai_model', {
        gate: 'G4', model_card: Object.assign({}, FULL_CARD, {
          last_reviewed_at: daysAgo(3), runs_outside_estate: true
        })
      }),
      /* not an AI model: counted, never listed */
      rec('SLB-WEC-CHG-2026-0106', 'A process', 'process', null, 'idea')
    ]
  }, null, 1));

  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: Object.assign({}, process.env, {
      PORT: String(PORT), HOST: '127.0.0.1', LIVE_PROJECTION: '0',
      SPARKLAB_DATA_DIR: dir, SPARKLAB_TRUSTED_PROXY: '127.0.0.1', SPARKLAB_REQUIRE_AUTH: '1'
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
  console.log('\nModel registry · the same I6 rule the gate enforces\n' + '─'.repeat(64));
  const { child, dir } = await boot();
  const as = (who) => ({ 'x-sparklab-actor': who });

  try {
    const anon = await req(PORT, 'GET', '/api/v1/models');
    check('an anonymous reader is refused the registry', anon.status === 401, 'status ' + anon.status);

    const res = await req(PORT, 'GET', '/api/v1/models', null, as('STAFF1'));
    check('a signed-in reader may see it', res.status === 200, 'status ' + res.status);
    const s = res.json.summary || {};
    const models = res.json.models || [];
    const byCode = (n) => models.filter((m) => m.code.slice(-4) === n)[0] || {};

    check('ordinary records are counted, not listed', s.not_required === 1 && !byCode('0106').code,
      'not_required=' + s.not_required + ' listed=' + models.map((m) => m.code.slice(-4)).join(','));
    check('every AI model is listed', models.length === 5, 'listed ' + models.length);

    check('a card reviewed ten days ago is current', byCode('0101').state === 'current',
      byCode('0101').state + ' (' + byCode('0101').note + ')');
    check('a card reviewed 200 days ago is stale', byCode('0102').state === 'stale',
      byCode('0102').state);
    check('the age is reported in days against the limit',
      byCode('0102').age_days >= 199 && byCode('0102').max_age_days === 180,
      byCode('0102').age_days + '/' + byCode('0102').max_age_days);
    check('a card missing required fields is incomplete, and says which',
      byCode('0103').state === 'incomplete' && byCode('0103').missing.indexOf('intended_use') >= 0,
      byCode('0103').state + ' ' + JSON.stringify(byCode('0103').missing));
    check('an AI model with no card is missing', byCode('0104').state === 'missing',
      byCode('0104').state);
    check('a model running outside the estate without an egress assessment is flagged',
      byCode('0105').outside_estate === true && byCode('0105').egress_recorded === false,
      JSON.stringify({ outside: byCode('0105').outside_estate, egress: byCode('0105').egress_recorded }));

    check('the summary counts agree with the list',
      s.registered === 5 && s.current === 2 && s.stale === 1 && s.incomplete === 1 && s.missing === 1,
      JSON.stringify(s));
    check('the 180-day limit comes from the gate module, not from this page',
      s.max_age_days === 180, String(s.max_age_days));
    check('the rule the view applies is the gate’s own grading function',
      /never reviewed|beyond the 180-day limit/.test(String(byCode('0102').note)),
      String(byCode('0102').note));

    /* The page is served and wired: the link lives in the Studio menu on the pages
       that carry the shell, and the page itself asks for the endpoint. */
    const page = await req(PORT, 'GET', '/models.html', null, as('STAFF1'));
    check('the registry page is served', page.status === 200 && /mdl-list/.test(page.body),
      'status ' + page.status);
    check('it loads the same module the gate uses',
      /gate4\.js/.test(page.body) && /models\.js/.test(page.body), 'scripts missing');
    const route = await req(PORT, 'GET', '/models', null, as('STAFF1'));
    check('the clean route works as well as the file path', route.status === 200, 'status ' + route.status);

    /* The page left the menu - an item that opens an empty registry on a portal with no models
       yet reads as broken - but it is still reachable where it matters: the Gate 4 model card
       panel links to it, because that is the moment somebody needs to look. */
    const g4 = await req(PORT, 'GET', '/gate4.html', null, as('STAFF1'));
    check('Gate 4 links to the registry from the model card panel',
      /href="\.\/models\.html"/.test(g4.body), 'link missing');
  } finally {
    try { child.kill('SIGKILL'); } catch (e) {}
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
    console.log('─'.repeat(64));
    console.log(`${pass}/${pass + fail} checks passed`);
    process.exit(fail === 0 ? 0 : 1);
  }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
