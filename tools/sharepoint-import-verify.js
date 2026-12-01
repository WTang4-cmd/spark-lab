#!/usr/bin/env node
/* The SharePoint inbox, without SharePoint.

   The import path is deliberately split so that the rules can be tested before any permission
   exists: a source that yields items, and a process that validates, de-duplicates, keeps
   invalid drafts visible and hands each person only their own. This suite exercises the
   process with a file source, and asserts the two things that would be silent if they broke:
   the field contract matches the manual paste path, and one person's draft never reaches
   another person's list. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const sp = require('../sharepoint-import.js');

let pass = 0, fail = 0;
const check = (n, ok, d) => {
  if (ok) { pass++; console.log(' P  ' + n); }
  else { fail++; console.log(' F  ' + n + (d ? '  → ' + String(d).slice(0, 200) : '')); }
};

const FULL = {
  overview: 'o', problem_statement: 'p', current_state: 'c', proposed_solution: 's',
  business_value: 'b', cost_reduction_potential: 'Unknown', revenue_potential: 'Unknown',
  expected_time_savings: 'Unknown', strategic_alignment: 'continuous-improvement',
  suggested_business_line: 'WCF', suggested_stage: 'Foundry',
  complexity: 'Unknown', risk: 'Unknown'
};

const item = (id, over) => Object.assign({
  id, lastModifiedDateTime: '2026-12-01T09:00:00Z',
  fields: {
    Title: 'Idea ' + id, SourceText: 'the paragraph', StructuredJson: JSON.stringify(FULL),
    AgentVersion: 'innovation-record-extractor@1.0.0',
    SubmittedBy: { Email: 'WTang4@slb.com', LookupValue: 'Wei Tang' }
  }
}, over || {});

const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'spi-'));

/* ---- the contract is the same one the manual paste path uses ------- */
const intake = fs.readFileSync(path.join(__dirname, '..', 'site', 'assets', 'foundry-intake.js'), 'utf8');
const block = (intake.match(/var STRUCTURE_FIELDS = \[([\s\S]*?)\];/) || [])[1] || '';
const theirs = (block.match(/'([a-z_]+)'/g) || []).map((x) => x.replace(/'/g, ''));
check('the importer validates the same thirteen fields as the manual paste path',
  theirs.length === 13 && theirs.join(',') === sp.STRUCTURE_FIELDS.join(','),
  'intake: ' + theirs.join(',') + ' | import: ' + sp.STRUCTURE_FIELDS.join(','));

/* ---- the same rule, expressed twice, must behave the same ---------- */
/* foundry-intake.js runs in the browser; load it with the window shim the server uses, so the
   two doors into the record store are compared rather than assumed to match. */
global.window = global.window || {};
require(path.join(__dirname, '..', 'site', 'assets', 'catalog-data.js'));
require(path.join(__dirname, '..', 'site', 'assets', 'foundry-intake.js'));
const intakeApi = global.window.SPARKLAB_FOUNDRY_INTAKE;

const chinese = Object.assign({}, FULL, {
  problem_statement: '每次固井结束后，现场工程师要把泵注数据复制到 Word 模板里。'
});
check('the manual paste path refuses a field written in Chinese',
  intakeApi.validateStructured(chinese).ok === false &&
  intakeApi.validateStructured(chinese).problems.join(' ').indexOf('not in English') >= 0,
  JSON.stringify(intakeApi.validateStructured(chinese).problems));
check('the import path refuses it too',
  sp.validate(chinese).ok === false &&
  sp.validate(chinese).problems.join(' ').indexOf('not in English') >= 0,
  JSON.stringify(sp.validate(chinese).problems));
check('and both name the field, so the author knows which one to redo',
  intakeApi.validateStructured(chinese).problems.join(' ').indexOf('problem_statement') >= 0 &&
  sp.validate(chinese).problems.join(' ').indexOf('problem_statement') >= 0);
/* The rule is blunt on purpose: a Chinese company or person name inside an otherwise English
   field is refused too. That is a real cost, and it is recorded here rather than hidden, so
   that if it turns out to be too strict the change is made knowingly rather than by accident. */
const properNoun = Object.assign({}, FULL, { current_state: 'Owned by 中海油 today' });
check('a Chinese proper noun in an English field is refused, and the author transliterates',
  intakeApi.validateStructured(properNoun).ok === false &&
  intakeApi.validateStructured(properNoun).problems.join(' ').indexOf('current_state') >= 0,
  JSON.stringify(intakeApi.validateStructured(properNoun).problems));
check('the English record still passes both', intakeApi.validateStructured(FULL).ok === true &&
  sp.validate(FULL).ok === true);

/* ---- validation ---------------------------------------------------- */
check('a complete record passes validation', sp.validate(FULL).ok === true, JSON.stringify(sp.validate(FULL).problems));
const half = Object.assign({}, FULL); delete half.risk;
check('a missing field fails and is named',
  sp.validate(half).ok === false && sp.validate(half).problems.join(' ').indexOf('risk') >= 0,
  JSON.stringify(sp.validate(half).problems));
const badGrade = Object.assign({}, FULL, { complexity: 'medium' });
check('a grade outside the four words fails', sp.validate(badGrade).ok === false,
  JSON.stringify(sp.validate(badGrade).problems));
check('a string of invalid JSON fails with a reason',
  sp.validate('{not json').ok === false && sp.validate('{not json').problems[0].indexOf('not valid JSON') >= 0);

/* ---- one person's drafts stay theirs -------------------------------- */
const d1 = dir();
sp.sync([item('1')], d1);
check('the author sees their draft', sp.mineFor(d1, 'WTang4').length === 1);
check('someone else does not', sp.mineFor(d1, 'LLi14').length === 0);
check('the address is compared, not the display name',
  sp.mineFor(d1, 'wtang4@slb.com').length === 1 && sp.identityKey('Wei Tang') === 'wei tang',
  sp.identityKey('WTang4@slb.com'));
check('an unidentified caller sees nothing', sp.mineFor(d1, null).length === 0);

/* ---- the same item is not imported twice ---------------------------- */
const d2 = dir();
const first = sp.sync([item('1')], d2);
const second = sp.sync([item('1')], d2);
check('the first pass adds it', first.added === 1 && first.updated === 0);
check('the second pass changes nothing', second.added === 0 && second.updated === 0 && second.unchanged === 1);
check('and there is still one draft', sp.loadDrafts(d2).drafts.length === 1);

/* ---- a source that changed under an unsubmitted draft --------------- */
const changed = item('1', { lastModifiedDateTime: '2026-12-01T10:00:00Z' });
const third = sp.sync([changed], d2);
check('an edited source item updates the draft', third.updated === 1);
const afterChange = sp.loadDrafts(d2).drafts[0];
check('and the draft says its source moved',
  afterChange.source_updated === true, JSON.stringify(afterChange.source_updated));

/* ---- an invalid draft is kept, with reasons ------------------------- */
const d3 = dir();
const broken = item('2', { fields: Object.assign({}, item('2').fields, { StructuredJson: '{"overview":"only this"}' }) });
const s3 = sp.sync([broken], d3);
check('an invalid draft is counted as invalid', s3.invalid === 1, JSON.stringify(s3));
const kept = sp.loadDrafts(d3).drafts[0];
check('it is kept rather than dropped', !!kept && kept.valid === false);
check('and the reasons travel with it', Array.isArray(kept.problems) && kept.problems.length > 0,
  JSON.stringify(kept.problems));
/* It stays visible to its author, with the reasons, because a draft that silently vanished
   would look like the agent never wrote it. What it must never do is look submittable. */
const visible = sp.mineFor(d3, 'WTang4');
check('its author still sees it, so they know the agent wrote something', visible.length === 1,
  String(visible.length));
check('it is marked invalid, which is what stops the submit path',
  visible[0] && visible[0].valid === false, JSON.stringify(visible[0] && visible[0].valid));

/* ---- a draft that became a record is history ----------------------- */
const d4 = dir();
sp.sync([item('3')], d4);
const doc = sp.loadDrafts(d4);
doc.drafts[0].submitted_record = 'SLB-WEC-CHG-2026-0001';
sp.saveDraftsForTest ? sp.saveDraftsForTest(d4, doc) : fs.writeFileSync(path.join(d4, 'drafts.json'), JSON.stringify(doc, null, 2));
const s4 = sp.sync([item('3', { lastModifiedDateTime: '2026-12-05T09:00:00Z' })], d4);
check('a source change after submission is ignored', s4.submitted === 1 && s4.updated === 0,
  JSON.stringify(s4));
check('and the draft is no longer offered for review', sp.mineFor(d4, 'WTang4').length === 0);

/* ---- sources ------------------------------------------------------- */
const d5 = dir();
fs.writeFileSync(path.join(d5, 'items.json'), JSON.stringify({ items: [item('9')] }, null, 2));
(async () => {
  const fromFileSrc = await sp.fetchItems({ source: 'file:' + path.join(d5, 'items.json') });
  check('a file source yields items', fromFileSrc.items.length === 1 && fromFileSrc.items[0].item_id === '9');
  const noSource = await sp.fetchItems({ source: '' });
  check('no source configured is a reason, not a crash', noSource.items.length === 0 && !!noSource.skipped);
  const graph = await sp.fetchItems({ source: 'graph' });
  check('the graph source says it is not implemented rather than pretending',
    graph.items.length === 0 && String(graph.skipped).indexOf('not implemented') >= 0);

  /* An item with no id is not importable: the id is the de-duplication key. */
  const noId = await sp.fetchItems({ source: 'file:' + path.join(d5, 'items.json') });
  const dropped = sp.normaliseFileItem({ fields: { Title: 'no id' } });
  check('an item with no id is dropped', dropped === null);

  console.log('\n' + pass + '/' + (pass + fail) + ' checks passed');
  process.exit(fail ? 1 : 0);
})();
