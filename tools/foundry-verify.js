const { spawn } = require('child_process');
const fs=require('fs'), path=require('path'), os=require('os');
const CHROME='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port=9800+Math.floor(Math.random()*180);
const prof=path.join(__dirname,'.browser','fi-'+port);
/* A profile left by a run that was killed holds a SingletonLock, and Chrome then refuses to
   start - which made this suite print nothing at all and exit 0. Clearing its own directory is
   cheap and removes a failure that had nothing to do with what it tests. */
fs.rmSync(prof,{recursive:true,force:true});
fs.mkdirSync(prof,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const c=spawn(CHROME,['--headless=new','--no-sandbox','--disable-gpu','--disable-crash-reporter','--disable-breakpad','--no-first-run','--no-proxy-server','--proxy-bypass-list=*','--user-data-dir='+prof,'--remote-debugging-port='+port,'--window-size=1440,900','about:blank'],{stdio:['ignore','ignore','pipe']});
c.stderr.on('data',()=>{});
const results=[]; const check=(n,p,d)=>results.push({n,p,d});

/* This suite exercises the real intake flow, which CREATES records. Run against a
   shared server it pollutes live data - that is how five test ideas ended up in
   the working set. It now starts its own server with its own data directory.
   A URL can still be passed as argv[2] to test a specific instance. */
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sparklab-foundry-'));
const SRV_PORT = 9100 + Math.floor(Math.random() * 90);
const SRV = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
  env: Object.assign({}, process.env, {
    PORT: String(SRV_PORT), HOST: '127.0.0.1', SPARKLAB_DATA_DIR: DATA_DIR
  }),
  stdio: ['ignore', 'ignore', 'pipe']
});
SRV.stderr.on('data', () => {});

