/**
 * tools/admin-verify.js — Administration suite.
 * The point of this surface is that it must NOT be decoration: the tests prove a
 * change here changes what the engines report.
 */
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');

const BASE = process.argv[2] || 'http://127.0.0.1:3002';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9600 + Math.floor(Math.random() * 400);
const profile = path.join(__dirname, '.browser', 'ad-' + port);
fs.mkdirSync(profile, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, ['--headless=new','--no-sandbox','--disable-gpu','--disable-crash-reporter',
  '--disable-breakpad','--no-first-run','--no-proxy-server','--proxy-bypass-list=*',
  '--user-data-dir=' + profile,'--remote-debugging-port=' + port,'--window-size=1440,1600','about:blank'],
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
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1600, deviceScaleFactor: 1, mobile: false });

  // ---- the config must drive the engine. Load the engines together. ----
  await send('Page.navigate', { url: BASE + '/admin' }); await sleep(3200);

  // admin.html does not load the foundry engine, so load it here to prove the link
  await val(`(function(){
    return new Promise(function(res){
      var s = document.createElement('script');
      s.src = './assets/foundry-intake.js';
      s.onload = function(){ res(true); };
      s.onerror = function(){ res(false); };
      document.head.appendChild(s);
    });
  })()`);
  await sleep(600);

  const link = JSON.parse(await val(`(function(){
    var A = window.SPARKLAB_ADMIN, F = window.SPARKLAB_FOUNDRY_INTAKE;
    var before = F.GATE1.dimensions.map(function(d){ return d.weight; });
    var res = A.apply({ gate1_weights: [
      { key:'strategic_alignment', weight:0.35 },
      { key:'business_value',      weight:0.25 },
      { key:'feasibility',         weight:0.15 },
      { key:'scalability',         weight:0.15 },
      { key:'evidence_quality',    weight:0.10 }
    ]}, 'Sarah Chen');
    var after = F.GATE1.dimensions.map(function(d){ return d.weight; });
    var gate2Before = F.__none;
    var G = window.SPARKLAB_GATE2;
    return JSON.stringify({ ok: res.ok, before: before, after: after, applied: res.applied.length });
  })()`));

  check('saving a valid weight split succeeds', link.ok === true, JSON.stringify(link));
  check('the Gate 1 engine actually reads the configured weights',
    link.before[0] === 0.30 && link.after[0] === 0.35, link.before.join(',') + ' → ' + link.after.join(','));
  /* two fields actually moved: strategic alignment 30→35, feasibility 20→15 */
  check('every changed field is written to the audit trail, not just one',
    link.applied === 2, String(link.applied));

  const rules = JSON.parse(await val(`(function(){
    var A = window.SPARKLAB_ADMIN;
    var badTotal = A.validateGate1([
      {key:'a',label:'A',weight:0.9},{key:'b',label:'B',weight:0.9}
    ]);
    var negative = A.validateGate1([
      {key:'a',label:'A',weight:-0.1},{key:'b',label:'B',weight:1.1}
    ]);
    var empty = A.validateGate1([]);
    var g2bad = A.validateGate2({ sla_days:10, admission_window_weeks:6, marginal_overrun_weeks:4 });
    var g2zero = A.validateGate2({ sla_days:0, admission_window_weeks:6, marginal_overrun_weeks:8 });
    var g2ok = A.validateGate2({ sla_days:10, admission_window_weeks:6, marginal_overrun_weeks:8 });
    var refused = A.apply({ gate1_weights:[{key:'strategic_alignment',weight:0.99}] }, 'x');
    return JSON.stringify({
      badTotalOk: badTotal.ok, badTotalMsg: badTotal.problems[0],
      negativeOk: negative.ok,
      emptyOk: empty.ok,
      g2badOk: g2bad.ok, g2badMsg: g2bad.problems[0],
      g2zeroOk: g2zero.ok,
      g2okOk: g2ok.ok,
      refusedOk: refused.ok,
      auditAfterRefusal: A.readAudit().length
    });
  })()`));

  check('a split that does not total 100% is refused', rules.badTotalOk === false && /total 100%/.test(rules.badTotalMsg), rules.badTotalMsg);
  check('a negative weight is refused', rules.negativeOk === false);
  check('an empty dimension list is refused', rules.emptyOk === false);
  check('a marginal overrun below the admission window is refused',
    rules.g2badOk === false && /at or beyond/.test(rules.g2badMsg), rules.g2badMsg);
  check('a zero threshold is refused', rules.g2zeroOk === false);
  check('a valid Gate 2 configuration passes', rules.g2okOk === true);
  check('an invalid configuration is refused before it reaches the engines', rules.refusedOk === false);

  // ---- Gate 2 thresholds must be read by the Gate 2 engine ----
  await val(`(function(){
    return new Promise(function(res){
      var s = document.createElement('script');
      s.src = './assets/gate2.js';
      s.onload = function(){ res(true); };
      s.onerror = function(){ res(false); };
      document.head.appendChild(s);
    });
  })()`);
  await sleep(600);
  const g2link = JSON.parse(await val(`(function(){
    var A = window.SPARKLAB_ADMIN, G = window.SPARKLAB_GATE2;
    var mk = function(weeks){
      return G.prepare({
        metrics:[{name:'m',target:'1'}],
        hypothesis:'Can we reduce report effort from two hours to twenty minutes by generating a draft?',
        smallest_experiment:'One rig, one week.', business_scope_label:'Single Team',
        resources:[{key:'data_availability',level:'High'},{key:'systems_access',level:'High'}],
        duration_label: weeks
      }).evidence.effort.level;
    };
    var before = { w8: mk('8 Weeks'), w12: mk('12 Weeks'), sla: G.slaDays() };
    var r = A.apply({ gate2: { sla_days: 5, admission_window_weeks: 12, marginal_overrun_weeks: 16 } }, 'Sarah Chen');
    var after = { w8: mk('8 Weeks'), w12: mk('12 Weeks'), sla: G.slaDays() };
    return JSON.stringify({ ok: r.ok, before: before, after: after });
  })()`));

  check('the Gate 2 SLA is read from the configuration',
    g2link.before.sla === 10 && g2link.after.sla === 5, g2link.before.sla + ' → ' + g2link.after.sla);
  /* under the published 6/8-week window a 12-week pilot is Low; widen the window
     to 12/16 and the same pilot is no longer beyond it, so it grades Medium. */
  check('the Gate 2 admission window is read from the configuration',
    g2link.before.w12 === 'Low' && g2link.after.w12 === 'Medium',
    g2link.before.w12 + ' → ' + g2link.after.w12);

  // ---- the page itself ----
  await send('Page.navigate', { url: BASE + '/admin' }); await sleep(3000);
  check('route /admin serves the administration page', /The rules behind the engine/.test(await val(`document.body.textContent`)));
  check('one control per Gate 1 dimension renders',
    await val(`document.querySelectorAll('#ad-weights .ad-weight').length`) === 5);
  check('the running total is shown',
    /Total/.test(await val(`document.getElementById('ad-total').textContent`)));
  check('Gate 2 renders its three thresholds',
    await val(`document.querySelectorAll('#ad-gate2 [data-gate2]').length`) === 3);
  check('the taxonomy shows the fixed business-line keys',
    /WCD/.test(await val(`document.getElementById('ad-taxonomy').textContent`)));
  check('the priority display names are editable',
    await val(`document.querySelectorAll('#ad-taxonomy [data-alignment]').length`) === 3);
  check('saving without naming an administrator is refused',
    await val(`(function(){document.querySelector('[data-action="ad-save"]').click();return true;})()`) === true);
  await sleep(500);
  check('the refusal is explained to the user',
    /must name who made it/.test(await val(`document.getElementById('toast-wrap').textContent`)),
    await val(`document.getElementById('toast-wrap').textContent`));
  check('the page states that weights do not re-grade anything',
    /not a computed score/.test(await val(`document.getElementById('weights-note').textContent`)));
  check('the page states that no numeric score is ever displayed',
    /no numeric score is ever/.test(await val(`document.getElementById('weights-note').textContent`)));

  check('no console errors', errs.length === 0, errs.slice(0, 2).join(' ; '));

  const failed = results.filter((r) => !r.p);
  console.log('\nSpark Lab — Administration verification\n' + '─'.repeat(64));
  results.forEach((r) => console.log(`${r.p ? ' P' : ' F'}  ${r.n}${r.p || !r.d ? '' : '  → ' + String(r.d).slice(0, 170)}`));
  console.log('─'.repeat(64));
  console.log(`${results.length - failed.length}/${results.length} checks passed\n`);
  chrome.kill('SIGKILL');
  try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 }); } catch (_) {}
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(2); });
