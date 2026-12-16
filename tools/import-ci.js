#!/usr/bin/env node
/* ============================================================================
   Import completed CI projects from a JSON list.

     SPARKLAB_DATA_DIR=/var/lib/sparklab SPARKLAB_IMPORT_ACTOR=WTang4 \
       node tools/import-ci.js /tmp/ci-import.json

   The list carries the code, the title, the CI ledger number and the savings. The records arrive
   at their final stage; no gate is asked to approve work that is already done, and no email is
   sent. A code that already exists is refused, not overwritten.
   ============================================================================ */
'use strict';

const fs = require('fs');
const path = require('path');

const file = process.argv[2];
if (!file) { console.error('usage: node tools/import-ci.js <file.json>'); process.exit(2); }

let data;
try { data = JSON.parse(fs.readFileSync(file, 'utf8')); }
catch (e) { console.error('cannot read ' + file + ': ' + e.message); process.exit(2); }

const store = require(path.join(__dirname, '..', 'store.js'));
const list = Array.isArray(data) ? data : (data.records || []);
const actor = process.env.SPARKLAB_IMPORT_ACTOR || 'WTang4';

store.importRecords(list, actor).then((out) => {
  console.log(JSON.stringify({ imported: out.imported.length, refused: out.refused }, null, 1));
  process.exit(out.refused.length ? 1 : 0);
}).catch((e) => { console.error(e.message); process.exit(1); });
