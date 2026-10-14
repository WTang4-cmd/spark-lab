/**
 * art-probe.js — load every product's generated artwork in a real browser and
 * report which ones fail (naturalWidth 0) plus their measured SVG size.
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const BASE = process.argv[2] || 'http://localhost:3002';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9261;
const profile = path.join(__dirname, '.chrome-profile-probe');
fs.mkdirSync(profile, { recursive: true });

const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-crash-reporter',
  '--disable-breakpad', '--no-first-run', `--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`, 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, HOME: path.join(__dirname, '.chrome-home') } });
chrome.stderr.on('data', () => {});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  let ws;
  for (let i = 0; i < 60; i++) {
    try {
      const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const pg = l.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (pg) { ws = pg.webSocketDebuggerUrl; break; }
    } catch (_) {}
    await sleep(300);
  }
  const sock = new WebSocket(ws);
  await new Promise((r) => sock.addEventListener('open', r));
  let id = 0; const pend = new Map();
  sock.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); }
  });
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); sock.send(JSON.stringify({ id: i, method, params })); });

  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url: `${BASE}/catalog` });
  await sleep(2600);

  const expr = `(async function(){
    const MP = window.SPARKLAB_MARKETPLACE, ART = window.SPARKLAB_ART;
    function probe(uri){
      return new Promise(function(res){
        const img = new Image();
        img.onload = function(){ res({ ok:true, w: img.naturalWidth, h: img.naturalHeight }); };
        img.onerror = function(){ res({ ok:false, w:0, h:0 }); };
        img.src = uri;
        setTimeout(function(){ res({ ok: img.naturalWidth>0, w: img.naturalWidth, h: img.naturalHeight, timeout:true }); }, 2500);
      });
    }
    const out = [];
    for (const p of MP.list()) {
      const sizes = [[480,260],[720,300],[960,480],[320,240],[1440,340]];
      const row = { slug: p.slug, cat: p.category, fails: [] };
      for (const [w,h] of sizes) {
        const uri = ART.dataUri(p, w, h);
        row.uriLen = uri.length;
        const r = await probe(uri);
        if (!r.ok) row.fails.push(w+'x'+h);
      }
      const shotKind = ART.screenshotUri(p, 'overview');
      const rs = await probe(shotKind);
      row.shotOk = rs.ok;
      // look for raw characters that break data URIs
      const raw = decodeURIComponent(ART.dataUri(p, 480, 260).split(',')[1]);
      row.hasPercent = /%/.test(raw);
      row.hasHash = /#/.test(raw);
      row.hasQuote = /\"/.test(raw);
      out.push(row);
    }
    return JSON.stringify(out);
  })()`;
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) { console.error('eval error', JSON.stringify(r.exceptionDetails).slice(0, 400)); }
  const rows = JSON.parse(r.result.value);
  rows.forEach((row) => {
    console.log(`${row.fails.length || !row.shotOk ? 'FAIL' : ' ok '}  ${row.slug.padEnd(28)} cat=${row.cat.padEnd(12)} uriLen=${row.uriLen} shot=${row.shotOk} fails=[${row.fails.join(', ')}]`);
  });
  sock.close(); chrome.kill('SIGKILL'); process.exit(0);
})().catch((e) => { console.error('probe failed:', e.message); try { chrome.kill('SIGKILL'); } catch (_) {} process.exit(1); });
