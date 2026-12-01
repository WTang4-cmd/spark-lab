/* SharePoint import — the inbox, not the record.

   An employee describes an idea to a Copilot agent; the agent writes it into a SharePoint
   list; this module takes new items from that list and turns them into *drafts* for their
   author to review in Spark Lab. Nothing here decides anything. A draft becomes a record only
   when its author submits it through the ordinary record path, under their own identity.

   Two layers, deliberately separated:

     source   where the items come from. `file:` today, Graph after go-live. The process
              below does not know which it is talking to.
     process  validate, de-duplicate, store. This is the part with rules in it, so it is the
              part that is tested.

   Off unless SPARKLAB_SP_IMPORT=1. A failure to read a source is logged and skipped - an
   inbox that cannot be reached must never take the portal down with it. */
'use strict';
const fs = require('fs');
const path = require('path');

/* The same thirteen fields the manual paste path validates. Duplicated here rather than
   imported because foundry-intake.js is a browser module; the suite that tests this file
   asserts the two lists are identical, so they cannot drift apart silently. */
const STRUCTURE_FIELDS = [
  'overview', 'problem_statement', 'current_state', 'proposed_solution', 'business_value',
  'cost_reduction_potential', 'revenue_potential', 'expected_time_savings',
  'strategic_alignment', 'suggested_business_line', 'suggested_stage', 'complexity', 'risk'
];

/* Same rule as the manual paste path: a structured field is what the panel scores, so it
   has to be in the language the panel reads. Kept here as well because this module is the
   other door into the same record store. */
const NON_ENGLISH = /[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF]/;

const GRADES = {
  cost_reduction_potential: ['High', 'Medium', 'Low', 'Unknown'],
  revenue_potential: ['High', 'Medium', 'Low', 'Unknown'],
  complexity: ['High', 'Medium', 'Low', 'Unknown'],
  risk: ['High', 'Medium', 'Low', 'Unknown']
};

/* Mirrors validateStructured in foundry-intake.js: every field present and non-empty, every
   grade one of four words. A draft that fails is kept and shown with its reasons, never
   dropped and never repaired - a repaired draft is a record the author did not write. */
function validate(structured) {
  const problems = [];
  let payload = structured;
  if (typeof payload === 'string') {
    try { payload = JSON.parse(payload); }
    catch (e) { return { ok: false, problems: ['StructuredJson is not valid JSON: ' + e.message], value: null }; }
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, problems: ['StructuredJson is not an object'], value: null };
  }
  const missing = STRUCTURE_FIELDS.filter((k) => !(k in payload) || payload[k] === null || String(payload[k]).trim() === '');
  if (missing.length) problems.push('missing or empty fields: ' + missing.join(', '));
  STRUCTURE_FIELDS.forEach((k) => {
    const v = payload[k];
    if (typeof v === 'string' && NON_ENGLISH.test(v)) {
      problems.push(k + ' is not in English - regenerate it or retype it in English');
    }
  });
  Object.keys(GRADES).forEach((k) => {
    if (k in payload && GRADES[k].indexOf(String(payload[k])) < 0) {
      problems.push(k + ' must be ' + GRADES[k].join(', ') + ' - got "' + payload[k] + '"');
    }
  });
  return { ok: problems.length === 0, problems, value: payload };
}

/* ---------------------------------------------------------------- identity ---
   The list stores a person; the portal knows a session identity. Both reduce to the same
   thing here: the local part of the address, lower case. A record's author is still the
   session, never the list: the list only decides whose inbox the draft appears in. */
function identityKey(value) {
  const s = String(value == null ? '' : value).trim().toLowerCase();
  if (!s) return '';
  const at = s.indexOf('@');
  return at > 0 ? s.slice(0, at) : s;
}

/* ---------------------------------------------------------------- sources --- */
function fromFile(spec) {
  const file = String(spec).replace(/^file:/, '');
  const raw = fs.readFileSync(file, 'utf8');
  const doc = JSON.parse(raw);
  const items = Array.isArray(doc) ? doc : (Array.isArray(doc.items) ? doc.items : []);
  return items.map(normaliseFileItem).filter(Boolean);
}

/* The shape a Graph item would arrive in, so the file source is a rehearsal rather than a
   different thing: fields{} with the list's column names, and a person column that carries
   an Email. */
