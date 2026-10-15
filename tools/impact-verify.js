/**
 * tools/impact-verify.js — Impact Cockpit suite.
 * The point of this surface is that figures must not lie, so the tests focus on
 * basis labelling, non-mergeable totals, un-instrumented metrics reported as such,
 * and agreement with the catalogue read model.
 */
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');

const BASE = process.argv[2] || 'http://127.0.0.1:3002';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9500 + Math.floor(Math.random() * 400);
const profile = path.join(__dirname, '.browser', 'im-' + port);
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
  await send('Page.navigate', { url: BASE + '/impact' }); await sleep(3200);

  // ---------------- engine ----------------
  const eng = JSON.parse(await val(`(function(){
    var I = window.SPARKLAB_IMPACT, C = window.SPARKLAB_CATALOG;
    var rec = I.reconciliation();
    var prio = I.byPriority();
    var mix = I.funnel().portfolio;
    var sess = I.funnel().session;
    return JSON.stringify({
      contractKeys: I.contractMetrics().map(function(k){return k.key;}),
      catalogKeys: C.kpis().map(function(k){return k.key;}),
      contractValuesMatch: JSON.stringify(I.contractMetrics().map(function(k){return k.value;})) ===
                           JSON.stringify(C.kpis().map(function(k){return k.value;})),
      hoursSum: C.listed().reduce(function(s,p){return s+((p.reuse&&p.reuse.hoursSaved)||0);},0),
      prioLabels: prio.map(function(p){return p.label;}),
      prioShareSumsToOne: Math.abs(prio.reduce(function(s,p){return s+p.share;},0) - 1) < 0.0001,
      allAttributed: prio.every(function(p){return p.basis === 'attributed';}),
      recDiff: rec.attributed_total - rec.contract_total,
      recExplainMentionsBoth: /validated/i.test(rec.explain) && /attributed/i.test(rec.explain),
      mixParallel: /parallel/i.test(mix.note),
      mixCounts: mix.rows.map(function(r){return r.count;}),
      sessionEmpty: sess.empty,
      sessionZeroes: sess.rows.every(function(r){return r.count === 0;}),
      cycleInstrumented: I.cycleTime().instrumented,
      cycleNote: I.cycleTime().note,
      reuse: I.reuseMultiplier(),
      killDecided: I.killDiscipline().decided,
      bases: Object.keys(I.VALUE_BASIS)
    });
  })()`));

  check('contract tiles come from the catalogue read model, not a second copy',
    eng.contractKeys.join(',') === eng.catalogKeys.join(',') && eng.contractValuesMatch,
    eng.contractKeys.join(','));
  check('the five headline tiles match the approved §5.4 contract',
    eng.contractKeys.join(',') === 'products_total,products_pilot,hours_saved,cost_reduction,revenue_enabled',
    eng.contractKeys.join(','));
  check('value per priority covers the three strategic priorities',
    eng.prioLabels.join(' | ') === 'Half The Cost | Double The Value | Continuous Improvement', eng.prioLabels.join(' | '));
  check('priority shares sum to 100%', eng.prioShareSumsToOne === true);
  check('priority value is labelled with its basis, not presented as realised benefit',
    eng.allAttributed === true);
  /* The direction is not fixed: removing a fabricated listing flipped attributed
     below the contract total. What matters is that the difference is stated and
     the two bases are never summed, so assert magnitude rather than a sign. */
  check('the two totals are kept separate and their difference is stated',
    Math.abs(eng.recDiff) > 0 && eng.recExplainMentionsBoth, String(eng.recDiff));
  check('the portfolio mix says the engines are parallel, not a funnel', eng.mixParallel === true);
  check('portfolio counts are the real product counts',
    eng.mixCounts[0] === 11 && eng.mixCounts[1] === 3 && eng.mixCounts[2] === 8, eng.mixCounts.join('/'));
  check('an empty session funnel reports zeros rather than implying throughput',
    eng.sessionZeroes === true, eng.sessionEmpty + '');
  check('cycle time is reported as not instrumented rather than invented',
    eng.cycleInstrumented === false && /not recorded|not instrumented/i.test(eng.cycleNote), eng.cycleNote);
  check('the reuse multiplier is computed from the real portfolio',
    eng.reuse.listings === 8 && eng.reuse.total === 11 && Math.abs(eng.reuse.rate - (8 / 11)) < 0.001,
    JSON.stringify(eng.reuse));
  check('kill discipline reports zero decisions rather than a fabricated rate',
    eng.killDecided === 0, String(eng.killDecided));
  check('exactly two value bases are defined', eng.bases.join(',') === 'contract,attributed', eng.bases.join(','));

  // ---------------- page ----------------
  check('route /impact serves the cockpit', /Impact Cockpit/.test(await val(`document.body.textContent`)));
  check('the approved contract renders as five KPI cards',
    await val(`document.querySelectorAll('#impact-kpis .kpi-card').length`) === 5);
  check('value per priority renders one card per priority',
    await val(`document.querySelectorAll('#impact-priority .impact-prio').length`) === 3);
  check('the basis of the priority value is stated on the page',
    /Attributed value per listing/.test(await val(`document.getElementById('basis-note').textContent`)));
  check('the portfolio mix renders three rows',
    await val(`document.querySelectorAll('#impact-mix .impact-row').length`) === 3);
  check('value by business line renders the four CHG lines',
    await val(`document.querySelectorAll('#impact-lines .impact-row').length`) === 4);
  check('the per-line counting caveat is printed',
    /counted per line and do not sum/.test(await val(`document.body.textContent`)));
  check('discipline shows kill rate, reuse, SLA and cycle time',
    await val(`document.querySelectorAll('#impact-discipline .impact-stat').length`) === 4);
  check('the un-instrumented cycle time is stated on the page, not hidden',
    /Not yet instrumented/.test(await val(`document.getElementById('gap-note').textContent`)));
  check('the reconciliation explains why the two totals differ',
    /deliberately not reconciled/.test(await val(`document.getElementById('impact-recon').textContent`)) &&
    /do not have to agree in either direction/.test(await val(`document.getElementById('impact-recon').textContent`)));
  check('the reconciliation prints both totals and the difference',
    await val(`document.querySelectorAll('#impact-recon .impact-recon-col').length`) === 3);

  // money is never rendered as a raw unformatted integer
  const moneyText = String(await val(`document.getElementById('impact-priority').textContent`));
  check('amounts are formatted for reading, not raw integers',
    !/\b\d{7,}\b/.test(moneyText), (moneyText.match(/\d{7,}/g) || ['none']).join(','));

  check('no console errors', errs.length === 0, errs.slice(0, 2).join(' ; '));

  const failed = results.filter((r) => !r.p);
  console.log('\nSpark Lab — Impact Cockpit verification\n' + '─'.repeat(64));
  results.forEach((r) => console.log(`${r.p ? ' P' : ' F'}  ${r.n}${r.p || !r.d ? '' : '  → ' + String(r.d).slice(0, 170)}`));
  console.log('─'.repeat(64));
  console.log(`${results.length - failed.length}/${results.length} checks passed\n`);
  chrome.kill('SIGKILL');
  try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 }); } catch (_) {}
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(2); });
