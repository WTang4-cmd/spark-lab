#!/usr/bin/env node
/**
 * tools/welcome-verify.js — the cover page.
 *
 * This page is the front door, and it is the one place where a mistake is seen by
 * everybody. Three of the checks below exist because of things that already went
 * wrong once: a banner that was in the DOM but rendered below the fold, a button
 * that was a picture, and a date that was two years stale.
 */
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');

const BASE = process.argv[2] || 'http://127.0.0.1:3002';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9700 + Math.floor(Math.random() * 200);
const profile = path.join(__dirname, '.browser', 'wl-' + port);
fs.mkdirSync(profile, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, ['--headless=new','--no-sandbox','--disable-gpu','--disable-crash-reporter',
  '--disable-breakpad','--no-first-run','--no-proxy-server','--proxy-bypass-list=*',
  '--user-data-dir=' + profile,'--remote-debugging-port=' + port,'--window-size=1440,900','about:blank'],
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
  let id = 0; const pend = new Map();
  s.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  });
  const send = (m, p = {}) => Promise.race([
    new Promise((r) => { const i = ++id; pend.set(i, r); s.send(JSON.stringify({ id: i, method: m, params: p })); }),
    new Promise((r) => setTimeout(() => r({ T: 'timeout' }), 9000))
  ]);
  const val = async (e) => {
    const r = await send('Runtime.evaluate', { expression: `(function(){try{return ${e}}catch(err){return 'ERR:'+err.message}})()`, returnByValue: true });
    return (r && r.result && r.result.result) ? r.result.result.value : null;
  };
  await send('Page.enable'); await send('Runtime.enable');

  // -------------------------------------------------------------- it loads --
  const res = await send('Page.navigate', { url: BASE + '/welcome' });
  await sleep(3000);
  check('the cover page is served', res && res.result && !res.result.error, String(res && res.error));

  /* If the page did not arrive, everything below would throw on a null element and
     the suite would end in a syntax error about JSON - which says nothing about the
     cause and looks like a bug in the test. Say what is actually wrong and stop. */
  const loaded = await val(`!!document.querySelector('.wl-btn')`);
  if (loaded !== true) {
    const why = await val(`document.body ? document.body.innerText.slice(0,120) : 'no body'`);
    check('the page rendered its content', false, 'no .wl-btn on the page: ' + String(why));

  chrome.kill('SIGKILL');
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
    console.log('\nSpark Lab — cover page verification');
    console.log('─'.repeat(64));
    results.forEach((r) => console.log(` ${r.p ? 'P' : 'F'}  ${r.n}${!r.p && r.d ? '  → ' + r.d : ''}`));
    console.log('─'.repeat(64));
    console.log(`${results.filter((r) => r.p).length}/${results.length} checks passed — stopped early`);
    process.exit(1);
  }
  check('it is titled as the sign-in page',
    /Sign in/i.test(String(await val(`document.title`))), String(await val(`document.title`)));

  // ------------------------------------------------------- the one control --
  check('there is exactly one action on the page',
    await val(`document.querySelectorAll('.wl-btn').length`) === 1);
  check('the action is a link, not a picture of one',
    await val(`document.querySelector('.wl-btn').tagName`) === 'A');
  check('it goes to the sign-in endpoint',
    await val(`document.querySelector('.wl-btn').getAttribute('href')`) === './auth/login');
  check('it says what it does',
    /Sign in with SLB SSO/.test(String(await val(`document.getElementById('wl-action-label').textContent`))));

  /* The banner was once appended with position:sticky and rendered below the fold,
     so every check that looked for it in the DOM passed. This asks where it is. */
  const box = await val(`(function(){var b=document.querySelector('.wl-btn').getBoundingClientRect();
    return JSON.stringify({top:Math.round(b.top),left:Math.round(b.left),
      w:Math.round(b.width),h:Math.round(b.height),vh:window.innerHeight,
      visible: getComputedStyle(document.querySelector('.wl-btn')).visibility});})()`);
  const btn = (typeof box === 'string' && box.charAt(0) === '{') ? JSON.parse(box) : {};
  check('the action is above the fold', btn.top > 0 && btn.top < btn.vh, JSON.stringify(btn));
  check('the action has a real hit area', btn.w > 120 && btn.h > 36, box);
  check('the action is visible, not just present', btn.visible === 'visible');

  // --------------------------------------------------------- no self-doubt --
  check('the page does not also carry the signed-out banner',
    await val(`document.getElementById('signin-banner') === null`) === true);

  // ------------------------------------------------------------- the words --
  check('the title is spelled the way the brand spells it',
    /Spark Lab/.test(String(await val(`document.querySelector('.wl-title').textContent`))));
  check('the date is not stale',
    /2026/.test(String(await val(`document.querySelector('.wl-legal').textContent`))),
    String(await val(`document.querySelector('.wl-legal').textContent`)));
  check('all three engines are named',
    await val(`[...document.querySelectorAll('.wl-engines b')].map(function(b){return b.textContent;}).join('|')`)
      === 'Foundry|Sandbox|Cognitive Studio',
    String(await val(`[...document.querySelectorAll('.wl-engines b')].map(function(b){return b.textContent;}).join('|')`)));

  /* The legitimate-interest assessment states that a privacy notice is displayed
     here. If this assertion fails, that document has become false - which is
     worse than a missing notice, because somebody may rely on it. */
  const notice = await val(`(function(){var n=document.querySelector('.wl-privacy');
    return n ? n.textContent.replace(/\\s+/g,' ').trim() : '';})()`);
  check('the privacy notice is on the page',
    /operated by SLB/.test(String(notice)), String(notice).slice(0, 80));
  check('and it says where the data goes',
    /not shared outside/i.test(String(notice)));
  check('and it tells the submitter what to attach',
    /only what is needed/i.test(String(notice)));

  // ------------------------------------------------------------- the artwork --
  const art = await val(`(function(){
    var r = document.querySelector('.wl-right');
    var bg = getComputedStyle(r).backgroundImage || '';
    var m = bg.match(/url\\("?([^")]+)"?\\)/);
    return JSON.stringify({ url: m ? m[1] : null, w: Math.round(r.getBoundingClientRect().width) });})()`);
  const artInfo = (typeof art === 'string' && art.charAt(0) === '{') ? JSON.parse(art) : {};
  check('the artwork is applied as a background', !!artInfo.url, art);
  if (artInfo.url) {
    const head = await fetch(new URL(artInfo.url, BASE + '/').toString());
    check('and the artwork file resolves', head.status === 200, 'status ' + head.status);
  } else {
    check('and the artwork file resolves', false, 'no url in background-image');
  }

  // ------------------------------------------------------------- responsive --
  check('nothing scrolls sideways at desktop width',
    await val(`document.documentElement.scrollWidth <= window.innerWidth + 2`) === true,
    String(await val(`document.documentElement.scrollWidth + ' vs ' + window.innerWidth`)));

  await send('Emulation.setDeviceMetricsOverride', { width: 420, height: 900, deviceScaleFactor: 1, mobile: true });
  await sleep(700);
  check('on a narrow screen the artwork moves above the text',
    await val(`(function(){var r=document.querySelector('.wl-right').getBoundingClientRect();
      var t=document.querySelector('.wl-title').getBoundingClientRect();
      return r.top < t.top;})()`) === true);
  check('and nothing scrolls sideways there either',
    await val(`document.documentElement.scrollWidth <= window.innerWidth + 2`) === true,
    String(await val(`document.documentElement.scrollWidth + ' vs ' + window.innerWidth`)));
  await send('Emulation.clearDeviceMetricsOverride');

  /* The DPQP answer says the notice is visible where the data is collected. That is
     the intake form, not the sign-in page, so this checks the form as well. */
  await send('Page.navigate', { url: BASE + '/' });
  await sleep(2500);
  const intake = await val(`(function(){
    var open=[].slice.call(document.querySelectorAll('button,a')).filter(function(b){
      return /Submit (an )?Idea/i.test(b.textContent||'');})[0];
    if (open) open.click();
    return !!open;})()`);
  await sleep(1200);
  const intakeNotice = await val(`(function(){
    var n=document.querySelector('#idea-modal .idea-notice');
    return n ? n.textContent.replace(/\s+/g,' ').trim() : '';})()`);
  check('the notice is also at the point where an idea is written',
    intake === true && /operated by SLB/.test(String(intakeNotice)), String(intakeNotice).slice(0, 60));

  chrome.kill('SIGKILL');
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}

  const pass = results.filter((r) => r.p).length;
  console.log('\nSpark Lab — cover page verification');
  console.log('─'.repeat(64));
  results.forEach((r) => console.log(` ${r.p ? 'P' : 'F'}  ${r.n}${!r.p && r.d ? '  → ' + r.d : ''}`));
  console.log('─'.repeat(64));
  console.log(`${pass}/${results.length} checks passed`);
  process.exit(pass === results.length ? 0 : 1);
})().catch((e) => { console.error('FAIL', e.message); try { chrome.kill('SIGKILL'); } catch (x) {} process.exit(1); });
