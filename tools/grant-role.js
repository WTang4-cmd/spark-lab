/* Add a role to a person in the roster, and make sure the roster's role list names it.
   Usage: SPARKLAB_DATA_DIR=/var/lib/sparklab node tools/grant-role.js JGuo HR
   The admin page can only offer roles that roster._roles names; HR was missing there, so the
   role could not be granted through the page. This writes the same file the page writes, records
   the change in the audit trail, and prints the result. */
const fs = require('fs');
const path = require('path');
const dir = process.env.SPARKLAB_DATA_DIR || path.join(__dirname, '..', 'data');
const alias = process.argv[2];
const role = process.argv[3];
if (!alias || !role) {
  console.error('usage: node tools/grant-role.js <alias> <ROLE>');
  process.exit(1);
}
const file = path.join(dir, 'roles.json');
const roster = JSON.parse(fs.readFileSync(file, 'utf8'));
if (!Array.isArray(roster._roles)) roster._roles = [];
const hadRole = roster._roles.indexOf(role) >= 0;
if (!hadRole) roster._roles.push(role);
const person = roster[alias];
if (!person || alias.charAt(0) === '_') {
  console.error('no person "' + alias + '" in the roster. Aliases present: ' +
    Object.keys(roster).filter((k) => k.charAt(0) !== '_').join(', '));
  process.exit(1);
}
const before = Array.isArray(person.roles) ? person.roles.slice() : [];
if (before.indexOf(role) < 0) person.roles = before.concat(role);
const tmp = file + '.tmp-' + process.pid;
fs.writeFileSync(tmp, JSON.stringify(roster, null, 1) + '\n');
fs.renameSync(tmp, file);
const entry = {
  at: new Date().toISOString(), action: 'roles.grant', code: null,
  by: process.env.SPARKLAB_ACTOR || 'WTang4', field: 'role',
  from: before.join(',') || '(none)', to: (person.roles || []).join(',')
};
try {
  const auditFile = path.join(dir, 'audit.json');
  const list = JSON.parse(fs.readFileSync(auditFile, 'utf8'));
  list.push(entry);
  fs.writeFileSync(auditFile + '.tmp-' + process.pid, JSON.stringify(list.slice(-5000), null, 1) + '\n');
  fs.renameSync(auditFile + '.tmp-' + process.pid, auditFile);
} catch (e) { console.error('audit not written: ' + e.message); }
console.log(alias + ' roles: ' + (person.roles || []).join(',') + ' | _roles: ' + roster._roles.join(','));
console.log(hadRole ? 'the role was already in the vocabulary' : 'added "' + role + '" to the vocabulary');
