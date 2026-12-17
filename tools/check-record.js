/* Read-only diagnostic.
   Usage:
     SPARKLAB_DATA_DIR=/var/lib/sparklab node tools/check-record.js            count, highest code, latest
     SPARKLAB_DATA_DIR=/var/lib/sparklab node tools/check-record.js 0191       routing fields for one record
*/
const fs = require('fs');
const path = require('path');
const dir = process.env.SPARKLAB_DATA_DIR || path.join(__dirname, '..', 'data');
const suffix = process.argv[2] || '';
const records = JSON.parse(fs.readFileSync(path.join(dir, 'records.json'), 'utf8')).records;

if (!suffix) {
  console.log('records', records.length);
  const year = new Date().getFullYear();
  const prefix = 'SLB-WEC-CHG-' + year + '-';
  let max = 0;
  records.forEach((r) => {
    const c = String(r.code || '');
    if (c.indexOf(prefix) === 0) {
      const n = parseInt(c.slice(prefix.length), 10);
      if (isFinite(n) && n > max) max = n;
    }
  });
  console.log('highest ' + year + ' code number', max);
  records.slice().sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
    .slice(0, 6)
    .forEach((r) => console.log(' ', r.code, '|', r.created_by, '|', r.stage, '|', r.status, '|', r.created_at));
  const roles = JSON.parse(fs.readFileSync(path.join(dir, 'roles.json'), 'utf8'));
  const rm = roles.roles || roles;
  console.log('people in roster', Object.keys(rm).filter((k) => k.charAt(0) !== '_').length);
  process.exit(0);
}

const x = records.find((r) => String(r.code).endsWith(suffix));
console.log('record', JSON.stringify({
  code: x && x.code, categories: x && x.categories, type: x && x.type,
  domain: x && x.domain, stage: x && x.stage, status: x && x.status,
  created_by: x && x.created_by, created_at: x && x.created_at
}));
const roles = JSON.parse(fs.readFileSync(path.join(dir, 'roles.json'), 'utf8'));
const rm = roles.roles || roles;
console.log('byang9:', JSON.stringify(rm.byang9 || null));
console.log('yliang2:', JSON.stringify(rm.yliang2 || null));
Object.keys(rm).forEach((a) => {
  if (a.charAt(0) === '_') return;
  const v = rm[a];
  const held = Array.isArray(v) ? v : (v.roles || []);
  if (held.indexOf('OUPSD') >= 0) console.log('OUPSD holder', a, JSON.stringify(held));
});
