#!/usr/bin/env node
/* ============================================================================
   Export every DSH conversation as readable Markdown

   DSH stores a session as many concatenated zstd frames, one per append. Node's
   decompressor stops at the first frame, so a 24 MB session reads back as a
   single header line - which is why this walks the frames itself.

   The output is meant to be read by a person without DSH installed: who said
   what, which file was changed, which command was run. Tool results are cut to
   a few lines; the full stream stays in the raw file beside it.

   Usage: node tools/export-sessions.js [outputDir]
   ============================================================================ */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');

const SRC = path.join(os.homedir(), '.dsh', 'sessions');
const OUT = process.argv[2] || path.join(os.homedir(), 'Desktop', 'dsh-conversations');

const MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]);

/* A session is a header frame followed by one frame per append. Splitting on the frame magic and
   decompressing each piece is what makes a 24 MB file readable; the streaming API stops after the
   first frame and quietly returns almost nothing. */
function decode(file) {
  const buf = fs.readFileSync(file);
  const offsets = [];
  let p = buf.indexOf(MAGIC, 0);
  while (p >= 0) { offsets.push(p); p = buf.indexOf(MAGIC, p + 4); }
  if (!offsets.length) return '';
  const parts = [];
  for (let i = 0; i < offsets.length; i++) {
    const end = i + 1 < offsets.length ? offsets[i + 1] : buf.length;
    try { parts.push(zlib.zstdDecompressSync(buf.slice(offsets[i], end))); } catch (e) { /* a torn frame */ }
  }
  return Buffer.concat(parts).toString('utf8');
}

const short = (s, n) => {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n) + ' …' : t;
};

const stamp = (ms) => {
  const d = new Date(ms || Date.now());
  const pad = (x) => String(x).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
    ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
};

function transcript(lines, meta) {
  const md = [];
  md.push('# ' + (meta.title || 'Conversation of ' + stamp(meta.createdAt)));
  md.push('');
  md.push('- started: ' + stamp(meta.createdAt));
  md.push('- folder: `' + (meta.cwd || '') + '`');
  md.push('- session: `' + (meta.id || '') + '`');
  md.push('');

  /* The event shape: every record has `time` and a `data` payload. Text lives in
     data.content[] as parts - a text part, a reasoning part, or an image reference. The first
     user message of a session is the system prompt, so it is labelled rather than numbered. */
  const partsText = (content) => {
    if (!Array.isArray(content)) return { text: '', images: 0 };
    let text = [];
    let images = 0;
    content.forEach((c) => {
      if (!c) return;
      if (c.type === 'text' && c.text) text.push(String(c.text));
      else if (c.type === 'reasoning' && c.text) text.push('_(thinking)_ ' + String(c.text));
      else if (c.type === 'image') images += 1;
    });
    return { text: text.join('\n\n'), images: images };
  };

  let turn = 0;
  let seenUser = false;

  lines.forEach((line) => {
    let e;
    try { e = JSON.parse(line); } catch (err) { return; }
    const d = e.data || {};
    const at = e.time;
    const item = d.message && d.message.content ? d.message.content : d.content;

    /* A later title replaces the first line rather than adding another one. */
    if (e.type === 'session/title' && (d.title || e.title)) {
      md[0] = '# ' + (d.title || e.title);
      return;
    }

    if (e.type === 'user/message') {
      const got = partsText(item);
      const body = got.text.trim();
      /* Three things arrive as user messages and none of them is the person typing: the system
         prompt at the start, the runtime snapshot the application re-sends, and skill or reminder
         blocks. Counting them as turns makes a transcript of sixty turns look like forty of
         boilerplate. */
      const isSystemPrompt = !seenUser && /^You are the Lead|^You are an AI|^You are a coding agent/.test(body);
      const isMachine = /^Current runtime context\./.test(body) ||
        /^<system-reminder>/.test(body) ||
        (/^<available_skills>/.test(body));
      seenUser = true;
      if (isMachine) return;
      if (isSystemPrompt) {
        md.push('> **Session context** (sent by the application, not typed by you) · ' + stamp(at));
        md.push('>');
        md.push('> ' + got.text.trim().split('\n').slice(0, 6).join('\n> ') + '\n> …');
        md.push('');
        return;
      }
      turn += 1;
      md.push('## ' + turn + '. You · ' + stamp(at));
      md.push('');
      if (got.text.trim()) md.push(got.text.trim());
      if (got.images) md.push('_(' + got.images + ' image' + (got.images === 1 ? '' : 's') + ' pasted)_');
      md.push('');
      return;
    }

    if (e.type === 'assistant/message') {
      const got = partsText(item);
      if (got.text.trim()) {
        /* Reasoning is kept but marked, because it is where the decisions are explained. */
        md.push(got.text.trim());
        md.push('');
      }
      return;
    }

    if (e.type === 'tool/call') {
      let args = d.arguments;
      if (typeof args === 'string') { try { args = JSON.parse(args); } catch (err) { args = {}; } }
      let detail = '';
      if (args && args.command) detail = short(args.command, 180);
      else if (args && (args.file_path || args.path)) detail = args.file_path || args.path;
      else if (args && args.query) detail = '“' + short(args.query, 120) + '”';
      else detail = short(JSON.stringify(args || {}), 140);
      md.push('- **' + (d.name || 'tool') + '** — ' + detail);
      return;
    }

    if (e.type === 'tool/result') {
      const got = partsText(d.message && d.message.content);
      const body = got.text.replace(/\s+/g, ' ').trim();
      if (body.length > 40) md.push('  └ `' + short(body, 220) + '`');
      return;
    }

    if (e.type === 'workspace/changes' || e.type === 'deliverables/presented') {
      const files = (d.changes || d.files || []).map((c) => c.path || c.file || c).filter(Boolean);
      if (files.length) md.push('- ' + (e.type === 'workspace/changes' ? 'changed: ' : 'presented: ') +
        files.slice(0, 12).map((f) => '`' + f + '`').join(', '));
    }
  });

  return md.join('\n');
}

