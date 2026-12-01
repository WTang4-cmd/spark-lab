#!/usr/bin/env node
/* Retention. The DPQP remediation task asks for a retention period that is "supported by
   appropriate processes, including automated deletion". This is that process: one rule set,
   one scheduled run, and a log line for every deletion so the answer to an assessor is a
   statement of fact rather than an intention.

   Periods (days), and why:

     1095  records, counted from the last change - three years covers one innovation from
           idea to a validated benefit, which is the longest a live record legitimately runs
     1825  audit entries - longer than the working data, because the trail records
           decisions rather than the person who made them
       90  unsubmitted drafts imported from the SharePoint list - a draft that has not been
           submitted in three months is not going to be

   Runs dry by default. The timer passes --apply. That is deliberate: a person typing the
   command should see what would go before it goes. */
'use strict';
const fs = require('fs');
const path = require('path');

const DAY = 86400000;

const PERIODS = {
  record_days: 1095,
  audit_days: 1825,
  draft_days: 90
};

function readJson(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    return fallback;
  }
}

function ageInDays(iso, now) {
  const t = Date.parse(String(iso || ''));
  if (!isFinite(t)) return null;
  return (now - t) / DAY;
}

/* A record is old when its last change is old. `created_at` is not used: a record that is
   still being worked on is not stale, whatever year it was created in. */
function lastTouched(record) {
  const candidates = [record.updated_at, record.created_at];
  const transitions = Array.isArray(record.transitions) ? record.transitions : [];
  transitions.forEach((t) => { if (t && t.at) candidates.push(t.at); });
  return candidates.filter(Boolean).sort().pop() || null;
}

