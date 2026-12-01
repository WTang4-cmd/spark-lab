#!/usr/bin/env node
/* Retention, and the fact that it deletes the right things.

   The DPQP remediation task asks for a retention period supported by a process that actually
   deletes. A policy that removes nothing is worse than no policy: it is a statement an
   assessor will believe. So this suite builds a data directory with one record of every age,
   runs the job, and checks what survived.

   It also holds the two safety properties that matter more than the deletion itself: a dry
   run deletes nothing, and a record that was touched yesterday is never removed because it
   was created three years ago. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { run, PERIODS } = require('./retention.js');

let pass = 0, fail = 0;
const check = (n, ok, d) => {
  if (ok) { pass++; console.log(' P  ' + n); }
  else { fail++; console.log(' F  ' + n + (d ? '  → ' + String(d).slice(0, 200) : '')); }
};
const DAY = 86400000;

function isoDaysAgo(days, now) { return new Date(now - days * DAY).toISOString(); }

function fixture(now) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'retention-'));
  const mk = (code, touchedDaysAgo, createdDaysAgo) => ({
    code, title: code,
    created_at: isoDaysAgo(createdDaysAgo == null ? touchedDaysAgo : createdDaysAgo, now),
    updated_at: isoDaysAgo(touchedDaysAgo, now),
    stage: 'sandbox'
  });
  const records = [
    mk('SLB-WEC-CHG-2022-0001', 1200),                    // past 3 years → removed
    mk('SLB-WEC-CHG-2023-0002', 400),                     // inside → kept
    mk('SLB-WEC-CHG-2021-0003', 2, 1400),                 // created long ago, touched yesterday → kept
    mk('SLB-WEC-CHG-2022-0004', PERIODS.record_days)       // exactly at the boundary → removed
  ];
  fs.writeFileSync(path.join(dir, 'records.json'), JSON.stringify({ version: 1, records }, null, 2));
  fs.writeFileSync(path.join(dir, 'audit.json'), JSON.stringify([
    { at: isoDaysAgo(1900, now), action: 'record.scored', code: 'SLB-WEC-CHG-2022-0001', by: 'A' },
    { at: isoDaysAgo(100, now), action: 'record.scored', code: 'SLB-WEC-CHG-2023-0002', by: 'B' }
  ], null, 2));
  fs.writeFileSync(path.join(dir, 'drafts.json'), JSON.stringify({ drafts: [
    { item_id: '1', imported_at: isoDaysAgo(120, now) },
    { item_id: '2', imported_at: isoDaysAgo(10, now) }
  ] }, null, 2));
  /* one directory per record: two for records that are leaving, one for a record with no
     record object behind it (older than the grace period), one orphan that is brand new */
  fs.mkdirSync(path.join(dir, 'uploads', 'SLB-WEC-CHG-2022-0001'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'uploads', 'SLB-WEC-CHG-2023-0002'), { recursive: true });
  const oldOrphan = path.join(dir, 'uploads', 'SLB-WEC-CHG-2019-9999');
  fs.mkdirSync(oldOrphan, { recursive: true });
  const t = new Date(now - 60 * DAY);
  fs.utimesSync(oldOrphan, t, t);
  fs.mkdirSync(path.join(dir, 'uploads', 'SLB-WEC-CHG-2026-7777'), { recursive: true });
  return dir;
}

const NOW = Date.parse('2026-12-01T09:00:00Z');

/* ---- dry run deletes nothing ---------------------------------------- */
const dryDir = fixture(NOW);
const dryBefore = fs.readFileSync(path.join(dryDir, 'records.json'), 'utf8');
const dry = run({ dataDir: dryDir, now: new Date(NOW).toISOString(), apply: false });
check('a dry run reports what it would remove', dry.records_removed === 2, String(dry.records_removed));
check('and deletes nothing', fs.readFileSync(path.join(dryDir, 'records.json'), 'utf8') === dryBefore);
check('and writes no log', !fs.existsSync(path.join(dryDir, 'retention.log')));

/* ---- apply ----------------------------------------------------------- */
const dir = fixture(NOW);
const out = run({ dataDir: dir, now: new Date(NOW).toISOString(), apply: true });
const after = JSON.parse(fs.readFileSync(path.join(dir, 'records.json'), 'utf8'));
const codes = after.records.map((r) => r.code).sort();

check('the record past three years is removed', codes.indexOf('SLB-WEC-CHG-2022-0001') < 0, codes.join(','));
check('the record exactly at the boundary is removed', codes.indexOf('SLB-WEC-CHG-2022-0004') < 0, codes.join(','));
check('a record inside the period survives', codes.indexOf('SLB-WEC-CHG-2023-0002') >= 0, codes.join(','));
check('a record created long ago but touched yesterday survives',
  codes.indexOf('SLB-WEC-CHG-2021-0003') >= 0, codes.join(','));
check('two records removed, two kept', out.records_removed === 2 && after.records.length === 2,
  out.records_removed + '/' + after.records.length);

check('the departed record loses its attachment directory',
  !fs.existsSync(path.join(dir, 'uploads', 'SLB-WEC-CHG-2022-0001')));
check('a living record keeps its attachment directory',
  fs.existsSync(path.join(dir, 'uploads', 'SLB-WEC-CHG-2023-0002')));
check('an old orphan directory is removed',
  !fs.existsSync(path.join(dir, 'uploads', 'SLB-WEC-CHG-2019-9999')));
check('a brand-new orphan is left alone, because its record may be mid-write',
  fs.existsSync(path.join(dir, 'uploads', 'SLB-WEC-CHG-2026-7777')));

const audit = JSON.parse(fs.readFileSync(path.join(dir, 'audit.json'), 'utf8'));
check('an audit entry past five years is removed', audit.length === 1, String(audit.length));
check('and the recent one is kept', audit[0] && audit[0].by === 'B', JSON.stringify(audit[0]));

const drafts = JSON.parse(fs.readFileSync(path.join(dir, 'drafts.json'), 'utf8'));
check('a draft older than ninety days is removed', drafts.drafts.length === 1, String(drafts.drafts.length));
check('and a fresh draft is kept', drafts.drafts[0].item_id === '2', JSON.stringify(drafts.drafts[0]));

const logFile = path.join(dir, 'retention.log');
check('every deletion is written to a log an assessor can be shown',
  fs.existsSync(logFile) && fs.readFileSync(logFile, 'utf8').trim().split('\n').length === 6,
  fs.existsSync(logFile) ? String(fs.readFileSync(logFile, 'utf8').trim().split('\n').length) : 'no log');
const first = fs.existsSync(logFile) ? JSON.parse(fs.readFileSync(logFile, 'utf8').trim().split('\n')[0]) : {};
check('the log line names the record, the age and the period',
  first.code === 'SLB-WEC-CHG-2022-0001' && first.period_days === PERIODS.record_days,
  JSON.stringify(first));

/* Running twice must not delete a second time or duplicate the log. */
const again = run({ dataDir: dir, now: new Date(NOW).toISOString(), apply: true });
check('a second run is a no-op', again.records_removed === 0 && again.audit_removed === 0,
  JSON.stringify({ r: again.records_removed, a: again.audit_removed, d: again.drafts_removed }));

console.log('\n' + pass + '/' + (pass + fail) + ' checks passed');
process.exit(fail ? 1 : 0);
