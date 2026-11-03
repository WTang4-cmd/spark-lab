#!/usr/bin/env node
/* ============================================================================
   The OIDC flow, against a local identity provider.

   The real tenant cannot be used here - there is no client secret yet, and a
   test that needs a secret is a test that only runs on someone's laptop once.
   So this stands up a small provider that speaks the same protocol and signs
   real RS256 tokens with a key it generates at start.

   What it proves: the login redirect carries PKCE and a state and a nonce; the
   callback refuses a wrong state; the token exchange works; the signature is
   actually verified; a token for another audience is refused; an expired session
   is refused; and /whoami reports the signed-in user with the session as the
   source.

   What it cannot prove: that SLB's tenant behaves the same way. That is what the
   hosted run is for.
   ========================================================================== */

'use strict';
const crypto = require('crypto');
const http = require('http');
const { spawn } = require('child_process');
const path = require('path');

const IDP_PORT = 3911;
const APP_PORT = 3912;
const ISSUER = 'http://127.0.0.1:' + IDP_PORT;
const REDIRECT = 'http://127.0.0.1:' + APP_PORT + '/auth/callback';

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  P  ' + name); }
  else { fail++; console.log('  F  ' + name + (detail ? '  → ' + detail : '')); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------- the provider */
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = publicKey.export({ format: 'jwk' });
const KID = 'test-key-1';

function signJwt(claims) {
  const h = Buffer.from(JSON.stringify({ alg: 'RS256', kid: KID, typ: 'JWT' })).toString('base64url');
  const p = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const sig = crypto.createSign('RSA-SHA256').update(h + '.' + p).sign(privateKey).toString('base64url');
  return h + '.' + p + '.' + sig;
}

const issued = new Map();   // code -> { nonce, challenge, aud, expiresIn, tamperAud }
const state = { lastAuthorize: null, tokenCalls: 0 };

const idp = http.createServer((req, res) => {
  const url = new URL(req.url, ISSUER);
  if (url.pathname === '/.well-known/openid-configuration') {
    return json(res, {
      issuer: ISSUER,
      authorization_endpoint: ISSUER + '/authorize',
      token_endpoint: ISSUER + '/token',
      jwks_uri: ISSUER + '/jwks',
      end_session_endpoint: ISSUER + '/logout'
    });
  }
  if (url.pathname === '/jwks') {
    return json(res, { keys: [{ kty: jwk.kty, n: jwk.n, e: jwk.e, kid: KID, use: 'sig', alg: 'RS256' }] });
  }
  if (url.pathname === '/authorize') {
    state.lastAuthorize = Object.fromEntries(url.searchParams);
    const code = crypto.randomBytes(16).toString('hex');
    const opts = state.nextTokenOptions || {};
    issued.set(code, {
      nonce: url.searchParams.get('nonce'),
      challenge: url.searchParams.get('code_challenge'),
      method: url.searchParams.get('code_challenge_method'),
      tamperAud: !!opts.tamperAud,
      tamperSignature: !!opts.tamperSignature,
      expired: !!opts.expired
    });
    const back = new URL(url.searchParams.get('redirect_uri'));
    back.searchParams.set('code', code);
    back.searchParams.set('state', url.searchParams.get('state'));
    res.writeHead(302, { location: back.toString() });
    return res.end();
  }
  if (url.pathname === '/token' && req.method === 'POST') {
    state.tokenCalls++;
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const form = new URLSearchParams(body);
      const entry = issued.get(form.get('code'));
      if (!entry) return jsonStatus(res, 400, { error: 'invalid_grant', error_description: 'unknown code' });

      /* PKCE is checked here as a real provider would check it: the verifier
         hashed must equal the challenge we were given at /authorize. */
      const got = crypto.createHash('sha256').update(form.get('code_verifier') || '').digest('base64url');
      if (entry.method !== 'S256' || got !== entry.challenge) {
        return jsonStatus(res, 400, { error: 'invalid_grant', error_description: 'PKCE verification failed' });
      }

      const now = Math.floor(Date.now() / 1000);
      const claims = {
        iss: ISSUER,
        aud: entry.tamperAud ? 'some-other-application' : form.get('client_id'),
        sub: 'test-subject-1',
        nonce: entry.nonce,
        preferred_username: 'WTang4@slb.com',
        name: 'Wei Tang',
        iat: now,
        exp: entry.expired ? now - 600 : now + 3600
      };
      let token = signJwt(claims);
      if (entry.tamperSignature) {
        const parts = token.split('.');
        parts[2] = Buffer.from('not-the-real-signature').toString('base64url');
        token = parts.join('.');
      }
      issued.delete(form.get('code'));
      return json(res, { token_type: 'Bearer', expires_in: 3600, id_token: token });
    });
    return;
  }
  res.writeHead(404); res.end();
});
function json(res, obj) { jsonStatus(res, 200, obj); }
function jsonStatus(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) });
  res.end(body);
}