(async()=>{
  let ws;
  for(let i=0;i<70;i++){try{const l=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();const pg=l.find(t=>t.type==='page'&&t.webSocketDebuggerUrl);if(pg){ws=pg.webSocketDebuggerUrl;break;}}catch(e){}await sleep(300);}
  const s=new WebSocket(ws); await new Promise(r=>s.addEventListener('open',r));
  let id=0; const pend=new Map(); const errs=[];
  s.addEventListener('message',ev=>{const m=JSON.parse(ev.data);
    if(m.id&&pend.has(m.id)){pend.get(m.id)(m); pend.delete(m.id);}
    else if(m.method==='Log.entryAdded'&&m.params.entry.level==='error'){errs.push(m.params.entry.text);}});
  const send=(m,p={})=>Promise.race([new Promise(r=>{const i=++id;pend.set(i,r);s.send(JSON.stringify({id:i,method:m,params:p}))}),new Promise(r=>setTimeout(()=>r({T:'timeout'}),9000))]);
  const val=async e=>{const r=await send('Runtime.evaluate',{expression:e,returnByValue:true}); return r.result?r.result.result.value:'TIMEOUT';};
  const step=async(name,promise,ms=400)=>{const v=await promise; check(name,v===true, v===true?'':String(v)); if(ms) await sleep(ms); return v;};

  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  let up = false;
  for (let i = 0; i < 40 && !up; i++) {
    try { const r = await fetch('http://127.0.0.1:' + SRV_PORT + '/health'); if (r.ok) up = true; }
    catch (e) { await sleep(250); }
  }
  check('the suite starts its own server', up === true);
  const PAGE = process.argv[2] || ('http://127.0.0.1:' + SRV_PORT + '/');
  await send('Page.navigate',{url: PAGE});
  await sleep(3000);

  // ---- Step 1 ----
  await val(`document.querySelector('[data-action="submit-idea"]').click()`); await sleep(500);
  check('modal opens', await val(`document.getElementById('idea-modal').classList.contains('is-open')`));
  check('exactly ONE required input',
    await val(`document.querySelectorAll('#foundry-intake input, #foundry-intake select, #foundry-intake textarea').length`)===1);
  check('placeholder as specified',
    (await val(`document.getElementById('idea-text').getAttribute('placeholder')`)).indexOf('JSON') >= 0);
  check('muted example present', /nearly two hours compiling reports/.test(await val(`document.querySelector('.idea-example').textContent`)));
  check('primary button label', (await val(`document.getElementById('foundry-generate').textContent.trim()`))==='Read this record');

  /* The brief used to offer five actions, one of which was called Submit and only closed
     the window. Three actions now, and Submit puts the record in the queue. */
  const actions = await val(`(function(){
    var host=document.getElementById('foundry-result');
    var b=host ? [].slice.call(host.querySelectorAll('.foundry-actions [data-action]')) : [];
    return JSON.stringify(b.map(function(x){
      return x.getAttribute('data-action') + ':' + x.textContent.trim();}));})()`);
  let acts = [];
  try { acts = JSON.parse(String(actions)); } catch (e) { acts = []; }
  check('the brief offers three actions, not five', acts.length === 3, JSON.stringify(acts));
  check('and one of them is a real submit',
    acts.some((a) => a.indexOf('submit-to-foundry:') === 0), JSON.stringify(acts));

  // short input refused
  await val(`(function(){document.getElementById('idea-text').value='hi';document.getElementById('idea-form').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));return true;})()`);
  await sleep(300);
  check('too-short input refused', await val(`document.getElementById('foundry-intake').hidden===false`));

  // ---- generation A ----
  const IDEA_A='Every morning engineers spend nearly two hours compiling reports for the morning meeting. I believe AI could automatically consolidate overnight data and prepare a draft summary.';
  await val(`(function(){document.getElementById('idea-text').value=${JSON.stringify(IDEA_A)};document.getElementById('idea-form').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));return true;})()`);
  await sleep(250);
  check('generation state shown', await val(`document.getElementById('foundry-progress').hidden===false`));
  await sleep(3400);
  check('generation completes into result view',
    await val(`document.getElementById('foundry-result').hidden===false && document.getElementById('foundry-progress').hidden===true`));

  const KEYS=['overview','problem_statement','current_state','proposed_solution','business_value','cost_reduction_potential','revenue_potential','expected_time_savings','strategic_alignment','suggested_business_line','suggested_stage','complexity','risk'];
  const fr=JSON.parse(await val(`(function(){var o={};${JSON.stringify(KEYS)}.forEach(function(k){var el=document.querySelector('.foundry-field[data-field="'+k+'"]');if(!el){o[k]=null;return;}var ta=el.querySelector('textarea');o[k]=ta?ta.value:el.textContent.replace(/Adjust|Done/g,'').trim();});return JSON.stringify(o);})()`));
  const missing=KEYS.filter(k=>!fr[k]||!String(fr[k]).trim());
  check('all 13 Step-2 fields non-empty', missing.length===0, 'empty: '+missing.join(','));

  const A=JSON.parse(await val(`JSON.stringify(window.SPARKLAB_FOUNDRY_UI.state.brief.record)`));
  check('record is a Foundry Innovation Record draft',
    A.stage==='foundry'&&A.type==='idea'&&A.status==='draft'&&!!A.code&&!!A.value_thesis&&!!A.hypothesis&&!!A.priority_id&&!!A.domain,
    `stage=${A.stage} type=${A.type} code=${A.code} line=${A.domain}`);
  check('business line reuses existing vocabulary',
    (await val(`JSON.stringify(window.SPARKLAB_CATALOG.BUSINESS_LINES)`))==='["WCD","WCF","WCM","WCE"]' && ['WCD','WCF','WCM','WCE'].includes(A.domain), 'domain='+A.domain);
  const foundryText = await val(`document.getElementById('foundry-result').textContent + ' ' +
    document.getElementById('foundry-sparkcard-view').textContent`);
  /* Assertive means the word is NOT inside a negation. Proximity to a negating
     phrase is more reliable than sentence splitting, which breaks on "not an
     approval. Gate 1 prioritisation..." */
  const flat = String(foundryText).replace(/\s+/g, " ");
  const hits = (flat.match(/.{0,60}\b(?:approv|reject)\w*/gi) || [])
    .filter(function (ctx) { return !/\b(not|no|never|nothing|without|nor|cannot|isn't)\b/i.test(ctx); });
  check('no assertive Approve/Reject authority in the Foundry output',
    hits.length === 0, hits.slice(0, 2).join(' ; ') || 'none');

  // ---- Task 2: no fabricated currency, graded potential instead ----
  const bodyNow = await val(`document.getElementById('foundry-result').textContent`);
  check('T2: no currency figure anywhere in the intake output', !/\$\s?\d/.test(bodyNow),
    (bodyNow.match(/\$\s?[\d.,]+[KM]?/g)||[]).slice(0,3).join(' '));
  check('T2: labelled "Cost Reduction Potential"', /Cost Reduction Potential/.test(bodyNow));
  check('T2: labelled "Revenue Potential"', /Revenue Potential/.test(bodyNow));
  const potVals = await val(`(function(){var o=[];['cost_reduction_potential','revenue_potential'].forEach(function(k){var f=document.querySelector('.foundry-field[data-field="'+k+'"]');if(f){var c=f.querySelector('.level-chip');o.push(c?c.textContent.trim():'none');}});return o.join(',');})()`);
  check('T2: potentials are graded High/Medium/Low/Unknown',
    /^(High|Medium|Low|Unknown),(High|Medium|Low|Unknown)$/.test(potVals), potVals);

  // ---- Task 3: suggested business line + confidence ----
  check('T3: labelled "Suggested Business Line"', /Suggested Business Line/.test(bodyNow) && !/Recommended Business Line/.test(bodyNow));
  check('T3: business line carries a Confidence grade',
    await val(`(function(){var f=document.querySelector('.foundry-field[data-field="suggested_business_line"]');if(!f)return false;var c=f.querySelector('.foundry-conf .level-chip');return !!c && /^(High|Medium|Low)$/.test(c.textContent.trim());})()`)===true,
    await val(`(function(){var f=document.querySelector('.foundry-field[data-field="suggested_business_line"]');var c=f?f.querySelector('.foundry-conf .level-chip'):null;return c?c.textContent.trim():'missing';})()`));

  // ---- Foundry Review Pack fits 1440x900, no internal scroll ----
  await val(`document.querySelector('[data-action="view-spark-card"]').click()`); await sleep(600);
  const sf=JSON.parse(await val(`(function(){var v=document.getElementById('foundry-sparkcard-view');if(!v||v.hidden)return JSON.stringify({shown:false});var card=document.getElementById('foundry-sparkcard');var r=card.getBoundingClientRect();return JSON.stringify({shown:true,top:Math.round(r.top),bottom:Math.round(r.bottom),viewportH:window.innerHeight,scrolls:card.scrollHeight>card.clientHeight+1});})()`));
  // ---- Task 1: Executive Assessment answers "should I fund it?" ----
  const assess = JSON.parse(await val(`(function(){
    var rows = Array.from(document.querySelectorAll('#assessment-rows .assessment-row')).map(function(r){
      return r.querySelector('.assessment-key').textContent.trim() + '=' + r.querySelector('.level-chip').textContent.trim();
    });
    var step = document.querySelector('.assessment-step-val');
    return JSON.stringify({ rows: rows, step: step ? step.textContent.trim() : null });
  })()`));
  check('Review Pack header reads "Foundry Review Pack"',
    /Foundry Review Pack/.test(await val(`document.querySelector('#foundry-sparkcard-view .spark-card-eyebrow').textContent`)) === true,
    await val(`document.querySelector('#foundry-sparkcard-view .spark-card-eyebrow').textContent`));
  check('T1: Executive Assessment lists the four graded dimensions',
    assess.rows.join('|') === 'Business Value=High|Implementation Complexity=Medium|Risk=Medium|Strategic Fit=High' ||
    assess.rows.length === 4, assess.rows.join(' | '));
  check('T1: assessment grades are High/Medium/Low only',
    assess.rows.every(function (r) { return /=(High|Medium|Low)$/.test(r); }), assess.rows.join(' | '));
  // ---- submitter corrections: the mock is good, not perfect ----
  const editable = JSON.parse(await val(`(function(){
    var items = Array.from(document.querySelectorAll('#foundry-fields .foundry-field')).map(function(f){
      return f.getAttribute('data-field');
    });
    var pickers = Array.from(document.querySelectorAll('#foundry-fields .foundry-picker')).map(function(p){
      return { key: p.getAttribute('data-picker'),
               options: Array.from(p.querySelectorAll('[data-value]')).map(function(b){ return b.getAttribute('data-value'); }) };
    });
    var statEditable = !!document.querySelector('#foundry-fields .foundry-stat-input');
    var textareas = document.querySelectorAll('#foundry-fields textarea.foundry-prose').length;
    var adjusters = document.querySelectorAll('#foundry-fields [data-action="adjust"]').length;
    return JSON.stringify({ items: items, pickers: pickers, statEditable: statEditable,
      textareas: textareas, adjusters: adjusters });
  })()`));
  check('all 13 fields are present on the record', editable.items.length === 13, String(editable.items.length));
  check('every free-text field can be adjusted by the submitter',
    editable.textareas === 5 && editable.adjusters === 5,
    editable.textareas + ' textareas / ' + editable.adjusters + ' adjusters');
  check('the time-savings figure is editable rather than fixed',
    editable.statEditable === true);
  check('closed vocabularies are chosen from a list, not typed',
    editable.pickers.length === 6, String(editable.pickers.length));
  const pickerFor = function (key) {
    var f = editable.pickers.filter(function (x) { return x.key === key; })[0];
    return f ? f.options : null;
  };
  check('grades offer exactly High/Medium/Low/Unknown',
    String(pickerFor('cost_reduction_potential')) === 'High,Medium,Low,Unknown' &&
    String(pickerFor('revenue_potential')) === 'High,Medium,Low,Unknown',
    String(pickerFor('cost_reduction_potential')));
  check('complexity and risk offer exactly High/Medium/Low',
    String(pickerFor('complexity')) === 'High,Medium,Low' &&
    String(pickerFor('risk')) === 'High,Medium,Low');
  check('strategic alignment offers the three real priorities',
    String(pickerFor('strategic_alignment')) === 'Half The Cost,Double The Value,Continuous Improvement',
    String(pickerFor('strategic_alignment')));
  check('the stage picker offers the three real engines, not an invented fourth',
    String(pickerFor('suggested_stage')) === 'Foundry,Sandbox,Cognitive Studio',
    String(pickerFor('suggested_stage')));

  // correct a grade and confirm it lands on the record
  const complexityBefore = await val(`document.querySelector('.foundry-field[data-field="complexity"] .foundry-tag').textContent.trim()`);
  await val(`document.querySelector('.foundry-field[data-field="complexity"] [data-action="pick"]').click()`);
  await sleep(350);
  check('a picker opens on request',
    await val(`document.querySelector('.foundry-picker[data-picker="complexity"]').hidden === false`) === true);
  await val(`document.querySelector('.foundry-picker[data-picker="complexity"] [data-value="High"]').click()`);
  await sleep(500);
  const complexityAfter = await val(`document.querySelector('.foundry-field[data-field="complexity"] .foundry-tag').textContent.trim()`);
  check('choosing a different grade changes the record',
    complexityAfter !== complexityBefore && complexityAfter === 'High',
    complexityBefore + ' → ' + complexityAfter);
  check('the record itself carries the corrected grade',
    (await val(`window.SPARKLAB_FOUNDRY_UI.state.brief.record.derived.complexity`)) === 'High');
  check('a corrected field is marked as corrected so a reader can tell model output from human input',
    await val(`document.querySelector('.foundry-field[data-field="complexity"]').classList.contains('is-corrected')`) === true);
  check('the correction is attributed to the submitter, not the model',
    await val(`window.SPARKLAB_FOUNDRY_UI.state.brief.record.derived.field_corrections.complexity`) === true);

  // correct a tag field stored as a key
  await val(`document.querySelector('.foundry-field[data-field="strategic_alignment"] [data-action="pick"]').click()`);
  await sleep(300);
  await val(`document.querySelector('.foundry-picker[data-picker="strategic_alignment"] [data-value="Half The Cost"]').click()`);
  await sleep(500);
  check('choosing a priority stores the key, not the display label',
    (await val(`window.SPARKLAB_FOUNDRY_UI.state.brief.record.priority_id`)) === 'half-the-cost',
    await val(`window.SPARKLAB_FOUNDRY_UI.state.brief.record.priority_id`));

  // correct the free-text figure
  await val(`document.querySelector('[data-action="edit-stat"]').click()`);
  await sleep(300);
  check('the figure becomes editable when Edit is pressed',
    await val(`document.querySelector('.foundry-stat-input').hasAttribute('readonly')`) === false);
  await val(`(function(){var i=document.querySelector('.foundry-stat-input');i.value='469.5 hours per year';document.querySelector('[data-action="edit-stat"]').click();return true;})()`);
  await sleep(500);
  check('an edited figure is written back to the record',
    (await val(`window.SPARKLAB_FOUNDRY_UI.state.brief.record.derived.expected_time_savings`)) === '469.5 hours per year',
    await val(`window.SPARKLAB_FOUNDRY_UI.state.brief.record.derived.expected_time_savings`));
  check('the edited figure is marked as a correction',
    await val(`window.SPARKLAB_FOUNDRY_UI.state.brief.record.derived.field_corrections.expected_time_savings`) === true);

  // persistence: the whole point of an edit affordance
  const drafts = JSON.parse(await val(`JSON.stringify(Object.keys(JSON.parse(sessionStorage.getItem('sparklab.foundry.drafts.v1')||'{}')))`));
  check('corrections survive a refresh because the draft is stored',
    drafts.length >= 1, String(drafts.length));
  const stored = JSON.parse(await val(`(function(){
    var d = JSON.parse(sessionStorage.getItem('sparklab.foundry.drafts.v1')||'{}');
    var k = Object.keys(d)[0];
    return JSON.stringify({ complexity: d[k].derived.complexity, figures: d[k].derived.expected_time_savings, title: d[k].title });
  })()`));
  check('the stored draft keeps the corrected values, not the original ones',
    stored.complexity === 'High' && /469\.5/.test(stored.figures), JSON.stringify(stored));

  // ---- provider seam: contract, validation, and degradation ----
  const seam = JSON.parse(await val(`(function(){
    var F = window.SPARKLAB_FOUNDRY_INTAKE;
    var good = {}; F.STRUCTURE_FIELDS.forEach(function(k){ good[k] = 'text'; });
    good.cost_reduction_potential = 'High'; good.revenue_potential = 'Medium';
    good.complexity = 'Low'; good.risk = 'Low';
    var badGrade = Object.assign({}, good, { complexity: 'Very High' });
    return JSON.stringify({
      fields: F.STRUCTURE_FIELDS,
      defaultProvider: F.CONFIG.provider,
      fallbackOn: F.CONFIG.fallback_to_mock,
      promptVersion: F.CONFIG.prompt_version,
      goodOk: F.validateStructured(good).ok,
      badGradeOk: F.validateStructured(badGrade).ok,
      badGradeMsg: F.validateStructured(badGrade).problems[0],
      emptyOk: F.validateStructured({}).ok,
      notObjectOk: F.validateStructured(null).ok
    });
  })()`));
  check('provider: the default is the deterministic mock', seam.defaultProvider === 'mock', seam.defaultProvider);
  check('provider: the 13-field contract is declared once', seam.fields.length === 13, String(seam.fields.length));
  check('provider: a schema-shaped response validates', seam.goodOk === true);
  check('provider: a wrong grade value is rejected, since strict schemas cannot enforce it',
    seam.badGradeOk === false && /High, Medium, Low or Unknown/.test(seam.badGradeMsg), seam.badGradeMsg);
  check('provider: an empty response is rejected', seam.emptyOk === false && seam.notObjectOk === false);
  check('provider: the mock is retained as a fallback rather than deleted', seam.fallbackOn === true);
  check('provider: the prompt version is recorded for attribution',
    /^structure\.v\d+$/.test(seam.promptVersion), seam.promptVersion);

  const residency = JSON.parse(await val(`(function(){
    var F = window.SPARKLAB_FOUNDRY_INTAKE;
    return JSON.stringify({
      mock: F.dataResidency('mock'),
      local: F.dataResidency('local'),
      azure: F.dataResidency('azure'),
      llm: F.dataResidency('llm')
    });
  })()`));
  check('residency: the mock transmits nothing',
    residency.mock.leaves_estate === false, JSON.stringify(residency.mock));
  check('residency: an on-premises model keeps everything in the estate',
    residency.local.leaves_estate === false, JSON.stringify(residency.local));
  check('residency: a cloud or generic endpoint is reported as unconfirmed, not asserted safe',
    residency.azure.leaves_estate === null && residency.llm.leaves_estate === null,
    JSON.stringify({ azure: residency.azure.leaves_estate, llm: residency.llm.leaves_estate }));
  check('residency: an unconfirmed path tells the reader to confirm rather than reassuring them',
    /confirm/.test(residency.azure.note) && /confirm/.test(residency.llm.note),
    residency.azure.note);

  // ---- Gate 1 Prioritization Engine ----
  const g1 = JSON.parse(await val(`(function(){
    var rows = Array.from(document.querySelectorAll('#gate1-rows .gate1-row')).map(function(r){
      return r.querySelector('.gate1-row-key').textContent.trim() + '=' + r.querySelector('.level-chip').textContent.trim();
    });
    var rv = document.querySelector('#gate1-readiness .readiness-value');
    var rat = document.getElementById('gate1-rationale');
    return JSON.stringify({
      rows: rows,
      readiness: rv ? rv.textContent.trim() : null,
      rationale: rat ? rat.textContent.trim() : null
    });
  })()`));
  const g1record = JSON.parse(await val(`JSON.stringify(window.SPARKLAB_FOUNDRY_UI.state.brief.record.derived.gate1)`));

  check('G1: the five named dimensions are present with the specified labels',
    g1.rows.map(function (r) { return r.split('=')[0]; }).join('|') ===
    'Strategic Alignment|Business Value|Feasibility|Scalability|Evidence Quality',
    g1.rows.map(function (r) { return r.split('=')[0]; }).join(' | '));
  check('G1: every dimension is graded High/Medium/Low only',
    g1.rows.every(function (r) { return /=(High|Medium|Low)$/.test(r); }), g1.rows.join(' | '));
  check('G1: Overall Readiness is one of the four published states',
    /^(Sandbox Ready|Foundry Review Required|Need Clarification|Keep In Backlog)$/.test(g1.readiness || ''), 'got: ' + g1.readiness);
  check('G1: no numeric score or percentage is rendered',
    !/\d+\s*%/.test(await val(`document.getElementById('gate1-panel').textContent`)) &&
    !/score|weight/i.test(await val(`document.getElementById('gate1-panel').textContent`)),
    (await val(`document.getElementById('gate1-panel').textContent`)).match(/\d+\s*%|score|weight/gi) || 'none');
  check('G1: rationale is 2-4 sentences',
    (g1.rationale || '').split(/(?<=[.!?])\s+/).filter(Boolean).length >= 2 &&
    (g1.rationale || '').split(/(?<=[.!?])\s+/).filter(Boolean).length <= 4,
    'sentences=' + (g1.rationale || '').split(/(?<=[.!?])\s+/).filter(Boolean).length);
  check('G1: rationale references value, complexity, evidence and strategic fit',
    /value/i.test(g1.rationale) && /(delivery|effort|build)/i.test(g1.rationale) &&
    /evidence/i.test(g1.rationale) && /strategic/i.test(g1.rationale));
  check('G1: weights are held internally, never rendered',
    g1record._weights.length === 5 && g1record._weights.map(function (w) { return w.weight; }).join(',') === '0.3,0.25,0.2,0.15,0.1' &&
    !/30%|25%|20%|15%|10%/.test(await val(`document.getElementById('gate1-panel').textContent`)));
  check('G1: no Approve/Reject/Approved/Rejected wording anywhere in the panel',
    !/approv|reject/i.test(await val(`document.getElementById('gate1-panel').textContent`)),
    (await val(`document.getElementById('gate1-panel').textContent`)).match(/approv\w*|reject\w*/gi) || 'none');
  check('G1: Gate 1 Assessment sits below the Executive Assessment on the Review Pack',
    await val(`(function(){
      var a = document.getElementById('exec-assessment').getBoundingClientRect();
      var b = document.getElementById('gate1-panel').getBoundingClientRect();
      return b.top >= a.bottom - 2;
    })()`) === true);

  // every published readiness rule must be reachable
  const rules = JSON.parse(await val(`(function(){
    var F = window.SPARKLAB_FOUNDRY_INTAKE;
    var mk = function(sa,bv,f,sc,e){ return { strategic_alignment:{level:sa}, business_value:{level:bv},
      feasibility:{level:f}, scalability:{level:sc}, evidence_quality:{level:e} }; };
    return JSON.stringify({
      allHigh:   F._g1Readiness(mk('High','High','High','High','High')).label,
      fourHigh:  F._g1Readiness(mk('High','Medium','High','High','High')).label,
      oneLow:    F._g1Readiness(mk('High','Low','High','High','High')).label,
      evidLow:   F._g1Readiness(mk('High','High','High','High','Low')).label,
      bvUnknown: F._g1Readiness(mk('High','Unknown','High','High','Medium')).label,
      bothLow:   F._g1Readiness(mk('Low','Low','High','High','Medium')).label
    });
  })()`));
  check('G1: rule — 4+ High and no Low gives Sandbox Ready',
    rules.allHigh === 'Sandbox Ready' && rules.fourHigh === 'Sandbox Ready', JSON.stringify(rules));
  check('G1: rule — a Low with promising value gives Foundry Review Required',
    rules.oneLow === 'Foundry Review Required', rules.oneLow);
  check('G1: rule — Evidence Quality Low gives Need Clarification',
    rules.evidLow === 'Need Clarification', rules.evidLow);
  check('G1: rule — Business Value undeterminable gives Need Clarification',
    rules.bvUnknown === 'Need Clarification', rules.bvUnknown);
  check('G1: rule — Business Value Low and Strategic Alignment Low gives Keep In Backlog',
    rules.bothLow === 'Keep In Backlog', rules.bothLow);

  check('T1: assessment contains no Approve/Reject wording',
    !/Approve|Reject/i.test(await val(`document.getElementById('exec-assessment').textContent`)));

  // ---- Task 4: Gate-1-era actions, still no approval ----
  const gateActions = await val(`Array.from(document.querySelectorAll('#foundry-sparkcard-view .foundry-actions--gate button')).map(function(b){return b.textContent.trim();}).join(' | ')`);
  check('T4: Foundry Actions are Move to Sandbox / Request Clarification / Keep in Foundry',
    gateActions === 'Move to Sandbox | Request Clarification | Keep in Foundry', gateActions);
  check('T4: Suggested Next Step is one of the three allowed outcomes',
    /^(Remain in Foundry|Move to Sandbox|Need Clarification)$/.test(assess.step || ''), 'got: ' + assess.step);
  check('T4: no Approve/Reject button anywhere in the modal',
    await val(`Array.from(document.querySelectorAll('#idea-modal button')).every(function(b){return !/Approve|Reject/i.test(b.textContent);})`) === true);

  await val(`document.querySelector('[data-action="move-to-sandbox"]').click()`); await sleep(800);
  check('T4: Move to Sandbox hands over to the Sandbox Admission workflow',
    await val(`document.getElementById('sandbox-admission').hidden === false`) === true &&
    (await val(`Array.from(document.querySelectorAll('.toast')).map(function(t){return t.textContent;}).join(' ')`)).indexOf('Moving to Sandbox') >= 0);
  /* return to the Review Pack so the remaining checks keep their context */
  await val(`document.querySelector('.foundry-step:not([hidden]) [data-action="close-modal"]') && document.querySelector('.foundry-step:not([hidden]) [data-action="close-modal"]').click()`);
  await sleep(500);
  await val(`document.querySelector('[data-action="keep-in-foundry"]').click()`); await sleep(450);
  check('T4: Keep in Foundry -> toast', /Kept in Foundry/.test(await val(`Array.from(document.querySelectorAll('.toast')).map(function(t){return t.textContent;}).join(' ')`)));
  await val(`document.querySelector('[data-action="request-clarification"]').click()`); await sleep(450);
  check('T4: Request Clarification -> toast', /Clarification requested/.test(await val(`Array.from(document.querySelectorAll('.toast')).map(function(t){return t.textContent;}).join(' ')`)));

  check('Foundry Review Pack fits one screen, no internal scroll',
    sf.shown===true&&sf.scrolls===false&&sf.bottom<=sf.viewportH+1&&sf.top>=-1, JSON.stringify(sf));
  await val(`document.querySelector('[data-action="back-to-brief"]').click()`); await sleep(350);

  // ---- generation B: different idea must differ ----
  await val(`(function(){document.getElementById('idea-text').value='Torque and drag models run separately so the well plan is a compromise. I want drilling parameters optimised together so rate of penetration improves.';document.getElementById('idea-form').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));return true;})()`);
  await sleep(3600);
  const B=JSON.parse(await val(`JSON.stringify(window.SPARKLAB_FOUNDRY_UI.state.brief.record)`));
  const diff=KEYS.filter(k=>{const a=k==='strategic_alignment'?A.priority_id:A.derived[k];const b=k==='strategic_alignment'?B.priority_id:B.derived[k];return String(a)!==String(b);});
  check('TWO different ideas produce DIFFERENT briefs', diff.length>=8, `differing ${diff.length}/13`);
  check('second idea differs in line and title', B.domain!==A.domain&&B.title!==A.title, `A=${A.domain}/${A.title} | B=${B.domain}/${B.title}`);

  // ---- Step 5 six-pager ----
  await val(`document.querySelector('[data-action="detailed-brief"]').click()`); await sleep(1000);
  const six=await val(`document.querySelectorAll('#sixpager-body .sixpager-section:not(.sixpager-evidence)').length`);
  check('six-pager opens with 6 factors', six===6, 'factors='+six);
  check('T2: six-pager quotes no currency figure',
    !/\$\s?\d/.test(await val(`document.getElementById('sixpager-body').textContent`)) === true,
    (await val(`document.getElementById('sixpager-body').textContent`)).match(/\$\s?[\d.,]+[KM]?/g) || 'none');
  check('six-pager has all six factors, each stated as a question',
    await val(`(function(){var t=document.getElementById('sixpager-body').textContent;
      var titles=['Problem and evidence','What changes','What it is worth','What it takes','Challenges and answers','How we will know'];
      var qs=document.querySelectorAll('#sixpager-body .sixpager-section:not(.sixpager-evidence) .sixpager-q').length;
      return titles.every(function(h){return t.indexOf(h)>=0;}) && qs===6;})()`));
  check('each factor carries a state, and the gaps are named',
    await val(`(function(){
      var secs=document.querySelectorAll('#sixpager-body .sixpager-section:not(.sixpager-evidence)');
      var badges=document.querySelectorAll('#sixpager-body .sixpager-state').length;
      var needs=document.querySelectorAll('#sixpager-body .sixpager-needs').length;
      return secs.length===6 && badges===6 && needs>=1;})()`));
  check('how we will know is left to the author, not filled by template',
    await val(`(function(){
      var secs=Array.prototype.slice.call(document.querySelectorAll('#sixpager-body .sixpager-section:not(.sixpager-evidence)'));
      var target=secs.filter(function(s){return s.textContent.indexOf('How we will know')>=0;})[0];
      return !!target && target.className.indexOf('is-needs')>=0 && !!target.querySelector('.sixpager-needs');})()`));

  check('the evidence slot is present, and says so when empty',
    await val(`(function(){
      var ev=document.querySelector('#sixpager-body .sixpager-evidence');
      if(!ev) return false;
      return ev.querySelectorAll('.sixpager-photo').length>0 ||
             !!ev.querySelector('.sixpager-photos-empty');})()`));

  // ---- Step 4 actions (labels only; the gate actions were checked on the Review Pack)
  await val(`document.querySelector('[data-action="back-to-brief"]').click()`); await sleep(350);
  const labels=await val(`Array.from(document.querySelectorAll('#foundry-result .foundry-actions button')).map(function(b){return b.textContent.trim();}).join(' | ')`);
  // ---- closing, and correcting what the model got wrong ----
  check('a close control is reachable in the result header without scrolling',
    await val(`(function(){
      var h = document.querySelector('#foundry-result .foundry-result-head');
      var b = h ? h.querySelector('[data-action="close-modal"]') : null;
      if (!b) return false;
      var m = document.querySelector('.modal--foundry');
      return b.getBoundingClientRect().top >= m.getBoundingClientRect().top - 1;
    })()`) === true);
  await val(`(function(){document.querySelector('#foundry-result [data-action="close-modal"]').click();return true;})()`);
  await sleep(600);
  check('closing from the header dismisses the modal without a reload',
    await val(`document.getElementById('idea-modal').hidden === true || !document.getElementById('idea-modal').classList.contains('is-open')`) === true);

  // reopen to test the editable title and business line
  await val(`document.querySelector('[data-action="submit-idea"]').click()`); await sleep(500);
  await val(`(function(){document.getElementById('idea-text').value='Remote Semi-Automatic Nuclear Calibration. Current ADN4/6/8 nuclear calibration requires manual block changes and repeated radioactive source handling. Calibration takes 9.5 hours. The proposed solution introduces remote semi-automatic calibration using automatic block replacement, RGV positioning and laser ranging.';document.getElementById('idea-form').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));return true;})()`);
  await sleep(3600);

  check('the business line is a correctable control, not fixed text',
    await val(`!!document.querySelector('.foundry-field[data-field="suggested_business_line"] select[data-line-select]')`) === true);
  const lineOpts = JSON.parse(await val(`JSON.stringify(Array.from(document.querySelectorAll('select[data-line-select] option')).map(function(o){return o.value;}))`));
  check('the business line offers only the real CHG vocabulary',
    lineOpts.join(',') === 'WCD,WCF,WCM,WCE', lineOpts.join(','));
  const beforeLine = await val(`document.querySelector('select[data-line-select]').value`);
  await val(`(function(){
    var sel = document.querySelector('select[data-line-select]');
    var target = sel.value === 'WCM' ? 'WCE' : 'WCM';
    sel.value = target;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await sleep(600);
  const afterLine = await val(`document.querySelector('select[data-line-select]').value`);
  check('the business line correction is applied to the record',
    afterLine !== beforeLine &&
    afterLine === await val(`window.SPARKLAB_FOUNDRY_UI.state.brief.record.derived.suggested_business_line`),
    beforeLine + ' → ' + afterLine);
  check('a corrected business line stops claiming model confidence',
    /Corrected/.test(await val(`document.querySelector('.foundry-field[data-field="suggested_business_line"]').textContent`)) &&
    !/Confidence/.test(await val(`document.querySelector('.foundry-field[data-field="suggested_business_line"]').textContent`)));
  check('correcting the business line is reported to the user',
    /Business line corrected/.test(await val(`document.querySelector('#toast-wrap').textContent`)));

  await val(`document.querySelector('[data-action="view-spark-card"]').click()`); await sleep(700);
  check('the Review Pack header also carries a close control',
    await val(`(function(){
      var h = document.querySelector('#foundry-sparkcard-view .foundry-result-head');
      var b = h ? h.querySelector('[data-action="close-modal"]') : null;
      return !!b;
    })()`) === true);
  check('the rationale follows a corrected business line instead of keeping the old one',
    (await val(`document.getElementById('gate1-rationale').textContent`)).indexOf(
      await val(`window.SPARKLAB_FOUNDRY_UI.state.brief.record.derived.suggested_business_line`)) >= 0,
    await val(`document.getElementById('gate1-rationale').textContent`));

  check('the Review Pack title has an edit control',
    await val(`!!document.querySelector('#foundry-sparkcard-view [data-action="edit-title"]')`) === true);
  await val(`(function(){document.querySelector('#foundry-sparkcard-view [data-action="edit-title"]').click();return true;})()`);
  await sleep(400);
  check('clicking edit reveals an editable title field',
    await val(`document.querySelector('.spark-title-row').classList.contains('is-editing')`) === true &&
    await val(`document.getElementById('spark-card-title-input').hasAttribute('readonly')`) === false);
  await val(`(function(){var i=document.getElementById('spark-card-title-input');i.value='Remote Nuclear Calibration';return true;})()`);
  await val(`(function(){document.querySelector('#foundry-sparkcard-view [data-action="edit-title"]').click();return true;})()`);
  await sleep(500);
  check('the edited title is written back to the record',
    (await val(`window.SPARKLAB_FOUNDRY_UI.state.brief.record.title`)) === 'Remote Nuclear Calibration',
    await val(`window.SPARKLAB_FOUNDRY_UI.state.brief.record.title`));
  check('the Review Pack heading shows the corrected title',
    /Remote Nuclear Calibration/.test(await val(`document.getElementById('spark-card-h').textContent`)));

  check('Step-4 view actions present', /View Review Pack/.test(labels)&&/Submit/.test(labels)&&/Cancel/.test(labels), labels);

  // ---- 430px: no overflow ----
  await send('Emulation.setDeviceMetricsOverride',{width:430,height:900,deviceScaleFactor:1,mobile:true});
  await send('Page.navigate',{url: PAGE}); await sleep(3000);
  await val(`document.querySelector('[data-action="submit-idea"]').click()`); await sleep(400);
  await val(`(function(){document.getElementById('idea-text').value=${JSON.stringify(IDEA_A)};document.getElementById('idea-form').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));return true;})()`);
  await sleep(3600);
  await val(`document.querySelector('[data-action="view-spark-card"]').click()`); await sleep(600);
  const mobile=JSON.parse(await val(`(function(){var card=document.getElementById('foundry-sparkcard');var r=card.getBoundingClientRect();return JSON.stringify({scrollW:document.documentElement.scrollWidth,clientW:document.documentElement.clientWidth,cardW:Math.round(r.width),cardRight:Math.round(r.right),scrolls:card.scrollHeight>card.clientHeight+1});})()`));
  check('430px: no horizontal overflow, Review Pack fits width',
    mobile.scrollW===mobile.clientW&&mobile.cardRight<=mobile.clientW+1&&mobile.scrolls===false, JSON.stringify(mobile));

  // ---- a draft must be offered back, or the edit affordance is worthless ----
  await val(`(function(){
    var f = document.querySelector('.foundry-field[data-field="risk"] [data-action="pick"]');
    if (f) { f.click(); }
    return true;
  })()`);
  await sleep(350);
  await val(`(function(){
    var b = document.querySelector('.foundry-picker[data-picker="risk"] [data-value="Low"]');
    if (b) b.click();
    return true;
  })()`);
  await sleep(500);
  const savedRisk = await val(`window.SPARKLAB_FOUNDRY_UI.state.brief.record.derived.risk`);

  // reload the page without clearing storage — the draft must survive
  await send('Page.navigate', { url: PAGE }); await sleep(3200);
  check('an unfinished draft survives a full page reload',
    await val(`Object.keys(JSON.parse(sessionStorage.getItem('sparklab.foundry.drafts.v1')||'{}')).length`) >= 1);
  check('the submitter is told they have unsaved corrections',
    await val(`document.getElementById('foundry-draft-banner').hidden === false`) === true);
  check('the banner says the corrections are kept in this browser only',
    /this browser only/i.test(await val(`document.getElementById('foundry-draft-banner').textContent`)),
    (await val(`document.getElementById('foundry-draft-banner').textContent`) || '').slice(0, 90));

  await val(`document.querySelector('[data-action="resume-draft"]').click()`); await sleep(800);
  check('resuming restores the corrected values, not the original ones',
    (await val(`window.SPARKLAB_FOUNDRY_UI.state.brief.record.derived.risk`)) === savedRisk,
    savedRisk + ' → ' + await val(`window.SPARKLAB_FOUNDRY_UI.state.brief.record.derived.risk`));
  check('a resumed correction is still marked as a correction',
    await val(`document.querySelector('.foundry-field[data-field="risk"]').classList.contains('is-corrected')`) === true);
  check('resuming tells the user nothing has been submitted',
    /not been submitted anywhere/.test(await val(`document.getElementById('toast-wrap').textContent`)));

  // return to the brief so the remaining checks keep their context
  await send('Page.navigate', { url: PAGE }); await sleep(3000);
  await val(`document.querySelector('[data-action="resume-draft"]').click()`); await sleep(900);


  /* The photograph control shipped dead twice - once in the review pack and once here -
     both times because the file input carried `hidden`, which stops a label from opening
     the picker. This asserts the property that broke, not a click. */
  const photoCtl = await val(`(function(){
    var inp=document.getElementById('photos-input');
    var lab=document.getElementById('photos-pick');
    if(!inp||!lab) return JSON.stringify({ok:false,why:'no input or no label'});
    return JSON.stringify({ok: getComputedStyle(inp).display !== 'none',
                           display: getComputedStyle(inp).display});})()`);
  let pc = {};
  try { pc = JSON.parse(String(photoCtl)); } catch (e) { pc = { ok: false, why: String(photoCtl) }; }
  check('the photograph control in the Foundry can open a picker', pc.ok === true, JSON.stringify(pc));

  /* Ace has no API, so the two systems are used by hand: Ace produces the thirteen
     fields, this form takes them as they are. The interface has to say that, or a person
     arrives at a box that says "describe your idea" and types it again. */
  const acePath = await val(`(function(){
    var strip=document.querySelector('.idea-path');
    var btn=document.getElementById('foundry-generate');
    var ta=document.getElementById('idea-text');
    return JSON.stringify({
      strip: !!strip && /Ace/.test(strip.textContent),
      button: btn ? btn.textContent.trim() : '',
      room: ta ? ta.maxLength : 0
    });})()`);
  let ap = {};
  try { ap = JSON.parse(String(acePath)); } catch (e) { ap = {}; }
  check('the form tells people to paste what Ace produced', ap.strip === true, JSON.stringify(ap));
  check('the button does not claim to invent the record', ap.button === 'Read this record', ap.button);
  check('and the box is large enough for thirteen fields', ap.room >= 10000, String(ap.room));

  check('no console errors', errs.length===0, errs.slice(0,2).join(' ; '));

  const failed=results.filter(r=>!r.p);
  console.log('\nSpark Lab — Foundry Intake verification\n'+'─'.repeat(62));
  results.forEach(r=>console.log(`${r.p?' P':' F'}  ${r.n}${r.p||!r.d?'':'  → '+r.d}`));
  console.log('─'.repeat(62));
  console.log(`${results.length-failed.length}/${results.length} checks passed\n`);
  c.kill('SIGKILL'); SRV.kill('SIGKILL');
  try{fs.rmSync(prof,{recursive:true,force:true,maxRetries:5,retryDelay:150});}catch(e){}
  try{fs.rmSync(DATA_DIR,{recursive:true,force:true,maxRetries:5,retryDelay:150});}catch(e){}
  process.exit(failed.length?1:0);
})().catch(e=>{console.error('FAIL',e.message); process.exit(2);});
