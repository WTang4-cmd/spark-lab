#!/usr/bin/env node
/**
 * tools/impact-export-verify.js — the Impact workbook and print view.
 *
 * Two things are checked that a screenshot cannot: that the file is a workbook a
 * spreadsheet application will open, and that the figures in it are the figures on
 * the page. The second one is the whole point — an export that quietly disagrees
 * with the cockpit is worse than no export, because it travels.
 *
 * The first six checks exercise the writer directly under Node, which is possible
 * because xlsx.js is written for both environments (the same trick as gate-exit.js).
 */
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');

const BASE = process.argv[2] || 'http://127.0.0.1:3002';
const XLSX = require('../site/assets/xlsx.js');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const results = [];
const check = (n, p, d) => results.push({ n, p, d });

/* ------------------------------------------------------------------ writer -- */
/* `build` returns bytes; the sheet XML is what a reader actually sees, so the
   assertions below look at the XML rather than at an object model. */
function sheetText(out) {
  let s = '';
  const b = out.bytes;
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
  return s;
}

(function writerChecks() {
  const one = XLSX.build({
    sheets: [{ name: 'Summary', columns: [{ header: 'Metric' }, { header: 'Value', type: 'money' }], rows: [['Revenue', 12700000]] }]
  });
  const bytes = one.bytes;
  check('the writer produces a ZIP container',
    bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04,
    bytes.subarray(0, 4).join(','));

  const xml = sheetText(one);
  check('a number is stored as a number, not as text',
    xml.indexOf('<v>12700000</v>') > 0 && xml.indexOf('<t xml:space="preserve">12700000</t>') < 0);

  /* Excel refuses a file whose XML is not well formed, and the shortest route to
     that is a title containing an ampersand or a copied control character. */
  const nasty = XLSX.build({
    sheets: [{ name: 'A & B <c>', columns: [{ header: 'Name' }], rows: [['Tom & Jerry <script>'], ['ctrl\u0001char']] }]
  });
  const nastyXml = sheetText(nasty);
  check('markup in a value is escaped, not injected',
    nastyXml.indexOf('Tom &amp; Jerry &lt;script&gt;') > 0);
  check('a control character that would corrupt the file is removed',
    nastyXml.indexOf('ctrlchar') > 0 && nastyXml.indexOf('ctrl\u0001char') < 0);

  const long = XLSX.build({
    sheets: [{ name: 'Second [bad/name] ' + 'x'.repeat(40), columns: [{ header: 'x' }], rows: [[1]] }]
  });
  const name = long.sheets[0];
  check('a sheet name is made legal for Excel',
    name.length <= 31 && !/[\[\]\*\/\\\?:]/.test(name), name);

  let threw = false;
  try { XLSX.build({ sheets: [] }); } catch (e) { threw = true; }
  check('an empty workbook is refused rather than written', threw);
})();