function normaliseFileItem(it) {
  if (!it || typeof it !== 'object') return null;
  const f = it.fields && typeof it.fields === 'object' ? it.fields : it;
  const itemId = String(it.id || it.item_id || f.ItemId || '').trim();
  if (!itemId) return null;
  const person = f.SubmittedBy && typeof f.SubmittedBy === 'object' ? f.SubmittedBy : null;
  const email = person ? (person.Email || person.email || '') : (f.SubmittedByEmail || '');
  return {
    item_id: itemId,
    title: String(f.Title || it.title || '').trim(),
    source_text: String(f.SourceText || '').trim(),
    structured: f.StructuredJson != null ? f.StructuredJson : (f.structured || null),
    agent_version: String(f.AgentVersion || '').trim(),
    submitted_by: String(email || '').trim(),
    modified_at: String(it.lastModifiedDateTime || it.modified_at || new Date().toISOString())
  };
}

async function fetchItems(options) {
  const opts = options || {};
  const source = opts.source || process.env.SPARKLAB_SP_SOURCE || '';
  if (!source) return { items: [], skipped: 'no source configured' };
  if (source.indexOf('file:') === 0) return { items: fromFile(source) };
  if (source === 'graph' || source.indexOf('graph:') === 0) {
    /* Deliberately unimplemented until the permission exists. Returning an empty list with a
       reason is better than a half-written Graph client that fails in a way nobody expects. */
    return { items: [], skipped: 'graph source is not implemented yet' };
  }
  return { items: [], skipped: 'unknown source: ' + source };
}

/* ---------------------------------------------------------------- process --- */
function loadDrafts(dataDir) {
  const file = path.join(dataDir, 'drafts.json');
  if (!fs.existsSync(file)) return { version: 1, drafts: [] };
  try {
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Array.isArray(doc)) return { version: 1, drafts: doc };
    return { version: 1, drafts: Array.isArray(doc.drafts) ? doc.drafts : [] };
  } catch (e) { return { version: 1, drafts: [] }; }
}

function saveDrafts(dataDir, doc) {
  const file = path.join(dataDir, 'drafts.json');
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(doc, null, 2));
  fs.renameSync(tmp, file);
}

/* One pass. Returns a summary rather than logging everything itself, so the caller decides
   where it goes. */
function sync(items, dataDir, now) {
  const at = now ? new Date(now).toISOString() : new Date().toISOString();
  const doc = loadDrafts(dataDir);
  const byId = new Map(doc.drafts.map((d) => [String(d.item_id), d]));
  const summary = { seen: 0, added: 0, updated: 0, unchanged: 0, invalid: 0, submitted: 0 };

  /* Accepts either shape: normalised items from fetchItems, or raw list items with a fields
     object. The caller should not have to know which. */
  (items || []).map((it) => (it && it.fields ? normaliseFileItem(it) : it)).filter(Boolean).forEach((it) => {
    summary.seen++;
    const existing = byId.get(String(it.item_id));
    const check = validate(it.structured);
    if (existing && existing.submitted_record) {
      /* A draft that became a record is history. The list changing afterwards does not
         rewrite it - the record is the record. */
      summary.submitted++;
      return;
    }
    const next = {
      item_id: String(it.item_id),
      title: it.title,
      source_text: it.source_text,
      structured: check.value || null,
      valid: check.ok,
      problems: check.problems,
      agent_version: it.agent_version,
      submitted_by: it.submitted_by,
      source_modified_at: it.modified_at,
      imported_at: existing ? existing.imported_at : at,
      updated_at: at,
      submitted_record: existing ? existing.submitted_record || null : null
    };
    if (!check.ok) summary.invalid++;
    if (!existing) {
      byId.set(next.item_id, next);
      summary.added++;
      return;
    }
    /* The source changed under an unsubmitted draft: update it and say so, so the author
       knows to look again rather than trusting what they read yesterday. */
    const changed = existing.source_modified_at !== next.source_modified_at ||
      existing.structured === null && next.structured !== null;
    if (changed) {
      next.source_updated = true;
      summary.updated++;
    } else {
      summary.unchanged++;
      next.source_updated = existing.source_updated === true;
    }
    byId.set(next.item_id, next);
  });

  saveDrafts(dataDir, { version: 1, drafts: Array.from(byId.values()) });
  return summary;
}

/* Drafts for one person. The comparison is on the address, not the display name. */
function mineFor(dataDir, actor) {
  const key = identityKey(actor);
  if (!key) return [];
  const doc = loadDrafts(dataDir);
  return doc.drafts.filter((d) => !d.submitted_record && identityKey(d.submitted_by) === key);
}

module.exports = { STRUCTURE_FIELDS, GRADES, validate, identityKey, fetchItems, sync, mineFor,
  loadDrafts, normaliseFileItem };
