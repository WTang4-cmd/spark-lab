/**
 * tools/delivery-verify.js — Gate 5 (deployment) and Gate 6 (benefit realisation),
 * including the §5.4 payoff: the homepage contract reading real observations.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const results = [];
const check = (n, p, d) => results.push({ n, p, d });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sparklab-dl-'));
  const port = 9720 + Math.floor(Math.random() * 60);
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: Object.assign({}, process.env, {
      PORT: String(port), HOST: '127.0.0.1', SPARKLAB_DATA_DIR: dataDir, LIVE_PROJECTION: '1'
    }),
    stdio: ['ignore', 'ignore', 'pipe']
  });
  srv.stderr.on('data', () => {});
  const base = 'http://127.0.0.1:' + port;
  let up = false;
  for (let i = 0; i < 40 && !up; i++) {
    try { const r = await fetch(base + '/health'); if (r.ok) up = true; } catch (_) { await sleep(250); }
  }
  check('the server starts with the delivery routes', up);

  const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const cport = 9800 + Math.floor(Math.random() * 60);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sparklab-dl-br-'));
  const chrome = spawn(CHROME, ['--headless=new','--no-sandbox','--disable-gpu','--disable-crash-reporter',
    '--disable-breakpad','--no-first-run','--no-proxy-server','--proxy-bypass-list=*',
    '--user-data-dir=' + profile,'--remote-debugging-port=' + cport,'--window-size=1440,1600','about:blank'],
    { stdio: ['ignore','ignore','pipe'] });
  chrome.stderr.on('data', () => {});
  let ws;
  for (let i = 0; i < 80 && !ws; i++) {
    try {
      const l = await (await fetch('http://127.0.0.1:' + cport + '/json/list')).json();
      const pg = l.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (pg) ws = pg.webSocketDebuggerUrl;
    } catch (_) {}
    if (!ws) await sleep(300);
  }
  const s = new WebSocket(ws);
  await new Promise((r) => s.addEventListener('open', r));
  let id = 0; const pend = new Map(); const errs = [];
  s.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errs.push(m.params.entry.text);
  });
  const send = (m, p = {}) => Promise.race([
    new Promise((r) => { const i = ++id; pend.set(i, r); s.send(JSON.stringify({ id: i, method: m, params: p })); }),
    new Promise((r) => setTimeout(() => r({ T: 'timeout' }), 9000))
  ]);
  const val = async (e) => {
    const r = await send('Runtime.evaluate', { expression: `(function(){try{return ${e}}catch(err){return 'ERR:'+err.message}})()`, returnByValue: true });
    return (r && r.result && r.result.result) ? r.result.result.value : null;
  };
  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
  await send('Page.navigate', { url: base + '/delivery' }); await sleep(3200);

  const eng = JSON.parse(await val(`(function(){
    var G5 = window.SPARKLAB_GATE5, G6 = window.SPARKLAB_GATE6;
    var cl = {}; G5.CHECKLIST.forEach(function(c){ cl[c.key] = true; });
    var ready = { scope:'rig', rollout_plan:'phased', checklist:cl, rollback_plan:'revert',
      rollback_ref:'rel-1.4.2', ops_owner:'S. Ops', ops_owner_team:'Reliability',
      telemetry_connector:'Azure Monitor', adoption_metric:'weekly users',
      tcc:{classification:'classified'}, hse_review_state:'cleared' };
    var mk = function(o){ var c = Object.assign({}, ready); for (var k in o) c[k]=o[k]; return c; };
    var a5 = function(d){ return G5.assess(d); };
    var cf = { baseline_value:4, target_value:1, actual_value:0.8, baseline_source:'records',
      measurement_method:'sampling', period:'Q3 2026', unit:'hours', value_type:'hours_saved',
      adoption:{users:42}, validated_by:'F. Partner', validated_at:'2026-10-01' };
    var a6 = function(c){ return G6.assess(c); };
    return JSON.stringify({
      g5Ready: a5(ready).can_deploy,
      g5NoOwner: a5(mk({ops_owner:''})).can_deploy,
      g5NoRollback: a5(mk({rollback_plan:''})).can_deploy,
      g5NoTelemetry: a5(mk({telemetry_connector:''})).can_deploy,
      g5HalfChecklist: a5(mk({checklist:{monitoring:true,access:true}})).can_deploy,
      g5TccUnregistered: a5(mk({tcc:{classification:'unregistered'}})).can_deploy,
      g5TccRequested: a5(mk({tcc:{classification:'requested'}})).can_deploy,
      g5HsePending: a5(mk({hse_review_state:'pending'})).can_deploy,
      g5I4: a5(ready).i4_satisfied, g5I4bad: a5(mk({ops_owner:''})).i4_satisfied,
      g5Evidence: G5.EVIDENCE.map(function(e){return e.key;}).join(','),
      g5Checklist: G5.CHECKLIST.length,
      g6Ready: a6(cf).can_realise,
      g6NoFinance: a6(Object.assign({},cf,{validated_by:'',validated_at:''})).can_realise,
      g6NoSource: a6(Object.assign({},cf,{baseline_source:''})).can_realise,
      g6NoAdoption: a6(Object.assign({},cf,{adoption:{}})).can_realise,
      g6NoMethod: a6(Object.assign({},cf,{measurement_method:''})).can_realise,
      g6I5: a6(cf).i5_satisfied, g6I5bad: a6(Object.assign({},cf,{validated_by:''})).i5_satisfied,
      dirDecrease: a6(Object.assign({},cf,{baseline_value:4,target_value:1,actual_value:0.8})).direction,
      decreaseMet: a6(Object.assign({},cf,{baseline_value:4,target_value:1,actual_value:0.8})).met_target,
      decreaseMiss: a6(Object.assign({},cf,{baseline_value:4,target_value:1,actual_value:2.5})).met_target,
      increaseMet: a6(Object.assign({},cf,{baseline_value:10,target_value:30,actual_value:35})).met_target,
      increaseMiss: a6(Object.assign({},cf,{baseline_value:10,target_value:30,actual_value:20})).met_target,
      g6Evidence: G6.EVIDENCE.map(function(e){return e.key;}).join(','),
      valueTypes: G6.VALUE_TYPES.length
    });
  })()`));

  check('G5: a fully ready product can be deployed', eng.g5Ready === true);
  check('I4: no named operations owner blocks deployment', eng.g5NoOwner === false);
  check('I4: no rollback plan blocks deployment', eng.g5NoRollback === false);
  check('no telemetry blocks deployment', eng.g5NoTelemetry === false);
  check('a half-complete checklist blocks deployment', eng.g5HalfChecklist === false);
  check('I7: an unregistered product cannot be deployed', eng.g5TccUnregistered === false);
  check('I7: a requested classification is not a granted one', eng.g5TccRequested === false);
  check('an ops-facing product without HSE clearance cannot be deployed', eng.g5HsePending === false);
  check('I4 status is reported explicitly', eng.g5I4 === true && eng.g5I4bad === false);
  check('Gate 5 requires the five architecture evidence items',
    eng.g5Evidence === 'readiness,rollback,ops_owner,telemetry,compliance', eng.g5Evidence);
  check('the readiness checklist has substantive items', eng.g5Checklist === 6, String(eng.g5Checklist));

  check('G6: a complete finance-validated case can be realised', eng.g6Ready === true);
  check('I5: no Finance validation blocks realisation', eng.g6NoFinance === false);
  check('a baseline with no stated source blocks realisation', eng.g6NoSource === false);
  check('no adoption data blocks realisation', eng.g6NoAdoption === false);
  check('no measurement method blocks realisation', eng.g6NoMethod === false);
  check('I5 status is reported explicitly', eng.g6I5 === true && eng.g6I5bad === false);
  check('a reduction target is detected from baseline vs target', eng.dirDecrease === 'decrease', eng.dirDecrease);
  check('a reduction target met is recognised as met', eng.decreaseMet === true);
  check('a reduction target MISSED is not mistaken for met — 2.5 does not beat a target of 1', eng.decreaseMiss === false);
  check('a growth target met is recognised as met', eng.increaseMet === true);
  check('a growth target missed is recognised as missed', eng.increaseMiss === false);
  check('Gate 6 requires the four architecture evidence items',
    eng.g6Evidence === 'baseline,measurement,adoption,finance', eng.g6Evidence);
  check('the four §5.2.9 value types are offered', eng.valueTypes === 4, String(eng.valueTypes));

  // ---------------- decision rules ----------------
  const dec = JSON.parse(await val(`(function(){
    var G5 = window.SPARKLAB_GATE5, G6 = window.SPARKLAB_GATE6;
    var cl = {}; G5.CHECKLIST.forEach(function(c){ cl[c.key] = true; });
    var ready = { scope:'rig', checklist:cl, rollback_plan:'revert', rollback_ref:'r1',
      ops_owner:'S. Ops', telemetry_connector:'mon', tcc:{classification:'classified'},
      hse_review_state:'cleared' };
    var held = Object.assign({}, ready, { ops_owner:'' });
    var cf = { baseline_value:4, target_value:1, actual_value:0.8, baseline_source:'r',
      measurement_method:'m', period:'Q3', unit:'hours', value_type:'hours_saved',
      adoption:{users:9}, validated_by:'F', validated_at:'2026-10-01' };
    return JSON.stringify({
      noOps: G5.decide('X', ready, { key:'deploy', reason:'ok' }),
      noReason5: G5.decide('X', ready, { key:'deploy', platform_ops:'P' }),
      blocked5: G5.decide('X', held, { key:'deploy', platform_ops:'P', reason:'ok' }),
      good5: G5.decide('X', ready, { key:'deploy', platform_ops:'P. Ops', hse_approver:'H. Safety', version:'2.1.0', reason:'Checklist complete' }),
      noFinance: G6.decide('X', cf, { key:'realise', reason:'ok' }),
      noReason6: G6.decide('X', cf, { key:'realise', finance_partner:'F' }),
      good6: G6.decide('X', cf, { key:'realise', finance_partner:'F. Partner', reason:'Validated' })
    });
  })()`));

  check('a release without a Platform Ops approver is refused', !!(dec.noOps && dec.noOps.error));
  check('a release without a reason is refused', !!(dec.noReason5 && dec.noReason5.error));
  check('a release is refused while a readiness gate is closed', !!(dec.blocked5 && dec.blocked5.error), JSON.stringify(dec.blocked5));
  check('a release writes the §7.4 transition productising -> deployed',
    dec.good5.transition.from === 'productising' && dec.good5.transition.to === 'deployed' && dec.good5.transition.gate === 'G5',
    JSON.stringify(dec.good5 && dec.good5.transition));
  check('the §5.2.8 Release records a named operations owner, version and rollback reference',
    dec.good5.release.operations_owner_id === 'S. Ops' && dec.good5.release.version === '2.1.0' && dec.good5.release.rollback_ref === 'r1',
    JSON.stringify({ o: dec.good5.release.operations_owner_id, v: dec.good5.release.version, r: dec.good5.release.rollback_ref }));
  check('the Release carries the checklist result',
    dec.good5.release.readiness_checklist_result.complete === true, JSON.stringify(dec.good5.release.readiness_checklist_result));
  check('a benefit case without a Finance Partner is refused', !!(dec.noFinance && dec.noFinance.error));
  check('a benefit case without a reason is refused', !!(dec.noReason6 && dec.noReason6.error));
  check('realisation writes the §7.4 transition deployed -> realised',
    dec.good6.transition.from === 'deployed' && dec.good6.transition.to === 'realised' && dec.good6.transition.gate === 'G6',
    JSON.stringify(dec.good6 && dec.good6.transition));
  check('the §5.2.9 BenefitCase records the validator and the measurement',
    dec.good6.benefit_case.validated_by === 'F. Partner' && dec.good6.benefit_case.measurement_method === 'm',
    JSON.stringify(dec.good6.benefit_case && dec.good6.benefit_case.validated_by));
  check('the BenefitCase reports whether the target was met',
    dec.good6.benefit_case.met_target === true, String(dec.good6.benefit_case.met_target));

  // ---------------- the §5.4 payoff, over HTTP ----------------
  const proj0 = await (await fetch(base + '/api/v1/projections/homepage')).json();
  check('with no observations the contract figures are reported as seeded',
    proj0.impact.every((r) => r.basis === 'seeded'), JSON.stringify(proj0.impact.map((r) => r.basis)));
  check('the seeded projection still shows the approved contract values',
    proj0.impact.filter((r) => r.key === 'cost_reduction')[0].display === '$4.2M',
    proj0.impact.filter((r) => r.key === 'cost_reduction')[0].display);

  const created = (await (await fetch(base + '/api/v1/records', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Benefit loop', problem_statement: 'p', priority_id: 'half-the-cost' })
  })).json()).record;
  const patch = (body) => fetch(base + '/api/v1/records/' + created.code, {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
    }).then((r) => r.json());

    /* The record now walks the stages. Jumping from idea to realised was legal until
       the transition table went in, and the sandbox exit conditions are checked with
       sign-in off too, so the experiment has to be described before admission. */
    await patch({ hypothesis: 'Automation removes the manual step.',
      derived: { data_access: 'reporting share', environment: 'pilot tenant', effort: '2 weeks', duration: '6 weeks' },
      kpis: [{ name: 'Report time', unit: 'h', baseline: 8, target: 2, direction: 'down' }],
      owner_id: 'WLoop', sponsor_id: 'LLi14' });
    for (const step of [
      { stage: 'prioritised', gate: 'G1', reason: 'Scored' },
      { stage: 'sandbox', gate: 'G2', reason: 'Admitted' },
      { stage: 'validated', gate: 'G3', reason: 'Validated' },
      /* Gates 4 and 5 check their evidence on the server now, so the walk has to satisfy them
         the way a page would: a business case and a design, then a deployment record. */
      { stage: 'productising', gate: 'G4', reason: 'Productising',
        productisation: { type: 'digital_product',
          business_case: { value_thesis: 'One coupled solve replaces a manual pass',
            baseline_value: '8', target_value: '2', unit: 'h' },
          components: ['solver'], interfaces: ['records api'], architecture_note: 'one process',
          tcc: { classification: 'unrestricted' } } },
      { stage: 'deployed', gate: 'G5', reason: 'Deployed',
        deployment: { ops_owner: 'WLoop', rollback_plan: 'previous build kept',
          checklist: { monitoring: true, access: true, data: true, support: true, training: true, decommission: true } },
        release: { version: '1.0.0' } },
      { stage: 'realised', gate: 'G6', reason: 'Validated',
        benefit_case: { value_type: 'cost_reduction', baseline_value: 1200000, target_value: 400000,
          actual_value: 380000, unit: 'USD', baseline_source: 'ledger', measurement_method: 'finance',
          period: 'Q3 2026', validated_by: 'F. Partner', validated_at: '2026-10-15', adoption: { users: 11 } } }
    ]) {
      /* Gate 3 checks the evidence now, so the walk has to make some before it can leave
         the sandbox. Bypassing the gate here would have proved nothing about the path. */
      if (step.stage === 'validated') {
        const ob = { 'content-type': 'application/json', 'x-sparklab-actor': 'WLoop' };
        const at = base + '/api/v1/records/' + created.code;
        const post = (p2, body) => fetch(at + p2, { method: 'POST', headers: ob, body: JSON.stringify(body) });
        const e = await (await post('/experiments', { hypothesis: 'One coupled solve halves the time' })).json();
        const xid = e && e.experiment && e.experiment.id;
        if (xid) {
          await post('/experiments/' + xid + '/runs', { params_hash: 'cfg-1', outcome: 'passed' });
          await post('/readings', { kpi_id: (e.record.kpis || [])[0].id, value: 2, unit: 'h' });
          await post('/experiments/' + xid + '/close', { note: 'closed by the fixture' });
        }
      }
      const res = await patch(step);
      if (res && res.error) {
        console.log('  setup failed at ' + step.stage + ': ' + JSON.stringify(res).slice(0, 200));
        break;
      }
    }

  const proj1 = await (await fetch(base + '/api/v1/projections/homepage')).json();
  const cost1 = proj1.impact.filter((r) => r.key === 'cost_reduction')[0];
  const ideas1 = proj1.impact.filter((r) => r.key === 'ideas_submitted')[0];
  const rev1 = proj1.impact.filter((r) => r.key === 'revenue_enabled')[0];
  check('a validated benefit becomes an observation rather than a seeded figure',
    cost1.basis === 'observed', cost1.basis);
  check('the observed figure is the measured value, not the target',
    cost1.value === 380000, String(cost1.value));
  check('a metric with no observation keeps its seeded contract value and stays labelled',
    rev1.basis === 'seeded' && rev1.display === '$12.7M', rev1.basis + '/' + rev1.display);
  check('the submission count is observed from the real store',
    ideas1.basis === 'observed' && ideas1.value === 1, ideas1.basis + '/' + ideas1.value);
  check('the projection reports how many validated cases it used',
    proj1.observed_count === 1, String(proj1.observed_count));
  check('the projection names the record store as its source',
    proj1.source === 'record-store', proj1.source);

  // ---------------- page ----------------
  check('route /delivery serves the delivery surface',
    /Can operations carry it/.test(await val(`document.body.textContent`)));
  check('both gates are represented on the page',
    /Gate 5/.test(await val(`document.body.textContent`)) && /Gate 6/.test(await val(`document.body.textContent`)));
  check('KPIs render four cards', await val(`document.querySelectorAll('#delivery-kpis .kpi-card').length`) === 4);
  check('the G5 note says a product needs somebody accountable before it can be released',
    /accountable for running it/.test(await val(`document.getElementById('dl-g5-note').textContent`)));
  check('the page does not claim anything is deployed when nothing is',
    /No product has been released yet|can only be raised against a released product/.test(await val(`document.getElementById('dl-g6-note').textContent`)),
    (await val(`document.getElementById('dl-g6-note').textContent`) || '').slice(0, 80));
  check('no console errors', errs.length === 0, errs.slice(0, 2).join(' ; '));

  chrome.kill('SIGKILL'); srv.kill('SIGKILL');
  try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch (_) {}
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (_) {}

  const failed = results.filter((r) => !r.p);
  console.log('\nSpark Lab — Delivery (G5 + G6) verification\n' + '─'.repeat(64));
  results.forEach((r) => console.log(`${r.p ? ' P' : ' F'}  ${r.n}${r.p || !r.d ? '' : '  → ' + String(r.d).slice(0, 175)}`));
  console.log('─'.repeat(64));
  console.log(`${results.length - failed.length}/${results.length} checks passed\n`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(2); });
