/**
 * tools/gate4-verify.js — Gate 4 / Cognitive Studio.
 * Focus: invariants I6 (a current model card for an AI model) and I7 (DPM
 * registration before productisation), plus the two-signature decision.
 */
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');

const BASE = process.argv[2] || 'http://127.0.0.1:3002';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9800 + Math.floor(Math.random() * 150);
const profile = path.join(__dirname, '.browser', 'g4-' + port);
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
  await send('Page.navigate', { url: BASE + '/gate4' }); await sleep(3200);

  // ---------------- engine ----------------
  const eng = JSON.parse(await val(`(function(){
    var G = window.SPARKLAB_GATE4;
    var now = Date.now();
    var fresh = new Date(now - 10*86400000).toISOString();
    var stale = new Date(now - 200*86400000).toISOString();
    var card = { purpose:'Draft failure reports', intended_use:'Reliability engineers',
      out_of_scope_use:'Not for safety-critical decisions', approved_by:['Lead'],
      last_reviewed_at:fresh, training_data_lineage:['history'], evaluation_metrics:{p:0.9},
      bias_checks:{note:'reviewed'}, drift_policy:{metric:'f1',threshold:0.8,monitor_window:'30d'} };
    var base = { type:'digital_product', name:'X',
      business_case:{value_thesis:'Cut effort',baseline_value:'4',target_value:'1',unit:'hours'},
      components:['model','ui'], interfaces:['api'], architecture_note:'tiered',
      guardrails:['human review','scope limits'], tcc:{classification:'classified'} };
    var mk = function(o){ var c = Object.assign({}, base); for (var k in o) c[k]=o[k]; return c; };
    var grade = function(d){ return G.assess(d, {now:now}); };
    return JSON.stringify({
      nonAi:      grade(base).can_productise,
      aiNoCard:   grade(mk({type:'ai_model'})).can_productise,
      aiGoodCard: grade(mk({type:'ai_model', model_card:card})).can_productise,
      aiStale:    grade(mk({type:'ai_model', model_card:Object.assign({},card,{last_reviewed_at:stale})})).can_productise,
      aiNever:    grade(mk({type:'ai_model', model_card:Object.assign({},card,{last_reviewed_at:null})})).can_productise,
      aiMissing:  grade(mk({type:'ai_model', model_card:{purpose:'x'}})).model_card_missing,
      aiStaleFlag:grade(mk({type:'ai_model', model_card:Object.assign({},card,{last_reviewed_at:stale})})).model_card_stale,
      aiNoBias:   grade(mk({type:'ai_model', model_card:Object.assign({},card,{bias_checks:{}})})).can_productise,
      aiEgress:   grade(mk({type:'ai_model', model_card:Object.assign({},card,{runs_outside_estate:true})})).can_productise,
      aiEgressOk: grade(mk({type:'ai_model', model_card:Object.assign({},card,{runs_outside_estate:true, egress_assessment:'accepted: ideas only, no customer data'})})).can_productise,
      nonAiNoCard: grade(mk({type:'automation'})).can_productise,
      tccUnreg:   grade(mk({tcc:{classification:'unregistered'}})).can_productise,
      tccReq:     grade(mk({tcc:{classification:'requested'}})).can_productise,
      tccClass:   grade(mk({tcc:{classification:'classified'}})).can_productise,
      tccExc:     grade(mk({tcc:{classification:'exempt'}})).can_productise,
      tccRestr:   grade(mk({tcc:{classification:'restricted', restrictions:['no China support to X']}})).can_productise,
      tccRestrNote: grade(mk({tcc:{classification:'restricted', restrictions:['x']}})).evidence.trade_compliance.note,
      noCase:     grade(mk({business_case:{value_thesis:'better'}})).can_productise,
      noUnits:    grade(mk({business_case:{value_thesis:'x',baseline_value:'1',target_value:'2'}})).can_productise,
      noDesign:   grade(mk({components:[],interfaces:[]})).can_productise,
      noGuards:   grade(mk({guardrails:[]})).can_productise,
      maxAge:     G.MODEL_CARD_MAX_AGE_DAYS,
      evidenceCount: G.EVIDENCE.length,
      evidenceKeys: G.EVIDENCE.map(function(e){return e.key;}).join(',')
    });
  })()`));

  check('a complete non-AI productisation can be approved', eng.nonAi === true);
  check('I6: an AI model with no model card cannot be approved', eng.aiNoCard === false);
  check('I6: an AI model with a complete, current card can be approved', eng.aiGoodCard === true);
  check('I6: a model card older than 180 days is not current', eng.aiStale === false && eng.maxAge === 180, String(eng.maxAge));
  check('I6: a model card that was never reviewed is not current', eng.aiNever === false);
  check('a model card names the specific missing fields, not just "incomplete"',
    Array.isArray(eng.aiMissing) && eng.aiMissing.length >= 3, JSON.stringify(eng.aiMissing));
  check('staleness is reported as a flag the UI can act on', eng.aiStaleFlag === true);
  check('a card without bias checks is not complete for an AI model', eng.aiNoBias === false);
  check('I8: a model running outside the estate needs an egress assessment',
    eng.aiEgress === false && eng.aiEgressOk === true, eng.aiEgress + '/' + eng.aiEgressOk);
  check('a non-AI record does not need a model card', eng.nonAiNoCard === true);
  check('I7: an unregistered record cannot be productised', eng.tccUnreg === false);
  check('I7: a requested classification is not yet a classification', eng.tccReq === false);
  check('I7: a classified record satisfies the gate', eng.tccClass === true);
  check('I7: a recorded exemption satisfies the gate', eng.tccExc === true);
  check('a classification with restrictions still permits productisation',
    eng.tccRestr === true);
  check('restricted classifications carry their restrictions forward rather than blocking',
    /restriction/i.test(eng.tccRestrNote), eng.tccRestrNote);
  check('a business case without a baseline cannot be approved', eng.noCase === false);
  check('a business case without a unit cannot be approved', eng.noUnits === false);
  check('a design with no components or interfaces cannot be approved', eng.noDesign === false);
  check('no guardrails means no approval', eng.noGuards === false);
  check('Gate 4 requires exactly the five architecture artefacts',
    eng.evidenceCount === 5 && eng.evidenceKeys === 'business_case,design,model_card,guardrails,trade_compliance',
    eng.evidenceKeys);

  // ---------------- decision rules ----------------
  const dec = JSON.parse(await val(`(function(){
    var G = window.SPARKLAB_GATE4;
    var now = Date.now();
    var card = { purpose:'p', intended_use:'i', out_of_scope_use:'o', approved_by:['a'],
      last_reviewed_at:new Date(now-5*86400000).toISOString(), training_data_lineage:['d'],
      evaluation_metrics:{x:1}, bias_checks:{x:1}, drift_policy:{metric:'m',threshold:1,monitor_window:'7d'} };
    var base = { type:'ai_model', name:'X',
      business_case:{value_thesis:'v',baseline_value:'1',target_value:'2',unit:'h'},
      components:['c'], interfaces:['api'], architecture_note:'n', guardrails:['g1','g2'],
      model_card:card, tcc:{classification:'classified'} };
    var incomplete = Object.assign({}, base, { tcc:{classification:'unregistered'} });
    return JSON.stringify({
      noOwner:   G.decide('T', base, { key:'productise', council_member:'C', reason:'ok' }),
      noCouncil: G.decide('T', base, { key:'productise', product_owner:'P', reason:'ok' }),
      noReason:  G.decide('T', base, { key:'productise', product_owner:'P', council_member:'C' }),
      samePerson:G.decide('T', base, { key:'productise', product_owner:'Same', council_member:'same', reason:'ok' }),
      blocked:   G.decide('T', incomplete, { key:'productise', product_owner:'P', council_member:'C', reason:'ok' }),
      good:      G.decide('T', base, { key:'productise', product_owner:'P. Owner', council_member:'C. Council', reason:'Case complete' }),
      rejected:  G.decide('T', base, { key:'reject', product_owner:'P. Owner', council_member:'C. Council', reason:'Not strategic' })
    });
  })()`));
  check('a productisation without the TDM is refused', !!(dec.noOwner && dec.noOwner.error));
  check('a productisation without a reason is refused', !!(dec.noReason && dec.noReason.error));
  /* One signature: G4 is the TDM's decision. A second name was a second signature the operating
     model never asked for, and it is gone from the form and from the rule. */
  check('a second signature is no longer required',
    !!(dec.good && !dec.good.error) && dec.good.transition.decided_by === 'P. Owner',
    JSON.stringify(dec.good && dec.good.transition));
  check('approval is refused while an invariant gate is closed', !!(dec.blocked && dec.blocked.error), JSON.stringify(dec.blocked));
  check('an approval writes the §7.4 transition validated -> productising',
    dec.good.transition.from === 'validated' && dec.good.transition.to === 'productising' && dec.good.transition.gate === 'G4',
    JSON.stringify(dec.good && dec.good.transition));
  check('approval creates a DigitalProduct in status build',
    dec.good.product && dec.good.product.status === 'build', JSON.stringify(dec.good.product && dec.good.product.status));
  check('the DigitalProduct carries the model card forward',
    !!(dec.good.product && dec.good.product.model_card), 'model_card present: ' + !!(dec.good.product && dec.good.product.model_card));
  check('the DigitalProduct carries the TCC classification',
    dec.good.product.tcc_classification === 'classified', String(dec.good.product.tcc_classification));
  check('a rejection does not create a product',
    dec.rejected.product === null || dec.rejected.product === undefined, JSON.stringify(dec.rejected.product));

  // ---------------- page ----------------
  /* The queue now comes from the record store rather than from seeded examples. Put one validated
     record there for the page to show (the store accepts a stage on create). */
  await fetch(BASE + '/api/v1/records', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      title: 'Gate 4 page fixture', problem_statement: 'p', priority_id: 'half-the-cost',
      categories: ['digital'], stage: 'validated',
      productisation: { type: 'digital_product',
        business_case: { baseline_value: '8', target_value: '2', unit: 'h' },
        architecture_note: 'one process', components: ['solver'], interfaces: ['records api'],
        guardrails: ['checklists'], tcc: { classification: 'requested', dpm_id: 'DPM-1' } }
    })
  });
  await send('Page.navigate', { url: BASE + '/gate4' }); await sleep(3000);
  check('route /gate4 serves Cognitive Studio', /Should we build it for real/.test(await val(`document.body.textContent`)));
  check('the queue renders cards', await val(`document.querySelectorAll('#gate4-grid .gate3-card').length`) >= 1,
    await val(`document.querySelectorAll('#gate4-grid .gate3-card').length`));
  /* Five questions per record was the software shape. A process improvement is asked four, and the
     card shows exactly the ones that apply to it. */
  check('each card shows the artefacts that apply to its type',
    await val(`(function(){
      var G = window.SPARKLAB_GATE4;
      var cards = Array.from(document.querySelectorAll('#g4-grid .gate3-card'));
      return cards.every(function (c) {
        var type = c.getAttribute('data-type') || 'digital_product';
        return c.querySelectorAll('.gate2-ev').length === G.EVIDENCE_FOR(type).length;
      });
    })()`) === true);
  check('the page states that I6 and I7 are gates, not reminders',
    /are gates, not reminders/.test(await val(`document.getElementById('g4-note').textContent`)));
  check('KPIs render four cards', await val(`document.querySelectorAll('#gate4-kpis .kpi-card').length`) === 4);

  const first = await val(`(document.querySelector('.gate3-card .exp-code')||{}).textContent`);
  await send('Page.navigate', { url: BASE + '/gate4?e=' + encodeURIComponent(first) }); await sleep(2600);
  check('the workbench opens', (await val(`document.getElementById('g4-name').textContent`)).length > 2, first);
  check('the workbench asks for the business case with a baseline and a unit',
    await val(`!!document.getElementById('g4-thesis') && !!document.getElementById('g4-baseline') && !!document.getElementById('g4-unit')`) === true);
  check('the workbench asks for architecture and interfaces',
    await val(`!!document.getElementById('g4-arch') && !!document.getElementById('g4-comp') && !!document.getElementById('g4-iface')`) === true);
  check('the workbench asks for guardrails',
    await val(`!!document.getElementById('g4-guard')`) === true);
  check('the workbench asks for trade compliance with DPM and restrictions',
    await val(`!!document.getElementById('g4-tcc') && !!document.getElementById('g4-dpm') && !!document.getElementById('g4-tccres')`) === true);
  check('the workbench asks the TDM to sign',
    await val(`!!document.getElementById('g4-owner') && !document.getElementById('g4-council')`) === true);
  check('the record type selector can make a model card required',
    await val(`Array.from(document.querySelectorAll('#g4-type option')).map(function(o){return o.value;}).indexOf('ai_model') >= 0`) === true);

  // switching to ai_model must surface the model card requirement
  await val(`(function(){var s=document.getElementById('g4-type');s.value='ai_model';s.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
  await sleep(700);
  check('choosing ai_model surfaces the model card panel and its I6 warning',
    /invariant I6/.test(await val(`document.getElementById('g4-body').textContent`)) &&
    await val(`!!document.querySelector('[data-mc="out_of_scope_use"]')`) === true);
  check('the model card panel asks for out-of-scope use explicitly',
    await val(`!!document.querySelector('[data-mc="out_of_scope_use"]')`) === true);
  check('the model card panel asks whether the model runs outside the estate',
    await val(`!!document.querySelector('[data-mc="runs_outside_estate"]')`) === true);

  check('no console errors', errs.length === 0, errs.slice(0, 2).join(' ; '));

  const failed = results.filter((r) => !r.p);
  console.log('\nSpark Lab — Gate 4 / Cognitive Studio verification\n' + '─'.repeat(64));
  results.forEach((r) => console.log(`${r.p ? ' P' : ' F'}  ${r.n}${r.p || !r.d ? '' : '  → ' + String(r.d).slice(0, 175)}`));
  console.log('─'.repeat(64));
  console.log(`${results.length - failed.length}/${results.length} checks passed\n`);
  chrome.kill('SIGKILL');
  try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 }); } catch (_) {}
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(2); });
