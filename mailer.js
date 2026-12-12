/* ============================================================================
   Spark Lab — notification email

   Zero dependencies: a small SMTP client over a socket, because the only thing this application
   needs is "put one plain-text message in front of a few people". A library would add a dependency
   tree to an application whose whole argument is that it has none.

   The relay is the internal one (smtp.mail.slb.com:25), which accepts mail from this server without
   authentication. Everything here is optional: with no SMTP_HOST configured, mail() does nothing and
   says so once, rather than failing quietly on every send.
   ============================================================================ */
'use strict';

const net = require('net');

function config() {
  return {
    host: process.env.SPARKLAB_SMTP_HOST || '',
    port: Number(process.env.SPARKLAB_SMTP_PORT || 25),
    from: process.env.SPARKLAB_MAIL_FROM || '',
    enabled: !!(process.env.SPARKLAB_SMTP_HOST && process.env.SPARKLAB_MAIL_FROM)
  };
}

let toldOnce = false;

/* One conversation: EHLO, MAIL FROM, RCPT TO (one per recipient), DATA. The protocol is old and
   small enough to speak directly. */
function send(msg) {
  const cfg = config();
  return new Promise((resolve, reject) => {
    const socket = net.connect(cfg.port, cfg.host);
    let step = 0;
    let buffer = '';
    const done = (err) => { try { socket.end(); } catch (e) { /* already closed */ } err ? reject(err) : resolve(); };
    socket.setTimeout(15000, () => done(new Error('the relay did not answer in time')));
    socket.on('error', done);
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      if (!/\r?\n$/.test(buffer)) return;
      const reply = buffer.trim();
      buffer = '';
      const code = Number(reply.slice(0, 3));
      if (code >= 400) return done(new Error('relay said: ' + reply.split('\n').pop()));
      if (step === 0) { step = 1; socket.write('EHLO ' + (require('os').hostname() || 'sparklab') + '\r\n'); return; }
      if (step === 1) { step = 2; socket.write('MAIL FROM:<' + cfg.from + '>\r\n'); return; }
      if (step === 2) { step = 3; socket.write('RCPT TO:<' + msg.to.shift() + '>\r\n'); return; }
      if (step === 3) {
        if (msg.to.length) { socket.write('RCPT TO:<' + msg.to.shift() + '>\r\n'); return; }
        step = 4; socket.write('DATA\r\n'); return;
      }
      if (step === 4) {
        step = 5;
        const boundary = 'sparklab-' + Date.now().toString(36);
        /* Both parts, always: the HTML for the people who will see it, the text for the clients that
           refuse HTML and for anybody reading the raw message. An email that exists only as HTML is
           an email that cannot be read in half the places it lands. */
        const parts = [
          'From: ' + cfg.from,
          'To: ' + msg.recipients.join(', '),
          'Subject: ' + msg.subject,
          'Date: ' + new Date().toUTCString(),
          'MIME-Version: 1.0',
          'Content-Type: multipart/alternative; boundary="' + boundary + '"',
          '',
          '--' + boundary,
          'Content-Type: text/plain; charset=utf-8',
          'Content-Transfer-Encoding: 8bit',
          '',
          msg.body,
          '',
          '--' + boundary,
          'Content-Type: text/html; charset=utf-8',
          'Content-Transfer-Encoding: 8bit',
          '',
          msg.html || ('<pre style="font: 13px/1.5 Consolas,monospace">' +
            String(msg.body).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])) + '</pre>'),
          '',
          '--' + boundary + '--',
          ''
        ].join('\r\n').replace(/^\./gm, '..');
        socket.write(parts + '\r\n.\r\n');
        return;
      }
      if (step === 5) { step = 6; socket.write('QUIT\r\n'); return; }
      done();
    });
    socket.on('connect', () => { /* the banner arrives, handled by the same handler */ });
  });
}

/* Never throws into the caller: a notification that fails must not fail the submission. */
function mail(subject, body, recipients, html) {
  const cfg = config();
  const to = (recipients || []).filter(Boolean);
  if (!cfg.enabled) {
    if (!toldOnce) {
      toldOnce = true;
      console.log('  Mail        : off (set SPARKLAB_SMTP_HOST and SPARKLAB_MAIL_FROM to enable)');
    }
    return Promise.resolve(false);
  }
  if (!to.length) return Promise.resolve(false);
  return send({ subject, body, html, to: to.slice(), recipients: to })
    .then(() => true)
    .catch((e) => { console.log('  Mail failed : ' + e.message); return false; });
}

