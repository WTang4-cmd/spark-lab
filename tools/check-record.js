/* Read-only diagnostic: print one record's routing fields and who holds OUPSD.
   Usage: SPARKLAB_DATA_DIR=/var/lib/sparklab node tools/check-record.js 0191 */
const fs = require('fs');
const path = require('path');
const dir = process.env.SPARKLAB_DATA_DIR || path.join(__dirname, '..', 'data');
const suffix = process.argv[2] || '';
const records = JSON.parse(fs.readFileSync(path.join(dir, 'records.json'), 'utf8')).records;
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
  const v = rm[a];
  const held = Array.isArray(v) ? v : (v.roles || []);
  if (held.indexOf('OUPSD') >= 0) console.log('OUPSD holder', a, JSON.stringify(held));
});
