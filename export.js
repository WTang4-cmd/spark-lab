/* ============================================================================
   Spark Lab — a complete copy of the data, on demand

   The records live in one directory on the VM. Azure Backup is configured for the VM, but nobody
   has verified it and there is no second copy the application itself writes. This produces one
   tar.gz of the whole data directory, streamed, so the administrator can keep it somewhere else.

   No dependencies: tar is a 512-byte header per file, and gzip is in Node. A library would be
   another thing to audit for the one function that must keep working when everything else is down.
   ============================================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { Readable } = require('stream');

const BLOCK = 512;

/* Files that are secrets rather than data. A backup that leaks the session secret is a worse
   problem than the one it was meant to solve. */
const SKIP = new Set(['session-secret', 'oidc-secret', '.oidc-secret']);

function oct(value, width) {
  return value.toString(8).padStart(width - 1, '0') + '\0';
}

function header(name, size, mtime) {
  const b = Buffer.alloc(BLOCK, 0);
  b.write(name, 0, 100, 'utf8');
  b.write(oct(0o644, 8), 100, 8, 'ascii');
  b.write(oct(0, 8), 108, 8, 'ascii');
  b.write(oct(0, 8), 116, 8, 'ascii');
  b.write(oct(size, 12), 124, 12, 'ascii');
  b.write(oct(Math.floor(mtime / 1000), 12), 136, 12, 'ascii');
  b.fill(0x20, 148, 156);
  b.write('0', 156, 1, 'ascii');
  b.write('ustar\0', 257, 6, 'ascii');
  b.write('00', 263, 2, 'ascii');
  let sum = 0;
  for (let i = 0; i < BLOCK; i++) sum += b[i];
  b.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8, 'ascii');
  return b;
}

function walk(dir, rel, out) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  entries.forEach((ent) => {
    if (ent.name.startsWith('.DS_Store') || SKIP.has(ent.name)) return;
    const full = path.join(dir, ent.name);
    const name = rel ? rel + '/' + ent.name : ent.name;
    if (ent.isDirectory()) { walk(full, name, out); return; }
    if (!ent.isFile()) return;
    const st = fs.statSync(full);
    out.push({ full, name: name.slice(0, 100), size: st.size, mtime: st.mtimeMs });
  });
}

/* Returns a readable stream of the gzipped tar. Streamed rather than buffered: the directory grows
   with every photo and attachment, and a backup that fails once it is big is not a backup. */
function createExport(dir) {
  const files = [];
  walk(dir, '', files);

  function* pieces() {
    for (const f of files) {
      yield header(f.name, f.size, f.mtime);
      const fd = fs.openSync(f.full, 'r');
      try {
        const buf = Buffer.alloc(64 * 1024);
        let n, written = 0;
        while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
          written += n;
          yield Buffer.from(buf.subarray(0, n));
        }
        const rest = (BLOCK - (written % BLOCK)) % BLOCK;
        if (rest) yield Buffer.alloc(rest, 0);
      } finally { fs.closeSync(fd); }
    }
    yield Buffer.alloc(BLOCK, 0);
    yield Buffer.alloc(BLOCK, 0);
  }

  return Readable.from(pieces()).pipe(zlib.createGzip({ level: 6 }));
}

module.exports = { createExport };