/* The startup banner asks this, so the answer is in the log rather than in a guess. */
function describe() {
  const cfg = config();
  return cfg.enabled
    ? 'on  ' + cfg.host + ':' + cfg.port + '  from ' + cfg.from
    : 'off (set SPARKLAB_SMTP_HOST and SPARKLAB_MAIL_FROM to enable)';
}

module.exports = { mail, config, describe };

/* ---------------------------------------------------------------------------
   The house format, in the shape the HSE notifications use: one centred table,
   a solid signal-blue header, the facts in a two-column table, one button, and
   a footer that says who sent it. Table layout and inline styles only - email
   clients have no grid, no flex, and drop most of a stylesheet.
   --------------------------------------------------------------------------- */
function layout(opts) {
  const brand = '#0014DC';
  const rows = (opts.rows || []).map(([k, v]) => (
    '<tr>' +
      '<td style="padding:10px 14px;border-bottom:1px solid #e6e9f2;font:600 11px/1.4 Arial,sans-serif;' +
        'letter-spacing:.08em;text-transform:uppercase;color:#6b7280;width:180px;vertical-align:top">' + esc(k) + '</td>' +
      '<td style="padding:10px 14px;border-bottom:1px solid #e6e9f2;font:400 13px/1.5 Arial,sans-serif;color:#0a1020">' + esc(v) + '</td>' +
    '</tr>'
  )).join('');
  const para = (opts.paragraphs || []).map((t) => (
    '<p style="margin:0 0 12px;font:400 13px/1.6 Arial,sans-serif;color:#374151">' + t + '</p>'
  )).join('');
  return '' +
  '<div align="center" style="background:#f2f5fb;padding:24px 12px">' +
    '<table cellspacing="0" cellpadding="0" width="640" style="border-collapse:collapse;background:#ffffff;' +
      'border:1px solid #e6e9f2">' +
      '<tr><td style="background:' + brand + ';padding:22px 26px">' +
        '<div style="font:700 11px/1 Arial,sans-serif;letter-spacing:.22em;text-transform:uppercase;color:#bfd0ff">SLB &middot; Well Construction</div>' +
        '<div style="margin-top:8px;font:700 22px/1.2 Arial,sans-serif;color:#ffffff">Spark Lab</div>' +
        (opts.kicker ? '<div style="margin-top:6px;font:400 12px/1.4 Arial,sans-serif;color:#dbe4ff">' + esc(opts.kicker) + '</div>' : '') +
      '</td></tr>' +
      '<tr><td style="padding:24px 26px 6px">' + para + '</td></tr>' +
      (rows ? '<tr><td style="padding:0 26px 8px"><table cellspacing="0" cellpadding="0" width="100%" ' +
        'style="border-collapse:collapse;border:1px solid #e6e9f2">' + rows + '</table></td></tr>' : '') +
      (opts.cta ? '<tr><td style="padding:18px 26px 6px">' +
        '<a href="' + esc(opts.cta.url) + '" style="display:inline-block;background:' + brand + ';color:#ffffff;' +
        'font:600 13px/1 Arial,sans-serif;text-decoration:none;padding:12px 20px">' + esc(opts.cta.label) + '</a>' +
        '</td></tr>' : '') +
      '<tr><td style="padding:18px 26px 24px">' +
        '<p style="margin:0;font:400 11px/1.6 Arial,sans-serif;color:#6b7280">' +
          'CHG WEC Spark Lab Team &middot; ' +
          '<a href="https://chg.portal.wec.slb.com" style="color:' + brand + ';text-decoration:none">chg.portal.wec.slb.com</a>' +
        '</p>' +
        '<p style="margin:6px 0 0;font:400 10.5px/1.6 Arial,sans-serif;color:#9aa3b2">' +
          'You receive this because you hold a role in the Spark Lab panel.</p>' +
      '</td></tr>' +
    '</table>' +
  '</div>';
}

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"]/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]
  ));
}

module.exports.layout = layout;
