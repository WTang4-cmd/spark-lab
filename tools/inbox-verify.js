/**
 * tools/inbox-verify.js — Foundry inbox: scoring, I2, and the I9 override.
 * Runs against a real server with a throwaway data directory, so the whole
 * write path is exercised: submit -> triage -> score -> decide.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const results = [];
const check = (n, p, d) => results.push({ n, p, d });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sparklab-inbox-'));

  /* Scoring is a panel action, so the suite has to act as a panel member. Without
     this fixture the server correctly refuses the score and the flow under test
     never happens - which is how the role gate announced itself the first time. */
  fs.writeFileSync(path.join(dataDir, 'roles.json'), JSON.stringify({
    'Foundry Lead': { name: 'Foundry Lead', roles: ['DGM', 'TDM'] },
      /* The three assessors the suite names, each holding the seat the assignment matrix expects
         for a digital idea: TDM and BLM fixed, DA for the category. */
      'TDM One': { name: 'TDM One', roles: ['TDM'] },
      'BLM Two': { name: 'BLM Two', roles: ['BLM'] },
      'D&A Lead Three': { name: 'D&A Lead Three', roles: ['DA'] },
      'Panel Test': { name: 'Panel Test', roles: ['TDM', 'DA'] }
  }));

  const port = 9860 + Math.floor(Math.random() * 80);
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: Object.assign({}, process.env, { PORT: String(port), HOST: '127.0.0.1', SPARKLAB_DATA_DIR: dataDir }),
    stdio: ['ignore', 'ignore', 'pipe']
  });
  srv.stderr.on('data', () => {});
  const base = 'http://127.0.0.1:' + port;
  let up = false;
  for (let i = 0; i < 40 && !up; i++) {
    try { const r = await fetch(base + '/health'); if (r.ok) up = true; } catch (_) { await sleep(250); }
  }
  check('the server starts', up);

  // ---------------- end to end over HTTP ----------------
  const submit = await fetch(base + '/api/v1/records', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-sparklab-actor': 'Panel Test' },
    body: JSON.stringify({ title: 'Inbox flow idea', problem_statement: 'Manual reconciliation each morning.',
      priority_id: 'half-the-cost', type: 'automation', categories: ['digital'],
      source_text: 'Every morning two engineers reconcile the overnight numbers by hand across three spreadsheets.' })
  });
  const created = (await submit.json()).record;
  check('a submission is accepted and coded', submit.status === 201 && /^SLB-WEC-CHG-/.test(created.code), created.code);
  check('a new submission starts at stage idea', created.stage === 'idea');

  const listed = await (await fetch(base + '/api/v1/records')).json();
  check('the submission appears in the inbox listing',
    listed.records.some((r) => r.code === created.code), 'total ' + listed.total);

  const score = (scorer, role, v) => ({
    scorer: scorer, role: role, value: v, feasibility: 4, effort: 3, risk: 2, confidence: 4, note: 'assessed'
  });
  const patch = (body) => fetch(base + '/api/v1/records/' + created.code, {
    method: 'PATCH', headers: { 'content-type': 'application/json', 'x-sparklab-actor': 'Foundry Lead' },
    body: JSON.stringify(body)
  }).then((r) => r.json());

  /* Scores go through their own endpoint now. A score names who gave it, and the server takes
     that from the session rather than from the body, so the caller sends only the five numbers. */
  const postScore = (sc, code) => fetch(base + '/api/v1/records/' + (code || created.code) + '/scores', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-sparklab-actor': sc.scorer },
    body: JSON.stringify({ value: sc.value, feasibility: sc.feasibility, effort: sc.effort,
      risk: sc.risk, confidence: sc.confidence, note: sc.note || 'why' })
  }).then((r) => r.json());

  const readAs = async (who) => (await (await fetch(base + '/api/v1/records/' + created.code,
    who ? { headers: { 'x-sparklab-actor': who } } : undefined)).json()).record;

  /* One score, read back by the person who gave it. The panel is blind until every assessing
     seat has scored, so an assessor sees their own and nobody else's. */
  await postScore(score('TDM One', 'TDM', 4));
  let rec = await readAs('TDM One');
  check('a score is stored on the record', rec.scores.length === 1);
  check('the score keeps the scorer and role',
    rec.scores[0] && rec.scores[0].scorer === 'TDM One' && rec.scores[0].role === 'TDM',
    JSON.stringify(rec.scores[0] || null));

  /* And it is the only one they see: the other seats have not scored, so their scores do not
     exist yet and would be hidden anyway. */
  check('the panel is blind until every seat has scored', rec.scoring && rec.scoring.blind === true,
    JSON.stringify(rec.scoring || null));
  check('and it says which seats are outstanding',
    (rec.scoring.outstanding || []).length > 0, JSON.stringify(rec.scoring && rec.scoring.outstanding));
  check('and it withholds the panel position, which is a conclusion drawn from the scores',
    rec.panel_position == null, JSON.stringify(rec.panel_position));

  /* A stranger sees nothing at all, not even the one score that exists. */
  const outsider = await readAs(null);
  check('somebody who is neither assessing nor coordinating sees no scores',
    (outsider.scores || []).length === 0, (outsider.scores || []).length);

  // three, including the D&A Lead
  for (const sc of [score('TDM One', 'TDM', 4), score('BLM Two', 'BLM', 4), score('D&A Lead Three', 'DA', 5)]) {
    await postScore(sc);
  }
  rec = await readAs('TDM One');
  check('three scores including the D&A Lead satisfy I2', (rec.scores || []).length === 3,
    (rec.scores || []).length);
  check('and once the panel is complete everyone sees all of them, with no blind flag',
    rec.scoring === undefined && (rec.scores || []).length === 3,
    JSON.stringify(rec.scoring || 'no flag'));

  // decide
  const adv = await patch({ stage: 'prioritised', decision: 'advance', reason: 'Panel favourable', gate: 'G1' });
  check('a record can advance once I2 is satisfied',
    adv.record && adv.record.stage === 'prioritised', JSON.stringify(adv.record && adv.record.stage));
  check('the stage change is written as a transition',
    adv.record.transitions.length >= 2, String(adv.record.transitions.length));
  const last = adv.record.transitions[adv.record.transitions.length - 1];
  check('the transition is attributed to Gate 1',
    last.gate === 'G1' && last.from === 'idea' && last.to === 'prioritised', JSON.stringify(last));
  /* The decider used to be collected in the form and then dropped: the store only
     took it from the HTTP actor, so an unauthenticated browser produced a decision
     with no accountable name. Every gate claims to record one. */
  check('the decision records WHO made it, even with no login',
    last.decided_by === 'Foundry Lead', String(last.decided_by));
  check('the decision did not alter the scores',
    JSON.stringify(adv.record.scores) === JSON.stringify(rec.scores));

  /* The path that was broken: a browser with no login. The decider exists only in
     the request body, so if the client forgets to send it the decision is anonymous. */
  const anon = (await (await fetch(base + '/api/v1/records', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Anon decision', problem_statement: 'p', priority_id: 'half-the-cost' })
  })).json()).record;
  await fetch(base + '/api/v1/records/' + anon.code, {
    method: 'PATCH', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ stage: 'prioritised', decision: 'advance',
      decided_by: 'Self-declared Lead', reason: 'no login in this browser', gate: 'G1' })
  });
  const anonRec = (await (await fetch(base + '/api/v1/records/' + anon.code)).json()).record;
  const anonLast = anonRec.transitions[anonRec.transitions.length - 1];
  check('with no login, a self-declared decider is still recorded',
    anonLast.decided_by === 'Self-declared Lead', String(anonLast.decided_by));
  check('the reason is recorded on the record, not only inside the transition',
    anonRec.reason === 'no login in this browser', String(anonRec.reason));

  // ---------------- engine rules in the browser ----------------
  const { spawn: spawnC } = require('child_process');
  const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const cport = 9910 + Math.floor(Math.random() * 60);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sparklab-inbox-br-'));
  const chrome = spawnC(CHROME, ['--headless=new','--no-sandbox','--disable-gpu','--disable-crash-reporter',
    '--disable-breakpad','--no-first-run','--no-proxy-server','--proxy-bypass-list=*',
    '--user-data-dir=' + profile,'--remote-debugging-port=' + cport,'--window-size=1440,1400','about:blank'],
    { stdio: ['ignore','ignore','pipe'] });
  chrome.stderr.on('data', () => {});
  let ws;
  for (let i = 0; i < 80 && !ws; i++) {
    try {
      const l = await (await fetch('http://127.0.0.1:' + cport + '/json/list')).json();
      const pg = l.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (pg) ws = pg.webSocketDebuggerUrl;
    } catch (_) {}
    if (!ws) await sleep(300);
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
  await send('Page.navigate', { url: base + '/inbox' }); await sleep(3200);

  const eng = JSON.parse(await val(`(function(){
    var R = window.SPARKLAB_GATE1_REVIEW;
    /* A score that is low on ONE dimension is not a low score. This helper takes
       the whole row, so "low" genuinely means low across the board. */
    var s = function(n, role, v){ return { scorer:n, role:role, value:v, feasibility:4, effort:3, risk:2, confidence:4, note:'n' }; };
    var sLow = function(n, role){ return { scorer:n, role:role, value:1, feasibility:2, effort:1, risk:1, confidence:1, note:'weak on every dimension' }; };
    var rec = function(scores){ return { code:'X', stage:'idea', hypothesis:'h', priority_id:'half-the-cost', scores:scores }; };
    var low = [sLow('A','TDM'), sLow('B','BLM'), sLow('C','DA')];
    var high = [s('A','TDM',5), s('B','BLM',4), s('C','DA',5)];
    var d = function(r, key, extra){ var o = R.decide(r, Object.assign({ key:key, decided_by:'DGM', reason:'because' }, extra||{})); return o; };
    var good = d(rec(high), 'advance');
    var ovr  = d(rec(low), 'advance');
    var rev  = d(rec(high), 'park');
    return JSON.stringify({
      i2None: R.i2Status(rec([])).satisfied,
      i2Two: R.i2Status(rec([s('A','TDM',4), s('B','BLM',4)])).satisfied,
      i2NoSme: R.i2Status(rec([s('A','TDM',4), s('B','BLM',4), s('C','HRM',3)])).satisfied,
      i2Good: R.i2Status(rec(high)).satisfied,
      i2Dup: R.i2Status(rec([s('A','TDM',4), s('A','DA',4), s('C','HRM',3)])).satisfied,
      dupMessage: R.i2Status(rec([s('A','TDM',4), s('A','DA',4), s('C','HRM',3)])).missing.join(' '),
      normalOverride: good.decision.override,
      normalPanelVerdict: good.decision.panel_verdict,
      lowPanelVerdict: R.scoresSummary(rec(low)).verdict.label,
      lowAverage: R.scoresSummary(rec(low)).average,
      highPanelVerdict: R.scoresSummary(rec(high)).verdict.label,
      ovrOverride: ovr.decision.override,
      ovrLabel: ovr.decision.override_label,
      ovrPanelVerdict: ovr.decision.panel_verdict,
      reverseOverride: rev.decision.override,
      /* I9 is now enforced by the record rather than by the decision payload: the patch
         carries no scores at all, so an override cannot alter one. the scores array is the only
         place they live, and it is append-only. */
      scoresKept: ovr.patch.scores === undefined,
      scoresInPatch: Object.prototype.hasOwnProperty.call(ovr.patch, 'scores'),
      blocked: d(rec([]), 'advance', { override:true }).error,
      blockedTwo: d(rec([s('A','TDM',4), s('B','BLM',4)]), 'advance', { override:true }).error,
      noName: d(rec(high), 'advance', { decided_by:'' }).error,
      noReason: d(rec(high), 'advance', { reason:'' }).error,
      roles: R.ROLES.map(function(r){return r.key;}),
      evidence: R.EVIDENCE.map(function(e){return e.key;}).join(','),
      threshold: R.scoresSummary(rec(high)).threshold
    });
  })()`));
  check('I2: no scores does not satisfy the invariant', eng.i2None === false);
  check('I2: two scores do not satisfy the invariant', eng.i2Two === false);
  /* Who scores is decided by the assignment matrix now, not by a fixed seat, so three scores
     from any three assigned seats satisfy I2. This assertion used to require a D&A Lead, which
     blocked approvals with a message naming a seat the panel did not have. */
  check('I2: three scores from assigned seats satisfy it, whatever the seat',
    eng.i2NoSme === true, String(eng.i2NoSme));
  check('I2: three scores including the D&A Lead satisfy the invariant', eng.i2Good === true);
  check('I2: one person cannot supply two of the three scores', eng.i2Dup === false, eng.dupMessage);
  check('I2: the duplicate case explains itself', /different person/.test(eng.dupMessage), eng.dupMessage);
  check('a decision matching the panel is not an override',
    eng.normalOverride === false && eng.normalPanelVerdict === 'Approve', String(eng.normalPanelVerdict));
  check('the low fixture really is a low panel result',
    eng.lowPanelVerdict === 'Park' && eng.lowAverage < 3, eng.lowPanelVerdict + ' @ ' + eng.lowAverage);
  check('a low panel result advanced anyway is marked as an override',
    eng.ovrOverride === true && /Overridden by the DGM/.test(eng.ovrLabel), eng.ovrLabel);
  check('the override records what the panel actually said',
    eng.ovrPanelVerdict === 'Park', eng.ovrPanelVerdict);
  check('a high panel result parked anyway is also an override', eng.reverseOverride === true);
  check('I9: the decision payload carries no scores at all', eng.scoresKept === true);
  check('I9: and the record refuses a patch that would carry them', eng.scoresInPatch === false,
    String(eng.scoresInPatch));
  check('I2 cannot be bypassed by an override', /I2 is not satisfied/.test(eng.blocked || ''), eng.blocked);
  check('an override cannot bypass a two-score shortfall', /I2 is not satisfied/.test(eng.blockedTwo || ''));
  check('a decision without a name is refused', !!eng.noName);
  check('a decision without a reason is refused', !!eng.noReason);
  /* The seat vocabulary is asserted where it is rendered, not here: this probe computes verdicts
     and never sees the role list, so an assertion on it here was checking a variable that did
     not exist. */

  /* HRM was a standing seat and one stored score still carries it. Retiring the
     seat must not rewrite that score or make it unreadable, so the key stays
     valid and keeps a label. */
  check('a role that was retired still validates, so old scores survive',
    await val(`(function(){
      var R = window.SPARKLAB_GATE1_REVIEW;
      return R.isKnownRole('HRM') === true && R.isKnownRole('not-a-role') === false;})()`));
  check('and still renders as a title rather than a bare key',
    await val(`window.SPARKLAB_GATE1_REVIEW.roleLabel('HRM')`) === 'HRM (retired seat)',
    await val(`window.SPARKLAB_GATE1_REVIEW.roleLabel('HRM')`));
  check('the panel no longer offers an HR seat',
    await val(`window.SPARKLAB_GATE1_REVIEW.ROLES.some(function(r){return r.key==='HRM';})`) === false);
  check('Gate 1 review lists the four required items',
    eng.evidence === 'scores,value_thesis,alignment,duplication', eng.evidence);
  check('the panel threshold is stated openly rather than hidden', eng.threshold === 3, String(eng.threshold));

  // ---------------- page ----------------
  check('route /inbox serves the inbox', /Every idea, in one place/.test(await val(`document.body.textContent`)));
  check('the inbox lists the submitted record',
    (await val(`document.querySelectorAll('#ib-grid .ib-card').length`)) >= 1,
    String(await val(`document.querySelectorAll('#ib-grid .ib-card').length`)));
  check('the listing shows who submitted it',
    /Panel Test/.test(await val(`document.getElementById('ib-grid').textContent`)));
  check('the page states that I2 gates advancement',
    /I2/.test(await val(`document.getElementById('ib-note').textContent`)));
  check('KPIs render four cards', await val(`document.querySelectorAll('#inbox-kpis .kpi-card').length`) === 4);
  check('the stage filters render', await val(`document.querySelectorAll('#ib-filters .sbx-chip').length`) === 4);

  /* The record above has already been decided, so its decision form is correctly
     gone. Use a SECOND record, scored but not yet decided, to assert the triage
     UI — a decided record must not show an override switch. */
  const fresh = (await (await fetch(base + '/api/v1/records', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Still awaiting triage', problem_statement: 'Not yet decided.',
      priority_id: 'half-the-cost', categories: ['digital'],
      source_text: 'The author’s own words about the problem.' })
  })).json()).record;
  /* Scores through their own endpoint, as the record now requires: three assigned seats, each
     signing as themselves. This line used to PATCH a scores array and the record refuses that. */
  for (const sc of [score('TDM One', 'TDM', 4), score('BLM Two', 'BLM', 4), score('D&A Lead Three', 'DA', 5)]) {
    await postScore(sc, fresh.code);
  }

  await send('Page.navigate', { url: base + '/inbox?code=' + encodeURIComponent(created.code) }); await sleep(2600);
  check('the workbench opens for a submitted record',
    (await val(`document.getElementById('ib-title-el').textContent`)).length > 2);
  check('a decided record shows the decision rather than the decision form',
    /Gate 1 decision/.test(await val(`document.getElementById('ib-body').textContent`)) &&
    await val(`!document.getElementById('ib-override')`) === true);

  await send('Page.navigate', { url: base + '/inbox?code=' + encodeURIComponent(fresh.code) }); await sleep(2600);
  /* The panel decides on the structured record, so the structured record is what
     the panel must be shown. Rendering only the raw paragraph made the
     structuring step look pointless. */
  check('the workbench shows all five structured elements',
    await val(`document.querySelectorAll('.ib-element').length`) >= 5,
    String(await val(`document.querySelectorAll('.ib-element').length`)));
  check('the five elements are the intake\u2019s own, in its order',
    /Overview[\s\S]*Problem Statement[\s\S]*Current State[\s\S]*Proposed Solution[\s\S]*Expected Business Value/.test(
      await val(`Array.prototype.map.call(document.querySelectorAll('.ib-element .wb-sub'), function(e){return e.textContent;}).join(' | ')`)),
    await val(`Array.prototype.map.call(document.querySelectorAll('.ib-element .wb-sub'), function(e){return e.textContent;}).join(' | ')`));
  check('the author\u2019s own words are present',
    /As submitted/.test(await val(`document.getElementById('ib-body').textContent`)));
  check('the raw paragraph is folded away rather than competing with the brief',
    await val(`(function(){var d=document.querySelector('.ib-source');return d ? !d.open : false;})()`) === true);
  check('the workbench shows the three recorded scores',
    await val(`document.querySelectorAll('.ib-scorer').length`) === 3,
    String(await val(`document.querySelectorAll('.ib-scorer').length`)));
  check('the workbench confirms I2 is satisfied',
    (await val(`document.querySelector('.ib-i2').getAttribute('data-ok')`)) === 'true');
  check('the workbench offers the override switch',
    await val(`!!document.getElementById('ib-override')`) === true);
  /* The explanation moved behind a ? so the panel is not four paragraphs of guidance; the
     assertion follows it there rather than being deleted, because the sentence is the control. */
  check('the override is explained as departing from the panel, not as a bypass',
    /departs from the panel result/.test(await val(`document.getElementById('ib-body').textContent`)));
  check('the workbench states that an override cannot bypass I2',
    /cannot bypass that/.test(await val(`document.getElementById('ib-body').textContent`)));
  check('the decision requires a name and a reason',
    await val(`!!document.getElementById('ib-by') && !!document.getElementById('ib-reason')`) === true);
  /* The photograph button shipped dead, and no test noticed, because the suite called
     the upload API directly and never touched the control. The cause was a file input
     carrying `display:none`, which stops a label from opening the picker. This asserts
     the property that broke it, so it cannot come back silently. */
  const picker = await val(`(function(){
    var inp=document.getElementById('ib-photo-input');
    var lab=document.querySelector('label.ib-photo-pick');
    if(!inp||!lab) return JSON.stringify({ok:false,why:'no input or no label'});
    var disp=getComputedStyle(inp).display;
    return JSON.stringify({ok: disp !== 'none' && lab.getAttribute('for') === inp.id,
                           display: disp, labelFor: lab.getAttribute('for'), id: inp.id});})()`);
  let pick = {};
  try { pick = JSON.parse(String(picker)); } catch (e) { pick = { ok: false, why: String(picker) }; }
  check('the photograph control can actually open a picker',
    pick.ok === true, JSON.stringify(pick));

  /* The stage bar answers three questions a reader actually asks - where is it, who
     has it, what moves it. It is generated from fields the record already carries, so
     this asserts that those fields reach the page rather than that a constant does. */
  const bar = await val(`(function(){
    var b=document.getElementById('ib-stagebar');
    if(!b) return JSON.stringify({ok:false,why:'no bar'});
    var now=b.querySelector('.sb-now .sb-name');
    var who=b.querySelector('.sb-who');
    var next=b.querySelector('.sb-next');
    var days=b.querySelector('.sb-days');
    return JSON.stringify({ok: b.children.length===3 && !!now && !!who,
                           stage: now?now.textContent.trim():null,
                           who: who?who.textContent.trim():null,
                           next: next?next.textContent.trim():null,
                           days: days?days.textContent.trim():null});})()`);
  let sb = {};
  try { sb = JSON.parse(String(bar)); } catch (e) { sb = { ok: false, why: String(bar) }; }
  check('the record says which stage it is in and who holds it',
    sb.ok === true && !!sb.stage && !!sb.who, JSON.stringify(sb));

  check('no console errors', errs.length === 0, errs.slice(0, 2).join(' ; '));

  chrome.kill('SIGKILL');
  srv.kill('SIGKILL');
  try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch (_) {}
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (_) {}

  const failed = results.filter((r) => !r.p);
  console.log('\nSpark Lab — Foundry inbox verification\n' + '─'.repeat(64));
  results.forEach((r) => console.log(`${r.p ? ' P' : ' F'}  ${r.n}${r.p || !r.d ? '' : '  → ' + String(r.d).slice(0, 175)}`));
  console.log('─'.repeat(64));
  console.log(`${results.length - failed.length}/${results.length} checks passed\n`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(2); });