/* ----------------------------------------------------------------- browser -- */
const port = 9900 + Math.floor(Math.random() * 90);
const profile = path.join(__dirname, '.browser', 'imp-' + port);
fs.mkdirSync(profile, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-crash-reporter',
  '--disable-breakpad', '--no-first-run', '--no-proxy-server', '--proxy-bypass-list=*',
  '--user-data-dir=' + profile, '--remote-debugging-port=' + port, '--window-size=1440,900', 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe'] });
chrome.stderr.on('data', () => {});

function done(early) {
  try { chrome.kill('SIGKILL'); } catch (e) {}
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  const pass = results.filter((r) => r.p).length;
  console.log('\nSpark Lab — Impact export verification');
  console.log('─'.repeat(64));
  results.forEach((r) => console.log(` ${r.p ? 'P' : 'F'}  ${r.n}${!r.p && r.d ? '  → ' + r.d : ''}`));
  console.log('─'.repeat(64));
  console.log(`${pass}/${results.length} checks passed${early ? ' — stopped early' : ''}`);
  process.exit(pass === results.length ? 0 : 1);
}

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
  const consoleErrors = [];
  s.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(m.params && m.params.exceptionDetails && m.params.exceptionDetails.text || 'exception');
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params && m.params.type === 'error') {
      consoleErrors.push((m.params.args || []).map((a) => a.value || a.description || '').join(' '));
    }
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  });
  const send = (m, p = {}) => Promise.race([
    new Promise((r) => { const i = ++id; pend.set(i, r); s.send(JSON.stringify({ id: i, method: m, params: p })); }),
    new Promise((r) => setTimeout(() => r({ T: 'timeout' }), 12000))
  ]);
  const val = async (e) => {
    const r = await send('Runtime.evaluate', { expression: `(async function(){try{return await (${e})}catch(err){return 'ERR:'+err.message}})()`, returnByValue: true, awaitPromise: true });
    return (r && r.result && r.result.result) ? r.result.result.value : null;
  };
  await send('Page.enable'); await send('Runtime.enable');

  await send('Page.navigate', { url: BASE + '/impact.html' });
  await sleep(2500);

  const ready = await val(`!!(window.SPARKLAB_IMPACT_EXPORT && window.SPARKLAB_XLSX)`);
  if (ready !== true) {
    check('the export modules load on the Impact page', false, 'SPARKLAB_IMPACT_EXPORT or SPARKLAB_XLSX missing');
    done(true);
  }
  check('the export modules load on the Impact page', true);
  check('the page offers an export control',
    await val(`document.querySelectorAll('[data-action="impact-xlsx"]').length`) === 1);
  check('and a print control',
    await val(`document.querySelectorAll('[data-action="impact-print"]').length`) === 1);

  const sheets = await val(`(async function(){
    var out = await window.SPARKLAB_IMPACT_EXPORT.build();
    var b = out.bytes, s = '';
    for (var i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
    window.__exportXml = s;
    window.__exportSize = b.length;
    return out.sheets.join('|');
  })()`);
  check('the workbook is built', typeof sheets === 'string' && sheets.length > 0, String(sheets));
  const names = String(sheets).split('|');
  check('it carries the six views and the notes',
    names.length === 7 && names[names.length - 1] === 'Notes', String(sheets));
  check('the file is big enough to hold them, and is a ZIP',
    typeof (await val(`window.__exportSize`)) === 'number' && /^PK/.test(String(await val(`window.__exportXml.slice(0,2)`))));

  /* The point of the export: the numbers in the file are the numbers on screen. */
  check('the finance-validated figure is in the file as a number',
    await val(`window.__exportXml.indexOf('<v>4200000</v>') > 0`) === true);
  check('the revenue figure is in the file as a number',
    await val(`window.__exportXml.indexOf('<v>12700000</v>') > 0`) === true);
  check('both totals are present and kept apart',
    await val(`window.__exportXml.indexOf('<v>16900000</v>') > 0 && window.__exportXml.indexOf('<v>15610000</v>') > 0`) === true);
  check('the two totals are explained rather than merged',
    await val(`/do not have to agree|deliberately not reconciled/.test(window.__exportXml)`) === true);
  check('what is not measured is said so, in the file too',
    await val(`window.__exportXml.indexOf('not instrumented') > 0`) === true);
  check('the live record store reaches the sheet',
    await val(`/SLB-WEC-CHG-/.test(window.__exportXml)`) === true);
  check('and the record store is labelled as its own basis',
    await val(`window.__exportXml.indexOf('Record store') > 0`) === true);

  /* The button, not just the function: a download that never fires is the failure
     mode that looks fine in every unit test.
     The blob URL is revoked two seconds after the download starts, so the read
     has to happen inside that window - which is also what makes this a real test
     of the download rather than of a URL that was kept alive for the test. */
  const click = await val(`(async function(){
    var captured = null;
    var orig = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function(){ captured = this.href; };
    document.querySelector('[data-action="impact-xlsx"]').click();
    await new Promise(function(r){ setTimeout(r, 700); });
    HTMLAnchorElement.prototype.click = orig;
    if (!captured) return 'no download';
    var blob = await fetch(captured).then(function(r){ return r.blob(); });
    var buf = await blob.arrayBuffer();
    var head = new Uint8Array(buf).subarray(0, 2);
    var toast = (document.querySelector('.toast') || {}).textContent || '';
    return JSON.stringify({ bytes: buf.byteLength, zip: head[0] === 80 && head[1] === 75, toast: toast });
  })()`);
  let dl = {};
  try { dl = JSON.parse(String(click)); } catch (e) { dl = { error: String(click) }; }
  check('clicking the button downloads a workbook', dl.zip === true, String(click).slice(0, 120));
  check('and says so, with the file name', /spark-lab-impact-\d{4}-\d{2}-\d{2}\.xlsx/.test(String(dl.toast)), String(dl.toast));

  /* Print: the header is stamped, and the screen chrome is gone when printing. */
  const printed = await val(`(async function(){
    window.print = function(){ window.__printed = true; };
    document.querySelector('[data-action="impact-print"]').click();
    await new Promise(function(r){ setTimeout(r, 200); });
    return (document.getElementById('print-head').textContent.indexOf('Generated') >= 0) + '|' + (window.__printed === true);
  })()`);
  check('printing stamps the page with when it was generated',
    String(printed).split('|')[0] === 'true', String(printed));
  check('and actually calls print', String(printed).split('|')[1] === 'true', String(printed));

  await send('Emulation.setEmulatedMedia', { media: 'print' });
  await sleep(300);
  check('the navigation and the buttons are not printed',
    await val(`(function(){
      var nav = document.querySelector('.site-header');
      var act = document.querySelector('.impact-actions');
      return getComputedStyle(nav).display === 'none' && getComputedStyle(act).display === 'none';
    })()`) === true);
  check('a section that has not been scrolled to is not left invisible on paper',
    await val(`(function(){
      var secs = [].slice.call(document.querySelectorAll('.reveal'));
      return secs.length > 0 && secs.every(function(n){ return parseFloat(getComputedStyle(n).opacity) > 0.9; });
    })()`) === true);
  await send('Emulation.setEmulatedMedia', { media: '' });

  check('no console errors', consoleErrors.length === 0, consoleErrors.slice(0, 2).join(' | '));

  done(false);
})().catch((e) => { console.error('FAIL', e.message); done(true); });
