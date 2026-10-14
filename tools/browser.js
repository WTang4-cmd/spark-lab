/**
 * tools/browser.js — hermetic headless Chrome for the Spark Lab check suites.
 *
 * Why this exists: launching Chrome against a profile that still holds a
 * SingletonLock makes the new process attach to an *existing* Chrome instance.
 * The DevTools socket connects, but Page.navigate then swaps the document in a
 * browser we do not own, and every later CDP call goes unanswered — which showed
 * up as "cdp timeout: Runtime.evaluate". Every run therefore gets its own
 * timestamped profile directory inside the workspace, and it is removed on exit.
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const CHROME = process.env.CHROME_BIN ||
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function uniqueProfile(tag) {
  const root = path.join(__dirname, '.browser');
  fs.mkdirSync(root, { recursive: true });
  const dir = path.join(root, `${tag}-${Date.now()}-${process.pid}`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** Small CDP client: bounded calls, event waiting, readiness polling. */
function client(ws) {
  let id = 0;
  const pending = new Map();
  const waiters = [];

  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
    } else if (m.method) {
      for (let i = waiters.length - 1; i >= 0; i--) {
        if (waiters[i].method === m.method) { waiters[i].resolve(m.params); waiters.splice(i, 1); }
      }
    }
  });

  const rawSend = (method, params) => new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });

  const send = (method, params = {}, timeoutMs = 25000) => {
    const t0 = Date.now();
    return Promise.race([
      rawSend(method, params).then((r) => {
        if (process.env.VERBOSE) console.log(`   cdp ${method} ${Date.now() - t0}ms`);
        return r;
      }),
      new Promise((_, reject) => setTimeout(
        () => reject(new Error(`cdp timeout: ${method} after ${Date.now() - t0}ms`)), timeoutMs))
    ]);
  };

  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) {
      return '__THROW__' + ((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text);
    }
    return r.result.value;
  };

  /* Evaluate a wrapped expression so a page error surfaces as a value, not a rejection. */
  const inspect = (expr) => evaluate(
    `(function(){ try { return ${expr}; } catch (e) { return '__ERR__' + e.message; } })()`);

  /* Bounded evaluate for polling: a renderer that is mid-swap may drop the first
     request entirely, so callers must be able to time out and retry quickly. */
  const probe = (expr, timeoutMs = 3000) => Promise.race([
    evaluate(expr),
    new Promise((_, reject) => setTimeout(() => reject(new Error('probe timeout')), timeoutMs))
  ]);

  /* Poll for a fully-loaded document before touching the page. Tolerates the
     renderer briefly not answering while it swaps documents. */
  const waitReady = async (timeoutMs = 30000, verbose) => {
    const t0 = Date.now();
    let last = null, polls = 0, timeouts = 0;
    while (Date.now() - t0 < timeoutMs) {
      try {
        last = await probe('document.readyState', 2500);
        polls++;
        if (last === 'complete') {
          if (verbose) console.log(`   ready after ${Date.now() - t0}ms (${polls} ok, ${timeouts} dropped)`);
          return true;
        }
      } catch (_) {
        timeouts++;
      }
      await sleep(400);
    }
    throw new Error(`page never ready (last="${last}", ok=${polls}, dropped=${timeouts})`);
  };

  const navigate = async (url, settleMs = 900) => {
    /* Fire-and-forget navigation, then a fixed settle.

       Deliberately NOT polling during this window: on this host the first
       Runtime.evaluate issued while the renderer swaps documents can go
       unanswered, and overlapping evaluate calls then stack up and starve each
       other. A fixed settle followed by a single evaluate is reliable. */
    send('Page.navigate', { url }).catch(() => {});
    await sleep(2800);
    const state = await evaluate('document.readyState').catch(() => 'unknown');
    if (process.env.VERBOSE) console.log(`   navigated to ${url} (readyState=${state})`);
    if (state !== 'complete') await sleep(1200);
    if (settleMs) await sleep(settleMs);
    return state;
  };

  return { send, evaluate, inspect, probe, waitReady, navigate };
}

/**
 * Launch Chrome and return { client, close, profile }.
 * opts: { tag, width, height, port }
 */
async function launch(opts = {}) {
  const tag = opts.tag || 'run';
  const width = opts.width || 1440;
  const height = opts.height || 1000;
  const port = opts.port || (9400 + Math.floor(Math.random() * 500));
  const profile = uniqueProfile(tag);
  const home = path.join(__dirname, '.browser', 'home');
  fs.mkdirSync(home, { recursive: true });

  const chrome = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-crash-reporter',
    '--disable-breakpad', '--disable-dev-shm-usage', '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', '--disable-background-networking',
    /* Proxy discovery on this host occasionally stalls the renderer before a page
       commits; the preview server is always loopback, so bypass it entirely. */
    '--no-proxy-server', '--proxy-bypass-list=*',
    '--hide-scrollbars', '--window-size=' + width + ',' + height,
    '--user-data-dir=' + profile, '--remote-debugging-port=' + port,
    'about:blank'
  ], { stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, HOME: home } });
  chrome.stderr.on('data', () => {});

  const close = () => {
    try { chrome.kill('SIGKILL'); } catch (_) {}
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (_) {}
  };
  process.on('exit', close);

  let wsUrl = null;
  for (let i = 0; i < 90 && !wsUrl; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      /* Only ever drive a blank page target of our own browser. */
      const page = list.find((t) => t.type === 'page' && t.url === 'about:blank' && t.webSocketDebuggerUrl);
      if (page) wsUrl = page.webSocketDebuggerUrl;
    } catch (_) { /* not listening yet */ }
    if (!wsUrl) await sleep(300);
  }
  if (!wsUrl) { close(); throw new Error('no DevTools page target appeared on port ' + port); }

  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve);
    ws.addEventListener('error', () => reject(new Error('devtools websocket failed')));
  });

  const c = client(ws);
  await c.send('Page.enable');
  await c.send('Runtime.enable');

  return {
    client: c, close, profile, ws, port,
    /* Device metrics are applied only when explicitly requested. Applying them
       during launch on this host can leave the renderer unresponsive to the
       first Runtime.evaluate after navigation. */
    async metrics(w, h, mobile) {
      const m = mobile === undefined ? w < 700 : mobile;
      /* Navigate to about:blank first so the override applies to a page we do not
         care about, then it is inherited by the real navigation. */
      await c.send('Page.navigate', { url: 'about:blank' }).catch(() => {});
      await sleep(400);
      await c.send('Emulation.setDeviceMetricsOverride', {
        width: w, height: h, deviceScaleFactor: 1, mobile: m
      });
      await sleep(300);
    }
  };
}

module.exports = { launch, sleep, CHROME };
