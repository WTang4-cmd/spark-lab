#!/usr/bin/env node
/* Put the demonstration records into a fresh record store.
 *
 *   sudo node tools/seed-demo.js              # seed an empty store
 *   sudo node tools/seed-demo.js --force      # replace whatever is there
 *   node tools/seed-demo.js --dir /tmp/x      # somewhere else
 *
 * The point of this file is the demonstration, not the product: three records that show a queue,
 * a running experiment and a recorded No. Every name in them is invented, so a seeded portal never
 * shows a colleague's idea or a real person's score.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const force = args.includes('--force');
const dirFlag = args.indexOf('--dir');
const target = dirFlag >= 0 ? args[dirFlag + 1]
  : (process.env.SPARKLAB_DATA_DIR || '/var/lib/sparklab');

const seedDir = path.join(__dirname, '..', 'deploy', 'demo');
const recordsSeed = path.join(seedDir, 'records.json');
const rolesSeed = path.join(seedDir, 'roles.json');

function die(msg) { console.error('  ' + msg); process.exit(1); }

if (!fs.existsSync(recordsSeed)) die('No seed at ' + recordsSeed);
if (!fs.existsSync(target)) die('No data directory at ' + target + ' (is the service installed?)');

const recordsFile = path.join(target, 'records.json');
const rolesFile = path.join(target, 'roles.json');

/* Refuse to overwrite a store that has work in it. Seeding is for a fresh install; running it on
   a live portal would delete somebody's submission, and no flag should make that easy by accident. */
if (fs.existsSync(recordsFile) && !force) {
  let existing = [];
  try { existing = (JSON.parse(fs.readFileSync(recordsFile, 'utf8')).records) || []; } catch (e) { existing = []; }
  if (existing.length) {
    die('The store already holds ' + existing.length + ' record(s). Use --force to replace them.');
  }
}

fs.copyFileSync(recordsSeed, recordsFile);
if (fs.existsSync(rolesSeed) && (!fs.existsSync(rolesFile) || force)) {
  fs.copyFileSync(rolesSeed, rolesFile);
}

const seeded = JSON.parse(fs.readFileSync(recordsFile, 'utf8')).records || [];
console.log('  seeded ' + seeded.length + ' records into ' + target);
for (const r of seeded) {
  console.log('    ' + r.code + '  ' + r.stage.padEnd(12) + r.title);
}
console.log('  restart the service to pick them up:  sudo systemctl restart sparklab');