function run(options) {
  const opts = options || {};
  const dataDir = opts.dataDir || process.env.SPARKLAB_DATA_DIR || path.join(__dirname, '..', 'data');
  const now = opts.now ? Date.parse(opts.now) : Date.now();
  const apply = opts.apply === true;
  const log = [];

  const summary = {
    now: new Date(now).toISOString(),
    apply: apply,
    records_removed: 0, uploads_removed: 0, audit_removed: 0, drafts_removed: 0,
    kept: { records: 0, audit: 0, drafts: 0 },
    errors: []
  };

  /* ---- records -------------------------------------------------------- */
  const recordsFile = path.join(dataDir, 'records.json');
  const doc = readJson(recordsFile, { version: 1, records: [] });
  const records = Array.isArray(doc.records) ? doc.records : [];
  const keep = [];
  const removedCodes = [];
  records.forEach((r) => {
    const touched = lastTouched(r);
    const age = ageInDays(touched, now);
    if (age !== null && age >= PERIODS.record_days) {
      summary.records_removed++;
      removedCodes.push(String(r.code || '?'));
      log.push({ at: new Date(now).toISOString(), kind: 'record', code: r.code || null,
        last_change: touched, age_days: Math.round(age), period_days: PERIODS.record_days });
    } else {
      summary.kept.records++;
      keep.push(r);
    }
  });
  if (apply && summary.records_removed) {
    try {
      fs.writeFileSync(recordsFile, JSON.stringify({ version: doc.version || 1, records: keep }, null, 2));
    } catch (e) { summary.errors.push('records: ' + e.message); }
  }

  /* ---- their photographs and attachments ------------------------------ */
  /* Stored as one directory per record code. A directory whose record is gone, and that is
     itself older than the grace period, is an orphan from a half-finished delete. */
  const uploadsDir = path.join(dataDir, 'uploads');
  const filesDir = path.join(dataDir, 'files');
  const killing = new Set(removedCodes);
  const liveCodes = new Set(keep.map((r) => String(r.code || '')));
  [uploadsDir, filesDir].forEach((dir) => {
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    entries.forEach((ent) => {
      if (!ent.isDirectory()) return;
      const code = ent.name;
      const gone = killing.has(code) || !liveCodes.has(code);
      if (!gone) return;
      const full = path.join(dir, code);
      let ageDays = 0;
      try { ageDays = (now - fs.statSync(full).mtimeMs) / DAY; } catch (e) { return; }
      /* An orphan gets a grace period so a record being written right now is never caught
         between its file appearing and its record landing. */
      if (!killing.has(code) && ageDays < 30) return;
      summary.uploads_removed++;
      log.push({ at: new Date(now).toISOString(), kind: path.basename(dir), code,
        age_days: Math.round(ageDays), reason: killing.has(code) ? 'record removed' : 'no record' });
      if (apply) {
        try { fs.rmSync(full, { recursive: true, force: true }); }
        catch (e) { summary.errors.push(path.basename(dir) + '/' + code + ': ' + e.message); }
      }
    });
  });

  /* ---- audit ----------------------------------------------------------- */
  const auditFile = path.join(dataDir, 'audit.json');
  const audit = readJson(auditFile, []);
  if (Array.isArray(audit)) {
    const kept = [];
    audit.forEach((e) => {
      const age = ageInDays(e && e.at, now);
      if (age !== null && age >= PERIODS.audit_days) {
        summary.audit_removed++;
      } else {
        summary.kept.audit++;
        kept.push(e);
      }
    });
    if (apply && summary.audit_removed) {
      try { fs.writeFileSync(auditFile, JSON.stringify(kept, null, 2)); }
      catch (e) { summary.errors.push('audit: ' + e.message); }
      /* One line for the whole audit trim rather than one per entry: the trail is the record
         of decisions, and the question an assessor asks is "did the trim run", not "which
         4,000 entries went". */
      log.push({ at: new Date(now).toISOString(), kind: 'audit', removed: summary.audit_removed,
        period_days: PERIODS.audit_days });
    }
  }

  /* ---- unsubmitted drafts --------------------------------------------- */
  const draftsFile = path.join(dataDir, 'drafts.json');
  const draftsDoc = readJson(draftsFile, null);
  if (draftsDoc) {
    const isArray = Array.isArray(draftsDoc);
    const list = isArray ? draftsDoc : (Array.isArray(draftsDoc.drafts) ? draftsDoc.drafts : []);
    const kept = [];
    list.forEach((d) => {
      const when = (d && (d.imported_at || d.updated_at || d.created_at)) || null;
      const age = ageInDays(when, now);
      if (age !== null && age >= PERIODS.draft_days) {
        summary.drafts_removed++;
        log.push({ at: new Date(now).toISOString(), kind: 'draft', code: (d && d.item_id) || null,
          age_days: Math.round(age), period_days: PERIODS.draft_days });
      } else {
        summary.kept.drafts++;
        kept.push(d);
      }
    });
    if (apply && summary.drafts_removed) {
      try {
        fs.writeFileSync(draftsFile, JSON.stringify(isArray ? kept : Object.assign({}, draftsDoc, { drafts: kept }), null, 2));
      } catch (e) { summary.errors.push('drafts: ' + e.message); }
    }
  }

  /* ---- the log an assessor can be shown -------------------------------- */
  if (apply && log.length) {
    try {
      fs.appendFileSync(path.join(dataDir, 'retention.log'),
        log.map((l) => JSON.stringify(l)).join('\n') + '\n');
    } catch (e) { summary.errors.push('log: ' + e.message); }
  }
  summary.log = log;
  return summary;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const apply = args.indexOf('--apply') >= 0;
  const nowArg = (args.find((a) => a.indexOf('--now=') === 0) || '').slice(6);
  const dirArg = (args.find((a) => a.indexOf('--data-dir=') === 0) || '').slice(11);
  const out = run({ apply, now: nowArg || undefined, dataDir: dirArg || undefined });
  console.log(JSON.stringify(out, null, 2));
  if (out.errors.length) process.exitCode = 1;
  else if (!apply && (out.records_removed + out.audit_removed + out.drafts_removed + out.uploads_removed)) {
    console.log('\nNothing was deleted. Re-run with --apply to delete.');
  }
}

module.exports = { run, PERIODS, lastTouched };
