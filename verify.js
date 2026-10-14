/**
 * verify.js — functional smoke test of the homepage via CDP.
 * Checks: rendered counts, stage tab switching, intake modal, toasts, console errors.
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const URL_ = process.argv[2] || 'http://127.0.0.1:3002/';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9224;
const profile = path.join(__dirname, '.chrome-profile-verify');
fs.mkdirSync(profile, { recursive: true });

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-crash-reporter',
  '--disable-breakpad', '--disable-dev-shm-usage', '--no-first-run',
  '--no-default-browser-check', `--user-data-dir=${profile}`,
  `--remote-debugging-port=${PORT}`, '--window-size=1440,1000', 'about:blank'
], { stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, HOME: path.join(__dirname, '.chrome-home') } });
chrome.stderr.on('data', () => {});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
function check(name, pass, detail) { results.push({ name, pass, detail }); }

/* ---- robustness: every CDP call bounded, overall deadline enforced ---------- */
const DEADLINE_MS = Number(process.env.VERIFY_DEADLINE_MS || 300000);
const deadline = setTimeout(() => {
  console.error('\nverify: deadline reached — aborting (results so far below)');
  report();
  try { chrome.kill('SIGKILL'); } catch (_) {}
  process.exit(3);
}, DEADLINE_MS);
if (deadline.unref) deadline.unref();

function report() {
  const failed = results.filter((r) => !r.pass);
  console.log('\n' + '─'.repeat(62));
  results.forEach((r) => console.log(`${r.pass ? ' P' : ' F'}  ${r.name}${r.pass || !r.detail ? '' : '  → ' + String(r.detail).slice(0, 200)}`));
  console.log('─'.repeat(62));
  console.log(`${results.length - failed.length}/${results.length} checks passed\n`);
  return failed.length;
}


async function targetWs() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch (_) {}
    await sleep(300);
  }
  throw new Error('no devtools endpoint');
}

