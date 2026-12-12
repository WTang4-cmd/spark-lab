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
        const body = [
          'From: ' + cfg.from,
          'To: ' + msg.recipients.join(', '),
          'Subject: ' + msg.subject,
          'Date: ' + new Date().toUTCString(),
          'MIME-Version: 1.0',
          'Content-Type: text/plain; charset=utf-8',
          '',
          msg.body,
          ''
        ].join('\r\n').replace(/^\./gm, '..');
        socket.write(body + '\r\n.\r\n');
        return;
      }
      if (step === 5) { step = 6; socket.write('QUIT\r\n'); return; }
      done();
    });
    socket.on('connect', () => { /* the banner arrives, handled by the same handler */ });
  });
}

/* Never throws into the caller: a notification that fails must not fail the submission. */
function mail(subject, body, recipients) {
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
  return send({ subject, body, to: to.slice(), recipients: to })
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
