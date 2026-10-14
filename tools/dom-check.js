/**
 * tools/dom-check.js — live DOM evidence for every surface in one browser session.
 *
 * Deliberately a single, flat Chrome session with fixed settles: it is the most
 * reliable pattern on this host (see tools/browser.js for the hermetic launcher
 * used by the larger suites). Prints a JSON report of the rendered contract.
 *
 *   node tools/dom-check.js [baseUrl]
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const BASE = process.argv[2] || 'http://127.0.0.1:3002';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9500 + Math.floor(Math.random() * 400);
const profile = path.join(__dirname, '.browser', 'dom-check-' + port);
fs.mkdirSync(profile, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-crash-reporter',
  '--disable-breakpad', '--no-first-run', '--no-proxy-server', '--proxy-bypass-list=*',
  '--user-data-dir=' + profile, '--remote-debugging-port=' + port,
  '--window-size=1440,1000', 'about:blank'
], { stdio: ['ignore', 'ignore', 'pipe'] });
chrome.stderr.on('data', () => {});

(async () => {
  let wsUrl;
  for (let i = 0; i < 60 && !wsUrl; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const p = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (p) wsUrl = p.webSocketDebuggerUrl;
    } catch (_) {}
    if (!wsUrl) await sleep(300);
  }
  const ws = new WebSocket(wsUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  });
  const send = (method, params = {}) => Promise.race([
    new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); }),
    new Promise((r) => setTimeout(() => r({ TIMEOUT: method }), 9000))
  ]);
  const val = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    return r.result ? r.result.result.value : 'TIMEOUT:' + expr.slice(0, 40);
  };
  const visit = async (url, wait = 3200) => {
    await send('Page.navigate', { url: BASE + url });
    await sleep(wait);
  };

  await send('Page.enable');
  await send('Runtime.enable');

  const report = {};

  await visit('/');
  report.home = {
    readyState: await val('document.readyState'),
    previewCards: await val('document.querySelectorAll("#market-grid .solution-card").length'),
    identityKeys: await val('Array.from(document.querySelectorAll("#market-grid .solution-card")[0].querySelectorAll(".identity-key")).map(function(k){return k.textContent.trim();}).join("|")'),
    stagePills: await val('document.querySelectorAll("#market-grid .product-stage-pill").length'),
    sponsorChips: await val('document.querySelectorAll("#market-grid .sponsor").length'),
    failureReportGenerator: await val('(function(){var c=document.querySelector("[data-listing=failure-report-generator]");return c?c.getAttribute("data-stage")+" | "+c.getAttribute("data-maturity")+" | "+c.getAttribute("data-lines")+" | "+c.getAttribute("data-alignment"):"missing";})()'),
    iconsResolved: await val('Array.from(document.querySelectorAll("use")).every(function(u){return !!document.querySelector(u.getAttribute("href"));})')
  };

  await visit('/catalog', 3600);
  report.catalog = {
    readyState: await val('document.readyState'),
    productCards: await val('document.querySelectorAll("#product-grid .product-card").length'),
    kpiTiles: await val('document.querySelectorAll("#kpi-strip .kpi-card").length'),
    businessLineFilters: await val('Array.from(document.querySelectorAll("#filter-lines input")).map(function(i){return i.value;}).join(",")'),
    stageFilters: await val('Array.from(document.querySelectorAll("#filter-stages input")).map(function(i){return i.value;}).join(",")'),
    alignmentFilters: await val('Array.from(document.querySelectorAll("#filter-alignments input")).map(function(i){return i.value;}).join(",")'),
    statusFilterRemoved: await val('document.querySelectorAll("#filter-statuses").length === 0'),
    cardIdentityKeys: await val('(function(){var c=document.querySelector("[data-slug=failure-report-generator]");return c?Array.from(c.querySelectorAll(".identity-key")).map(function(k){return k.textContent.trim();}).join("|"):"missing";})()'),
    cardSponsors: await val('(function(){var c=document.querySelector("[data-slug=failure-report-generator]");return c?Array.from(c.querySelectorAll(".sponsor")).map(function(s){return s.textContent.replace(/\\s+/g," ").trim();}).join(" + "):"missing";})()')
  };

  await visit('/catalog/morning-meeting-ai', 3600);
  report.productDetail = {
    readyState: await val('document.readyState'),
    name: await val('(document.querySelector(".detail-name")||{}).textContent'),
    heroTags: await val('Array.from(document.querySelectorAll(".detail-tags .pill, .detail-tags .phase-chip")).map(function(x){return x.textContent.trim();}).join(" | ")'),
    readinessNote: await val('!!document.querySelector(".detail-readiness")'),
    sponsorCards: await val('document.querySelectorAll("#sponsors .sponsor-card").length'),
    adoptionMetrics: await val('document.querySelectorAll(".adoption-band .adoption-card").length'),
    screenshotViews: await val('document.querySelectorAll("#shot-tabs .shot-tab").length'),
    relatedProducts: await val('document.querySelectorAll(".related-card").length'),
    brokenImages: await val('Array.from(document.images).filter(function(i){return !(i.complete && i.naturalWidth>0);}).length')
  };

  await visit('/pipeline', 3600);
  report.pipeline = {
    readyState: await val('document.readyState'),
    layerTiles: await val(`document.querySelectorAll("#stage-strip .stage-tile").length`),
    layerOrder: await val(`Array.from(document.querySelectorAll("#stage-strip .stage-tile")).map(t => t.getAttribute("data-layer")).join(",")`),
    totalTracked: await val(`document.getElementById("pl-note-total").textContent`),
    notYetInCatalog: await val(`document.getElementById("pl-note-notyet").textContent`),
    sandboxProjects: await val(`document.querySelectorAll(".pl-layer[data-layer=sandbox] .pl-item").length`),
    deploymentProjects: await val(`document.querySelectorAll(".pl-layer[data-layer=deployment] .pl-item").length`),
    foundryEmpty: await val(`!!document.querySelector(".pl-layer[data-layer=foundry] .pl-empty")`),
    sandboxAllUnlisted: await val(`Array.from(document.querySelectorAll(".pl-layer[data-layer=sandbox] .pl-item")).every(i => i.getAttribute("data-listed") === "false")`),
    sandboxOffersPilot: await val(`(function(){var t=document.querySelector(".pl-layer[data-layer=sandbox] .pl-item").textContent; return /Join the pilot/.test(t) && !/Request access/.test(t);})()`),
    sponsorsPerProject: await val(`Array.from(document.querySelectorAll(".pl-item")).every(i => i.querySelectorAll(".sponsor").length === 2)`)
  };

  await visit('/product.html?p=failure-report-generator', 3400);
  report.nonCatalogSolution = {
    readyState: await val('document.readyState'),
    notAdoptable: await val(`/Still proving/.test(document.getElementById("product-root").textContent)`),
    offersPilot: await val(`!!document.querySelector("[data-action=join-pilot]")`),
    noRequestAccess: await val(`!document.querySelector("[data-action=request-access]")`),
    markedUnlisted: await val(`/Not listed/.test(document.getElementById("product-root").textContent)`)
  };

  console.log(JSON.stringify(report, null, 2));
  ws.close();
  chrome.kill('SIGKILL');
  fs.rmSync(profile, { recursive: true, force: true });
  process.exit(0);
})().catch((err) => {
  console.error('dom-check failed:', err.message);
  try { chrome.kill('SIGKILL'); } catch (_) {}
  process.exit(1);
});