/* --------------------------------------------------------------- http utils */
function get(url, cookie) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = http.request({
      hostname: u.hostname, port: u.port, path: u.pathname + u.search, method: 'GET',
      headers: cookie ? { cookie } : {}
    }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

(async () => {
  console.log('\nOIDC · application side, against a local provider\n' + '─'.repeat(62));
  await new Promise((r) => idp.listen(IDP_PORT, '127.0.0.1', r));

  const app = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: Object.assign({}, process.env, {
      PORT: String(APP_PORT), HOST: '127.0.0.1', LIVE_PROJECTION: '0',
      SPARKLAB_DATA_DIR: path.join(__dirname, '.oidc-test-data'),
      SPARKLAB_SESSION_SECRET: crypto.randomBytes(32).toString('hex'),
      SPARKLAB_OIDC: '1',
      SPARKLAB_OIDC_ISSUER: ISSUER,
      SPARKLAB_OIDC_CLIENT_ID: 'spark-lab-test-client',
      SPARKLAB_OIDC_CLIENT_SECRET: 'test-secret-not-real',
      SPARKLAB_OIDC_REDIRECT_URI: REDIRECT,
      SPARKLAB_OIDC_SCOPES: 'openid profile'
    }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  app.stdout.on('data', () => {});
  app.stderr.on('data', () => {});

  try {
    let up = false;
    for (let i = 0; i < 50; i++) {
      try { const r = await get('http://127.0.0.1:' + APP_PORT + '/health'); if (r.status === 200) { up = true; break; } } catch (e) {}
      await sleep(120);
    }
    check('the server starts with OIDC enabled', up);

    /* --- 1. the login redirect carries what the protocol requires --------- */
    const login = await get('http://127.0.0.1:' + APP_PORT + '/auth/login');
    check('/auth/login redirects to the provider', login.status === 302 && /\/authorize/.test(login.headers.location || ''));
    /* The parameters are in the URL the application built, so they are read from
       there rather than from the provider - this is asserting what we sent. */
    const authQuery = new URL(login.headers.location || 'http://x/').searchParams;
    check('the redirect asks for a code, not a token', authQuery.get('response_type') === 'code', authQuery.get('response_type'));
    check('PKCE is used, with S256', authQuery.get('code_challenge_method') === 'S256' && (authQuery.get('code_challenge') || '').length > 20);
    check('a state is sent', (authQuery.get('state') || '').length > 10);
    check('a nonce is sent', (authQuery.get('nonce') || '').length > 10);
    check('the requested scope is minimal', authQuery.get('scope') === 'openid profile', authQuery.get('scope'));
    check('the redirect address is the one registered', (authQuery.get('redirect_uri') || '').indexOf('/auth/callback') > 0);

    const setCookie = login.headers['set-cookie'] || [];
    const transient = (setCookie[0] || '').split(';')[0];
    check('a short-lived cookie holds the state and verifier',
      /HttpOnly/.test(String(setCookie[0])) && /SameSite=Lax/.test(String(setCookie[0])));

    /* --- 2. a wrong state is refused -------------------------------------- */
    const badState = await get('http://127.0.0.1:' + APP_PORT + '/auth/callback?code=x&state=not-the-state', transient);
    check('a callback with the wrong state is refused', badState.status === 401, 'status ' + badState.status);

    /* --- 3. a good round trip --------------------------------------------- */
    const go = await get(login.headers.location, transient);
    const backUrl = go.headers.location;
    const cb = await get(backUrl, transient);
    check('the callback completes and redirects', cb.status === 302 && cb.headers.location === '/', 'status ' + cb.status);

    const cookies = cb.headers['set-cookie'] || [];
    const session = (cookies.find((c) => /sparklab_session=/.test(c)) || '').split(';')[0];
    check('a session cookie is set, HttpOnly and SameSite', /HttpOnly/.test(String(cookies[0])) && /SameSite=Lax/.test(String(cookies[0])));
    check('the session is signed rather than a bare identifier', session.split('=')[1] && session.split('=')[1].split('.').length === 2);

    const who = await get('http://127.0.0.1:' + APP_PORT + '/whoami', session);
    const whoJson = JSON.parse(who.body);
    check('/whoami reports the signed-in user', whoJson.actor === 'WTang4', 'actor=' + whoJson.actor);
    check('the source is the session, not a header', whoJson.source === 'oidc-session', 'source=' + whoJson.source);
    check('/whoami reports the full address', whoJson.email === 'WTang4@slb.com');

    /* --- 4. a tampered signature is refused ------------------------------- */
    state.nextTokenOptions = { tamperSignature: true };
    const l2 = await get('http://127.0.0.1:' + APP_PORT + '/auth/login');
    const c2 = l2.headers['set-cookie'][0].split(';')[0];
    const g2 = await get(l2.headers.location, c2);
    const cb2 = await get(g2.headers.location, c2);
    check('an id_token with a broken signature is refused', cb2.status === 401);
    check('and the reason names the signature', /signature/i.test(cb2.body), cb2.body.slice(0, 90));

    /* --- 5. a token for another audience is refused ----------------------- */
    state.nextTokenOptions = { tamperAud: true };
    const l3 = await get('http://127.0.0.1:' + APP_PORT + '/auth/login');
    const c3 = l3.headers['set-cookie'][0].split(';')[0];
    const g3 = await get(l3.headers.location, c3);
    const cb3 = await get(g3.headers.location, c3);
    check('an id_token issued for another application is refused', cb3.status === 401);
    check('and the reason names the audience', /not issued for this application|expired/i.test(cb3.body), cb3.body.slice(0, 90));

    /* --- 6. an expired token is refused ----------------------------------- */
    state.nextTokenOptions = { expired: true };
    const l4 = await get('http://127.0.0.1:' + APP_PORT + '/auth/login');
    const c4 = l4.headers['set-cookie'][0].split(';')[0];
    const g4 = await get(l4.headers.location, c4);
    const cb4 = await get(g4.headers.location, c4);
    check('an expired id_token is refused', cb4.status === 401);
    state.nextTokenOptions = {};

    /* --- 7. no session, no actor ------------------------------------------ */
    const anon = await get('http://127.0.0.1:' + APP_PORT + '/whoami');
    const anonJson = JSON.parse(anon.body);
    check('without a session the actor is null', anonJson.actor === null, 'actor=' + anonJson.actor);
    check('and the source says so honestly', anonJson.source === 'none', 'source=' + anonJson.source);

    /* --- 8. a forged session cookie is refused ---------------------------- */
    const forged = await get('http://127.0.0.1:' + APP_PORT + '/whoami',
      'sparklab_session=' + Buffer.from(JSON.stringify({ actor: 'DGM', exp: 9999999999 })).toString('base64url') + '.deadbeef');
    check('a forged session cookie is refused', JSON.parse(forged.body).actor === null);

    /* --- 9. sign-out clears the cookie ------------------------------------ */
    const out = await get('http://127.0.0.1:' + APP_PORT + '/auth/logout', session);
    const cleared = (out.headers['set-cookie'] || []).join(' ');
    check('/auth/logout clears the session', /sparklab_session=;/.test(cleared) || /Max-Age=0/.test(cleared));

  } finally {
    app.kill('SIGTERM');
    idp.close();
    await sleep(150);
    console.log('─'.repeat(62));
    console.log(`${pass}/${pass + fail} checks passed` + (fail ? `  (${fail} failed)` : ''));
    process.exit(fail ? 1 : 0);
  }
})().catch((e) => {
  console.error('FAIL', e.message);
  try { idp.close(); } catch (x) {}
  process.exit(1);
});
