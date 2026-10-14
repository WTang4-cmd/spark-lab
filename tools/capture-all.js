/**
 * tools/capture-all.js — full-page screenshots of every surface.
 *
 * Uses one flat Chrome session with fixed settles and a single warm-up
 * navigation, which is the reliable pattern on this host (a Runtime.evaluate
 * issued while the renderer swaps documents can go unanswered).
 *
 *   node tools/capture-all.js [baseUrl]
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const BASE = process.argv[2] || 'http://127.0.0.1:3002';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT = path.join(__dirname, '..', 'design', 'shots');
const port = 9500 + Math.floor(Math.random() * 400);
const profile = path.join(__dirname, '.browser', 'capture-' + port);
fs.mkdirSync(profile, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SHOTS = [
  { file: 'home-desktop.png',           url: '/',                             width: 1440 },
  { file: 'home-mobile.png',            url: '/',                             width: 430 },
  { file: 'catalog-desktop.png',    url: '/catalog',                  width: 1440 },
  { file: 'catalog-mobile.png',     url: '/catalog',                  width: 430 },
  { file: 'product-detail-desktop.png', url: '/catalog/morning-meeting-ai', width: 1440 },
  { file: 'product-detail-mobile.png',  url: '/catalog/morning-meeting-ai', width: 430 }
];

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-crash-reporter',
  '--disable-breakpad', '--disable-dev-shm-usage', '--no-first-run',
  '--no-default-browser-check', '--disable-extensions', '--no-proxy-server',
  '--proxy-bypass-list=*', '--hide-scrollbars', '--window-size=1440,1000',
  '--user-data-dir=' + profile, '--remote-debugging-port=' + port, 'about:blank'
], { stdio: ['ignore', 'ignore', 'pipe'] });
chrome.stderr.on('data', () => {});

(async () => {
  let wsUrl;
  for (let i = 0; i < 70 && !wsUrl; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const p = list.find((t) => t.type === 'page' && t.url === 'about:blank' && t.webSocketDebuggerUrl);
      if (p) wsUrl = p.webSocketDebuggerUrl;
    } catch (_) {}
    if (!wsUrl) await sleep(300);
  }
  if (!wsUrl) throw new Error('no DevTools page target');
  const ws = new WebSocket(wsUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
  });
  const send = (method, params = {}) => Promise.race([
    new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); }),
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout: ' + method)), 20000))
  ]);

  await send('Page.enable');
  await send('Runtime.enable');

  /* Warm the renderer with one throwaway navigation so the first real page is
     never the one that stalls. */
  await send('Page.navigate', { url: BASE + '/' });
  await sleep(2500);

  for (const shot of SHOTS) {
    await send('Emulation.setDeviceMetricsOverride', {
      width: shot.width, height: 1000, deviceScaleFactor: 1, mobile: shot.width < 700
    });
    await send('Page.navigate', { url: BASE + shot.url });
    await sleep(3200);

    /* Scroll the whole document so every IntersectionObserver-driven reveal fires,
       then return to the top. Without this the below-fold sections stay at
       opacity 0 and capture as blank space. */
    await send('Runtime.evaluate', {
      expression: `(function(){
        var h = document.body.scrollHeight;
        for (var y = 0; y < h; y += Math.round(window.innerHeight * 0.8)) { window.scrollTo(0, y); }
        window.scrollTo(0, h);
        return true;
      })()`
    }).catch(() => {});
    await sleep(1500);
    await send('Runtime.evaluate', { expression: 'window.scrollTo(0, 0); true;' }).catch(() => {});
    await sleep(900);

    const metrics = await send('Page.getLayoutMetrics');
    const size = metrics.cssContentSize || metrics.contentSize;
    const height = Math.min(Math.ceil(size.height), 24000);
    const png = await send('Page.captureScreenshot', {
      format: 'png', captureBeyondViewport: true,
      clip: { x: 0, y: 0, width: shot.width, height, scale: 1 }
    });
    fs.writeFileSync(path.join(OUT, shot.file), Buffer.from(png.data, 'base64'));
    console.log(`saved ${shot.file} (${shot.width}x${height})`);
  }

  ws.close();
  chrome.kill('SIGKILL');
  fs.rmSync(profile, { recursive: true, force: true });
  process.exit(0);
})().catch((err) => {
  console.error('capture failed:', err.message);
  try { chrome.kill('SIGKILL'); } catch (_) {}
  process.exit(1);
});