function cdp(ws) {
  let id = 0; const pending = new Map(); const events = [];
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id); pending.delete(msg.id);
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
    } else if (msg.method) events.push(msg);
  });
  const rawSend = (method, params = {}) => new Promise((resolve, reject) => {
    const mid = ++id; pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  /* Bounded: a stalled browser must fail a check, not hang the suite. */
  const send = (method, params = {}) => {
    const t0 = Date.now();
    return Promise.race([
      rawSend(method, params).then((r) => {
        if (process.env.VERBOSE && method !== 'Runtime.evaluate') console.log(`   cdp ${method} ok ${Date.now() - t0}ms`);
        return r;
      }),
      new Promise((resolve, reject) => setTimeout(() => reject(new Error('cdp timeout: ' + method + ' after ' + (Date.now() - t0) + 'ms')), 20000))
    ]);
  };
  return { send, events };
}

(async () => {
  const ws = new WebSocket(await targetWs());
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  const { send, events } = cdp(ws);

  const step = async (label, fn) => { if (process.env.VERBOSE) console.log('   step:', label); return fn(); };
  await step('Page.enable', () => send('Page.enable'));
  await step('Runtime.enable', () => send('Runtime.enable'));
  await step('Log.enable', () => send('Log.enable'));
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });

  const evalJs = async (expr) => {
    const r = await send('Runtime.evaluate', {
      expression: `(function(){ try { return ${expr}; } catch (e) { return '__ERR__' + e.message; } })()`,
      returnByValue: true, awaitPromise: true
    });
    if (r.exceptionDetails) return '__THROW__' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text);
    return r.result.value;
  };

  /* Readiness gate: poll document.readyState instead of guessing with a sleep.
     Evaluating against a page that is still loading is what stalled earlier runs,
     so nothing is evaluated until the document reports complete. */
  const waitReady = async (timeoutMs = 25000) => {
    const t0 = Date.now();
    await sleep(1200);
    while (Date.now() - t0 < timeoutMs) {
      try {
        const st = await send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true });
        if (st.result && st.result.value === 'complete') return true;
      } catch (_) { /* keep polling */ }
      await sleep(250);
    }
    return false;
  };

  /* Navigate once the helpers exist. */
  send('Page.navigate', { url: URL_ }).catch(() => {});
  await waitReady();
  await sleep(900);

  // 1. structural rendering
  check('marketplace preview cards = 4', await evalJs(`document.querySelectorAll('#market-grid .solution-card').length`) === 4);
  check('preview card stage badge + 4 identity facts + sponsor pair',
    await evalJs(`(function(){
      var c = document.querySelector('#market-grid .solution-card');
      if (!c) return false;
      var keys = Array.from(c.querySelectorAll('.identity-key')).map(function(k){return k.textContent.trim();}).join('|');
      return !!c.querySelector('.product-stage-pill')
        && keys === 'Business Line|Stage|Status|Strategic Alignment'
        && c.querySelectorAll('.sponsor').length === 2
        && !!c.querySelector('.sponsor-kind');
    })()`) === true,
    'card contract mismatch');
  check('preview answers readiness: Sandbox shown for the pilot product',
    await evalJs(`(function(){
      var c = document.querySelector('#market-grid .solution-card[data-listing="failure-report-generator"]');
      return !!c && c.getAttribute('data-stage') === 'sandbox' && c.getAttribute('data-maturity') === 'pilot'
        && /Hall The Cost|Half The Cost/.test(c.textContent);
    })()`) === true);
  check('impact tiles = 6', await evalJs(`document.querySelectorAll('#impact-grid .metric-tile').length`) === 6);
  check('pipeline stages = 5 + 4 connectors',
    await evalJs(`document.querySelectorAll('#stage-flow .stage').length`) === 5 &&
    await evalJs(`document.querySelectorAll('#stage-flow .stage-link').length`) === 4);
  check('layer stack = 4 glass layers', await evalJs(`document.querySelectorAll('.layer-stack .layer').length`) === 4);
  const detail0 = await evalJs(`document.querySelector('#stage-detail').textContent.slice(0,40)`);
  check('stage 1 detail rendered', /FOUNDRY|Foundry/i.test(detail0), detail0);

  // 2. stage tab interaction
  await evalJs(`document.querySelectorAll('#stage-flow .stage')[3].click()`);
  await sleep(300);
  const detail3 = await evalJs(`document.querySelector('#stage-detail').textContent`);
  check('stage tab switches detail', /Model card/i.test(detail3), detail3.slice(0, 70));
  check('active tab is 4th', await evalJs(`document.querySelectorAll('#stage-flow .stage')[3].classList.contains('is-active')`) === true);

  // 3. marketplace reuse request → toast
  await evalJs(`document.querySelector('[data-action="request-access"]').click()`);
  await sleep(400);
  check('reuse toast shown', /Reuse request/i.test(await evalJs(`(document.querySelector('.toast')||{}).textContent||''`)));

  // 4. Foundry Intake — Step 1: one field only
  await evalJs(`document.querySelector('[data-action="submit-idea"]').click()`);
  await sleep(450);
  check('foundry: modal opens', await evalJs(`document.getElementById('idea-modal').classList.contains('is-open')`) === true);
  check('foundry: exactly ONE required input (a textarea)',
    await evalJs(`document.querySelectorAll('#foundry-intake input, #foundry-intake select, #foundry-intake textarea').length`) === 1 &&
    await evalJs(`!!document.getElementById('idea-text')`) === true,
    'inputs=' + await evalJs(`document.querySelectorAll('#foundry-intake input, #foundry-intake select, #foundry-intake textarea').length`));
  check('foundry: placeholder as specified',
    await evalJs(`document.getElementById('idea-text').getAttribute('placeholder')`) === 'Describe your idea in your own words.');
  check('foundry: muted example shown', /nearly two hours compiling reports/.test(await evalJs(`document.querySelector('.idea-example').textContent`)));
  check('foundry: primary button label',
    (await evalJs(`document.getElementById('foundry-generate').textContent.trim()`)) === 'Generate Innovation Brief');

  // too-short input must not generate
  await evalJs(`(function(){var t=document.getElementById('idea-text');t.value='hi';
    document.getElementById('idea-form').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));return true;})()`);
  await sleep(300);
  check('foundry: too-short input is refused, modal stays', await evalJs(`document.getElementById('foundry-intake').hidden`) === false);

  /* ---- generation, idea A ---- */
  const IDEA_A = 'Every morning engineers spend nearly two hours compiling reports for the morning meeting. ' +
    'I believe AI could automatically consolidate overnight data and prepare a draft summary.';
  await evalJs(`(function(){document.getElementById('idea-text').value=${JSON.stringify(IDEA_A)};
    document.getElementById('idea-form').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));return true;})()`);
  await sleep(250);
  check('foundry: generation state shown', await evalJs(`document.getElementById('foundry-progress').hidden`) === false);
  await sleep(3200);
  check('foundry: generation completes into the result view',
    await evalJs(`document.getElementById('foundry-result').hidden`) === false &&
    await evalJs(`document.getElementById('foundry-progress').hidden`) === true);

  const STEP2_KEYS = ['overview','problem_statement','current_state','proposed_solution','business_value',
    'estimated_cost_reduction','estimated_revenue_enablement','expected_time_savings','strategic_alignment',
    'recommended_business_line','suggested_stage','complexity','risk'];
  const fieldReport = await evalJs(`(function(){
    var out = {};
    ${JSON.stringify(STEP2_KEYS)}.forEach(function(k){
      var el = document.querySelector('.foundry-field[data-field="'+k+'"]');
      if (!el) { out[k] = null; return; }
      var ta = el.querySelector('textarea');
      out[k] = ta ? ta.value : el.textContent.replace(/Adjust|Done/g,'').trim();
    });
    return JSON.stringify(out);
  })()`);
  const fr = JSON.parse(fieldReport);
  const missing = STEP2_KEYS.filter(function (k) { return !fr[k] || !String(fr[k]).trim(); });
  check('foundry: all 13 Step-2 fields populated with non-empty content', missing.length === 0, 'empty: ' + missing.join(', '));
  const briefA = await evalJs(`JSON.stringify(window.SPARKLAB_FOUNDRY_UI.state.brief.record)`);
  const recA = JSON.parse(briefA);
  check('foundry: generated object is a Foundry Innovation Record draft',
    recA.stage === 'foundry' && recA.type === 'idea' && recA.status === 'draft' && !!recA.code &&
    !!recA.value_thesis && !!recA.hypothesis && recA.priority_id && recA.domain,
    'stage=' + recA.stage + ' type=' + recA.type + ' code=' + recA.code);
  check('foundry: business line reuses the existing vocabulary',
    (await evalJs(`JSON.stringify(window.SPARKLAB_CATALOG.BUSINESS_LINES)`)) === '["WCD","WCF","WCM","WCE"]' &&
    ['WCD','WCF','WCM','WCE'].indexOf(recA.domain) >= 0,
    'domain=' + recA.domain);
  check('foundry: no decision authority offered',
    await evalJs(`!/Approve to Foundry|Reject/i.test(document.getElementById('idea-modal').textContent)`) === true);

  // Spark Card: no internal scroll at 1440x900
  await evalJs(`document.querySelector('[data-action="view-spark-card"]').click()`);
  await sleep(500);
  const sparkFit = await evalJs(`(function(){
    var v = document.getElementById('foundry-sparkcard-view');
    if (!v || v.hidden) return JSON.stringify({shown:false});
    var card = document.getElementById('foundry-sparkcard');
    var r = card.getBoundingClientRect();
    var overflowY = getComputedStyle(card).overflowY;
    return JSON.stringify({
      shown: true,
      height: Math.round(r.height),
      viewportH: window.innerHeight,
      cardTop: Math.round(r.top),
      cardBottom: Math.round(r.bottom),
      scrollsInternally: card.scrollHeight > card.clientHeight + 1,
      overflowY: overflowY
    });
  })()`);
  const sf = JSON.parse(sparkFit);
  check('foundry: Spark Card shown and fits the viewport without internal scroll',
    sf.shown === true && sf.scrollsInternally === false && sf.cardBottom <= sf.viewportH + 1 && sf.cardTop >= -1,
    JSON.stringify(sf));
  await evalJs(`document.querySelector('[data-action="back-to-brief"]').click()`);
  await sleep(300);

  /* ---- generation, idea B: a DIFFERENT idea must produce a DIFFERENT brief ---- */
  await evalJs(`(function(){var t=document.getElementById('idea-text');
    t.value='Torque and drag models run separately so the well plan is a compromise. I want drilling parameters optimised together so rate of penetration improves.';
    document.getElementById('idea-form').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));return true;})()`);
  await sleep(3400);
  const recB = JSON.parse(await evalJs(`JSON.stringify(window.SPARKLAB_FOUNDRY_UI.state.brief.record)`));
  const diffFields = STEP2_KEYS.filter(function (k) {
    var a = k === 'strategic_alignment' ? recA.priority_id : recA.derived[k];
    var b = k === 'strategic_alignment' ? recB.priority_id : recB.derived[k];
    return String(a) !== String(b);
  });
  check('foundry: TWO different ideas produce DIFFERENT briefs',
    diffFields.length >= 8, 'differing fields: ' + diffFields.length + '/13');
  check('foundry: second idea routes to a different business line and title',
    recB.domain !== recA.domain && recB.title !== recA.title,
    'A=' + recA.domain + '/' + recA.title + '  B=' + recB.domain + '/' + recB.title);

  /* ---- Step 5: detailed brief ---- */
  await evalJs(`document.querySelector('[data-action="detailed-brief"]').click()`);
  await sleep(900);
  check('foundry: six-pager opens with 11 sections',
    await evalJs(`document.getElementById('foundry-sixpager').hidden`) === false &&
    await evalJs(`document.querySelectorAll('#sixpager-body .sixpager-section').length`) === 11,
    'sections=' + await evalJs(`document.querySelectorAll('#sixpager-body .sixpager-section').length`));
  check('foundry: six-pager covers the required headings',
    await evalJs(`(function(){var t=document.getElementById('sixpager-body').textContent;
      return ['Executive Summary','Problem Statement','Current State','Future State','Business Value',
        'Cost Reduction','Revenue Opportunity','Resources Required','Risks','Success Metrics','Implementation Path']
        .every(function(h){return t.indexOf(h) >= 0;});})()`) === true);

  /* ---- Step 4: labels only, each ending in the toast pattern ---- */
  await evalJs(`document.querySelector('[data-action="back-to-brief"]').click()`);
  await sleep(300);
  const actionLabels = await evalJs(`Array.from(document.querySelectorAll('#foundry-result .foundry-actions button')).map(function(b){return b.textContent.trim();}).join(' | ')`);
  check('foundry: Step-4 action labels present',
    /Request Detailed Brief/.test(actionLabels) && /Route to Foundry Lead/.test(actionLabels) && /Park with reason/.test(actionLabels),
    actionLabels);
  await evalJs(`document.querySelector('[data-action="route-to-lead"]').click()`);
  await sleep(400);
  check('foundry: Route to Foundry Lead raises a toast',
    /Routed to the Foundry Lead/.test(await evalJs(`Array.from(document.querySelectorAll('.toast')).map(function(t){return t.textContent;}).join(' ')`)));
  await evalJs(`document.querySelector('[data-action="park-idea"]').click()`);
  await sleep(400);
  check('foundry: Park with reason raises a toast',
    /Parked with reason/.test(await evalJs(`Array.from(document.querySelectorAll('.toast')).map(function(t){return t.textContent;}).join(' ')`)) === true,
    await evalJs(`Array.from(document.querySelectorAll('.toast')).map(function(t){return t.textContent;}).join(' ').slice(0,120)`));

  // 5. projection endpoint negotiation
  const status = await evalJs(`fetch('/api/v1/projections/homepage').then(r=>r.status)`);
  check('projection endpoint negotiates (200/204)', status === 204 || status === 200, 'status=' + status);

  // 6. metrics use projection values
  check('metric shows projected value',
    (await evalJs(`document.querySelector('[data-metric="revenue_enabled"]').textContent.trim()`)) === '$12.7M');

  // 7. console/network hygiene
  const errors = events.filter((e) => e.method === 'Log.entryAdded' && ['error', 'warning'].includes(e.params.entry.level));
  check('no console errors or warnings', errors.length === 0,
    errors.map((e) => e.params.entry.text).join(' ; ').slice(0, 300));

  ws.close(); chrome.kill('SIGKILL');

  clearTimeout(deadline);
  console.log('\n\nSpark Lab — homepage verification\n');
  const failed = report();
  process.exit(failed ? 1 : 0);
})().catch((err) => { console.error('verify failed:', err.message); try { chrome.kill('SIGKILL'); } catch (_) {} process.exit(2); });
