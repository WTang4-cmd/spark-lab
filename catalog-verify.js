/**
 * market-verify.js — verification of the Marketplace + product detail experience.
 *
 *   node market-verify.js [baseUrl]
 *
 * Contract under test (architecture §6): every listing is a published solution
 * carrying Business Line, Development Stage, Status, Strategic Alignment, the
 * business + technical sponsor pair, business impact, last updated, Open Product
 * and its reuse/adoption evidence.
 */
const browser = require('./tools/browser');

const BASE = process.argv[2] || 'http://127.0.0.1:3002';
const results = [];
const check = (name, pass, detail) => {
  results.push({ name, pass, detail });
  if (process.env.VERBOSE) console.log(`  .. ${pass ? 'P' : 'F'} ${name}`);
};
function report(title) {
  const failed = results.filter((r) => !r.pass);
  console.log(`\n${title}\n${'─'.repeat(64)}`);
  results.forEach((r) => console.log(
    `${r.pass ? ' P' : ' F'}  ${r.name}${r.pass || r.detail === undefined ? '' : '  → ' + String(r.detail).slice(0, 200)}`));
  console.log('─'.repeat(64));
  console.log(`${results.length - failed.length}/${results.length} checks passed\n`);
  return failed.length;
}

(async () => {
  const deadline = setTimeout(() => {
    console.error('\ncatalog verify: deadline reached — aborting');
    report('Spark Lab — Solution Catalog verification (partial)');
    process.exit(3);
  }, Number(process.env.VERIFY_DEADLINE_MS || 300000));
  deadline.unref && deadline.unref();

  const { client, close } = await browser.launch({ tag: 'mkt', width: 1440, height: 1000 });
  const { inspect, navigate, sleep } = client;

  const count = () => inspect(`document.querySelectorAll('#product-grid .product-card').length`);
  const setFilter = async (selector, on) => {
    await inspect(`(function(){var i=document.querySelector('${selector}');if(i&&i.checked!==${on})i.click();return true;})()`);
    await sleep(280);
  };
  const uncheckAll = async () => {
    await inspect(`(function(){document.querySelectorAll('input[data-filter]').forEach(function(i){if(i.checked)i.click();});return true;})()`);
    await sleep(320);
  };

  /* ===================== 1. MARKETPLACE ===================== */
  await navigate(`${BASE}/catalog`, 1200);

  check('catalog: 5 KPI tiles', await inspect(`document.querySelectorAll('#kpi-strip .kpi-card').length`) === 5);
  const kpiText = await inspect(`document.getElementById('kpi-strip').textContent`);
  check('catalog: KPI labels present',
    ['Products Deployed', 'Products in Pilot', 'Hours Saved', 'Cost Reduction', 'Revenue Enabled']
      .every((k) => new RegExp(k).test(kpiText)));
  check('catalog: 5 featured products', await inspect(`document.querySelectorAll('#featured-grid .feature-card').length`) === 5);
  check('catalog: all 5 categories', await inspect(`document.querySelectorAll('#cat-grid .cat-card').length`) === 5);

  /* --- filters: four axes, engines no longer treated as business lines --- */
  check('filters: Business Line = WCD/WCF/WCM/WCE',
    await inspect(`Array.from(document.querySelectorAll('#filter-lines input')).map(function(i){return i.value;}).join(',')`) === 'WCD,WCF,WCM,WCE');
  check('filters: the old Status group is gone',
    await inspect(`document.querySelectorAll('#filter-statuses').length`) === 0);
  check('filters: Development Stage = Foundry/Sandbox/Cognitive Studio',
    await inspect(`Array.from(document.querySelectorAll('#filter-stages input')).map(function(i){return i.value;}).join(',')`) === 'foundry,sandbox,studio');
  check('filters: Strategic Alignment = the three priorities',
    await inspect(`Array.from(document.querySelectorAll('#filter-alignments input')).map(function(i){return i.value;}).join(',')`) === 'half-the-cost,double-the-value,continuous-improvement');
  check('filters: no engine name leaks into the business-line axis',
    await inspect(`!/Foundry|Sandbox|Cognitive/.test(Array.from(document.querySelectorAll('#filter-lines label')).map(function(l){return l.textContent;}).join(' '))`) === true);

  /* --- card contract ------------------------------------------------------- */
  check('cards: 12 published solutions', await count() === 12, 'got ' + await count());
  const raw = await inspect(`(function(){
    var c = document.querySelector('.product-card[data-slug="failure-report-generator"]');
    if (!c) return 'missing';
    var keys = Array.from(c.querySelectorAll('.identity-key')).map(function(k){return k.textContent.trim();});
    var sp = Array.from(c.querySelectorAll('.sponsor')).map(function(s){return s.textContent.replace(/\\s+/g,' ').trim();});
    return JSON.stringify({
      keys: keys,
      stage: c.getAttribute('data-stage'),
      maturity: c.getAttribute('data-maturity'),
      alignment: c.getAttribute('data-alignment'),
      lines: c.getAttribute('data-lines'),
      sponsors: sp,
      stagePill: (c.querySelector('.product-stage-pill')||{}).textContent || '',
      hasImpact: !!c.querySelector('.impact-line'),
      hasUpdated: /Updated /.test(c.textContent),
      hasOpen: !!c.querySelector('.btn-open'),
      hasReuse: /users/.test(c.textContent) && /locations/.test(c.textContent) &&
                /business value/.test(c.textContent) && /hours saved/.test(c.textContent)
    });
  })()`);
  const cd = raw === 'missing' ? null : JSON.parse(raw);
  check('card (Failure Report Generator): Sandbox · WCF · Pilot · Half The Cost',
    !!cd && cd.stage === 'sandbox' && /Sandbox/.test(cd.stagePill) && cd.maturity === 'pilot' &&
    cd.lines === 'WCF' && cd.alignment === 'half-the-cost' &&
    cd.keys.join('|') === 'Business Line|Development Stage|Status|Strategic Alignment',
    JSON.stringify(cd && { stage: cd.stage, pill: cd.stagePill, maturity: cd.maturity, lines: cd.lines, alignment: cd.alignment, keys: cd.keys }));
  check('card: two Product Sponsors (Business + Technical)',
    !!cd && cd.sponsors.length === 2 && /Business/.test(cd.sponsors.join(' ')) && /Technical/.test(cd.sponsors.join(' ')),
    cd && cd.sponsors.join(' || '));
  check('card: business impact + last updated + Open Product + reuse evidence',
    !!cd && cd.hasImpact && cd.hasUpdated && cd.hasOpen && cd.hasReuse);

  /* --- filtering behaviour ------------------------------------------------- */
  await inspect(`(function(){var s=document.getElementById('mp-search');s.value='drilling';s.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await sleep(300);
  check('search "drilling" narrows to 2', await count() === 2, 'got ' + await count());
  await inspect(`document.querySelector('[data-action="clear-filters"]').click()`);
  await sleep(300);
  check('clear filters restores 12', await count() === 12, 'got ' + await count());

  await setFilter('#filter-stages input[value="sandbox"]', true);
  check('Development Stage = Sandbox → 3', await count() === 3, 'got ' + await count());
  await setFilter('#filter-lines input[value="WCM"]', true);
  check('Sandbox + WCM → 1', await count() === 1, 'got ' + await count());
  await uncheckAll();

  await setFilter('#filter-alignments input[value="half-the-cost"]', true);
  check('Strategic Alignment = Half The Cost → 5', await count() === 5, 'got ' + await count());
  await uncheckAll();

  await setFilter('#filter-stages input[value="sandbox"]', true);
  await setFilter('#filter-lines input[value="WCD"]', true);
  check('no-match shows the empty state', await inspect(`!!document.querySelector('#product-grid .product-grid-empty')`),
    'cards=' + await count());
  await uncheckAll();
  check('clearing everything restores 12', await count() === 12, 'got ' + await count());

  await inspect(`document.querySelector('.cat-card[data-category="ai"]').click()`);
  await sleep(400);
  check('category tile AI Solutions → 5', await count() === 5, 'got ' + await count());
  await uncheckAll();

  await inspect(`(function(){var s=document.getElementById('mp-sort');s.value='name';s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await sleep(300);
  check('sort A–Z orders by name', /Automated Daily/.test(
    await inspect(`document.querySelector('#product-grid .product-card .product-name').textContent`)));

  check('every card artwork resolved as a data URI',
    await inspect(`Array.from(document.querySelectorAll('.product-media img')).every(function(i){return i.src.indexOf('data:image/svg+xml')===0;})`) === true);
  check('every icon <use> resolves',
    await inspect(`Array.from(document.querySelectorAll('use')).every(function(u){return !!document.querySelector(u.getAttribute('href'));})`) === true);

  /* ===================== 2. PRODUCT DETAIL ===================== */
  await navigate(`${BASE}/catalog/morning-meeting-ai`, 1200);

  const body = await inspect(`document.getElementById('product-root').textContent`);
  check('detail: clean route resolves the product', /Morning Meeting AI/.test(await inspect(`document.title`)));
  check('detail: hero shows Stage, Status, Alignment, Business Line',
    /Cognitive Studio/.test(body) && /Scaled/.test(body) && /Double The Value/.test(body) && /WCM/.test(body));
  check('detail: readiness sentence explains the engine',
    await inspect(`!!document.querySelector('.detail-readiness')`));
  check('detail: 4 reuse + adoption metrics',
    await inspect(`document.querySelectorAll('.adoption-band .adoption-card').length`) === 4);
  const adopt = await inspect(`document.querySelector('.adoption-band').textContent`);
  check('detail: users / locations / value / time saved',
    /Number of Users/.test(adopt) && /Locations Using/.test(adopt) && /Business Value/.test(adopt) && /Time Saved/.test(adopt));
  check('detail: Overview + Problem Statement', /Overview/.test(body) && /Problem Statement/.test(body));
  check('detail: Business Value', /Business Value/.test(body));
  check('detail: 3 screenshot views', await inspect(`document.querySelectorAll('#shot-tabs .shot-tab').length`) === 3);
  check('detail: Product Sponsor panel with both owners',
    await inspect(`document.querySelectorAll('#sponsors .sponsor-card').length`) === 2 &&
    /Business Owner/.test(body) && /Technical Owner/.test(body));
  check('detail: Deployment Status table',
    /Deployment Status/.test(body) && /Development stage/.test(body) && /Strategic alignment/.test(body) && /Rollback/.test(body));
  check('detail: lifecycle tracker', /How it reached the marketplace/.test(body));
  check('detail: Related Products', /Related Products/.test(body) &&
    await inspect(`document.querySelectorAll('.related-card').length`) >= 1);
  check('detail: Request access action', await inspect(`!!document.querySelector('[data-action="request-access"]')`));

  await inspect(`document.querySelectorAll('.shot-tab')[2].click()`);
  await sleep(300);
  check('detail: screenshot tabs switch panels',
    await inspect(`document.querySelector('[data-shot-panel="evidence"]').hidden`) === false &&
    await inspect(`document.querySelector('[data-shot-panel="overview"]').hidden`) === true);

  await inspect(`document.querySelector('[data-action="request-access"]').click()`);
  await sleep(400);
  check('detail: Request access raises a reuse request',
    /Reuse request/i.test(await inspect(`(document.querySelector('.toast')||{}).textContent||''`)));

  check('detail: screenshots are data URIs',
    await inspect(`Array.from(document.querySelectorAll('.shot img')).every(function(i){return i.src.indexOf('data:image/svg+xml')===0;})`) === true);
  check('detail: no broken images',
    await inspect(`Array.from(document.images).every(function(i){return i.complete && i.naturalWidth>0;})`) === true,
    'broken: ' + await inspect(`Array.from(document.images).filter(function(i){return !(i.complete&&i.naturalWidth>0);}).map(function(i){return i.alt;}).join(', ')`));

  await inspect(`document.querySelector('.related-card').click()`);
  await sleep(2200);
  check('detail: related product navigation loads another product',
    (await inspect(`(document.querySelector('.detail-name')||{}).textContent||''`)).length > 3,
    await inspect(`location.pathname + location.search`));

  await navigate(`${BASE}/product.html?p=does-not-exist`, 900);
  check('unknown product shows a graceful not-found',
    /not in the marketplace/.test(await inspect(`document.body.textContent`)));

  clearTimeout(deadline);
  close();
  const failed = report('Spark Lab — Solution Catalog verification');
  process.exit(failed ? 1 : 0);
})().catch((err) => {
  console.error('verify failed:', err.message);
  report('Spark Lab — Solution Catalog verification (partial)');
  process.exit(2);
});
