/**
 * tools/sandbox-verify.js — Sandbox Admission workflow suite.
 * Covers the entry point, the eight sections, live readiness, the three
 * recommendation rules, the admission pack, and that Foundry/Gate 1 are intact.
 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

/* This suite submits a real Foundry idea in order to reach the Review Pack and
   test the "Move to Sandbox" entry point. Run against a shared server it creates
   a live record - it was doing exactly that. It now starts its own server with its
   own data directory. A URL can still be passed as argv[2]. */
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sparklab-sandbox-'));
const SRV_PORT = 9200 + Math.floor(Math.random() * 400);
const SRV = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
  env: Object.assign({}, process.env, {
    PORT: String(SRV_PORT), HOST: '127.0.0.1', SPARKLAB_DATA_DIR: DATA_DIR
  }),
  stdio: ['ignore', 'ignore', 'pipe']
});
SRV.stderr.on('data', () => {});

const BASE = process.argv[2] || ('http://127.0.0.1:' + SRV_PORT);
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9200 + Math.floor(Math.random() * 400);
const profile = path.join(__dirname, '.browser', 'sbx-' + port);
fs.mkdirSync(profile, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-crash-reporter',
  '--disable-breakpad', '--no-first-run', '--no-proxy-server', '--proxy-bypass-list=*',
  '--user-data-dir=' + profile, '--remote-debugging-port=' + port, '--window-size=1440,900', 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe'] });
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
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  let up = false;
  for (let i = 0; i < 40 && !up; i++) {
    try { const r = await fetch(BASE + '/health'); if (r.ok) up = true; }
    catch (_) { await sleep(250); }
  }
  check('the suite starts its own server', up === true);

  await send('Page.navigate', { url: BASE + '/' });
  await sleep(3200);

  const PLAUSIBLE = 'Every morning, every shift, engineers spend nearly two hours compiling reports from the historian and the daily drilling report across all rigs. We waste that time by hand. Half The Cost is our priority and this directly reduces cost.';

  // reach the Foundry Review Pack
  await val(`document.querySelector('[data-action="submit-idea"]').click()`); await sleep(500);
  await val(`(function(){document.getElementById('idea-text').value=${JSON.stringify(PLAUSIBLE)};document.getElementById('idea-form').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));return true;})()`);
  await sleep(3600);
  await val(`document.querySelector('[data-action="view-spark-card"]').click()`); await sleep(600);

  // ---- entry point ----
  check('entry point: Move to Sandbox exists on the Review Pack',
    await val(`!!document.querySelector('#foundry-sparkcard-view [data-action="move-to-sandbox"]')`) === true);
  await val(`document.querySelector('[data-action="move-to-sandbox"]').click()`); await sleep(800);
  check('entry point: opens Sandbox Admission',
    await val(`document.getElementById('sandbox-admission').hidden === false`) === true);
  check('entry point: title and subtitle as specified',
    /Sandbox Admission/.test(await val(`document.getElementById('sandbox-admission').textContent`)) &&
    /Define the pilot before resources are committed/.test(await val(`document.getElementById('sandbox-admission').textContent`)));

  // ---- sections 1-5 ----
  const summary = await val(`JSON.stringify(Array.from(document.querySelectorAll('#sbx-summary .sbx-summary-key')).map(function(k){return k.textContent.trim();}))`);
  check('section 1: Sandbox Summary has all eight read-only fields',
    JSON.parse(summary).join('|') === 'Idea Title|Business Line|Foundry Recommendation|Strategic Alignment|Suggested Stage|Owner Status|Created Date|Innovation Code',
    summary);
  const summaryText = await val(`document.getElementById('sbx-summary').textContent`);
  check('section 1: summary carries the real Foundry values',
    /SLB-WEC-CHG-/.test(summaryText) && /(Sandbox Ready|Foundry Review Required|Need Clarification|Keep In Backlog)/.test(summaryText),
    summaryText.replace(/\s+/g,' ').slice(0,200));
  check('section 2: both pilot questions present',
    await val(`!!document.getElementById('sbx-hypothesis') && !!document.getElementById('sbx-smallest')`) === true);
  check('section 3: at least one metric row rendered by default',
    await val(`document.querySelectorAll('#sbx-metrics .sbx-metric').length`) >= 1);
  check('section 4: business scope and duration are the specified option sets',
    JSON.parse(await val(`JSON.stringify(Array.from(document.querySelectorAll('#sbx-scope option')).map(function(o){return o.textContent.trim();}))`)).join('|') === 'Single User|Single Team|Single Location|Multi Location|CHG Wide' &&
    JSON.parse(await val(`JSON.stringify(Array.from(document.querySelectorAll('#sbx-duration option')).map(function(o){return o.textContent.trim();}))`)).join('|') === '2 Weeks|4 Weeks|8 Weeks|12 Weeks|Longer Than 12 Weeks');
  check('section 5: four resource dimensions, each graded Low/Medium/High',
    JSON.parse(await val(`JSON.stringify(Array.from(document.querySelectorAll('#sbx-resources .sbx-resource-key')).map(function(k){return k.textContent.trim();}))`)).join('|') === 'People|Budget|Systems Access|Data Availability' &&
    await val(`document.querySelectorAll('#sbx-resources .sbx-radio-group').length`) === 4 &&
    await val(`document.querySelectorAll('#sbx-resources input[value="High"]').length`) === 4);
  check('section 6: five readiness dimensions, graded only',
    JSON.parse(await val(`JSON.stringify(Array.from(document.querySelectorAll('#sbx-readiness .gate1-row-key')).map(function(k){return k.textContent.trim();}))`)).join('|') === 'Problem Clarity|Pilot Scope Definition|Metric Quality|Resource Availability|Validation Potential',
    await val(`JSON.stringify(Array.from(document.querySelectorAll('#sbx-readiness .gate1-row-key')).map(function(k){return k.textContent.trim();}))`));
  check('section 7: a recommendation is shown',
    await val(`!!document.querySelector('#sbx-recommendation .readiness-value')`) === true);

  // ---- validation gates on submit ----
  await val(`document.querySelector('[data-action="sbx-submit"]').click()`); await sleep(400);
  check('submit is blocked while the hypothesis is under 50 characters',
    await val(`document.getElementById('sandbox-admission').hidden === false`));

  // fill a complete pilot
  const HYP = 'Can we reduce morning report preparation from two hours to under twenty minutes by generating a first draft automatically from the historian?';
  await val(`(function(){document.getElementById('sbx-hypothesis').value=${JSON.stringify(HYP)};document.getElementById('sbx-hypothesis').dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
  await sleep(300);
  check('hypothesis counter turns met at 50+ characters',
    await val(`document.getElementById('sbx-hypothesis-count').classList.contains('is-met')`) === true);
  await val(`(function(){var t=document.getElementById('sbx-smallest');t.value='One rig, one engineer, one week, one report type.';t.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
  await val(`(function(){document.querySelector('#sbx-metrics .sbx-baseline').value='2 h/day';document.querySelector('#sbx-metrics .sbx-target').value='0.3 h/day';document.querySelector('#sbx-metrics .sbx-unit').value='hours';document.querySelector('#sbx-metrics .sbx-target').dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
  await sleep(400);

  const live = await val(`(function(){var rows=Array.from(document.querySelectorAll('#sbx-readiness .gate1-row')).map(function(r){return r.querySelector('.gate1-row-key').textContent.trim()+'='+r.querySelector('.level-chip').textContent.trim();});var rec=document.querySelector('#sbx-recommendation .readiness-value');return JSON.stringify({rows:rows,rec:rec?rec.textContent.trim():null});})()`);
  const liveObj = JSON.parse(live);
  check('readiness updates live as the pilot is defined',
    liveObj.rows.every(function (r) { return /=(High|Medium|Low)$/.test(r); }) && liveObj.rows.length === 5, live);
  check('a complete, bounded pilot with a metric yields Ready For Sandbox',
    liveObj.rec === 'Ready For Sandbox', 'got: ' + liveObj.rec);

  await val(`document.querySelector('[data-action="sbx-submit"]').click()`); await sleep(900);
  check('submit opens the Sandbox Admission Pack',
    await val(`document.getElementById('sandbox-pack').hidden === false`) === true);
  const packTitles = JSON.parse(await val(`JSON.stringify(Array.from(document.querySelectorAll('#sbx-pack-body .sixpager-h')).map(function(h){return h.textContent.replace(/^[0-9]+/,'').trim();}))`));
  check('pack contains the seven specified sections',
    packTitles.join('|') === 'Executive Summary|What we expect to change|Pilot Scope|Success Metrics|Resources Required|Sandbox Readiness|Recommendation',
    packTitles.join(' | '));
  check('pack states the recommendation and the sandbox framing',
    /Ready For Sandbox/.test(await val(`document.getElementById('sbx-pack-body').textContent`)) &&
    /not an approval, a funding decision or a governance outcome/.test(await val(`document.getElementById('sbx-pack-body').textContent`)));

  // ---- forbidden language across the whole workflow ----
  const wfText = await val(`document.getElementById('sandbox-admission').textContent + ' ' + document.getElementById('sandbox-pack').textContent`);
  /* the required disclaimers say "not an approval" / "does not approve", so only
     assertive uses are forbidden */
  const assertiveHits = (wfText.match(/[^.]*\b(approv\w*|reject\w*)\b[^.]*/gi) || [])
    .filter(function (clause) { return !/\b(not|no|never|without|does not|doesn't|isn't is)\b/i.test(clause); });
  check('no assertive approval/rejection language in the workflow',
    assertiveHits.length === 0, assertiveHits.slice(0, 2).join(' ; ') || 'none');
  check('buttons carry none of the forbidden words',
    await val(`Array.from(document.querySelectorAll('#sandbox-admission button, #sandbox-pack button')).every(function(b){return !/approv|reject/i.test(b.textContent);})`) === true);
  check('no numeric score or percentage in the readiness output',
    !/\d+\s*%|score|weight/i.test(await val(`document.getElementById('sbx-readiness').textContent + ' ' + document.getElementById('sbx-recommendation').textContent`)));

  // ---- the three recommendation rules, tested directly ----
  const rules = JSON.parse(await val(`(function(){
    var S = window.SPARKLAB_SANDBOX;
    var rec = function(o){ return S._recommend(o.g, o.ctx).label; };
    var H='High', M='Medium', L='Low';
    var all = function(l){ return { problem_clarity:{level:l}, pilot_scope:{level:l}, metric_quality:{level:l}, resource_availability:{level:l}, validation_potential:{level:l} }; };
    var good = { problem_clarity:{level:H}, pilot_scope:{level:H}, metric_quality:{level:H}, resource_availability:{level:M}, validation_potential:{level:H} };
    var withMetric = { metrics:[{name:'Hours Saved',baseline:'2h',target:'0.3h',unit:'hours'}], business_scope:'single-team' };
    var noMetric = { metrics:[], business_scope:'single-team' };
    var broad = { metrics:[{name:'Hours Saved',baseline:'2h',target:'0.3h'}], business_scope:'chg-wide' };
    return JSON.stringify({
      ready: rec({ g: good, ctx: withMetric }),
      oneLow: rec({ g: Object.assign({}, good, { resource_availability:{level:L} }), ctx: withMetric }),
      noMetric: rec({ g: good, ctx: noMetric }),
      broad: rec({ g: good, ctx: broad }),
      unclear: rec({ g: Object.assign({}, good, { problem_clarity:{level:L} }), ctx: withMetric }),
      unverifiable: rec({ g: Object.assign({}, good, { validation_potential:{level:L} }), ctx: withMetric })
    });
  })()`));
  check('rule: no Low + bounded scope + a metric gives Ready For Sandbox',
    rules.ready === 'Ready For Sandbox', rules.ready);
  check('rule: one Low gives Needs Pilot Revision', rules.oneLow === 'Needs Pilot Revision', rules.oneLow);
  check('rule: a missing success metric gives Needs Pilot Revision', rules.noMetric === 'Needs Pilot Revision', rules.noMetric);
  check('rule: a CHG-wide scope gives Needs Pilot Revision', rules.broad === 'Needs Pilot Revision', rules.broad);
  check('rule: an unclear problem gives Return To Foundry', rules.unclear === 'Return To Foundry', rules.unclear);
  check('rule: impossible validation gives Return To Foundry', rules.unverifiable === 'Return To Foundry', rules.unverifiable);

  // ---- Foundry and Gate 1 untouched ----
  /* the back button lives inside the pack; clicking it must return to the form */
  const backClick = await val(`(function(){
    var b = document.querySelector('#sandbox-pack [data-action="sbx-back"]');
    if (!b) return 'no-button';
    b.click();
    return 'clicked';
  })()`);
  await sleep(500);
  const backState = await val(`JSON.stringify({admission: document.getElementById('sandbox-admission').hidden, pack: document.getElementById('sandbox-pack').hidden})`);
  check('back returns from the pack to the admission form',
    backClick === 'clicked' && JSON.parse(backState).admission === false && JSON.parse(backState).pack === true,
    backClick + ' → ' + backState);

  check('Foundry/Gate 1 untouched: five Gate 1 dimensions still present',
    await val(`document.querySelectorAll('#gate1-rows .gate1-row').length`) === 5);
  check('Foundry/Gate 1 untouched: readiness label unchanged',
    /Foundry Review Required|Sandbox Ready|Need Clarification|Keep In Backlog/.test(await val(`document.getElementById('gate1-readiness').textContent`)));
  check('Foundry/Gate 1 untouched: Gate 1 weights still never rendered',
    !/30%|25%|20%|15%|10%/.test(await val(`document.getElementById('gate1-panel').textContent`)));

  /* The page used to read only the seeded catalogue, so a record that had been moved to
     sandbox changed nothing here. This checks that the section reads the record store:
     it should be visible and name at least one idea that is waiting to be admitted,
     since the suite starts from a data set that has prioritised records. */
  /* The suite used to rely on the deployment's own data having a prioritised record in it.
     Now that each run gets its own directory, it has to make one - which is better anyway:
     the assertion then depends on what it built, not on what happened to be on disk. */
  const mk = await fetch(BASE + '/api/v1/records', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Sandbox reads this', problem_statement: 'p', priority_id: 'half-the-cost' })
  }).then((r) => r.json()).catch(() => null);
  const mkCode = mk && mk.record && mk.record.code;
  if (mkCode) {
    await fetch(BASE + '/api/v1/records/' + mkCode, {
      method: 'PATCH', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ stage: 'prioritised', gate: 'G1', reason: 'scored for the test' })
    }).catch(() => null);
  }
  await send('Page.navigate', { url: BASE + '/sandbox' }); await sleep(2800);
  const admitted = await val(`(function(){
    var sec=document.getElementById('admitted');
    var grid=document.getElementById('admitted-grid');
    var note=document.getElementById('admitted-note');
    if(!sec||!grid) return JSON.stringify({ok:false,why:'no section'});
    return JSON.stringify({ok: !sec.hidden && grid.children.length > 0,
                           cards: grid.children.length,
                           note: (note?note.textContent:'').slice(0,80)});})()`);
  let adm = {};
  try { adm = JSON.parse(String(admitted)); } catch (e) { adm = { ok: false, why: String(admitted) }; }
  check('the sandbox reads ideas from the record store, not only the catalogue',
    adm.ok === true, JSON.stringify(adm));

  check('no console errors', errs.length === 0, errs.slice(0, 2).join(' ; '));

  const failed = results.filter((r) => !r.p);
  console.log('\nSpark Lab — Sandbox Admission verification\n' + '─'.repeat(64));
  results.forEach((r) => console.log(`${r.p ? ' P' : ' F'}  ${r.n}${r.p || !r.d ? '' : '  → ' + String(r.d).slice(0, 180)}`));
  console.log('─'.repeat(64));
  console.log(`${results.length - failed.length}/${results.length} checks passed\n`);
  chrome.kill('SIGKILL');
  SRV.kill('SIGKILL');
  try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 }); } catch (_) {}
  try { fs.rmSync(DATA_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 }); } catch (_) {}
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(2); });