(function main() {
  if (!fs.existsSync(SRC)) {
    console.error('No sessions at ' + SRC);
    process.exit(1);
  }
  fs.mkdirSync(OUT, { recursive: true });

  const index = [];
  let done = 0;

  fs.readdirSync(SRC).forEach((workspace) => {
    const wdir = path.join(SRC, workspace);
    if (!fs.statSync(wdir).isDirectory()) return;

    fs.readdirSync(wdir).forEach((session) => {
      const sdir = path.join(wdir, session);
      if (!fs.statSync(sdir).isDirectory()) return;
      const raw = path.join(sdir, 'session.v4.jsonl.zstd');
      if (!fs.existsSync(raw)) return;

      const text = decode(raw);
      const lines = text.split('\n').filter(Boolean);
      let meta = {};
      lines.forEach((l) => { try { const j = JSON.parse(l); if (j.type === 'session') meta = j; } catch (e) {} });

      const md = transcript(lines, meta);
      const name = (session.replace(/^session-/, '').slice(0, 8)) + '.md';
      const folder = path.join(OUT, workspace.replace(/^--|--$/g, ''));
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(path.join(folder, name), md);

      /* The raw file travels too: it is small, and it is the only thing that is not a rendering. */
      fs.copyFileSync(raw, path.join(folder, name.replace('.md', '.jsonl.zstd')));

      const messages = lines.filter((l) => l.indexOf('"user/message"') >= 0).length;
      index.push({ workspace: workspace, session: session, name: name, folder: path.basename(folder),
        started: meta.createdAt ? stamp(meta.createdAt) : '', cwd: meta.cwd || '',
        messages: messages, bytes: Buffer.byteLength(md) });
      done += 1;
      console.log('  ' + path.basename(folder) + '/' + name + '  ' + messages + ' messages, ' +
        Math.round(Buffer.byteLength(md) / 1024) + ' KB');
    });
  });

  index.sort((a, b) => String(a.started).localeCompare(String(b.started)));
  const lines = ['# DSH conversations', '',
    'Every conversation kept by DeepSeek Harness on this machine, as Markdown. The `.jsonl.zstd`',
    'beside each one is the raw session; the Markdown is a rendering of it that can be read without',
    'the application installed.', '',
    '| started | folder | file | messages |', '|---|---|---|---|'];
  index.forEach((r) => {
    lines.push('| ' + r.started + ' | ' + r.folder + ' | [' + r.name + '](' + r.folder + '/' + r.name + ') | ' + r.messages + ' |');
  });
  lines.push('');
  lines.push('Total: ' + index.length + ' conversations.');
  fs.writeFileSync(path.join(OUT, 'INDEX.md'), lines.join('\n'));

  console.log('\n  ' + done + ' conversations -> ' + OUT);
  console.log('  index: ' + path.join(OUT, 'INDEX.md'));
})();
