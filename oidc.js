'use strict';
/* ============================================================================
   OpenID Connect, application side. Zero dependencies.

   This is the client half of the flow IT described: /authorize, /token, /logout,
   with PKCE and a signed session cookie. It is deliberately conservative in what
   it accepts:

     - the ID token signature is verified against the tenant's published keys,
       not merely decoded. A decoded token is a claim someone wrote;
     - aud must be this client, iss must be this tenant, exp must be in the
       future, and the nonce must be the one we sent;
     - state is compared against a short-lived cookie set at /auth/login, which
       is what makes the callback un-forgeable;
     - the session cookie is HMAC-signed, HttpOnly, SameSite=Lax, and Secure when
       the callback was https.

   None of this is optional politeness. Each item is a way an SSO integration is
   commonly broken while still appearing to work.
   ========================================================================== */

const crypto = require('crypto');
const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');

const SESSION_COOKIE = 'sparklab_session';
const TRANSIENT_COOKIE = 'sparklab_oidc';
const SESSION_SECONDS = 8 * 60 * 60;
const TRANSIENT_SECONDS = 10 * 60;

function b64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64url(str) {
  return Buffer.from(String(str).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}
function random(n) { return b64url(crypto.randomBytes(n)); }

function parseCookies(header) {
  const out = {};
  String(header || '').split(';').forEach((part) => {
    const i = part.indexOf('=');
    if (i < 0) return;
    const k = part.slice(0, i).trim();
    if (k) out[k] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}

function request(url, options, body) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const lib = u.protocol === 'http:' ? http : https;
    const req = lib.request({
      method: options.method || 'GET',
      hostname: u.hostname,
      port: u.port || undefined,
      path: u.pathname + u.search,
      headers: options.headers || {}
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    req.setTimeout(10000, () => req.destroy(new Error('identity provider timed out')));
    if (body) req.write(body);
    req.end();
  });
}

/* The signing key for session cookies. It must survive a restart, or every
   sign-in breaks when the process restarts - so it is read from the environment
   when given, and otherwise created once and kept beside the records. */
function sessionSecret(dataDir) {
  if (process.env.SPARKLAB_SESSION_SECRET) return process.env.SPARKLAB_SESSION_SECRET;
  const file = path.join(dataDir, 'session-secret');
  try {
    const existing = fs.readFileSync(file, 'utf8').trim();
    if (existing.length >= 32) return existing;
  } catch (e) { /* not there yet */ }
  const made = crypto.randomBytes(32).toString('hex');
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(file, made, { mode: 0o600 });
  } catch (e) { /* in-memory only; sessions will not survive a restart */ }
  return made;
}

function createOidc(config, dataDir) {
  const secret = sessionSecret(dataDir);
  let discovery = null;
  let jwks = null;

  function sign(payload) {
    const body = b64url(JSON.stringify(payload));
    const mac = b64url(crypto.createHmac('sha256', secret).update(body).digest());
    return body + '.' + mac;
  }
  function verify(token) {
    if (typeof token !== 'string' || token.indexOf('.') < 0) return null;
    const [body, mac] = token.split('.');
    const expect = b64url(crypto.createHmac('sha256', secret).update(body).digest());
    /* timing-safe: a byte-by-byte comparison leaks how much of the tag matched */
    if (!mac || mac.length !== expect.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expect))) return null;
    try {
      const payload = JSON.parse(fromB64url(body).toString('utf8'));
      if (!payload.exp || payload.exp * 1000 < Date.now()) return null;
      return payload;
    } catch (e) { return null; }
  }

  async function discover() {
    if (discovery) return discovery;
    const url = config.issuer.replace(/\/$/, '') + '/.well-known/openid-configuration';
    const res = await request(url, {});
    if (res.status !== 200) throw new Error('discovery returned ' + res.status);
    discovery = JSON.parse(res.body);
    if (!discovery.authorization_endpoint || !discovery.token_endpoint) {
      throw new Error('discovery document is missing its endpoints');
    }
    return discovery;
  }

  async function keys() {
    if (jwks) return jwks;
    const d = await discover();
    const res = await request(d.jwks_uri, {});
    if (res.status !== 200) throw new Error('jwks returned ' + res.status);
    jwks = JSON.parse(res.body).keys || [];
    return jwks;
  }

  /* Verify an ID token properly: signature against the published keys, then the
     three claims that make it ours. */
  async function verifyIdToken(idToken, expectedNonce) {
    const parts = String(idToken || '').split('.');
    if (parts.length !== 3) throw new Error('id_token is not a signed JWT');
    const header = JSON.parse(fromB64url(parts[0]).toString('utf8'));
    const claims = JSON.parse(fromB64url(parts[1]).toString('utf8'));
    const signature = fromB64url(parts[2]);

    if (header.alg !== 'RS256') throw new Error('unexpected signing algorithm ' + header.alg);

    let list = await keys();
    let jwk = list.find((k) => k.kid === header.kid);
    if (!jwk) { jwks = null; list = await keys(); jwk = list.find((k) => k.kid === header.kid); }
    if (!jwk) throw new Error('the signing key is not published by this tenant');

    const key = crypto.createPublicKey({ key: { kty: 'RSA', n: jwk.n, e: jwk.e }, format: 'jwk' });
    const ok = crypto.createVerify('RSA-SHA256')
      .update(parts[0] + '.' + parts[1])
      .verify(key, signature);
    if (!ok) throw new Error('id_token signature does not verify');

    const now = Math.floor(Date.now() / 1000);
    if (claims.iss && String(claims.iss).replace(/\/$/, '') !== config.issuer.replace(/\/$/, '')) {
      throw new Error('id_token was issued by ' + claims.iss);
    }
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (aud.indexOf(config.client_id) < 0) throw new Error('id_token was not issued for this application');
    if (!claims.exp || claims.exp < now - 60) throw new Error('id_token has expired');
    if (expectedNonce && claims.nonce !== expectedNonce) throw new Error('id_token nonce does not match the request');

    return claims;
  }

  function setCookie(name, value, maxAge, secure) {
    return name + '=' + encodeURIComponent(value) +
      '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + maxAge + (secure ? '; Secure' : '');
  }

  function isSecure(req) {
    return (req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https' ||
           !!(req.socket && req.socket.encrypted);
  }

  /* ---------------------------------------------------------------- /login -- */
  async function loginUrl(req) {
    const d = await discover();
    const state = random(24);
    const nonce = random(24);
    const verifier = random(48);
    const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
    const secure = isSecure(req);

    const transient = sign({ state, nonce, verifier, exp: Math.floor(Date.now() / 1000) + TRANSIENT_SECONDS });
    const url = d.authorization_endpoint +
      '?response_type=code' +
      '&client_id=' + encodeURIComponent(config.client_id) +
      '&redirect_uri=' + encodeURIComponent(config.redirect_uri) +
      '&scope=' + encodeURIComponent(config.scopes) +
      '&state=' + encodeURIComponent(state) +
      '&nonce=' + encodeURIComponent(nonce) +
      '&code_challenge=' + encodeURIComponent(challenge) +
      '&code_challenge_method=S256' +
      '&response_mode=query';

    return { url, cookie: setCookie(TRANSIENT_COOKIE, transient, TRANSIENT_SECONDS, secure) };
  }

  /* ------------------------------------------------------------- /callback -- */
  async function handleCallback(req, query) {
    const cookies = parseCookies(req.headers.cookie);
    const transient = verify(cookies[TRANSIENT_COOKIE]);
    if (!transient) {
      /* Two causes produce the same symptom, and only one of them is time. The
         other is starting the sign-in on a different host name than the one the
         callback is registered under - cookies do not cross host names, so
         127.0.0.1 and localhost are different places. Saying only 'expired' sends
         people looking at the clock. */
      let host = 'the registered address';
      try { host = new URL(config.redirect_uri).host; } catch (e) {}
      throw new Error('the sign-in attempt has expired, or it was started from a ' +
        'different address than the callback is registered under. Start again from ' + host + '.');
    }

    const state = query.get('state');
    if (!state || state !== transient.state) throw new Error('the sign-in response did not match the request');

    if (query.get('error')) {
      throw new Error(query.get('error_description') || query.get('error'));
    }
    const code = query.get('code');
    if (!code) throw new Error('the identity provider did not return a code');

    const d = await discover();
    const form = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: config.redirect_uri,
      client_id: config.client_id,
      client_secret: config.client_secret,
      code_verifier: transient.verifier,
      scope: config.scopes
    }).toString();

    const res = await request(d.token_endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        'content-length': Buffer.byteLength(form)
      }
    }, form);

    if (res.status !== 200) {
      let detail = res.body.slice(0, 200);
      try { detail = JSON.parse(res.body).error_description || detail; } catch (e) { /* keep the snippet */ }
      /* AADSTS7000215 is the single most common failure here, and Microsoft's own
         message is the clearest thing to show - it names the difference between
         the secret's Value and its Secret ID. Add where the value came from so
         the next step is obvious. */
      if (/AADSTS7000215/.test(res.body)) {
        throw new Error('the client secret does not match. What was configured must be the ' +
          'secret\'s Value column, not its Secret ID - and if the Value was not copied when the ' +
          'secret was created, it cannot be read again, so a new secret has to be created. (' + detail + ')');
      }
      throw new Error('the token exchange failed: ' + detail);
    }

    const tokens = JSON.parse(res.body);
    if (!tokens.id_token) throw new Error('the identity provider returned no id_token');

    const claims = await verifyIdToken(tokens.id_token, transient.nonce);

    /* The name the rest of the application sees. The part before @ is the alias,
       which is what the audit log and the record store already use. */
    const email = claims.preferred_username || claims.email || claims.upn || claims.unique_name || '';
    const actor = email ? String(email).split('@')[0] : (claims.sub || null);
    if (!actor) throw new Error('the id_token carried no usable name');

    /* The whole group list does not fit in a session cookie: a colleague in a hundred groups
       produced a Set-Cookie header of several kilobytes, and nginx refused the response with
       "upstream sent too big header" - a 502 at the callback that no one else saw. The door only
       checks the groups named in SPARKLAB_ALLOWED_GROUPS, so only those are kept. */
    const allowed = String(process.env.SPARKLAB_ALLOWED_GROUPS || '')
      .split(',').map((g) => g.trim().toLowerCase()).filter(Boolean);
    const groups = Array.isArray(claims.groups)
      ? claims.groups.filter((g) => allowed.indexOf(String(g).toLowerCase()) >= 0)
      : [];
    const session = sign({
      sub: claims.sub,
      email,
      name: claims.name || null,
      actor,
      /* Group membership, when the application is configured to emit it. The portal decides who
         may come in from this, rather than from "has a corporate email", which everybody has. */
      groups,
      exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS
    });

    return {
      actor,
      email,
      cookie: setCookie(SESSION_COOKIE, session, SESSION_SECONDS, isSecure(req)),
      clearTransient: setCookie(TRANSIENT_COOKIE, '', 0, isSecure(req))
    };
  }

  /* Who is making this request, according to the session cookie. */
  function sessionFromRequest(req) {
    const cookies = parseCookies(req.headers.cookie);
    const held = verify(cookies[SESSION_COOKIE]);
    if (!held) return null;
    return { actor: held.actor, email: held.email, name: held.name,
      groups: Array.isArray(held.groups) ? held.groups : [], source: 'oidc-session' };
  }

  async function logoutUrl(req) {
    const secure = isSecure(req);
    let url = null;
    try {
      const d = await discover();
      if (d.end_session_endpoint) {
        const back = config.post_logout_redirect_uri || (new URL(config.redirect_uri)).origin + '/';
        url = d.end_session_endpoint + '?post_logout_redirect_uri=' + encodeURIComponent(back);
      }
    } catch (e) { /* sign out locally even if the provider cannot be reached */ }
    return { url, clear: setCookie(SESSION_COOKIE, '', 0, secure) };
  }

  return { loginUrl, handleCallback, sessionFromRequest, logoutUrl, verifyIdToken, SESSION_COOKIE };
}

module.exports = { createOidc, SESSION_COOKIE };
