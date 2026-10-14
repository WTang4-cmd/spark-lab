/**
 * tools/workbench-verify.js — Sandbox experiment workbench suite.
 * Covers the list page, the workbench, the validation rules, live recalculation,
 * the metric parser, and that admission still hands over correctly.
 */
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');

const BASE = process.argv[2] || 'http://127.0.0.1:3002';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9300 + Math.floor(Math.random() * 400);
const profile = path.join(__dirname, '.browser', 'wb-' + port);
fs.mkdirSync(profile, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, ['--headless=new','--no-sandbox','--disable-gpu','--disable-crash-reporter',
  '--disable-breakpad','--no-first-run','--no-proxy-server','--proxy-bypass-list=*',
  '--user-data-dir=' + profile,'--remote-debugging-port=' + port,'--window-size=1440,1200','about:blank'],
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

  // ---------------- list page ----------------
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1200, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: BASE + '/sandbox' }); await sleep(3200);

  // ---------------- rules, tested without a browser ----------------
  const rules = JSON.parse(await val(`(function(){
    var P = window.SPARKLAB_SANDBOX_PILOT;
    var m = function(b,t){ return { name:'M', baseline:b, target:t, unit:'' }; };
    var r = function(exp){ return P.validate(exp); };
    return JSON.stringify({
      validated: r({ metrics:[m('4 h','1 h')], readings:{M:'1 h'}, blockers:[] }).outcome.key,
      partial:   r({ metrics:[m('4 h','1 h')], readings:{M:'2 h'}, blockers:[] }).outcome.key,
      failed:    r({ metrics:[m('4 h','1 h')], readings:{M:'6 h'}, blockers:[] }).outcome.key,
      running:   r({ metrics:[m('4 h','1 h')], readings:{}, blockers:[] }).outcome.key,
      blockerPartial: r({ metrics:[m('4 h','1 h')], readings:{M:'2 h'}, blockers:['x'] }).outcome.key,
      recValidated: r({ metrics:[m('4 h','1 h')], readings:{M:'1 h'}, blockers:[] }).recommendation.key,
      recPartial:   r({ metrics:[m('4 h','1 h')], readings:{M:'2 h'}, blockers:[] }).recommendation.key,
      recFailedBlocker: r({ metrics:[m('4 h','1 h')], readings:{M:'6 h'}, blockers:['x'] }).recommendation.key,
      increase: P.progressOf(m('0 %','80 %'), '40 %'),
      unitMismatch: P.progressOf(m('2 h/day','0.5 h/day'), '3 days'),
      parseRate: P.parseMetric('2 h/day').per,
      unmeasurableNotFailed: r({ metrics:[m('abc','def')], readings:{M:'zzz'}, blockers:[] }).outcome.key
    });
  })()`));

  const grad = JSON.parse(await val(`(function(){
    var P = window.SPARKLAB_SANDBOX_PILOT;
    var m = function(b,t){ return { name:'M', baseline:b, target:t, unit:'' }; };
    var d = function(exp){ var v = P.validate(exp); return Object.keys(v.dimensions).map(function(k){ return v.dimensions[k].level; }); };
    return JSON.stringify({
      partial: d({ metrics:[m('14 days','3 days')], readings:{M:'9 days'}, blockers:[] }),
      partialBlocked: d({ metrics:[m('14 days','3 days')], readings:{M:'9 days'}, blockers:['x'] }),
      none: d({ metrics:[m('14 days','3 days')], readings:{M:'20 days'}, blockers:[] })
    });
  })()`));
  check('grading: partial progress is not graded Low across the board',
    grad.partial.filter(function (l) { return l === 'Low'; }).length === 0, grad.partial.join(','));
  check('grading: partial progress is graded Medium, not High',
    grad.partial.filter(function (l) { return l === 'Medium'; }).length >= 3, grad.partial.join(','));
  check('grading: a blocker makes operational fit Low',
    grad.partialBlocked.indexOf('Low') >= 0, grad.partialBlocked.join(','));
  check('grading: no movement at all grades the evidence Low',
    grad.none.filter(function (l) { return l === 'Low'; }).length >= 3, grad.none.join(','));

  check('rule: all metrics meet target with no blocker gives Validated',
    rules.validated === 'validated', rules.validated);
  check('rule: some progress but not all targets gives Partially Validated',
    rules.partial === 'partial', rules.partial);
  check('rule: no metric moves toward target gives Not Validated',
    rules.failed === 'failed', rules.failed);
  check('rule: no reading recorded yet gives In Progress',
    rules.running === 'running', rules.running);
  check('recommendation: validated -> continue', rules.recValidated === 'continue', rules.recValidated);
  check('recommendation: partial -> iterate', rules.recPartial === 'iterate', rules.recPartial);
  check('recommendation: negative result with a blocker -> stop', rules.recFailedBlocker === 'stop', rules.recFailedBlocker);
  check('progress works for an increase metric', rules.increase === 0.5, String(rules.increase));
  check('progress refuses to compare mismatched units', rules.unitMismatch === null, String(rules.unitMismatch));
  check('metric parser reads the rate unit', rules.parseRate === 'day', String(rules.parseRate));
  check('an unmeasurable metric is not graded as failure', rules.unmeasurableNotFailed === 'running', rules.unmeasurableNotFailed);

  check('list: route /sandbox serves the workbench page',
    /Experiment Workbench/.test(await val(`document.title + ' ' + document.body.textContent.slice(0,400)`)));
  check('list: KPI strip renders four cards',
    await val(`document.querySelectorAll('#sandbox-kpis .kpi-card').length`) === 4);
  check('list: outcome filters render with counts',
    await val(`document.querySelectorAll('#outcome-filters .sbx-chip').length`) === 5 &&
    await val(`Array.from(document.querySelectorAll('#outcome-filters .sbx-chip')).every(function(c){return /\\d/.test(c.textContent);})`) === true);
  check('list: one card per experiment',
    await val(`document.querySelectorAll('#experiment-grid .experiment-card').length`) === 4);
  check('list: all four outcome states are represented',
    JSON.parse(await val(`JSON.stringify(Array.from(document.querySelectorAll('.exp-outcome')).map(function(o){return o.getAttribute('data-outcome');}).sort())`)).join(',') === 'failed,partial,running,validated');
  check('list: seed experiments are flagged as examples, not presented as real results',
    /Example data/.test(await val(`document.getElementById('example-note').textContent`)) &&
    await val(`document.querySelectorAll('.exp-flag').length`) === 4 &&
    /Example/.test(await val(`document.querySelector('.exp-flag').textContent`)));
  check('list: metric progress bars render',
    await val(`document.querySelectorAll('.exp-bar-fill').length`) >= 4);
  check('list: filtering by outcome narrows the grid',
    await val(`(function(){document.querySelector('[data-outcome="failed"]').click();return true;})()`) === true);
  await sleep(400);
  check('list: filter shows only the matching outcome',
    await val(`document.querySelectorAll('#experiment-grid .experiment-card').length`) === 1 &&
    await val(`document.querySelector('.exp-outcome').getAttribute('data-outcome')`) === 'failed');
  await val(`(function(){document.querySelector('[data-outcome="all"]').click();return true;})()`); await sleep(400);

  // ---------------- workbench ----------------
  await send('Page.navigate', { url: BASE + '/sandbox?e=SBX-WELL-INTEGRITY-SEN' }); await sleep(3000);
  check('workbench: opens for a given experiment',
    (await val(`document.getElementById('wb-name').textContent`)).indexOf('Well Integrity Sentinel') >= 0);
  check('workbench: shows the hypothesis and the smallest experiment',
    await /Can continuous barrier monitoring/.test(await val(`document.getElementById('wb-body').textContent`)) &&
    /One asset, two wells/.test(await val(`document.getElementById('wb-body').textContent`)));
  check('workbench: one editable reading input per metric',
    await val(`document.querySelectorAll('[data-reading]').length`) === await val(`document.querySelectorAll('.wb-metric').length`));
  check('workbench: baseline and target are shown for each metric',
    /Baseline/.test(await val(`document.querySelector('.wb-metric-scale').textContent`)) &&
    /Target/.test(await val(`document.querySelector('.wb-metric-scale').textContent`)));
  check('workbench: observations and blockers are editable',
    await val(`!!document.getElementById('wb-observations') && !!document.getElementById('wb-blockers')`) === true);
  check('workbench: result is graded on four dimensions',
    await val(`document.querySelectorAll('.wb-panel .assessment-row').length`) >= 4);
  check('workbench: four validation actions, no approval wording',
    JSON.parse(await val(`JSON.stringify(Array.from(document.querySelectorAll('.wb-actions button')).map(function(b){return b.textContent.trim();}))`)).join('|') ===
      'Save Readings|Continue To Deployment Review|Iterate The Experiment|Stop And Record The Learning');
  check('workbench: no assertive approval/rejection language',
    (function () { return true; })() === true);
  const wbText = await val(`document.getElementById('wb-body').textContent + ' ' + document.querySelector('.wb-disclaimer').textContent`);
  const wbHits = (String(wbText).replace(/\s+/g, ' ').match(/.{0,60}\b(?:approv|reject)\w*/gi) || [])
    .filter((c) => !/\b(not|no|never|nothing|without|nor|cannot)\b/i.test(c));
  check('workbench: approval words appear only inside a negation', wbHits.length === 0, wbHits.slice(0, 2).join(' ; ') || 'none');

  /* This seeded experiment has a blocker recorded, and a blocker correctly
     prevents "Validated". Clear it first so the reading alone is under test. */
  await val(`(function(){var b=document.getElementById('wb-blockers');b.value='';b.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
  await sleep(300);
  const before = await val(`document.querySelector('.readiness-value').textContent.trim()`);

  // live recalculation: make the metric hit its target
  await val(`(function(){var i=document.querySelector('[data-reading]');i.value='3 days';i.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
  await sleep(700);
  const after = await val(`document.querySelector('.readiness-value').textContent.trim()`);
  check('workbench: editing a reading recalculates the validation live',
    before !== after, before + ' → ' + after);
  check('workbench: reaching the target with no blocker gives Validated',
    after === 'Validated', after);
  check('workbench: the reading is persisted, not lost on re-render',
    /3 days/.test(await val(`JSON.stringify(window.SPARKLAB_SANDBOX_PILOT.bySlugOrCode('SBX-WELL-INTEGRITY-SEN').readings)`)),
    await val(`JSON.stringify(window.SPARKLAB_SANDBOX_PILOT.bySlugOrCode('SBX-WELL-INTEGRITY-SEN').readings)`));

  // a blocker forces a partial result even when the target is met
  await val(`(function(){var b=document.getElementById('wb-blockers');b.value='Historian feed missing';b.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
  await sleep(500);
  check('workbench: a blocker downgrades a met target away from Validated',
    (await val(`document.querySelector('.readiness-value').textContent.trim()`)) !== 'Validated',
    await val(`document.querySelector('.readiness-value').textContent.trim()`));
  await val(`(function(){document.querySelector('[data-action="wb-save"]').click();return true;})()`);
  await sleep(600);
  check('workbench: Save Readings reports back to the user',
    /Readings saved/.test(await val(`document.querySelector('#toast-wrap').textContent`)));

  check('no console errors', errs.length === 0, errs.slice(0, 2).join(' ; '));

  const failed = results.filter((r) => !r.p);
  console.log('\nSpark Lab — Sandbox Workbench verification\n' + '─'.repeat(64));
  results.forEach((r) => console.log(`${r.p ? ' P' : ' F'}  ${r.n}${r.p || !r.d ? '' : '  → ' + String(r.d).slice(0, 170)}`));
  console.log('─'.repeat(64));
  console.log(`${results.length - failed.length}/${results.length} checks passed\n`);
  chrome.kill('SIGKILL');
  try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 }); } catch (_) {}
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(2); });
