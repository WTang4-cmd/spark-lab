/**
 * tools/gate3-verify.js — Gate 3 (Validation) suite.
 * The binding invariant is I3: a result cannot reach `validated` without a
 * reproducibility artefact. That is the thing most worth testing.
 */
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');

const BASE = process.argv[2] || 'http://127.0.0.1:3002';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9700 + Math.floor(Math.random() * 250);
const profile = path.join(__dirname, '.browser', 'g3-' + port);
fs.mkdirSync(profile, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, ['--headless=new','--no-sandbox','--disable-gpu','--disable-crash-reporter',
  '--disable-breakpad','--no-first-run','--no-proxy-server','--proxy-bypass-list=*',
  '--user-data-dir=' + profile,'--remote-debugging-port=' + port,'--window-size=1440,1500','about:blank'],
  { stdio: ['ignore','ignore','pipe'] });
chrome.stderr.on('data', () => {});

const results = [];
const check = (n, p, d) => results.push({ n, p, d });

(async () => {
  let ws;
  for (let i = 0; i < 80; i++) {
    try {
      const l = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
      const pg = l.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (pg) { ws = pg.webSocketDebuggerUrl; break; }
    } catch (_) {}
    await sleep(300);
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
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1500, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: BASE + '/gate3' }); await sleep(3200);

  // ---------------- engine: I3 and the evidence gates ----------------
  const eng = JSON.parse(await val(`(function(){
    var G = window.SPARKLAB_GATE3;
    var exp = { business_scope_label:'Single Team', smallest_experiment:'One rig, one week' };
    var full = {
      test_runs:[{params_hash:'a1',outcome:'passed'},{params_hash:'a1',outcome:'passed'}],
      metrics_before:{'A':'4','B':'9'}, metrics_after:{'A':'1','B':'3'},
      reproducibility:{where:'job folder 2026-11-18', how:'regenerate, compare both indicators'},
      peer_review_state:'reviewed',
      /* the fixture is ops-facing ("One rig"), so HSE clearance is part of a
         complete evidence set — omitting it is itself a case under test below */
      hse_review_state:'cleared'
    };
    var mk = function(o){ return Object.assign({}, full, o); };
    return JSON.stringify({
      completeOk:      G.assess(exp, full).can_validate,
      noArtefactOk:    G.assess(exp, mk({reproducibility:{}})).can_validate,
      onlyLocationOk:  G.assess(exp, mk({reproducibility:{where:'job folder'}})).can_validate,
      noReviewOk:      G.assess(exp, mk({peer_review_state:'not_reviewed'})).can_validate,
      challengedOk:    G.assess(exp, mk({peer_review_state:'challenged'})).can_validate,
      noRunsOk:        G.assess(exp, mk({test_runs:[]})).can_validate,
      singleRunOk:     G.assess(exp, mk({test_runs:[{params_hash:'a',outcome:'passed'}]})).can_validate,
      mixedRunsOk:     G.assess(exp, mk({test_runs:[{params_hash:'a',outcome:'passed'},{params_hash:'b',outcome:'failed'}]})).can_validate,
      mixedOutcome:    G.assess(exp, mk({test_runs:[{params_hash:'a',outcome:'passed'},{params_hash:'b',outcome:'failed'}]})).outcome.key,
      failedOutcome:   G.assess(exp, mk({test_runs:[{params_hash:'a',outcome:'failed'}]})).recommendation.key,
      noBeforeAfterOk: G.assess(exp, mk({metrics_before:{},metrics_after:{}})).can_validate,
      i3Complete:      G.assess(exp, full).i3_satisfied,
      i3Missing:       G.assess(exp, mk({reproducibility:{}})).i3_satisfied,
      evidenceCount:   G.EVIDENCE.length,
      evidenceKeys:    G.EVIDENCE.map(function(e){return e.key;}),
      opsSingleTeam:   G.isOpsFacing({business_scope_label:'Single Team'}),
      opsBay:          G.isOpsFacing({business_scope_label:'Single calibration bay'}),
      hseRequired:     G.assess({business_scope_label:'One calibration bay', smallest_experiment:'x'},
                        Object.assign({}, full, {hse_review_state:'pending'})).can_validate,
      hseCleared:      G.assess({business_scope_label:'One calibration bay', smallest_experiment:'x'},
                        Object.assign({}, full, {hse_review_state:'cleared'})).can_validate,
      hseBlocked:      G.assess(exp, Object.assign({}, full, {hse_review_state:'blocked'})).can_validate,
      nonOpsNoHse:     G.assess({business_scope_label:'Single User', smallest_experiment:'one engineer, one morning'},
                        Object.assign({}, full, {hse_review_state:undefined})).can_validate
    });
  })()`));


  check('a complete, reproducible, reviewed result can be validated', eng.completeOk === true);
  check('I3: a result with no reproducibility artefact cannot be validated', eng.noArtefactOk === false);
  check('I3: where the material is, without the steps to repeat it, is not enough', eng.onlyLocationOk === false);
  /* Peer review left Gate 3: the judge signs the page, and asking for a separate review state as
     well asked the same question twice. An unreviewed result is simply not evidence-blocked. */
  check('peer review no longer decides Gate 3 on its own', eng.noReviewOk === true);
  check('a result with no test runs cannot be validated', eng.noRunsOk === false);
  check('a single passing run is not yet reproducible', eng.singleRunOk === false);
  check('disagreeing runs cannot be validated', eng.mixedRunsOk === false);
  check('disagreeing runs are graded inconclusive, not passed', eng.mixedOutcome === 'inconclusive', eng.mixedOutcome);
  check('a failed hypothesis is returned to Sandbox rather than validated', eng.failedOutcome === 'reopen', eng.failedOutcome);
  check('missing before/after measurements block validation', eng.noBeforeAfterOk === false);
  check('I3 status is reported explicitly for the UI', eng.i3Complete === true && eng.i3Missing === false);
  check('Gate 3 requires three evidence items',
    eng.evidenceCount === 3 && eng.evidenceKeys.join(',') === 'test_runs,before_after,reproducibility',
    eng.evidenceKeys.join(','));
  check('an ops-facing experiment is recognised from its scope OR its experiment description',
    eng.opsSingleTeam === false && eng.opsBay === true, eng.opsSingleTeam + '/' + eng.opsBay);
  /* HSE review is the OIC's question at Gate 5. Gate 3 asks whether the result is real; an
     ops-facing result is no longer held here for a clearance nobody at this gate can give. */
  check('an ops-facing result is no longer blocked at Gate 3 by HSE',
    eng.hseRequired === true && eng.hseCleared === true, eng.hseRequired + '/' + eng.hseCleared);
  check('and the HSE dropdown is gone from the page',
    await val(`!!document.getElementById('g3-hse')`) === false);

  // ---------------- decision rules ----------------
  const dec = JSON.parse(await val(`(function(){
    var G = window.SPARKLAB_GATE3;
    var exp = { business_scope_label:'Single Team', smallest_experiment:'One rig' };
    G.save('T-1', { test_runs:[{params_hash:'a',outcome:'passed'},{params_hash:'a',outcome:'passed'}],
      metrics_before:{'A':'1','B':'2'}, metrics_after:{'A':'2','B':'3'},
      reproducibility:{where:'job folder 2026-11-18', how:'regenerate the report, compare the two indicators'},
      peer_review_state:'reviewed', hse_review_state:'cleared' });
    G.save('T-2', { test_runs:[] });
    return JSON.stringify({
      noOwner:    G.decide('T-1', exp, { key:'validate', reviewed_by:'R. Viewer', reason:'ok' }),
      noReviewer: G.decide('T-1', exp, { key:'validate', decided_by:'D. Owner', reason:'ok' }),
      noReason:   G.decide('T-1', exp, { key:'validate', decided_by:'D. Owner', reviewed_by:'R. Viewer' }),
      samePerson: G.decide('T-1', exp, { key:'validate', decided_by:'Same Person', reviewed_by:'same person', reason:'ok' }),
      blocked:    G.decide('T-2', exp, { key:'validate', decided_by:'D. Owner', reviewed_by:'R. Viewer', reason:'ok' }),
      good:       G.decide('T-1', exp, { key:'validate', decided_by:'D. Owner', reviewed_by:'R. Viewer', reason:'Reproducible and reviewed' })
    });
  })()`));
  check('a validation without a named Domain Owner is refused', !!(dec.noOwner && dec.noOwner.error), JSON.stringify(dec.noOwner));
  check('a validation without an independent reviewer is refused', !!(dec.noReviewer && dec.noReviewer.error));
  check('a validation without a reason is refused', !!(dec.noReason && dec.noReason.error));
  check('the judge may not be the person who ran it',
    !!(dec.samePerson && dec.samePerson.error) && /own owner|someone other/i.test(dec.samePerson.error),
    JSON.stringify(dec.samePerson));
  check('validation is refused while the evidence gate is closed', !!(dec.blocked && dec.blocked.error), JSON.stringify(dec.blocked));
  check('a valid validation writes the §7.4 transition sandbox -> validated',
    dec.good.transition.from === 'sandbox' && dec.good.transition.to === 'validated' && dec.good.transition.gate === 'G3',
    JSON.stringify(dec.good && dec.good.transition));
  check('the transition names both the owner and the reviewer',
    /D\. Owner/.test(dec.good.transition.decided_by) && /R\. Viewer/.test(dec.good.transition.decided_by),
    dec.good.transition.decided_by);
  check('the transition records where the material is and how to repeat it',
    (dec.good.transition.evidence_refs || []).indexOf('location') >= 0 &&
    (dec.good.transition.evidence_refs || []).indexOf('steps') >= 0,
    JSON.stringify(dec.good.transition.evidence_refs));

  // ---------------- page ----------------
  /* The queue now comes from the record store rather than from seeded examples. Put four records
     at validated there so the page has cards to render (the store accepts a stage on create). */
  for (let n = 1; n <= 4; n++) {
    await fetch(BASE + '/api/v1/records', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Gate 3 page fixture ' + n, problem_statement: 'p',
        priority_id: 'half-the-cost', categories: ['digital'], stage: 'validated',
        hypothesis: 'H', owner_id: 'WTang4',
        kpis: [{ id: 'k1', name: 'Time', unit: 'h', baseline: 8, target: 2, direction: 'down' }] })
    });
  }
  await send('Page.navigate', { url: BASE + '/gate3' }); await sleep(3000);
  check('route /gate3 serves the validation queue', /Validation review/.test(await val(`document.body.textContent`)));
  check('the queue renders one card per experiment',
    await val(`document.querySelectorAll('#gate3-grid .gate3-card').length`) >= 4,
    await val(`document.querySelectorAll('#gate3-grid .gate3-card').length`));
  check('each card shows all three evidence items',
    await val(`document.querySelectorAll('.gate3-card .gate2-evidence .gate2-ev').length`) ===
    (await val(`document.querySelectorAll('#gate3-grid .gate3-card').length`)) * 3);
  /* The rule is stated in words a reader can act on; the invariant number is not shown. */
  check('the rule is stated on the page, in plain words',
    /cannot reach .*validated.* unless somebody else could repeat it/i.test(await val(`document.getElementById('g3-note').textContent`)),
    (await val(`document.getElementById('g3-note').textContent`) || '').slice(0, 100));
  check('the note counts the results the record store holds',
    /came out of the Sandbox/.test(await val(`document.getElementById('g3-note').textContent`)));
  check('KPIs render four cards', await val(`document.querySelectorAll('#gate3-kpis .kpi-card').length`) === 4);

  const first = await val(`(document.querySelector('.gate3-card .exp-code')||{}).textContent`);
  await send('Page.navigate', { url: BASE + '/gate3?e=' + encodeURIComponent(first) }); await sleep(2600);
  check('the workbench opens for an experiment',
    (await val(`document.getElementById('g3-name').textContent`)).length > 2, first);
  /* Runs are the experiment's. The reviewer reads them here and cannot add one: adding a run at
     the reviewing step would mean signing your own evidence. */
  check('the workbench shows the runs and offers no way to add one',
    await val(`!!document.getElementById('g3-runs') && !document.querySelector('[data-action="g3-add-run"]')`) === true);
  check('the workbench asks where the material is and how to repeat it',
    await val(`!!document.getElementById('g3-where') && !!document.getElementById('g3-how')`) === true);
  check('the workbench requires two distinct signatures',
    await val(`!!document.getElementById('g3-owner') && !!document.getElementById('g3-reviewer')`) === true);
  /* The copy changed with the operating model: the judge is the COORD or the CIC, not a BLM, and
     I3 is described by what it asks for rather than by its number. */
  /* The sentence moved into the field's tooltip: it is the answer to a question people only ask
     once, and it was a paragraph under every empty form. */
  check('the validator field explains why it cannot be the owner',
    /not checked by anyone/i.test(await val(`(document.getElementById('g3-reviewer')||{}).title || ''`)));
  check('a blocked validation says what is missing, not an invariant number',
    /where the material is|how somebody else would repeat/i.test(await val(`document.getElementById('g3-body').textContent`)));

  check('no console errors', errs.length === 0, errs.slice(0, 2).join(' ; '));

  const failed = results.filter((r) => !r.p);
  console.log('\nSpark Lab — Gate 3 verification\n' + '─'.repeat(64));
  results.forEach((r) => console.log(`${r.p ? ' P' : ' F'}  ${r.n}${r.p || !r.d ? '' : '  → ' + String(r.d).slice(0, 175)}`));
  console.log('─'.repeat(64));
  console.log(`${results.length - failed.length}/${results.length} checks passed\n`);
  chrome.kill('SIGKILL');
  try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 }); } catch (_) {}
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(2); });
