#!/usr/bin/env node
/**
 * Spark Lab — local preview server (Phase 0 deliverable harness)
 *
 *   node server.js            → http://localhost:3002
 *   PORT=3010 node server.js  → http://localhost:3010
 *
 * Zero dependencies: static files from ./site + a projection API stub that
 * mirrors the read-model contract in SPARK-LAB-ARCHITECTURE.md §8.4.
 * The site works with the stub disabled (it falls back to embedded values),
 * which is why every number renders in the approved design out of the box.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const store = require('./store.js');
const exporter = require('./export.js');
const mailer = require('./mailer');
const ASSIGNMENT = require('./assignment-matrix');
/* The same exit rules the browser uses. One implementation, so a greyed button and a
   refused request cannot disagree. */
const GateExit = require('./site/assets/gate-exit.js');
const GateVerdict = require('./site/assets/gate-verdict.js');
const SETTINGS = require('./settings.js');

/* The Gate 1 engine below is the file the page renders from, and it reads its
   configuration from `window.SPARKLAB_ADMIN` because in the browser that is who
   owns it. On the server there is no window, so one is placed here before the
   module loads: the same call returns the same settings object the pages are
   served. Without this the server silently scored with the published defaults
   while the administration page showed something else. */
global.window = global.window || {};
global.window.SPARKLAB_ADMIN = {
  readConfig: () => {
    const effective = SETTINGS.effective(store.DATA_DIR);
    return {
      gate1_weights: effective.gate.gate1_weights,
      gate1_review: effective.gate.gate1_review,
      gate2: effective.gate.gate2,
      axes: { business_lines: [], alignments: [] }
    };
  },
  gate1Weights: () => SETTINGS.effective(store.DATA_DIR).gate.gate1_weights,
  gate2Config: () => SETTINGS.effective(store.DATA_DIR).gate.gate2,
  gate1ReviewConfig: () => SETTINGS.effective(store.DATA_DIR).gate.gate1_review
};

/* The Gate 1 scoring engine, the same file the page renders from. The server recomputes the
   panel position rather than trusting anything the client sends, and refuses an approval that
   the scores do not support unless the DGM says why. */
const Review = require('./site/assets/gate1-review.js');
/* The I6 rule - what a model card must contain, and how old is too old - lives in
   the Gate 4 module. Loading it here rather than restating "180 days" in the
   registry means the registry and the gate that refuses an approval cannot drift:
   the same function grades both. */
require('./site/assets/gate4.js');
const MODEL_CARD = global.window.SPARKLAB_GATE4;

/* One derivation of a record's model-governance state, used by the registry and by
   anything else that asks. `not_required` is not a state of a card; it is a fact
   about the record, and keeping it distinct is what lets the page say "9 records,
   none of them an AI model" instead of showing nine empty rows. */
function modelGovernance(record, now) {
  const card = (record.decision && typeof record.decision === 'object' && record.decision.model_card)
    || record.model_card || null;
  const grade = MODEL_CARD.gradeModelCard(card, record.type, now);
  const ageDays = card && card.last_reviewed_at
    ? Math.floor((new Date(now).getTime() - new Date(card.last_reviewed_at).getTime()) / 86400000)
    : null;

  let state = 'current';
  if (!grade.required) state = 'not_required';
  else if (!card) state = 'missing';
  else if (grade.stale) state = 'stale';
  else if (grade.missing && grade.missing.length) state = 'incomplete';
  else if (ageDays !== null && ageDays > (MODEL_CARD.MODEL_CARD_MAX_AGE_DAYS - 30)) state = 'due_soon';

  return {
    code: record.code,
    title: record.title || record.code,
    type: record.type || null,
    stage: record.stage || null,
    state: state,
    card: card,
    age_days: ageDays,
    max_age_days: MODEL_CARD.MODEL_CARD_MAX_AGE_DAYS,
    missing: grade.missing || [],
    note: grade.note || null,
    approved_by: (card && card.approved_by) || null,
    last_reviewed_at: (card && card.last_reviewed_at) || null,
    outside_estate: !!(card && card.runs_outside_estate),
    egress_recorded: !!(card && card.egress_assessment)
  };
}


const PORT = Number(process.env.PORT || 3002);
const HOST = process.env.HOST || '127.0.0.1';
const ROOT = path.join(__dirname, 'site');

/* Evidence photos live beside the records, not inside them: the JSON stays small
   and readable, and a 2MB image never has to be parsed to read a title. */
const { createOidc } = require('./oidc');

const UPLOAD_DIR = path.join(store.DATA_DIR, 'uploads');
/* Documents are attachments, not evidence, so they live in their own directory rather
   than beside the photographs. */
const FILE_DIR = path.join(store.DATA_DIR, 'files');
try { fs.mkdirSync(FILE_DIR, { recursive: true }); } catch (e) {}
try { fs.mkdirSync(UPLOAD_DIR, { recursive: true }); } catch (e) {}

/* ---------------------------------------------------------------- identity --
   Where the acting user's name comes from. One function decides it, so the source
   can change without touching any route.

   Today the source is the reverse proxy: it authenticates the caller and is
   expected to pass the name through a header. That is the seam OIDC will occupy,
   whichever way IT answers — if the proxy does SSO, it keeps passing the name and
   nothing here changes; if the application does OIDC, resolveActor reads a signed
   session instead and the rest of the code is untouched.

   The header is only trusted from a known peer. Before this, any client could send
   `X-SparkLab-Actor: DGM` and every record it touched would be attributed to the
   DGM. A header is a claim, not an identity, unless you know who sent it. */
const TRUSTED_PROXY = (process.env.SPARKLAB_TRUSTED_PROXY || '')
  .split(',').map((x) => x.trim()).filter(Boolean);

const OIDC = {
  /* Default off. The application-side flow is not implemented: whether it is
     needed at all depends on whether SSO terminates at the proxy, which is the
     open question with IT. The block exists so the answer has somewhere to land. */
  enabled: process.env.SPARKLAB_OIDC === '1',
  issuer: process.env.SPARKLAB_OIDC_ISSUER || null,
  client_id: process.env.SPARKLAB_OIDC_CLIENT_ID || null,
  /* The secret can come from a file instead of the environment. Not a preference: the only route
     onto this host that allows no paste is a PSM terminal, and a forty-character secret typed into
     an environment line is a typo waiting to lock everybody out - including whoever deployed it. */
  client_secret: (process.env.SPARKLAB_OIDC_CLIENT_SECRET
    || readSecretFile(process.env.SPARKLAB_OIDC_CLIENT_SECRET_FILE)) || null,
  redirect_uri: process.env.SPARKLAB_OIDC_REDIRECT_URI || null,
  scopes: process.env.SPARKLAB_OIDC_SCOPES || 'openid profile email'
};

/* Instantiated only when the flow is enabled, so an unconfigured deployment has
   no half-live auth surface: the routes answer 404 and resolveActor behaves
   exactly as before. It must come after OIDC itself - placing it above the block
   is a temporal-dead-zone error that only shows at start-up, which is why the
   flow is tested by running it rather than by reading it. */
const oidc = OIDC.enabled ? createOidc(OIDC, store.DATA_DIR) : null;

/* Writes require an identified actor. Off by default, because the temporary
   review deployment has no identity source it can use yet: requiring sign-in
   there would take the portal away from the colleagues reviewing it.

   Reads stay open either way. What is worth protecting is not who can look at
   an idea, it is who can move it, score it, decide it - and the record has to
   say who did. A record that cannot name its author cannot be governed. */
function readSecretFile(path) {
  if (!path) return null;
  try {
    const v = require('fs').readFileSync(path, 'utf8').trim();
    return v || null;
  } catch (e) {
    console.log(`  the secret file ${path} could not be read: ${e.message}`);
    return null;
  }
}

const REQUIRE_AUTH = process.env.SPARKLAB_REQUIRE_AUTH === '1';

/* Who may come in at all. Sign-in answers "who are you"; this answers "are you allowed here".
   Without it, SPARKLAB_REQUIRE_AUTH admits every employee, which is a door with a corporate logo
   on it rather than a restriction. Either list may be empty, and an empty list means "no
   restriction" so that a deployment does not lock itself out by forgetting to set one. */
const ALLOWED_GROUPS = String(process.env.SPARKLAB_ALLOWED_GROUPS || '')
  .split(',').map((g) => g.trim().toLowerCase()).filter(Boolean);
const ALLOWED_USERS = String(process.env.SPARKLAB_ALLOWED_USERS || '')
  .split(',').map((u) => u.trim().toLowerCase()).filter(Boolean);

/* The denial page prints an email from the identity provider; it is escaped rather than trusted. */
function escapeHtml(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function isAllowedIdentity(ident) {
  if (!ALLOWED_GROUPS.length && !ALLOWED_USERS.length) return true;
  if (!ident) return false;
  const email = String(ident.email || '').toLowerCase();
  const actor = String(ident.actor || '').toLowerCase();
  if (ALLOWED_USERS.some((u) => u === email || u === actor || u === email.split('@')[0])) return true;
  const held = (ident.groups || []).map((g) => String(g).toLowerCase());
  return held.some((g) => ALLOWED_GROUPS.indexOf(g) >= 0);
}

/* A demonstration switch, off unless the environment turns it on. When it is on, a cookie names
   the person you are acting as, so a demo can show the screen a treasurer sees without signing in
   as the treasurer. It must never be on in a deployment: the top of every page says so in red,
   because a signed-in identity and a chosen one look identical from inside. */
const DEMO_IDENTITY = process.env.SPARKLAB_DEMO_IDENTITY === '1';
const DEMO_COOKIE = 'sparklab_demo_actor';

/* Who holds which panel role. A plain file rather than an Entra group, on
   purpose: a named list can be read, reviewed and diffed, and it cannot change
   underneath this application without somebody editing it. A group can.

   Keyed by alias, because that is what sign-in returns and what the record
   stores. Absent or unreadable, nobody holds a panel role - which fails closed,
   as it should. */
const ROLES_FILE = path.join(store.DATA_DIR, 'roles.json');

/* ---------------------------------------------------------------- roster -- */
/* The role vocabulary lives in the roster file itself (`_roles`), so adding a
   seat is a data change, not a code change. The order is the order the file
   lists, because that is the order the panel renders in. */
function readRoster() {
  const raw = fs.readFileSync(ROLES_FILE, 'utf8');
  return JSON.parse(raw);
}

/* An address someone actually receives mail at. Empty means "alias@slb.com", which is right for
   almost everybody here, so the field is optional rather than required. */
function cleanEmail(v) {
  const t = String(v || '').trim();
  if (!t) return '';
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t) ? t : '';
}

/* The address for a person: what the roster says, else the standard form. */
function personEmail(alias) {
  const entry = roleMap[alias] || {};
  return entry.email || (/@/.test(alias) ? alias : alias + '@slb.com');
}

function roleVocabulary(roster) {
  const list = Array.isArray(roster._roles) ? roster._roles : [];
  return list.map((r) => String(r));
}

function rosterPeople(roster) {
  return Object.keys(roster)
    .filter((k) => k.charAt(0) !== '_')
    .map((alias) => {
      const person = roster[alias] || {};
      return {
        alias,
        name: person.name || '',
        title: person.title || '',
        email: person.email || '',
        roles: Array.isArray(person.roles) ? person.roles.slice() : []
      };
    })
    .sort((a, b) => a.alias.toLowerCase().localeCompare(b.alias.toLowerCase()));
}

function rosterPayload() {
  const roster = readRoster();
  return { vocabulary: roleVocabulary(roster), people: rosterPeople(roster) };
}

/* Who may edit the roster. The DGM owns the panel, and the coordinator runs it - the person who
   knows that somebody changed team this morning. Every change is audited either way, which is what
   makes a second hand acceptable. */
function canAdministerRoles(actor) {
  const held = rolesOf(actor);
  return held.indexOf('DGM') >= 0 || held.indexOf('COORD') >= 0;
}

/* Written whole and renamed into place: a half-written roster is a system where
   nobody has the role they were given, or worse, everybody does. */
function writeRoster(roster) {
  const tmp = ROLES_FILE + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(roster, null, 1) + '\n');
  fs.renameSync(tmp, ROLES_FILE);
}

/* Field-level difference between two gate configurations, so the audit says what
   changed rather than "the settings". */
function diffSettings(before, after) {
  const out = [];
  const w1 = (before.gate1_weights || []).reduce((a, w) => { a[w.key] = w.weight; return a; }, {});
  const w2 = (after.gate1_weights || []).reduce((a, w) => { a[w.key] = w.weight; return a; }, {});
  Object.keys(w2).forEach((k) => {
    if (w1[k] !== w2[k]) out.push({ field: 'gate1_weights.' + k, from: w1[k], to: w2[k] });
  });
  const flat = (g) => ({
    'gate1_review.required_scores': g.gate1_review.required_scores,
    'gate1_review.require_sme': g.gate1_review.require_sme,
    'gate2.sla_days': g.gate2.sla_days,
    'gate2.admission_window_weeks': g.gate2.admission_window_weeks,
    'gate2.marginal_overrun_weeks': g.gate2.marginal_overrun_weeks
  });
  const b = flat(before);
  const a = flat(after);
  Object.keys(a).forEach((k) => {
    if (b[k] !== a[k]) out.push({ field: k, from: b[k], to: a[k] });
  });
  return out;
}

const ALIAS_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{1,29}$/;

function applyRoleChange(body, actor) {
  const action = String(body.action || '').trim().toLowerCase();
  const alias = String(body.alias || '').trim();
  if (!alias) return { status: 400, error: 'bad_request', detail: 'an alias is required' };
  if (!ALIAS_PATTERN.test(alias)) {
    return { status: 400, error: 'bad_request', detail: 'an alias is letters, digits, dot, dash or underscore, 2-30 characters' };
  }

  let roster;
  try { roster = readRoster(); } catch (e) {
    return { status: 500, error: 'roster_unreadable', detail: 'the roster file could not be read: ' + e.message };
  }
  const vocab = roleVocabulary(roster);
  const existing = Object.prototype.hasOwnProperty.call(roster, alias) ? roster[alias] : null;

  const cleanRoles = (input) => {
    if (!Array.isArray(input)) return { error: 'roles must be a list' };
    const out = [];
    for (const raw of input) {
      const role = String(raw).trim();
      if (vocab.indexOf(role) < 0) return { error: 'not a role in this roster: ' + role + ' (known: ' + vocab.join(', ') + ')' };
      if (out.indexOf(role) < 0) out.push(role);
    }
    return { roles: out };
  };

  /* A roster with no DGM is a system nobody can administer - the same failure as
     a gate that refuses everything. Refused here rather than discovered later. */
  const dgmCountAfter = (next) => Object.keys(next)
    .filter((k) => k.charAt(0) !== '_')
    .filter((k) => (next[k].roles || []).indexOf('DGM') >= 0)
    .length;

  if (action === 'set') {
    if (!existing) return { status: 404, error: 'not_found', detail: 'no one in the roster with the alias ' + alias };
    const parsed = cleanRoles(body.roles);
    if (parsed.error) return { status: 400, error: 'bad_request', detail: parsed.error };
    const before = (existing.roles || []).slice();
    if (JSON.stringify(before) === JSON.stringify(parsed.roles)) {
      return { status: 400, error: 'no_change', detail: 'that person already holds exactly those roles' };
    }
    const next = Object.assign({}, roster, { [alias]: Object.assign({}, existing, {
      roles: parsed.roles,
      title: body.title !== undefined ? String(body.title) : existing.title,
      email: body.email !== undefined ? cleanEmail(body.email) : existing.email
    }) });
    if (before.indexOf('DGM') >= 0 && parsed.roles.indexOf('DGM') < 0 && dgmCountAfter(next) === 0) {
      return { status: 400, error: 'last_dgm', detail: 'this is the last DGM. Give the seat to somebody else first, or role changes can no longer be made.' };
    }
    writeRoster(next);
    const change = { action: 'set', alias, from: before, to: parsed.roles, changed_by: actor };
    auditRoleChange(change);
    return { change };
  }

  if (action === 'add') {
    if (existing) return { status: 409, error: 'already_exists', detail: alias + ' is already in the roster; use set to change their roles' };
    const parsed = cleanRoles(body.roles);
    if (parsed.error) return { status: 400, error: 'bad_request', detail: parsed.error };
    const person = { name: String(body.name || alias), title: String(body.title || ''), email: cleanEmail(body.email), roles: parsed.roles };
    const next = Object.assign({}, roster, { [alias]: person });
    writeRoster(next);
    const change = { action: 'add', alias, from: [], to: parsed.roles, changed_by: actor };
    auditRoleChange(change);
    return { change };
  }

  if (action === 'remove') {
    if (!existing) return { status: 404, error: 'not_found', detail: 'no one in the roster with the alias ' + alias };
    const before = (existing.roles || []).slice();
    const next = Object.assign({}, roster);
    delete next[alias];
    if (before.indexOf('DGM') >= 0 && dgmCountAfter(next) === 0) {
      return { status: 400, error: 'last_dgm', detail: 'this is the last DGM. Give the seat to somebody else first.' };
    }
    writeRoster(next);
    const change = { action: 'remove', alias, from: before, to: [], changed_by: actor };
    auditRoleChange(change);
    return { change };
  }

  return { status: 400, error: 'bad_request', detail: 'action must be set, add or remove' };
}

/* The audit entry is the provenance of the privilege: without it, a role can be
   granted and nobody can say by whom. */
function auditRoleChange(change) {
  /* The store's entries are { at, action, code, seat, by } and the log is read by
     several pages, so a role change uses the same shape rather than inventing a
     second one: the action names it, `by` is the person, and the change itself
     rides along as extra fields. */
  store.appendAudit({
    at: new Date().toISOString(),
    action: 'role.' + change.action,
    code: null,
    by: change.changed_by,
    alias: change.alias,
    roles_from: change.from.join(', ') || 'none',
    roles_to: change.to.join(', ') || 'none'
  });
}

function csvCell(value) {
  const s = value === null || value === undefined ? '' : String(value);
  return '"' + s.replace(/"/g, '""') + '"';
}

function auditCsv(rows) {
  const list = Array.isArray(rows) ? rows : [];
  /* The trail is append-only and its entries are not uniform: a score entry has a
     seat, a stage move has a from/to, a role change has an alias. Fixed columns
     for what every entry has; everything else goes into one detail column as
     key=value pairs, so nothing is silently dropped on export. */
  const fixed = ['at', 'action', 'code', 'by'];
  const extraOf = (row) => Object.keys(row)
    .filter((k) => fixed.indexOf(k) < 0)
    .sort()
    .map((k) => k + '=' + row[k])
    .join('; ');
  const head = fixed.concat(['detail']);
  const lines = [head.join(',')];
  list.forEach((row) => {
    lines.push(fixed.map((k) => csvCell(row[k])).concat([csvCell(extraOf(row) || '')]).join(','));
  });
  /* Excel on a Windows machine reads a UTF-8 CSV without a BOM as mojibake, and
     this file contains people's names. The BOM is the difference between a
     report and a complaint. */
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}
let roleMap = {};
function loadRoles() {
  try {
    const raw = JSON.parse(require('fs').readFileSync(ROLES_FILE, 'utf8'));
    const out = {};
    Object.keys(raw).forEach((k) => {
      if (k.charAt(0) === '_') return;
      const v = raw[k];
      if (v && Array.isArray(v.roles)) out[k] = v;
    });
    roleMap = out;
    return out;
  } catch (e) {
    roleMap = {};
    return {};
  }
}
loadRoles();

/* D&A Lead replaced the Domain SME seat: the authority for software and digital
   work sits with Digital & Analytics, not with a domain expert. OUPSD is the sponsor
   seat - the business owner who backs an idea and is bound to the platform's operation
   rather than consulted about it. */
/* Two different questions, and keeping them in one list made the second wrong.

   Who may score: the five seats that assess an idea. Their scores are what I2 counts, so a
   role that cannot score must not be able to inflate the quorum.

   Who may move a stage: those five, plus the roles whose job is a decision rather than an
   assessment - the coordinator and the CI champion at Gate 3, the OI champion at Gate 5,
   and the DGM, who may decide any gate.

   Listing all of them in one constant is what let COORD and CIC be counted as reviewers. */
/* The seats that assess. Which of them assesses a given record is decided by the assignment
   matrix, not by this list - this is only the vocabulary. TLM joined because the workshop is a
   category; FC left because finance verifies a number at Gate 6 rather than scoring ideas. */
/* Who may score an idea at Gate 1. CIC joined beside TLM: the CI programme is that person's, and
   the shop-floor judgement is the same judgement. FC and HR joined beside OIC because the DGM names
   them as potential function leaders and project owners - they carry the money and the people. */
const SCORING_ROLES = ['TDM', 'BLM', 'DA', 'OUPSD', 'TLM', 'CIC', 'OIC', 'FC', 'HR'];
/* Finance does not assess - it verifies a number at Gate 6 - but it is still a panel seat,
   because Gate 6 is decided there. Being a panel seat is what allows a stage move; assessing is
   what the assignment matrix controls. */
const PANEL_ROLES = Array.from(new Set(SCORING_ROLES.concat(['COORD', 'CIC', 'DGM', 'FC'])));

/* Which stage is reached through which gate. */
const GATE_FOR_STAGE = {
  prioritised: 'G1', sandbox: 'G2', validated: 'G3',
  productising: 'G4', deployed: 'G5', realised: 'G6'
};

/* Which roles may decide each gate. A gate that is not listed is open to any panel
   member, which is right for Gate 1: four assessors and a decision, with no single
   accountable role. Gate 2 is BLM - the business line manager who drives the project,
   with TDM holding the cost and DGM above them. */
/* Only Gate 2 has been agreed: BLM drives the project, TDM holds the cost, DGM is above
   them. Gates 4, 5 and 6 are deliberately absent until the same conversation happens for
   them - writing a rule nobody approved would be the same mistake as the page that said
   "Project Owner" while the server allowed anyone.

   A gate that is not listed is open to any panel member. */
const GATE_DECIDERS = {
  /* Gate 1 belongs to the DGM. The panel's scores are advice and the position is a
     recommendation; the approval is his. It was "any panel member" until the DGM said every
     idea should pass through him, and the gate table simply had no G1 entry at all. */
  G1: ['DGM'],
  G2: ['BLM'],
  G3: ['COORD', 'CIC'],
  /* The D&A Lead scores (it counts towards the three-score requirement at G1) but no longer
     countersigns the move to productising: the TDM owns that case alone. */
  G4: ['TDM'],
  G5: ['OIC'],
  /* Finance checks the number and signs; the DGM is the override seat, not a second signature
     on this gate. */
  G6: ['FC']
};

/* Gates that need every named role to sign, not just one of them. No gate uses this now: the
   two-vote rule was built for G4 (technical owner plus digital lead) and G6 (finance plus the
   DGM), and the operating model ended up naming one seat for each. The mechanism stays because
   the next gate that genuinely needs two seats should not have to invent it, and the tests that
   covered it are kept against the mechanism itself rather than a gate. */
const GATE_SIGNATURES = {};
/* Was: { G4: ['TDM', 'DA'], G6: ['FC', 'DGM'] } */

/* Re-read when the file changes. A role list that only takes effect after a
   restart is a role list people edit and then believe they have applied. */
let rolesSeen = 0;
function rolesFresh() {
  try {
    const st = require('fs').statSync(ROLES_FILE);
    if (st.mtimeMs !== rolesSeen) { rolesSeen = st.mtimeMs; loadRoles(); }
  } catch (e) { /* no file: nobody holds a role, which fails closed */ }
}

function rolesOf(actor) {
  if (!actor) return [];
  rolesFresh();
  const hit = roleMap[actor];
  return hit ? hit.roles.slice() : [];
}
/* Recording a reading is the experimenter's act. The panel judges the result; it does
   not produce it. An owner, a contributor, or the person who submitted the idea
   qualifies. */
function isReaderOf(record, actor) {
  if (!record || !actor) return false;
  const me = String(actor).toLowerCase();
  const people = [record.owner_id, record.created_by]
    .concat(Array.isArray(record.contributors) ? record.contributors : []);
  return people.some((p) => p && String(p).toLowerCase() === me);
}

function isPanel(actor) {
  return rolesOf(actor).some((r) => PANEL_ROLES.indexOf(r) >= 0);
}

/* What can be served to nobody: the cover page, the assets it needs, the sign-in
   routes themselves, and the two endpoints that say who you are and whether the
   service is alive. Everything else needs an identity once REQUIRE_AUTH is on. */
function isPublicPath(pathname) {
  if (pathname === '/welcome' || pathname === '/welcome.html') return true;
  if (pathname === '/health' || pathname === '/whoami') return true;
  /* The tray is on every page, so it is asked for on every page. Answered 401 it
     would put an error in every console for a signed-out reader; answered 200
     with an empty list it says "sign in to see this", which is the truth. It
     carries no data when nobody is signed in. */
  if (pathname === '/api/v1/tray') return true;
  if (pathname === '/favicon.ico') return true;
  if (pathname.startsWith('/auth/')) return true;
  if (pathname.startsWith('/assets/')) return true;
  return false;
}

function isTrustedPeer(req) {
  const ip = (req.socket && req.socket.remoteAddress) || '';
  const normalised = ip.replace(/^::ffff:/, '');
  if (normalised === '127.0.0.1' || normalised === '::1') return true;
  return TRUSTED_PROXY.indexOf(normalised) >= 0;
}

function basicUserOf(req) {
  const h = req.headers.authorization || '';
  const m = /^Basic\s+(.+)$/i.exec(h);
  if (!m) return null;
  try {
    const decoded = Buffer.from(m[1], 'base64').toString('utf8');
    const idx = decoded.indexOf(':');
    return idx > 0 ? decoded.slice(0, idx) : null;
  } catch (e) { return null; }
}

/* The single place that answers "who is acting". Returns the name and where it
   came from, because a name without its source is not evidence. */
function cookieOf(req, name) {
  const raw = String(req.headers.cookie || '');
  const parts = raw.split(';');
  for (let i = 0; i < parts.length; i++) {
    const eq = parts[i].indexOf('=');
    if (eq < 0) continue;
    if (parts[i].slice(0, eq).trim() === name) {
      try { return decodeURIComponent(parts[i].slice(eq + 1).trim()); } catch (e) { return null; }
    }
  }
  return null;
}

function resolveActor(req) {
  if (DEMO_IDENTITY) {
    const chosen = cookieOf(req, DEMO_COOKIE);
    if (chosen) return { actor: chosen, source: 'demo-identity' };
  }
  /* A signed session outranks everything else: it is the only source that is
     cryptographic rather than a header someone typed. The proxy and basic paths
     stay below it so the seam does not have to change again when hosting lands. */
  if (oidc) {
    const session = oidc.sessionFromRequest(req);
    /* The email and the groups travel with the actor: without them the access list can only match
       a bare alias, and an allow-list written with @slb.com addresses would reject everybody who
       was in fact on it. */
    if (session) {
      return { actor: session.actor, email: session.email || null,
        groups: session.groups || [], source: session.source };
    }
  }
  const forwarded = req.headers['x-sparklab-actor'] || req.headers['x-remote-user'] || null;
  if (forwarded) {
    if (!isTrustedPeer(req)) {
      /* Recorded rather than silently dropped: a forged header is worth knowing
         about, and a silent ignore would look like the header simply was not set. */
      console.warn(`[identity] rejected actor header from untrusted peer ${req.socket.remoteAddress}`);
      return { actor: null, source: 'rejected-untrusted-peer' };
    }
    return { actor: String(forwarded), source: 'proxy-header' };
  }
  const basic = basicUserOf(req);
  if (basic) return { actor: basic, source: 'basic-auth' };
  return { actor: null, source: 'none' };
}
/* Live by default: the homepage numbers come from the record store. The stub-off switch stays for
   tests and for a deliberately seeded preview. */
const LIVE_PROJECTION = process.env.LIVE_PROJECTION !== '0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8'
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, {
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    ...headers
  });
  res.end(body);
}

/* A JSON body reader for the routes that sit outside the record handler. The
   record routes have their own (it dates from before this one existed and is
   inline there); this is deliberately small, because every use of it is a
   server-generated form with a couple of fields, not an upload. */
function readRequestJson(req, limitIn) {
  return new Promise((resolve) => {
    const limit = limitIn || 64 * 1024;
    let raw = '';
    let settled = false;
    const finish = (value) => { if (!settled) { settled = true; resolve(value); } };
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > limit && !settled) finish({ error: 'payload too large', too_large: true });
    });
    req.on('end', () => {
      if (settled) return;
      if (!raw) return finish({});
      try { finish(JSON.parse(raw)); } catch (e) { finish({ error: 'body was not valid JSON' }); }
    });
    req.on('error', (e) => finish({ error: e.message }));
  });
}

function serveFile(res, filePath) {
  fs.readFile(filePath, (err, buf) => {
    if (err) return send(res, 404, 'Not found', { 'content-type': 'text/plain; charset=utf-8' });

    /* Every page is handed the gate configuration in its own HTML. It costs one
       read of a small file per page, and it buys something worth more: the page
       and the server cannot disagree about a weight, because the page never asks
       - it is told, by the same code that enforces it. */
    if (path.extname(filePath).toLowerCase() === '.html') {
      const effective = SETTINGS.effective(store.DATA_DIR);
      const json = JSON.stringify({ gate: effective.gate, six_pager: effective.six_pager })
        .replace(/</g, '\\u003c');
      const tag = '<script>window.__SPARKLAB_SETTINGS__=' + json + ';</script>';
      let html = buf.toString('utf8');
      const at = html.indexOf('<head>');
      html = at >= 0 ? html.slice(0, at + 6) + tag + html.slice(at + 6) : tag + html;
      return send(res, 200, html, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-cache'
      });
    }

    send(res, 200, buf, {
      'content-type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'cache-control': 'no-cache'
    });
  });
}

/* --------------------------------------------------------------- blind scoring
   An assessor who can see the earlier scores is not assessing; they are agreeing or disagreeing
   with a number somebody else wrote. So until every seat that should assess a record has done
   so, the response carries only the requester's own score.

   The coordinator sees progress - which seats have scored - because chasing people is their job.
   Nobody sees the values, including the DGM: the approval page appears once the panel is
   complete, which is the point at which the panel's advice means anything.

   A read-time filter, so the stored record stays whole. Not storing the score would make the
   audit trail depend on who asked. */
function redactScores(record, actor) {
  if (!record) return record;
  const matrix = ASSIGNMENT.load(store.DATA_DIR);
  const needed = ASSIGNMENT.seatsFor(record, matrix);
  const live = (record.scores || []).filter((x) => x && !x.superseded_by);
  const scoredSeats = new Set(live.map((x) => x.seat || x.role).filter(Boolean));
  const complete = needed.every((seat) => scoredSeats.has(seat));
  /* A superseded score is history, not a vote. It stays on the record - the audit needs it - but
     it must not be handed out as though the panel had assessed four times. */
  const liveRecord = Object.assign({}, record, { scores: live });
  if (complete) return liveRecord;

  const mine = actor ? rolesOf(actor) : [];
  const out = Object.assign({}, liveRecord);
  out.scores = live.filter((x) => String(x.scorer || '').toLowerCase() === String(actor || '').toLowerCase());
  /* The panel position is a conclusion drawn from the scores; withholding one and showing the
     other would give it away. */
  out.panel_position = null;
  out.scoring = {
    blind: true,
    needed: needed,
    scored: needed.filter((seat) => scoredSeats.has(seat)),
    outstanding: needed.filter((seat) => !scoredSeats.has(seat)),
    you_assess: mine.some((r) => needed.indexOf(r) >= 0),
    can_see_progress: mine.indexOf('COORD') >= 0,
    reason: 'Scores stay hidden until every assessing seat has scored, so nobody is anchored by a ' +
      'number they saw first.'
  };
  return out;
}


const server = http.createServer((req, res) => {
  /* A request target that is not a URL - "//" and a malformed percent-encoding both occur, from
     scanners and from a browser - used to throw here, outside any promise, and take the whole
     process down. Eleven restarts in one morning came from exactly that. Refuse the request, do
     not die. */
  let url, pathname;
  try {
    url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    pathname = decodeURIComponent(url.pathname);
  } catch (e) {
    try { send(res, 400, 'Bad request', { 'content-type': 'text/plain' }); } catch (e2) { /* socket gone */ }
    return;
  }
  const log = `${new Date().toISOString()} ${req.method} ${pathname}`;

  // --- sign-in -------------------------------------------------------------
  if (pathname === '/auth/login') {
    if (!oidc) return send(res, 404, 'Not Found', { 'content-type': 'text/plain' });
    return oidc.loginUrl(req).then((out) => {
      res.writeHead(302, { location: out.url, 'set-cookie': out.cookie, 'cache-control': 'no-store' });
      res.end();
    }).catch((e) => {
      console.error(`${log} → sign-in failed: ${e.message}`);
      return send(res, 502, 'Could not start sign-in: ' + e.message, { 'content-type': 'text/plain' });
    });
  }

  if (pathname === '/auth/callback') {
    if (!oidc) return send(res, 404, 'Not Found', { 'content-type': 'text/plain' });
    return oidc.handleCallback(req, url.searchParams).then((out) => {
      console.log(`${log} → signed in as ${out.actor} (session cookie ${out.cookie.length} bytes)`);
      res.writeHead(302, {
        location: '/',
        'set-cookie': [out.cookie, out.clearTransient],
        'cache-control': 'no-store'
      });
      res.end();
    }).catch((e) => {
      console.error(`${log} → sign-in rejected: ${e.message}`);
      return send(res, 401, 'Sign-in failed: ' + e.message, { 'content-type': 'text/plain' });
    });
  }

  if (pathname === '/auth/logout') {
    if (!oidc) return send(res, 404, 'Not Found', { 'content-type': 'text/plain' });
    return oidc.logoutUrl(req).then((out) => {
      const headers = { 'set-cookie': out.clear, 'cache-control': 'no-store' };
      if (out.url) { res.writeHead(302, Object.assign({ location: out.url }, headers)); return res.end(); }
      res.writeHead(302, Object.assign({ location: '/' }, headers));
      res.end();
    }).catch(() => {
      res.writeHead(302, { location: '/', 'set-cookie': 'sparklab_session=; Path=/; Max-Age=0' });
      res.end();
    });
  }

  // --- ops endpoints -------------------------------------------------------
  /* Sets the demonstration identity. Refused unless the environment allows it, so the endpoint
     existing is not the same as the endpoint working. */
  if (pathname === '/demo-as') {
    if (!DEMO_IDENTITY) return send(res, 404, 'Not found', { 'content-type': 'text/plain' });
    const who = url.searchParams.get('actor') || '';
    const clear = url.searchParams.get('clear') === '1';
    const cookie = (clear || !who)
      ? DEMO_COOKIE + '=; Path=/; Max-Age=0'
      : DEMO_COOKIE + '=' + encodeURIComponent(who) + '; Path=/; Max-Age=86400; SameSite=Lax';
    return send(res, 302, '', { 'set-cookie': cookie, location: url.searchParams.get('back') || '/' });
  }


  /* Who the caller is, and which seats they hold. The score form shows this instead of asking
     for a name, and the assignment decides the rest. */
  /* Who hears about a new idea: the assessing roles that the matrix can ask for, by alias, plus the
   coordinator. Built from the roster rather than a list in the code, so a change of seat changes the
   audience without an edit here. */
/* An alias is what the store keeps; an address is what a reader recognises. Both appear, so the
   message is readable and the record can still be found by alias. */
function addressOf(who) {
  const a = String(who || '').trim();
  if (!a) return '';
  return /@/.test(a) ? a : a + '@slb.com';
}

/* The addresses of everybody holding any of these seats. One person holding two seats appears once. */
function addressesForSeats(seats) {
  rolesFresh();
  const wanted = (seats || []).map((x) => String(x));
  const out = [];
  Object.keys(roleMap).forEach((alias) => {
    const held = (roleMap[alias] && roleMap[alias].roles) || [];
    if (held.some((r) => wanted.indexOf(r) >= 0)) out.push(personEmail(alias));
  });
  return Array.from(new Set(out));
}

function stakeholderAddresses() {
  rolesFresh();
  const wanted = ['BLM', 'TDM', 'DA', 'TLM', 'CIC', 'OIC', 'FC', 'HR', 'COORD', 'DGM'];
  const out = [];
  Object.keys(roleMap).forEach((alias) => {
    const held = (roleMap[alias] && roleMap[alias].roles) || [];
    if (held.some((r) => wanted.indexOf(r) >= 0)) {
      out.push(personEmail(alias));
    }
  });
  return Array.from(new Set(out));
}

/* The panel is complete when the assessments the rules ask for exist. At that moment the record is
   decidable, and the DGM is the person who has to know - not on a dashboard he has to remember to
   open, but in a message. Fires only on the score that completes the panel. */
function notifyPanelComplete(record) {
  if (!record || !record.code) return Promise.resolve(false);
  const a = Review.assess(record, {});
  const have = (record.scores || []).length;
  const need = (a && a.i2 && a.i2.required) || 3;
  if (!a || !a.i2 || !a.i2.satisfied || have !== need) return Promise.resolve(false);
  const dgm = [];
  rolesFresh();
  Object.keys(roleMap).forEach((alias) => {
    if (((roleMap[alias] || {}).roles || []).indexOf('DGM') >= 0) {
      dgm.push(personEmail(alias));
    }
  });
  if (!dgm.length) return Promise.resolve(false);
  const body = [
    'Foundry Evaluation is complete. This idea is ready for DGM decision.',
    '',
    'Code        ' + record.code,
    'Title       ' + (record.title || '(no title)'),
    'Scores      ' + have + ' of ' + need,
    'Panel       ' + (a.panel && a.panel.average != null ? a.panel.average.toFixed(2) : 'not computed'),
    'Position    ' + (a.recommendation ? a.recommendation.label : 'not computed'),
    '',
    'Decide here:',
    'https://chg.portal.wec.slb.com/inbox.html?code=' + encodeURIComponent(record.code),
    ''
  ].join('\n');
  const html = mailer.layout({
    kicker: 'Ready for a decision',
    paragraphs: ['Foundry Evaluation is complete. This idea is ready for DGM decision.'],
    rows: [
      ['Code', record.code],
      ['Title', record.title || '(no title)'],
      ['Scores', have + ' of ' + need],
      ['Evaluation Average', (a.panel && a.panel.average != null) ? a.panel.average.toFixed(2) : 'not computed'],
      ['Position', a.recommendation ? a.recommendation.label : 'not computed'],
      ['Submitted by', addressOf(record.created_by)]
    ],
    cta: { label: 'Open the record', url: 'https://chg.portal.wec.slb.com/inbox.html?code=' + encodeURIComponent(record.code) }
  });
  return mailer.mail('Panel complete: ' + record.code + ' - ' + (record.title || 'untitled'), body, dgm, html);
}

function notifyNewIdea(record) {
  if (!record || !record.code) return Promise.resolve(false);
  /* Who hears about a submission: the seats the matrix asks for on this record, plus the
     coordinator. Sending it to every seat meant the finance controller and HR read about ideas that
     are not theirs to assess, and an audience that is always copied stops being read. */
  const matrix = ASSIGNMENT.load(store.DATA_DIR);
  const seats = ASSIGNMENT.seatsFor(record, matrix);
  const audience = addressesForSeats(seats.concat(['COORD']));
  /* The submitter is copied. They asked to be told their idea went in, and without this they
     learned it only by asking. */
  const submitter = addressOf(record.created_by);
  if (submitter && audience.indexOf(submitter) < 0) audience.push(submitter);
  const body = [
    'A new idea was submitted to Spark Lab.',
    '',
    'Code      ' + record.code,
    'Title     ' + (record.title || '(no title)'),
    'Submitted ' + (record.created_by || 'unknown'),
    'Domain    ' + (record.domain || 'not set'),
    'Type      ' + (record.type || 'not set'),
    '',
    'Problem',
    (record.problem_statement || '(not recorded)'),
    '',
    'It is waiting for Foundry Evaluation:',
    'https://chg.portal.wec.slb.com/inbox.html?code=' + encodeURIComponent(record.code),
    ''
  ].join('\n');
  const html = mailer.layout({
    kicker: 'New submission',
    paragraphs: ['An idea has been submitted and is waiting for Foundry Evaluation.'],
    rows: [
      ['Code', record.code],
      ['Title', record.title || '(no title)'],
      ['Submitted by', addressOf(record.created_by) || 'unknown'],
      ['Business Line', record.domain || 'not set'],
      ['Type', record.type || 'not set'],
      ['Problem', record.problem_statement || '(not recorded)']
    ],
    cta: { label: 'Assess this idea', url: 'https://chg.portal.wec.slb.com/inbox.html?code=' + encodeURIComponent(record.code) }
  });
  return mailer.mail('New idea: ' + record.code + ' - ' + (record.title || 'untitled'), body, audience, html);
}

/* The people list, for picking somebody rather than typing a name. Today it is the roles file -
     everybody the platform knows by seat - and it is a small, replaceable shop window: when SSO is
     live this becomes a search over the directory without the pages knowing the difference. */
  if (pathname === '/api/v1/people') {
    rolesFresh();
    const q = String((url.searchParams.get('q') || '')).trim().toLowerCase();
    const people = Object.keys(roleMap).map((alias) => {
      const entry = roleMap[alias] || {};
      return {
        alias,
        name: entry.name || alias,
        title: entry.title || null,
        email: /@/.test(alias) ? alias : alias + '@slb.com',
        roles: (entry.roles || []).slice()
      };
    }).filter((p) => {
      if (!q) return true;
      return (p.alias + ' ' + p.name + ' ' + (p.title || '') + ' ' + p.email).toLowerCase().indexOf(q) >= 0;
    }).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 20);
    return send(res, 200, JSON.stringify({ people, total: people.length }),
      { 'content-type': 'application/json' });
  }

  if (pathname === '/api/v1/me') {
    const me = resolveActor(req);
    return send(res, 200, JSON.stringify({
      actor: me.actor, source: me.source, roles: rolesOf(me.actor),
      demo_identity: DEMO_IDENTITY
    }), { 'content-type': 'application/json' });
  }

  if (pathname === '/whoami') {
    /* Lets the proxy be verified from outside: once SSO is in place this should
       return the signed-in user and the source it came from. It deliberately does
       not echo anything else. */
    const r = resolveActor(req);
    const session = oidc ? oidc.sessionFromRequest(req) : null;
    /* roles travel with the identity: a page that greys out a section has to know which seat the
       reader holds, and asking a second endpoint for it invites the two answers to disagree. */
    return send(res, 200, JSON.stringify({ actor: r.actor, source: r.source,
      roles: rolesOf(r.actor),
      /* Only the caller's own groups, and only their ids: without this the answer to "why was she
         refused" is guesswork, and the guess costs a round trip with the person. */
      groups: r.groups || [],
      trusted_peer: isTrustedPeer(req), oidc_enabled: OIDC.enabled,
      require_auth: REQUIRE_AUTH,
        demo_identity: DEMO_IDENTITY,
      email: session ? session.email : null }),
      { 'content-type': 'application/json' });
  }

  if (pathname === '/health') {
    console.log(`${log} → 200`);
    return send(res, 200, JSON.stringify({ status: 'ok', service: 'spark-lab-preview', port: PORT }),
      { 'content-type': 'application/json' });
  }

  // --- the door ------------------------------------------------------------
  /* With personal data in the store, reading needs an identity too. This is the
     difference between a portal that documents its access control and one that
     describes it hopefully.

     The cover and its assets stay open, because a sign-in page that needs a sign-in
     to load is a locked door with the key behind it. Everything else - pages, API,
     projections - requires a signed-in actor. Pages redirect to the cover so a
     person sees the door; API calls answer 401 so a script knows what happened. */
  /* Signed in, but not on the list: say so instead of bouncing them back to the door, where they
     would sign in again successfully and be sent back again, forever. */
  const gateIdent = resolveActor(req);
  if (REQUIRE_AUTH && !isPublicPath(pathname) && gateIdent.actor && !isAllowedIdentity(gateIdent)) {
    console.log(`${log} → 403 ${gateIdent.actor} signed in but not on the access list`);
    res.writeHead(403, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(
      '<!doctype html><meta charset="utf-8"><title>Not authorised</title>' +
      '<div style="font-family:system-ui;max-width:34rem;margin:18vh auto;padding:0 1.5rem">' +
      '<p style="font-size:.8rem;letter-spacing:.14em;text-transform:uppercase;color:#1d4ed8">Spark Lab</p>' +
      '<h1 style="font-size:1.6rem;margin:.4rem 0 1rem">This portal is not open to your account</h1>' +
      '<p style="line-height:1.6;color:#374151">You are signed in as <b>' +
      escapeHtml(gateIdent.email || gateIdent.actor) +
      '</b>, but access is limited to the CHG region and Asia HQ. If you believe you should have ' +
      'access, ask the application owner to add you to the group.</p>' +
      '<p style="margin-top:1.5rem"><a href="/auth/logout" style="color:#1d4ed8">Sign out</a></p></div>'
    );
  }

  if (REQUIRE_AUTH && !isPublicPath(pathname) && !gateIdent.actor) {
    if (pathname.startsWith('/api/')) {
      console.log(`${log} → 401 (read without an identified actor)`);
      return send(res, 401, JSON.stringify({
        error: 'sign in required',
        detail: 'This deployment requires an SLB identity to read as well as to write.',
        sign_in: '/auth/login'
      }), { 'content-type': 'application/json', 'www-authenticate': 'OIDC' });
    }
    res.writeHead(302, { location: '/welcome', 'cache-control': 'no-store' });
    return res.end();
  }

  // --- read-model projection contract (architecture §5.4 / §8.4) -----------
  if (pathname === '/api/v1/projections/homepage') {
    if (!LIVE_PROJECTION) {
      /* Stub disabled -> the client keeps the embedded contract values. */
      console.log(`${log} → 204 (stub disabled; client uses embedded projection)`);
      return send(res, 204, '');
    }

    /* §5.4: the numbers on the glass are a read model, derived from records that exist.
       The six figures are the six this store can actually count: how many ideas, how many
       reached the end, what the savings are for 2026 and 2027, how many business lines and
       how many owners. Nothing is seeded - a figure printed here is a count or a sum of the
       records below it. */
    const all = store.listRecords({});
    const full = all.records.map((r) => store.getRecord(r.code)).filter(Boolean);
    const withBenefit = full.filter((r) => r.stage === 'realised' &&
      r.benefit_case && r.benefit_case.validated_by);
    const sumBy = (type) => withBenefit
      .filter((r) => r.benefit_case.value_type === type)
      .reduce((a, r) => a + (Number(r.benefit_case.actual_value) || 0), 0);
    const benefitCost = sumBy('cost_reduction');
    const benefitHours = sumBy('hours_saved');
    /* CI projects keep their savings in KUSD; the glass is in USD, like the labels it prints. */
    const kusd = (r, year) => Number((r.savings && r.savings[year]) || 0) || 0;
    const save26 = full.reduce((a, r) => a + kusd(r, 'year_2026_total'), 0) * 1000;
    const save27 = full.reduce((a, r) => a + kusd(r, 'year_2027'), 0) * 1000;
    const carrying26 = full.filter((r) => kusd(r, 'year_2026_total') > 0).length;
    const carrying27 = full.filter((r) => kusd(r, 'year_2027') > 0).length;
    const cost = benefitCost + save26;
    const realised = full.filter((r) => r.stage === 'deployed' || r.stage === 'realised').length;
    const lines = new Set(full.map((r) => r.domain).filter(Boolean)).size;
    const owners = new Set(full.map((r) => r.owner_id).filter(Boolean)).size;

    const fmtMoney = (v) => v >= 1e6 ? '$' + (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'M'
      : v >= 1e3 ? '$' + Math.round(v / 1e3) + 'K' : '$' + v;
    const fmtHours = (v) => v >= 1e3 ? (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(Math.round(v * 10) / 10);
    const benefitCasesHours = withBenefit.filter((r) => r.benefit_case.value_type === 'hours_saved').length;

    const meta = [
      { key: 'ideas_submitted',  label: 'Ideas Submitted',  icon: 'i-bulb' },
      { key: 'projects_realised', label: 'Projects Realised', icon: 'i-check' },
      { key: 'cost_reduction',   label: 'Cost Reduction',   icon: 'i-dollar' },
      { key: 'hours_saved',      label: 'Hours Saved',      icon: 'i-clock' },
      { key: 'saving_2027',      label: 'Savings 2027',     icon: 'i-chart' },
      { key: 'business_lines',   label: 'Business Lines',   icon: 'i-building' },
      { key: 'owners',           label: 'Owners',           icon: 'i-users' }
    ];
    const figures = {
      ideas_submitted:  { value: full.length, display: String(full.length), delta: 'submitted to this portal' },
      projects_realised: { value: realised, display: String(realised), delta: 'at the final stage' },
      cost_reduction:   { value: cost, display: fmtMoney(cost), delta: carrying26 + ' record' + (carrying26 === 1 ? '' : 's') + ' with a 2026 saving' },
      hours_saved:      { value: benefitHours, display: fmtHours(benefitHours), delta: benefitCasesHours + ' validated benefit case' + (benefitCasesHours === 1 ? '' : 's') },
      saving_2027:      { value: save27, display: fmtMoney(save27), delta: carrying27 + ' record' + (carrying27 === 1 ? '' : 's') + ' with a 2027 saving' },
      business_lines:   { value: lines, display: String(lines), delta: 'named on a record' },
      owners:           { value: owners, display: String(owners), delta: 'each with at least one record' }
    };
    const model = {
      generatedAt: new Date().toISOString(),
      source: 'record-store',
      observed_count: full.length,
      impact: meta.map((m) => Object.assign({ key: m.key, label: m.label, icon: m.icon, basis: 'observed' }, figures[m.key]))
    };
    return send(res, 200, JSON.stringify(model), { 'content-type': 'application/json' });
  }

  const PHOTO_GET = /^\/api\/v1\/photos\/([A-Za-z0-9._-]{1,64})\/([A-Za-z0-9-]{8,64})$/;
  const photoGet = PHOTO_GET.exec(pathname);
  if (photoGet) {
    const meta = store.getPhoto(photoGet[1], photoGet[2]);
    if (!meta) return send(res, 404, 'Not Found', { 'content-type': 'text/plain' });
    const file = path.join(UPLOAD_DIR, meta.file);
    return fs.readFile(file, (err, data) => {
      if (err) return send(res, 404, 'Not Found', { 'content-type': 'text/plain' });
      res.writeHead(200, {
        'content-type': meta.type,
        'content-length': data.length,
        'cache-control': 'private, max-age=300',
        /* never let a browser decide a JPEG is something else */
        'x-content-type-options': 'nosniff',
        'content-disposition': 'inline; filename="' + photoGet[2] + (meta.type === 'image/png' ? '.png' : '.jpg') + '"'
      });
      res.end(data);
    });
  }

  if (pathname === '/api/v1/records' || pathname.startsWith('/api/v1/records/')) {
    /* Attribution. There is no login yet, so the actor is resolved in order of
       trustworthiness:
         1. an explicit header (used by the suites)
         2. the HTTP Basic username, when a reverse proxy or the app itself has
            authenticated the caller — this is real identity, not a claim
         3. null, which the record then reports honestly as unattributed
       §5.2.1 makes owner accountability required, so this matters. */
    const resolved = resolveActor(req);
    const actor = resolved.actor;
    const json = (code, value) => send(res, code, JSON.stringify(value), { 'content-type': 'application/json' });

    /* Every write goes through an identified actor or does not happen. The actor
       is also what the record attributes the write to, so a null actor is not a
       missing label - it is an accountable person who cannot be named. */
    const WRITE_METHOD = req.method === 'POST' || req.method === 'PATCH' ||
                         req.method === 'PUT' || req.method === 'DELETE';
    if (REQUIRE_AUTH && WRITE_METHOD && !actor) {
      console.log(`${log} → 401 (write without an identified actor)`);
      return send(res, 401, JSON.stringify({
        error: 'sign in required',
        detail: 'This deployment records who submits, scores and decides. Sign in to continue.',
        sign_in: '/auth/login'
      }), { 'content-type': 'application/json', 'www-authenticate': 'OIDC' });
    }

    /* Over-size bodies are answered with 413 rather than dropped mid-stream: a
       client that gets a connection reset cannot tell a size limit from an
       outage. The listener stays attached so the socket is drained cleanly. */
    const readBody = (limitIn) => new Promise((resolve) => {
      const limit = limitIn || 512 * 1024;
      let raw = '';
      let settled = false;
      const finish = (value) => { if (!settled) { settled = true; resolve(value); } };
      req.on('data', (chunk) => {
        raw += chunk;
        if (raw.length > limit && !settled) finish({ error: 'payload too large', too_large: true });
      });
      req.on('end', () => {
        if (settled) return;
        if (!raw) return finish({});
        try { finish(JSON.parse(raw)); } catch (e) { finish({ error: 'body was not valid JSON' }); }
      });
      req.on('error', () => finish({ error: 'request stream failed' }));
    });
      /* --------------------------------------------------------------- documents
         A deck made elsewhere and attached. PowerPoint only and 3 MB, because the point is
         a finished thing somebody will open, not a working file. */
      const FILE_ROUTE = /^\/api\/v1\/records\/([A-Za-z0-9._-]{1,64})\/files(?:\/([A-Za-z0-9-]{8,64}))?$/;
      const fileMatch = FILE_ROUTE.exec(pathname);

      if (fileMatch) {
        const code = fileMatch[1];
        const fileId = fileMatch[2];
        const who = resolveActor(req);

        if (req.method === 'POST' && !fileId) {
          /* Attachments: the document types an idea actually arrives with, plus the pictures
             the photo path already handles. Each type is checked by its own signature rather
             than by the name it arrived under, and the Office types are checked for a macro
             project without unzipping anything. */
          return readBody(120 * 1024 * 1024).then((body) => {
            if (body && body.error) return json(body.too_large ? 413 : 400, { error: body.error });
            const raw = String(body.data == null ? '' : body.data);
            const m = /^data:([^;,]+);base64,([A-Za-z0-9+/=]+)$/.exec(raw);
            if (!m) return json(422, { error: 'attach a file as a data URL' });

            const declared = String(m[1]).toLowerCase();
            const ALLOWED = {
              'application/pdf': { ext: '.pdf', zip: false,
                sig: (b) => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 },
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document': { ext: '.docx', zip: true },
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': { ext: '.xlsx', zip: true },
              'application/vnd.openxmlformats-officedocument.presentationml.presentation': { ext: '.pptx', zip: true },
              'image/jpeg': { ext: '.jpg', zip: false,
                sig: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
              'image/png': { ext: '.png', zip: false,
                sig: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 }
            };
            const rule = ALLOWED[declared];
            if (!rule) {
              return json(422, { error: 'that file type is not accepted',
                detail: 'Word, PowerPoint, Excel, PDF and pictures. Not ' + declared + '.' });
            }

            let buf;
            try { buf = Buffer.from(m[2], 'base64'); } catch (e) { return json(422, { error: 'could not decode the file' }); }
            if (!buf || !buf.length) return json(422, { error: 'the file is empty' });
            if (buf.length > store.MAX_FILE_BYTES) {
              return json(413, { error: 'the file is ' + Math.round(buf.length / (1024 * 1024)) + 'KB; the limit is ' +
                Math.round(store.MAX_FILE_BYTES / (1024 * 1024)) + 'MB' });
            }

            if (rule.zip) {
              if (!(buf[0] === 0x50 && buf[1] === 0x4b)) {
                return json(422, { error: 'that is not the Office file it claims to be' });
              }
              /* A macro project is named in the archive index, so searching the bytes catches
                 it without a zip library and without extracting anything. */
              if (buf.indexOf(Buffer.from('vbaProject')) >= 0) {
                return json(422, { error: 'files with macros are not accepted',
                  detail: 'Save it without macros and attach that.' });
              }
            } else if (rule.sig && !rule.sig(buf)) {
              return json(422, { error: 'that is not the file it claims to be' });
            }

            const id = crypto.randomUUID();
            const stored = id + rule.ext;
            try { fs.writeFileSync(path.join(FILE_DIR, stored), buf); }
            catch (e) { return json(500, { error: 'could not store the file' }); }
            return store.addFile(code, {
              id, name: String(body.name || ('attachment' + rule.ext)).slice(0, 120),
              bytes: buf.length, kind: declared,
              /* The extension is kept because the file is stored under the generated id plus this,
                 and the download has to find it again. It used to assume .pptx, which was true when
                 PowerPoint was the only thing this accepted. */
              ext: rule.ext
            }, who.actor).then((out) => {
              if (out.error) {
                try { fs.unlinkSync(path.join(FILE_DIR, stored)); } catch (e) {}
                return json(out.status || 400, out);
              }
              console.log(`${log} → 201 file ${out.file.id} on ${code}`);
              return json(201, { file: out.file, record: out.record });
            });
          });
        }

        if (req.method === 'GET' && fileId) {
          const rec = store.getRecord(code);
          const doc = rec && (rec.files || []).filter((x) => x && x.id === fileId)[0];
          if (!doc) return json(404, { error: 'No document ' + fileId + ' on ' + code });
          const full = path.join(FILE_DIR, doc.id + (doc.ext || '.pptx'));
          if (!fs.existsSync(full)) return json(404, { error: 'the stored file is missing' });
          res.writeHead(200, {
            'content-type': doc.kind,
            'content-length': fs.statSync(full).size,
            'content-disposition': 'attachment; filename="' + doc.name.replace(/[^A-Za-z0-9._-]/g, '_') + '"'
          });
          return fs.createReadStream(full).pipe(res);
        }

        if (req.method === 'DELETE' && fileId) {
          return store.removeFile(code, fileId, who.actor).then((out) => {
            if (out.error) return json(out.status || 400, out);
            try { fs.unlinkSync(path.join(FILE_DIR, fileId + '.pptx')); } catch (e) {}
            return json(200, { record: out.record });
          });
        }

        return json(405, { error: 'unsupported method' });
      }


    /* ---------------------------------------------------------------- readings
         A reading is evidence, so the server decides what a reading is: the identity
         comes from the session, the time from the clock, the ordinal from the list. A
         client that sends any of those is ignored. Append only - a correction is a new
         reading that supersedes the old one, which is why there is no PATCH or DELETE. */
      const READING_ROUTE = /^\/api\/v1\/records\/([A-Za-z0-9._-]{1,64})\/readings$/;
      const readingMatch = READING_ROUTE.exec(pathname);

      if (readingMatch) {
        const code = readingMatch[1];
        if (req.method !== 'POST') {
          return json(405, { error: 'readings are appended, never edited',
                             detail: 'Send a new reading with `supersedes` to correct one.' });
        }
        return readBody(16 * 1024).then((body) => {
          if (body && body.error) return json(body.too_large ? 413 : 400, { error: body.error });
          const who = resolveActor(req);
          const rec = store.getRecord(code);
          if (!rec) return json(404, { error: 'No record with code ' + code });
          if (who.actor && !isReaderOf(rec, who.actor)) {
            return json(403, { error: 'not your experiment',
              detail: 'Readings are recorded by the idea owner or a contributor, not by the panel. ' +
                      who.actor + ' is neither for ' + code + '.' });
          }
          /* serialise() returns a promise; treating it as a value is what made this
             answer 201 with an empty body for every request. */
          return store.addReading(code, body || {}, who.actor).then((out) => {
            if (out && out.error) return json(out.status || 400, out);
            return json(201, { reading: out.reading, record: out.record });
          });
        });
      }

      /* ------------------------------------------------------------------ photos
       Sandbox evidence. The browser re-encodes each picture through a canvas before
       sending it, which does two things: it caps the size, and it drops the EXIF
       block - and a phone photo's EXIF carries the coordinates of where it was
       taken. Nothing here accepts a file the client names; the id is generated and
       the extension comes from the magic bytes, not from the filename. */
        /* -------------------------------------------------------------- experiments
             An experiment is a hypothesis being tested; its runs are what was tried and how each
             ended. Both are appended, and both carry who did it and when, so neither can be
             written by a client that names itself. The store holds the rules; these are the way
             in. */
        const EXP_ROUTE = /^\/api\/v1\/records\/([A-Za-z0-9._-]{1,64})\/experiments$/;
        const RUN_ROUTE = /^\/api\/v1\/records\/([A-Za-z0-9._-]{1,64})\/experiments\/([A-Za-z0-9-]{1,40})\/runs$/;
        const CLOSE_ROUTE = /^\/api\/v1\/records\/([A-Za-z0-9._-]{1,64})\/experiments\/([A-Za-z0-9-]{1,40})\/close$/;
        const expMatch = EXP_ROUTE.exec(pathname);
        const runMatch = RUN_ROUTE.exec(pathname);
        const closeMatch = CLOSE_ROUTE.exec(pathname);

        if (expMatch || runMatch || closeMatch) {
          const code = (expMatch || runMatch || closeMatch)[1];
          if (req.method !== 'POST') {
            return json(405, { error: 'experiments and runs are appended, never edited' });
          }
          return readBody(16 * 1024).then((body) => {
            if (body && body.error) return json(body.too_large ? 413 : 400, { error: body.error });
            const who = resolveActor(req);
            const rec = store.getRecord(code);
            if (!rec) return json(404, { error: 'No record with code ' + code });
            /* The same rule as readings: the people who run the experiment record what it did,
               not the panel that will judge it. */
            if (who.actor && !isReaderOf(rec, who.actor)) {
              return json(403, { error: 'not your experiment',
                detail: 'Experiments are run by the idea owner or a contributor. ' +
                        who.actor + ' is neither for ' + code + '.' });
            }
            const call = expMatch
              ? store.startExperiment(code, body || {}, who.actor)
              : runMatch
                ? store.addRun(code, runMatch[2], body || {}, who.actor)
                : store.closeExperiment(code, closeMatch[2], body || {}, who.actor);
            return call.then((out) => {
              if (out && out.error) {
                return json(out.status || 400, { error: out.error, detail: out.detail, known: out.known });
              }
              return json(201, { record: out.record, experiment: out.experiment, run: out.run });
            });
          });
        }


    const PHOTO_ROUTE = /^\/api\/v1\/records\/([A-Za-z0-9._-]{1,64})\/photos(?:\/([A-Za-z0-9-]{8,64}))?$/;
    const photoMatch = PHOTO_ROUTE.exec(pathname);

    if (photoMatch) {
      const code = photoMatch[1];
      const photoId = photoMatch[2];

      if (req.method === 'POST' && !photoId) {
        return readBody(3 * 1024 * 1024).then((body) => {
          if (body && body.error) return json(body.too_large ? 413 : 400, { error: body.error });

          const caption = String(body.caption == null ? '' : body.caption).trim();
          if (!caption) return json(422, { error: 'a caption is required — say what the photo shows' });
          if (caption.length > store.MAX_CAPTION_LENGTH) {
            return json(422, { error: 'caption must be ' + store.MAX_CAPTION_LENGTH + ' characters or fewer' });
          }

          const raw = String(body.data == null ? '' : body.data);
          const m = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(raw);
          if (!m) return json(422, { error: 'data must be a base64 data URL for a JPEG or PNG' });
          const declared = m[1];

          let buf;
          try { buf = Buffer.from(m[2], 'base64'); } catch (e) { return json(422, { error: 'could not decode the image' }); }
          if (!buf || !buf.length) return json(422, { error: 'the image is empty' });
          if (buf.length > store.MAX_PHOTO_BYTES) {
            return json(413, { error: 'image is ' + Math.round(buf.length / 1024) + 'KB; the limit is ' +
              Math.round(store.MAX_PHOTO_BYTES / 1024) + 'KB' });
          }

          /* Sniff it. A declared type is a claim; the first bytes are the file. */
          const isJpeg = buf.length > 3 && buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF;
          const isPng = buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47;
          if (!isJpeg && !isPng) return json(422, { error: 'that is not a JPEG or PNG, whatever it is called' });
          if (declared === 'jpeg' && !isJpeg) return json(422, { error: 'declared JPEG but the bytes are not' });
          if (declared === 'png' && !isPng) return json(422, { error: 'declared PNG but the bytes are not' });

          const ext = isJpeg ? 'jpg' : 'png';
          const id = crypto.randomUUID();
          const dir = path.join(UPLOAD_DIR, code);
          const file = path.join(dir, id + '.' + ext);
          try {
            fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(file, buf);
          } catch (e) {
            return json(500, { error: 'could not store the image: ' + e.message });
          }

          const photo = {
            id,
            file: code + '/' + id + '.' + ext,
            type: isJpeg ? 'image/jpeg' : 'image/png',
            bytes: buf.length,
            caption,
            uploaded_at: new Date().toISOString(),
            uploaded_by: actor || null
          };

          return store.addPhoto(code, photo, actor).then((result) => {
            if (result && result.error) {
              try { fs.unlinkSync(file); } catch (e) { /* the record is the truth; a stray file is harmless */ }
              return json(result.problems ? 422 : 404, { error: result.error, problems: result.problems });
            }
            console.log(`${log} → 201 photo ${id} on ${code}`);
            return json(201, { photo, record: result.record });
          });
        }).catch((e) => json(500, { error: 'upload failed: ' + e.message }));
      }

      if (req.method === 'DELETE' && photoId) {
        const found = store.getPhoto(code, photoId);
        if (!found) return json(404, { error: 'No photo ' + photoId + ' on ' + code });
        return store.removePhoto(code, photoId, actor).then((result) => {
          if (result && result.error) return json(404, { error: result.error });
          try { fs.unlinkSync(path.join(UPLOAD_DIR, found.file)); } catch (e) { /* already gone */ }
          return json(200, { record: result.record });
        });
      }

      return send(res, 405, 'Method Not Allowed', { 'content-type': 'text/plain' });
    }

    const codeOf = () => { try { return decodeURIComponent(pathname.replace('/api/v1/records', '').replace(/^\//, '')); } catch (e) { return ''; } };
    /* refuse anything that is not a plain record code — the code reaches the store */
    const safeCode = (c) => /^[A-Za-z0-9._-]{1,64}$/.test(c);

    if (pathname === '/api/v1/records') {
      if (req.method === 'POST') {
        return readBody().then((body) => {
          if (body && body.error) return json(body.too_large ? 413 : 400, { error: body.error });
          return store.createRecord(body, actor).then((result) => {
            if (result && result.error) return json(422, { error: result.error, problems: result.problems });
            console.log(`${log} → 201 ${result.code}`);
            /* No email here. The intake writes a draft as soon as it reads the paragraph; the
               panel is asked to assess only when the author submits, which is a later step. */
            return json(201, { record: result });
          });
        }).catch((e) => json(500, { error: 'store failed: ' + e.message }));
      }
      if (req.method === 'GET') {
        return json(200, store.listRecords({
          stage: url.searchParams.get('stage'),
          status: url.searchParams.get('status'),
          priority_id: url.searchParams.get('priority_id'),
          q: url.searchParams.get('q')
        }));
      }
      return send(res, 405, 'Method Not Allowed', { 'content-type': 'text/plain' });
    }
  /* Scores are appended, never posted wholesale. The caller cannot name a scorer: the identity
     comes from the session, and the seat from the assignment matrix. */
  const scoreMatch = pathname.match(/^\/api\/v1\/records\/([^/]+)\/scores$/);
  if (scoreMatch) {
    const scoreCode = scoreMatch[1];
    if (!safeCode(scoreCode)) return json(400, { error: 'invalid record code' });
    if (req.method !== 'POST') return json(405, { error: 'use POST to add a score' });

    const beforeScore = store.getRecord(scoreCode);
    if (!beforeScore) return json(404, { error: 'No record with code ' + scoreCode });

    return readBody().then((body) => {
      if (body && body.error) return json(body.too_large ? 413 : 400, { error: body.error });
      if (REQUIRE_AUTH && !actor) {
        return json(401, { error: 'sign in to score',
          detail: 'The scorer is the signed-in person; a score with no identity cannot be attributed.' });
      }

      const matrix = ASSIGNMENT.load(store.DATA_DIR);
      const mine = rolesOf(actor);
      const wanted = ASSIGNMENT.seatsFor(beforeScore, matrix);
      if (actor && !ASSIGNMENT.mayScore(beforeScore, { roles: mine }, matrix)) {
        return json(403, {
          error: 'not your assessment',
          detail: actor + ' holds ' + (mine.join(', ') || 'no seat') + '. This record is assessed by ' + wanted.join(', ') + '.',
          seats: wanted
        });
      }

      body.seat = mine.filter((r) => wanted.indexOf(r) >= 0)[0] || null;
      return store.addScore(scoreCode, body, actor).then((out) => {
        if (out.error) return json(out.status || 400, out);
        console.log(log + ' → 201 score on ' + scoreCode + ' by ' + actor);
        notifyPanelComplete(out.record).catch(() => {});
        return json(201, { score: out.score, record: out.record });
      });
    }).catch((e) => json(500, { error: 'could not record the score: ' + e.message }));
  }


    const code = codeOf();
    if (!safeCode(code)) return json(400, { error: 'invalid record code' });

    if (req.method === 'GET') {
      const found = store.getRecord(code);
        const whoNow = resolveActor(req);
        const foundNow = found;
      if (!found) return json(404, { error: 'No record with code ' + code });
        return json(200, { record: redactScores(found, whoNow.actor) });
    }
    if (req.method === 'DELETE') {
      /* Only the people who administer the panel may remove a record, and only with the reason the
         audit will keep. A demo record is indistinguishable from a real one once it is written, so
         deleting has to be a deliberate act by somebody accountable. */
      const whoDel = resolveActor(req);
      const current = store.getRecord(code);
      /* An author may withdraw their own draft: the intake writes a draft as soon as it reads the
         paragraph, so cancelling that review left a record behind with no way to remove it. A
         submitted record still needs an administrator, because somebody is already assessing it. */
      const ownDraft = !!(current && current.status === 'draft' && current.created_by &&
        whoDel.actor && String(current.created_by).toLowerCase() === String(whoDel.actor).toLowerCase());
      if (!canAdministerRoles(whoDel.actor) && !ownDraft) {
        return json(403, { error: 'not allowed',
          detail: 'removing a record is an administrator action (DGM or coordinator), or the author of a draft' });
      }
      return readBody().then((body) => {
        const reason = String((body && body.reason) || '').trim();
        if (!ownDraft && !reason) return json(422, { error: 'a reason is required', detail: 'the audit keeps it' });
        const out = store.deleteRecord(code, whoDel.actor);
        if (out.error) return json(out.status || 400, out);
        console.log(`${log} → 200 deleted ${code} by ${whoDel.actor}`);
        return json(200, { deleted: code, title: out.removed && out.removed.title });
      }).catch((e) => json(500, { error: 'could not delete: ' + e.message }));
    }

    if (req.method === 'PATCH' || req.method === 'PUT') {
      return readBody().then((body) => {
        if (body && body.error) return json(body.too_large ? 413 : 400, { error: body.error });

        /* Submitting is not a status flag. The panel cannot evaluate a number that is not there, so
           a record cannot become active without its estimate: a unit, two numbers, a method and a
           source. Told which one is missing, not "invalid". */
        if (body && body.status === 'active') {
          const now = store.getRecord(code);
          const e = (body.estimate && typeof body.estimate === 'object')
            ? body.estimate : ((now && now.record && now.record.estimate) || null);
          const missing = [];
          if (!e) missing.push('the estimate');
          else {
            if (!e.unit) missing.push('Unit');
            if (e.current === '' || e.current == null) missing.push('Current');
            if (e.expected === '' || e.expected == null) missing.push('Expected');
            if (e.unit === 'Percent' && !String(e.measure || '').trim()) missing.push('Measure');
            if (!String(e.method || '').trim()) missing.push('Calculation Method');
            if (!String(e.source || '').trim()) missing.push('Source');
          }
          if (missing.length) {
            return json(422, { error: 'this idea is not ready to submit', detail: 'Missing: ' + missing.join(', ') });
          }
        }

          /* Anything the server decides itself is removed from what the client sent, before
             anything reads it. `escalated` is the dangerous one: it used to skip a gate's
             second signature, so a single holder of one required role could move a
             two-signature gate and the record would say a DGM had overruled it. `decided_by`
             and `gate` are the same kind of field - the session and the target stage know
             better than whoever is posting. */
          if (body && typeof body === 'object') {
            delete body.escalated;
            delete body.decided_by_roles;
            if (actor) delete body.decided_by;

            /* Who validated the number is the same class of field as who decided: it names a
               person's act, so the client does not get to write it. A benefit case posted by
               anyone other than the finance controller keeps its figures but loses the
               attribution - and says who prepared it instead, so the difference between
               "claimed" and "checked" stays visible. */
            /* Only enforced when there is an identity to attribute to. With sign-in off
               there is no "who", and refusing every value would make the gate unusable in the
               one configuration where nobody can be named - the projection's stage check is
               what protects the number there. */
            if (actor && body.benefit_case && typeof body.benefit_case === 'object') {
              const holdsFinance = rolesOf(actor).indexOf('FC') >= 0;
              delete body.benefit_case.validated_at;
              if (holdsFinance) {
                body.benefit_case.validated_by = actor;
                body.benefit_case.validated_at = new Date().toISOString();
              } else {
                delete body.benefit_case.validated_by;
                body.benefit_case.prepared_by = actor;
              }
            }
            /* The trade compliance classification is a statement someone made; record who.
               The value is theirs to set, the attribution is not. */
            if (body.productisation && typeof body.productisation === 'object' &&
                body.productisation.tcc && typeof body.productisation.tcc === 'object' && actor) {
              body.productisation.tcc.recorded_by = actor;
            }
            /* The gate recorded on a transition is the one the server derived. A client that
               writes `gate: 'G3'` on a move that stops a record was putting a gate's name on a
               decision no gate made. */
            if (body.stage) body.gate = GATE_FOR_STAGE[body.stage] || null;
          }

        /* Two fields are panel actions rather than authoring: scores, and the
           stage the record sits in. Anyone signed in may correct their own
           wording; moving or scoring an idea is what the panel is for.

           The check only applies to an identified actor. With sign-in off there
           is no "who" to check against, and a gate that refuses everybody is not
           a gate, it is an outage - that is the REQUIRE_AUTH flag's job. */
        const panelField = body && (('scores' in body) || ('stage' in body));

          if (panelField && actor && !isPanel(actor)) {
          console.log(`${log} → 403 ${actor} is not on the panel`);
          return json(403, {
            error: 'panel action',
            detail: 'Scoring an idea and moving it between stages are panel actions. ' +
                    'The roles held by ' + actor + ' are: ' + (rolesOf(actor).join(', ') || 'none') + '.',
            panel_roles: PANEL_ROLES
          });
        }

        /* Exit conditions come before identity, and they apply with or without a
           sign-in, because they check completeness rather than permission. A record
           cannot enter the sandbox until the things the experiment needs are actually
           on it - and the browser is told exactly which ones are missing. */
        if (body && body.stage) {
          const gate = GATE_FOR_STAGE[body.stage];
          /* Gate 3's exits are enforced now. They were held while no page could create an
             experiment or close one, because a gate that refuses everybody is an outage; the
             record page has the form, so a record can earn its way out and one without an
             experiment cannot. */
          if (gate) {
            const before = store.getRecord(code);
            if (before) {
              /* Gate 4, 5 and 6 evidence may arrive in the same request as the move: a
                 business case, a deployment record or a benefit case written by the page on
                 the way to the gate. The check reads the record as it will be after this
                 request, not as it was before it, so evidence sent with the move counts and
                 the caller does not have to know to send two requests. */
              /* The finance controller signing Gate 6 is the act that validates the number,
                 so the attribution is written here rather than trusted from the request. A
                 second signer (the DGM, arriving first) does not write it, and their request
                 does not carry it either. */
              if (gate === 'G6' && actor && rolesOf(actor).indexOf('FC') >= 0 && before) {
                const prior = (before.benefit_case && typeof before.benefit_case === 'object') ? before.benefit_case : {};
                const sent = (body.benefit_case && typeof body.benefit_case === 'object') ? body.benefit_case : {};
                body.benefit_case = Object.assign({}, prior, sent, {
                  validated_by: actor, validated_at: new Date().toISOString()
                });
              }
              const EVIDENCE_KEYS = ['productisation', 'deployment', 'benefit_case', 'release'];
              const candidate = Object.assign({}, before);
              for (const k of EVIDENCE_KEYS) {
                if (!body || body[k] == null) continue;
                /* Merged, not replaced: a second signer sends the case again without the
                   attribution the first signer wrote, and replacing would erase it. */
                candidate[k] = (typeof body[k] === 'object' && !Array.isArray(body[k]) &&
                                before[k] && typeof before[k] === 'object')
                  ? Object.assign({}, before[k], body[k])
                  : body[k];
              }
              const exit = GateExit.check(candidate, gate, { capexThreshold: SETTINGS.effective(store.DATA_DIR).six_pager.capex_threshold_usd });
              if (!exit.ok) {
                console.log(`${log} → 409 ${gate} exit not met for ${code}`);
                return json(409, {
                  error: 'gate exit not met',
                  detail: `${gate} needs ${exit.items.filter((i) => !i.ok).length} more thing(s) before this record can move.`,
                  gate, items: exit.items
                });
              }
            }
          }
        }

        /* A gate is not just a stage change: it is a decision by a named role. Three things
           are checked, in this order, because the order is the rule.

           1. Nobody decides their own idea. This comes first: it applies to everybody,
              including the DGM, and an override that skipped it would rewrite the
              record's own history.
           2. Some gates belong to a role.
           3. The DGM may decide any gate, with a reason, and the record says it was
              escalated rather than pretending the gate's roles agreed. */
        /* An admission has to name the person who will run the experiment. The form asked for it
           and nothing required it, so a record could enter the sandbox with nobody attached and
           every later page had to guess whose work it was. */
        if (body && body.stage === 'sandbox') {
          const pre = store.getRecord(code) || {};
          const eng = (body.decision && body.decision.sandbox_engineer) || pre.owner_id;
          if (!eng || !String(eng).trim()) {
            return json(422, {
              error: 'an admission must name the sandbox engineer',
              detail: 'Gate 2 admits a record to an experiment, and an experiment has to belong to ' +
                'somebody. Name who runs it.'
            });
          }
        }

        /* Which gate decides this move. A move to a stage with its own gate uses that one; a
           move that stops a record - parked, rejected - has no target gate, so it is decided at
           the gate the record is trying to leave. Without this, stopping a record from the
           sandbox was not a Gate 3 decision at all, and anybody on the panel could do it. */
        const leavingGate = body && body.stage
          ? (GATE_FOR_STAGE[body.stage] || null)
          : null;
        /* The gate a record is waiting on, given the stage it is in. `idea` is included: a
           record at the start is waiting on Gate 1, and leaving that out was the same hole as
           parking out of the sandbox - the check keyed on a gate that did not exist, so it never
           fired and any panel member could reject somebody else's idea. */
        const beforeMove = store.getRecord(code);
        const STAGE_GATE = { idea: 'G1', prioritised: 'G2', sandbox: 'G3', validated: 'G4',
          productising: 'G5', deployed: 'G6' };
        const currentGate = beforeMove ? (STAGE_GATE[beforeMove.stage] || null) : null;
        /* Only a stage change is a gate decision. An edit to a field is not, and treating it as
           one meant a plain update to an idea was refused because the author does not hold the
           seat that decides Gate 1. */
        const decidingGate = body && body.stage ? (leavingGate || currentGate) : null;

        /* Who may stop a record. For most stages it is the gate's own deciders. Productising is
           the exception: the two who authorised building it can withdraw that authorisation, so
           Gate 4's roles count alongside Gate 5's. Approving something in and being unable to
           stop it again is not a decision right, it is a trap. */
        const STOP_DECIDERS = {
          idea: ['DGM'],
          prioritised: GATE_DECIDERS.G2,
          sandbox: GATE_DECIDERS.G3,
          validated: GATE_DECIDERS.G4,
          productising: (GATE_DECIDERS.G4 || []).concat(GATE_DECIDERS.G5 || []),
          deployed: GATE_DECIDERS.G6
        };

        /* The transition records the gate that decided it, derived here. A move that stops a
           record from the sandbox was recorded with no gate at all, so the audit said nothing
           about what had been overruled. */
        if (body && body.stage && decidingGate) body.gate = decidingGate;
        let escalated = false;
        const actorRoles = actor ? rolesOf(actor) : [];
        const holds = (r) => actorRoles.indexOf(r) >= 0;

        if (decidingGate && actor && decidingGate !== 'G1') {
          const before = store.getRecord(code);
          const mine = before && [before.created_by, before.owner_id]
            .some((pp) => pp && String(pp).toLowerCase() === String(actor).toLowerCase());
          if (mine) {
            console.log(`${log} → 403 ${actor} would decide their own record`);
            return json(403, {
              error: 'cannot decide your own idea',
              detail: `${actor} submitted or owns ${code}, so somebody else has to decide ${decidingGate}.`,
              gate: decidingGate
            });
          }
        }

        /* The DGM may overrule any gate - except one that needs the DGM's own signature.

   Gate 6 asks the finance controller to verify the number and the DGM to sign it. If the
   DGM's arrival were treated as an override, it would satisfy the gate alone and the record
   would show one signature where the design asks for two, with the finance check lost. In
   those gates the DGM signs as themselves, one vote among the required ones, and nothing is
   escalated. */
        /* The DGM is not overruling a gate when the gate is theirs. Two cases: a gate whose
           required signatures include the DGM (G6), and a gate the DGM decides outright (G1).
           In both the signature is normal and must not be marked escalated - flagging every
           Gate 1 approval as an escalation would make the flag mean nothing. */
        const dgmIsNormal = !!(decidingGate && (
          (GATE_SIGNATURES[decidingGate] || []).indexOf('DGM') >= 0 ||
          (GATE_DECIDERS[decidingGate] || []).indexOf('DGM') >= 0));
        const dgmIsRequired = dgmIsNormal;
        if (decidingGate && actor && holds('DGM') && !dgmIsRequired) {
          if (!body.reason || !String(body.reason).trim()) {
            return json(422, {
              error: 'an escalation must say why',
              detail: `${actor} may decide ${decidingGate} over the usual roles, but only with a reason.`,
              gate: decidingGate
            });
          }
          escalated = true;
        } else {
          /* A move that stops a record uses the stopping rights for its stage, which for

             productising includes the two who authorised building it. Every other move uses the

             gate's own deciders. */



            let stoppingSeat = null;
            const stopping = body.stage === 'parked' || body.stage === 'rejected';
            if (stopping && beforeMove) {
              const allowed = STOP_DECIDERS[beforeMove.stage] || [];
              stoppingSeat = actorRoles.find((r) => allowed.indexOf(r) >= 0) || null;
            }
          const required = stopping

            ? ((beforeMove && STOP_DECIDERS[beforeMove.stage]) || (decidingGate && GATE_DECIDERS[decidingGate]))

            : (decidingGate && GATE_DECIDERS[decidingGate]);
          if (required && actor && !required.some(holds)) {
            console.log(`${log} → 403 ${actor} cannot decide ${decidingGate}`);
            return json(403, {
              error: 'not your decision',
              detail: `${decidingGate} is decided by ${required.join(' or ')}. ` +
                      `${actor} holds: ${actorRoles.join(', ') || 'none'}.`,
              gate: decidingGate, required
            });
          }
        }

        /* A score is an assessment, and only the five assessing seats make one. A decision role
             that scored would be counted in I2 as if it had assessed the idea. */
          if (body && Array.isArray(body.scores)) {
            const bad = body.scores.filter((x) => x && x.role && SCORING_ROLES.indexOf(String(x.role)) < 0);
            if (bad.length) {
              return json(422, {
                error: 'a score must come from an assessing seat',
                detail: 'These roles assess: ' + SCORING_ROLES.join(', ') + '. ' +
                        'A decision role does not score, and counting one would inflate the quorum.',
                offending: bad.map((x) => ({ role: x.role, scorer: x.scorer }))
              });
            }
          }

          /* A gate that needs two signatures does not move the record on the first one.
             It waits, visibly, and both names end up in the transition. */

            /* Declared here because the store call below needs it, and it is set inside the
               block that knows which gate this is. */
            let recommendation = null;
            let gate1Confirmed = null;            /* The seat whose authority allowed a stop, when it is not the gate's own decider. */
            /* A move that stops a record uses the stopping rights for its stage, and the
               transition records which seat those rights came from. */


          if (body && body.stage && actor) {
            const gateForStage = GATE_FOR_STAGE[body.stage];
            /* An escalation is one signature that stands for all of them, which is why it
               carries a reason and is recorded as escalated rather than as the gate
               agreeing. */
            const requiredSig = gateForStage ? GATE_SIGNATURES[gateForStage] : null;

            /* Stopping a record is a decision too, and it is the one that produces the learning.

               It has to say why - including when the evidence said the experiment worked, because

               'we proved it and are not proceeding' is exactly the case worth writing down. */

            if (body.stage === 'parked' || body.stage === 'rejected') {

              if (!body.reason || !String(body.reason).trim()) {

                return json(422, {

                  error: 'stopping needs a reason',

                  detail: 'Say what was learned, or why this is not proceeding. It is the part ' +

                    'somebody reads six months from now.',

                  recommendation: recommendation

                });

              }

            }

            /* ------------------------------------------------------------ Gate 1 rules
           The panel scores; the system adds them and states the band; the DGM decides. Three
           things are enforced here rather than left to the page.

           Without this the scoring form could be as complete as it liked and an approval could
           still skip it, which made "the panel advises, the DGM decides" a convention rather
           than a rule. */
        if (decidingGate === 'G1' && actor && body.stage === 'prioritised') {
          const beforeG1 = store.getRecord(code);
          const pos = beforeG1 ? Review.panelPosition(beforeG1) : { count: 0, average: null, band: null };
          const mine = beforeG1 && String(beforeG1.created_by || '').toLowerCase() === String(actor).toLowerCase();
          const ascored = pos.count > 0;

          /* The DGM's own idea: approved without the panel, and the record says so rather than
             pretending a panel recommended it. Only Gate 1 - G2 to G6 still forbid deciding your
             own record. */
          if (mine && holds('DGM')) {
            body.self_submitted = true;
            body.reason = body.reason && String(body.reason).trim() ? body.reason : 'submitted by DGM';
          } else if (pos.count < 3) {
            /* Not enough assessments to advise anything. The DGM may still approve - but by the
               escalation path, with a reason, so the record shows an override of the evidence
               requirement rather than a normal pass. */
            if (!body.reason || !String(body.reason).trim()) {
              return json(422, {
                error: 'not enough assessment',
                detail: 'Gate 1 asks for three assessments; this record has ' + pos.count + '. ' +
                  'That is ' + (3 - pos.count) + ' more. Approving anyway needs a reason.',
                scored: pos.count,
                needs: 3 - pos.count,
                recommendation: null
              });
            }
            escalated = true;
          } else if (pos.band && pos.band.key !== 'approve') {
            /* The panel's average says park or reject. Advancing against that is an override. */
            if (!body.reason || !String(body.reason).trim()) {
              return json(422, {
                error: 'the panel does not support this',
                detail: 'The scores average ' + pos.average + ' of 25, which is ' + pos.band.label +
                  '. Advancing anyway needs a reason.',
                recommendation: pos.band.key,
                average: pos.average
              });
            }
            escalated = true;
          }

          recommendation = pos.band ? pos.band.key : null;
          gate1Confirmed = !!(pos.band && pos.band.key === 'approve');
        }

        /* The system answers the Gate 3 question first, from the readings. A departure from
               that answer is allowed, but not silently: it has to say why. */
            if (decidingGate === 'G3') {
              const beforeG3 = store.getRecord(code);
              try { recommendation = GateVerdict.recommend(beforeG3).recommendation; } catch (e) { recommendation = null; }
              if (recommendation && recommendation !== 'validated' && body.stage === 'validated') {
                if (!body.reason || !String(body.reason).trim()) {
                  return json(422, {
                    error: 'the evidence does not support this',
                    detail: 'The readings suggest ' + recommendation.replace(/_/g, ' ') +
                      '. Overriding that needs a reason.',
                    recommendation: recommendation
                  });
                }
              }
            }

            const needsTwo = !!(requiredSig && !escalated);
            if (needsTwo) {
              const mine = rolesOf(actor).filter((r) => requiredSig.indexOf(r) >= 0);
              if (!mine.length) {
                return json(403, {
                  error: 'not your decision',
                  detail: `${gateForStage} is signed by ${requiredSig.join(' and ')}. ` +
                          `${actor} holds: ${rolesOf(actor).join(', ') || 'none'}.`,
                  gate: gateForStage, required: requiredSig
                });
              }
              return store.applyApproval(code, {
                gate: gateForStage,
                target: body.stage,
                required: requiredSig,
                role: mine[0],
                action: body.approval_action || 'approve',
                reason: body.reason
              }, actor).then((out) => {
                if (out.error) return json(out.status || 400, out);
                if (out.pending) {
                  return json(202, {
                    awaiting: requiredSig.filter(
                      (r) => !out.pending.signatures.some((x) => x.role === r)),
                    pending: out.pending,
                    record: out.record
                  });
                }
                return json(out.rejected ? 200 : out.withdrawn ? 200 : 200, out);
              });
            }
          }

                    return store.updateRecord(code, body, actor, {
                      escalated, recommendation,
                      selfSubmitted: body.self_submitted === true,
                      /* Worked out here from the record and the actor, so it cannot depend on a name
                         declared in a scope this line cannot see. */
                      stoppingSeat: (function () {
                        if (!body || (body.stage !== 'parked' && body.stage !== 'rejected')) return null;
                        const b = store.getRecord(code);
                        const allowed = (b && STOP_DECIDERS[b.stage]) || [];
                        return rolesOf(actor).find((r) => allowed.indexOf(r) >= 0) || null;
                      })()
                    }).then((result) => {
          if (result && result.error) {
            /* A refused transition is a conflict with the record's current state, not a
               missing record. Answering 404 for it taught the caller to go looking for a
               record that is right there. */
            if (result.error === 'illegal transition') return json(409, result);

            if (result.error === 'illegal resume') return json(409, result);

            /* A resume without a reason is a content problem the caller can fix, so 422. */

            if (result.status === 422) return json(422, result);
            return json(404, { error: result.error });
          }
          console.log(`${log} → 200 ${code} (${(result.changed || []).join(',') || 'no change'})`);
          /* The moment the author submits for evaluation: the seats the matrix asks for are told,
             and only then. Not before the answer, and never at draft creation. */
          if (result.record && result.record.status === 'active' &&
              (result.changed || []).indexOf('status') >= 0) {
            notifyNewIdea(result.record).catch(() => {});
          }
          /* The same filter the read path uses, so a decision's response cannot leak the scores
             the panel is still blind to. */
          return json(200, Object.assign({}, result, { record: redactScores(result.record, actor) }));
        });
      }).catch((e) => json(500, { error: 'store failed: ' + e.message }));
    }
    return send(res, 405, 'Method Not Allowed', { 'content-type': 'text/plain' });
  }

  /* --------------------------------------------------------- model registry --
     I6 is the invariant that says an AI model carries a model card current within
     180 days. The gate refuses an approval without one, but refusal is only half a
     rule: somebody has to be able to see which cards exist, which are ageing, and
     which are missing - before a gate asks. That is this view. */
  if (pathname === '/api/v1/models') {
    const whoModels = resolveActor(req);
    const json = (code, value) => send(res, code, JSON.stringify(value), { 'content-type': 'application/json' });
    if (!whoModels.actor && REQUIRE_AUTH) {
      return json(401, { error: 'sign in required', detail: 'The registry is read from the records, and reading them needs a name.', sign_in: '/auth/login' });
    }

    const now = new Date().toISOString();
    const listed = store.listRecords() || {};
    const records = Array.isArray(listed.records) ? listed.records : [];
    /* listRecords() does not carry type or decision, so the registry reads the full
       records through the store's own accessor rather than a second projection. */
    const full = records.map((r) => store.getRecord(r.code) || r).filter(Boolean);
    const all = full.map((r) => modelGovernance(r, now));

    const summary = {
      records: all.length,
      not_required: all.filter((m) => m.state === 'not_required').length,
      registered: all.filter((m) => m.state !== 'not_required').length,
      current: all.filter((m) => m.state === 'current').length,
      due_soon: all.filter((m) => m.state === 'due_soon').length,
      stale: all.filter((m) => m.state === 'stale').length,
      incomplete: all.filter((m) => m.state === 'incomplete').length,
      missing: all.filter((m) => m.state === 'missing').length,
      egress_missing: all.filter((m) => m.outside_estate && !m.egress_recorded).length,
      max_age_days: MODEL_CARD.MODEL_CARD_MAX_AGE_DAYS
    };

    return json(200, {
      summary: summary,
      models: all.filter((m) => m.state !== 'not_required')
    });
  }

  /* ------------------------------------------------------------ the tray ----
     "What is waiting on me" is the one thing an operating system should be able
     to answer without being asked twice. It is computed from the record store and
     the roster, not from a notifications table: a notification that can disagree
     with the records is a second source of truth, and it will.

     Two seats have a decision that nothing else can make:
       - an `idea` with no recorded decision waits on the DGM (Gate 1 panel);
       - a `prioritised` record waits on the BLM (Gate 2 admission).
     Everything else is work in progress, not a decision, and is deliberately not
     in this list - a tray that lists everything is a tray nobody reads. */
  if (pathname === '/api/v1/tray') {
    const whoTray = resolveActor(req);
    const json = (code, value) => send(res, code, JSON.stringify(value), { 'content-type': 'application/json' });
    if (!whoTray.actor) return json(200, { signed_in: false, count: 0, items: [], sla_days: null });

    const held = rolesOf(whoTray.actor);
    const cfg = SETTINGS.effective(store.DATA_DIR).gate;
    const slaDays = Number(cfg.gate2.sla_days) || 10;
    const required = Number(cfg.gate1_review.required_scores) || 3;
    const records = store.decisionQueue() || [];
    const now = Date.now();
    const daysSince = (iso) => {
      const t = new Date(iso || 0).getTime();
      return isFinite(t) && t > 0 ? Math.floor((now - t) / 86400000) : null;
    };

    const items = [];
    records.forEach((r) => {
      if (!r || !r.code) return;
      const entered = daysSince(r.stage_entered_at || r.updated_at || r.created_at);

      if (r.stage === 'idea') {
        if (r.decided) return;
        const scored = r.scored;
        items.push({
          kind: 'gate1',
          seat: 'Gate 1 · prioritise',
          waiting_on: 'DGM and the panel',
          roles: PANEL_ROLES,
          code: r.code,
          title: r.title || r.code,
          stage: r.stage,
          days: entered,
          overdue: entered !== null && entered > slaDays,
          detail: scored >= required
            ? 'scored by ' + scored + ' — ready for a decision'
            : 'scored by ' + scored + ' of ' + required + ' — evidence still short',
          href: './inbox.html'
        });
        return;
      }

      if (r.stage === 'prioritised') {
        items.push({
          kind: 'gate2',
          seat: 'Gate 2 · admit to Sandbox',
          waiting_on: 'BLM',
          roles: ['BLM'],
          code: r.code,
          title: r.title || r.code,
          stage: r.stage,
          days: entered,
          overdue: entered !== null && entered > slaDays,
          detail: entered === null ? 'waiting for an admission decision'
            : 'waiting ' + entered + ' day' + (entered === 1 ? '' : 's') + ' for an admission decision',
          href: './gate2.html'
        });
      }
    });

    /* Visibility is by seat, not by seniority: a person sees the decisions they
       can actually make. The DGM does not see Gate 2 items because the DGM does
       not decide Gate 2 - being told about work you cannot act on is noise. */
    const mine = items.filter((it) => it.roles.some((r) => held.indexOf(r) >= 0));
    mine.sort((a, b) => (Number(b.overdue) - Number(a.overdue)) || ((b.days || 0) - (a.days || 0)));

    return json(200, {
      signed_in: true,
      actor: whoTray.actor,
      roles: held,
      count: mine.length,
      overdue: mine.filter((i) => i.overdue).length,
      sla_days: slaDays,
      items: mine
    });
  }

  /* -------------------------------------------------- gate configuration ----
     The administration page used to write these into the browser's session
     storage: the page showed a weight, the engines never saw it, and a reload
     reverted it while the audit trail said otherwise. The rule the gates read
     lives on the server now, and every page is handed it in its own HTML.

     Reading is open; writing is the DGM's, validated here rather than in the
     form, and audited with the fields that actually changed. */
  if (pathname === '/api/v1/settings') {
    const whoSettings = resolveActor(req);
    const json = (code, value) => send(res, code, JSON.stringify(value), { 'content-type': 'application/json' });

    if (req.method === 'GET') {
      const effective = SETTINGS.effective(store.DATA_DIR);
      return json(200, {
        settings: effective,
        can_edit: !!(whoSettings.actor && canAdministerRoles(whoSettings.actor)),
        edited_by: whoSettings.actor || null
      });
    }

    if (req.method === 'POST') {
      /* With a sign-in system, the seat is required. Without one - a local run,
         a suite - there is no seat to check, and refusing everything would mean
         a fresh install cannot be configured at all. The rule is: if we know who
         you are, you must be the DGM; if the deployment has no identities, the
         write is attributed to nobody and says so. */
      if (!whoSettings.actor && REQUIRE_AUTH) {
        return json(401, { error: 'sign in required', detail: 'A configuration change is attributed. Sign in to make one.', sign_in: '/auth/login' });
      }
      if (whoSettings.actor && !canAdministerRoles(whoSettings.actor)) {
        const held = rolesOf(whoSettings.actor);
        return json(403, {
          error: 'forbidden',
          detail: 'Configuration changes are made by the DGM (Foundry Lead). Roles held by ' + whoSettings.actor +
                  ' are: ' + (held.length ? held.join(', ') : 'none') + '.'
        });
      }
      return readRequestJson(req, 64 * 1024).then((body) => {
        if (!body || body.error) return json(400, { error: 'bad_request', detail: (body && body.error) || 'no body' });

        const before = SETTINGS.effective(store.DATA_DIR);
        const result = SETTINGS.save(store.DATA_DIR, body.settings || body);
        if (!result.ok) return json(400, { error: 'invalid_configuration', problems: result.problems });

        /* Only what actually changed is written to the trail: a save that changed
           nothing would otherwise look like a decision. */
        const changes = diffSettings(before.gate, result.settings.gate);
        changes.forEach((c) => {
          store.appendAudit({
            at: new Date().toISOString(),
            action: 'settings.gate',
            code: null,
            by: whoSettings.actor,
            field: c.field,
            from: String(c.from),
            to: String(c.to)
          });
        });

        return json(200, { ok: true, settings: result.settings, applied: changes });
      });
    }

    return json(405, { error: 'method not allowed' });
  }

  /* Importing completed CI projects. Admin only, and one call: the ledger rows arrive at the last
     stage, with their savings and their CI number, and no gate is asked to approve work that is
     already done. Existing codes are refused, never overwritten. */
  if (pathname === '/api/v1/import' && req.method === 'POST') {
    const sendJson = (code, value) => send(res, code, JSON.stringify(value), { 'content-type': 'application/json' });
    const whoImp = resolveActor(req);
    if (!whoImp.actor || !canAdministerRoles(whoImp.actor)) {
      return sendJson(403, { error: 'not allowed', detail: 'importing records is an administrator action' });
    }
    const readImportBody = () => new Promise((resolve) => {
      const limit = 2 * 1024 * 1024;
      let raw = '';
      req.on('data', (c) => { raw += c; if (raw.length > limit) resolve({ error: 'payload too large', too_large: true }); });
      req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch (e) { resolve({ error: 'body was not valid JSON' }); } });
      req.on('error', () => resolve({ error: 'request stream failed' }));
    });
    return readImportBody().then((body) => {
      if (body && body.error) return json(body.too_large ? 413 : 400, { error: body.error });
      const list = Array.isArray(body && body.records) ? body.records : null;
      if (!list) return sendJson(400, { error: 'records must be a list' });
      return store.importRecords(list, whoImp.actor).then((out) => {
        console.log(`${log} → 200 import: ${out.imported.length} added, ${out.refused.length} refused`);
        return sendJson(200, out);
      });
    }).catch((e) => sendJson(500, { error: 'import failed: ' + e.message }));
  }

  /* ---------------------------------------------------- roles, read/write --
     GET is what the inbox and the admin page already call: who am I, is this a
     panel seat, and who is on the panel. Two things were added without changing
     that shape, because a page that breaks when a field is added is a page nobody
     can extend:

       people      every person in the roster, with their roles (the admin table)
       vocabulary  the roles that exist, read from the roster file

     POST changes the roster. Which panel role a person holds is the rule every
     engine reads, and until now it could only be changed by editing a file on the
     server - so the interface could show the rule and never fix it.

     Two guards. Reading stays as open as it was: in an organisation that records
     who decided what, who may decide is not a secret. Writing is the DGM's, and
     every change is audited - a role grant with no record of who granted it is a
     privilege nobody can revoke with confidence. */
  /* A complete copy of the data, for the administrator to keep somewhere else. One archive: the
     record store, the roster, the audit trail, attachments and photographs. The session secret is
     left out. */
  if (pathname === '/api/v1/export') {
    const whoExp = resolveActor(req);
    if (!whoExp.actor || !canAdministerRoles(whoExp.actor)) {
      return json(403, { error: 'not allowed', detail: 'exporting the data is an administrator action' });
    }
    if (req.method !== 'GET') return json(405, { error: 'GET only' });
    const stamp = new Date().toISOString().slice(0, 10);
    res.writeHead(200, {
      'content-type': 'application/gzip',
      'content-disposition': 'attachment; filename="sparklab-data-' + stamp + '.tar.gz"',
      'cache-control': 'no-store'
    });
    const stream = exporter.createExport(store.DATA_DIR);
    stream.on('error', () => { try { res.end(); } catch (e) { /* the client went away */ } });
    stream.pipe(res);
    store.appendAudit({ at: new Date().toISOString(), action: 'data.exported',
      by: whoExp.actor, code: null });
    return;
  }

  if (pathname === '/api/v1/roles') {
    const who = resolveActor(req);
    const json = (code, value) => send(res, code, JSON.stringify(value), { 'content-type': 'application/json' });

    if (req.method === 'GET') {
      let extra = { people: [], vocabulary: [] };
      try {
        const roster = readRoster();
        extra = { people: rosterPeople(roster), vocabulary: roleVocabulary(roster) };
      } catch (e) { /* no roster on disk: the panel list below still answers */ }
      return json(200, Object.assign({
        actor: who.actor,
        roles: rolesOf(who.actor),
        is_panel: isPanel(who.actor),
        panel_roles: PANEL_ROLES,
        can_administer: who.actor ? canAdministerRoles(who.actor) : false,
        /* who is on the panel, without email addresses */
        panel: Object.keys(roleMap).map((k) => ({
          actor: k,
          name: roleMap[k].name || null,
          roles: roleMap[k].roles,
          placeholder: /^NEEDS_ALIAS/.test(k)
        }))
      }, extra));
    }

    if (req.method === 'POST') {
      if (!who.actor && REQUIRE_AUTH) {
        return json(401, {
          error: 'sign in required',
          detail: 'Role changes are attributed. Sign in to make one.',
          sign_in: '/auth/login'
        });
      }
      if (who.actor && !canAdministerRoles(who.actor)) {
        const held = rolesOf(who.actor);
        return json(403, {
          error: 'forbidden',
          detail: 'Role changes are made by the DGM (Foundry Lead). Roles held by ' + who.actor +
                  ' are: ' + (held.length ? held.join(', ') : 'none') + '.'
        });
      }
      return readRequestJson(req, 64 * 1024).then((body) => {
        if (!body || body.error) return json(400, { error: 'bad_request', detail: (body && body.error) || 'no body' });
        const result = applyRoleChange(body, who.actor);
        if (result.status) return json(result.status, { error: result.error, detail: result.detail });
        return json(200, Object.assign({ ok: true, change: result.change }, rosterPayload()));
      });
    }

    return json(405, { error: 'method not allowed' });
  }


  if (pathname === '/api/v1/stats') {
    return send(res, 200, JSON.stringify(store.stats()), { 'content-type': 'application/json' });
  }

  /* how many ideas have actually been collected — the honest funnel input */
  if (pathname === '/api/v1/audit') {
    return send(res, 200, JSON.stringify({ entries: store.listAudit(url.searchParams.get('limit')) }),
      { 'content-type': 'application/json' });
  }

  /* The audit trail is already visible in the interface; a CSV is what somebody
     actually attaches to a review. Same rule as the JSON view: signed in. */
  if (pathname === '/api/v1/audit.csv') {
    const whoCsv = resolveActor(req);
    if (!whoCsv.actor) return send(res, 401, 'sign in required', { 'content-type': 'text/plain; charset=utf-8' });
    const rows = store.listAudit(url.searchParams.get('limit'));
    const stamp = new Date().toISOString().slice(0, 10);
    return send(res, 200, auditCsv(rows), {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="spark-lab-audit-' + stamp + '.csv"'
    });
  }

  if (pathname.startsWith('/api/')) {
    return send(res, 404, JSON.stringify({ error: 'not_implemented', path: pathname }),
      { 'content-type': 'application/json' });
  }

  // --- clean platform routes ------------------------------------------------
  // /catalog                  → the deployment layer (Solution Catalog)
  // /catalog/<product-slug>   → that solution's detail page
  // /pipeline                 → Foundry / Sandbox work not yet in the catalog
  // /marketplace[...]         → permanent redirect to /catalog[...]
  if (pathname === '/marketplace' || pathname.startsWith('/marketplace/')) {
    const to = pathname.replace('/marketplace', '/catalog') + (url.search || '');
    console.log(`${log} → 308 ${to}`);
    res.writeHead(308, { location: to, 'cache-control': 'no-store' });
    return res.end();
  }

  if (pathname === '/gate3' || pathname === '/gate3/') {
    return serveFile(res, path.join(ROOT, 'gate3.html'));
  }

  if (pathname === '/models' || pathname === '/models/') {
    return serveFile(res, path.join(ROOT, 'models.html'));
  }

  if (pathname === '/gate4' || pathname === '/gate4/') {
    return serveFile(res, path.join(ROOT, 'gate4.html'));
  }

  /* The rules page: what each gate asks and who signs it, in the product rather than in


     a slide somebody has to remember. */


  if (pathname === '/rules' || pathname === '/rules/' || pathname === '/rules.html') {


    return serveFile(res, path.join(ROOT, 'rules.html'));


  }


  if (pathname === '/inbox' || pathname === '/inbox/') {
    return serveFile(res, path.join(ROOT, 'inbox.html'));
  }
  if (pathname === '/welcome') {
    /* The cover. Deliberately separate from /auth/login, which starts the actual
       OIDC round trip - two names a word apart would be a mistake waiting to
       happen, so the cover is /welcome and the protocol lives under /auth/. */
    return serveFile(res, path.join(ROOT, 'welcome.html'));
  }

  if (pathname === '/delivery' || pathname === '/delivery/') {
    return serveFile(res, path.join(ROOT, 'delivery.html'));
  }

  if (pathname === '/admin' || pathname === '/admin/' || pathname === '/admin.html') {
    /* The page opens the roster, record removal, import and export. The server refuses those
       writes to anyone but the DGM and the coordinator; the page should not open for everyone
       else either. */
    const adminViewer = resolveActor(req);
    /* A deployment without identity has no one to ask; the page stays reachable for local work and
       for the suites. With sign-in on, it is the DGM's and the coordinator's. */
    if (REQUIRE_AUTH && (!adminViewer.actor || !canAdministerRoles(adminViewer.actor))) {
      console.log(`${log} → 403 admin page for ${adminViewer.actor || 'anonymous'}`);
      res.writeHead(403, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      return res.end('<!doctype html><meta charset="utf-8"><title>Not authorised</title>' +
        '<div style="font-family:system-ui;max-width:34rem;margin:18vh auto;padding:0 1.5rem">' +
        '<p style="font-size:.8rem;letter-spacing:.14em;text-transform:uppercase;color:#1d4ed8">Spark Lab</p>' +
        '<h1 style="font-size:1.6rem;margin:.4rem 0 1rem">The administration page is for the DGM and the coordinator</h1>' +
        '<p style="line-height:1.6;color:#374151">You are signed in as <b>' +
        escapeHtml(adminViewer.actor || 'unknown') + '</b>.</p>' +
        '<p style="margin-top:1.5rem"><a href="/" style="color:#1d4ed8">Back to Spark Lab</a></p></div>');
    }
    return serveFile(res, path.join(ROOT, 'admin.html'));
  }

  if (pathname === '/impact' || pathname === '/impact/') {
    return serveFile(res, path.join(ROOT, 'impact.html'));
  }

  if (pathname === '/gate2' || pathname === '/gate2/') {
    return serveFile(res, path.join(ROOT, 'gate2.html'));
  }

  if (pathname === '/sandbox' || pathname === '/sandbox/') {
    return serveFile(res, path.join(ROOT, 'sandbox.html'));
  }

  /* A record in the sandbox is opened at /experiment?code=… rather than /inbox?code=…: the page
     is the same one, but a reader who is working on an experiment should not see the inbox
     address in the bar when they look up from the screen. */
  if (pathname === '/experiment' || pathname === '/experiment/') {
    return serveFile(res, path.join(ROOT, 'inbox.html'));
  }

  if (pathname === '/dashboard' || pathname === '/dashboard/') {
    return serveFile(res, path.join(ROOT, 'dashboard.html'));
  }

  if (pathname === '/pipeline' || pathname === '/pipeline/') {
    console.log(`${log} → 200 (pipeline)`);
    return serveFile(res, path.join(ROOT, 'pipeline.html'));
  }

  if (pathname === '/catalog' || pathname === '/catalog/') {
    console.log(`${log} → 200 (catalog)`);
    return serveFile(res, path.join(ROOT, 'catalog.html'));
  }

  const productMatch = /^\/catalog\/([a-z0-9-]+)\/?$/i.exec(pathname);
  if (productMatch) {
    const slug = productMatch[1].toLowerCase();
    const dataFile = path.join(ROOT, 'assets', 'catalog-data.js');
    const known = fs.existsSync(dataFile) &&
      fs.readFileSync(dataFile, 'utf8').includes(`slug: '${slug}'`);
    if (!known) {
      console.log(`${log} → 404 (unknown solution slug)`);
      return send(res, 404, 'Unknown solution', { 'content-type': 'text/plain; charset=utf-8' });
    }
    console.log(`${log} → 200 (solution: ${slug})`);
    return serveFile(res, path.join(ROOT, 'product.html'));
  }

  // --- static site ---------------------------------------------------------
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const target = path.resolve(ROOT, rel);
  if (!target.startsWith(ROOT)) return send(res, 403, 'Forbidden', { 'content-type': 'text/plain' });

  fs.stat(target, (err, stat) => {
    if (!err && stat.isFile()) {
      console.log(`${log} → 200`);
      return serveFile(res, target);
    }
    if (!err && stat.isDirectory()) {
      const idx = path.join(target, 'index.html');
      if (fs.existsSync(idx)) { console.log(`${log} → 200 (index)`); return serveFile(res, idx); }
    }
    // SPA-style fallback for unknown document routes
    if (!path.extname(pathname)) {
      console.log(`${log} → 200 (fallback index.html)`);
      return serveFile(res, path.join(ROOT, 'index.html'));
    }
    console.log(`${log} → 404`);
    send(res, 404, 'Not found', { 'content-type': 'text/plain; charset=utf-8' });
  });
});

/* A chosen identity and a signed-in one must not both be possible. The demo cookie outranks the
   session, so with both switched on somebody signed in as themselves could act as another person
   and the audit would record the other person's name. That is not a warning to print - it is a
   configuration that must not start. */
if (DEMO_IDENTITY && OIDC.enabled) {
  console.error('\n  REFUSING TO START');
  console.error('  SPARKLAB_DEMO_IDENTITY=1 and an OIDC login are both configured.');
  console.error('  The demonstration identity outranks a real session, so a signed-in person');
  console.error('  could act as somebody else and the audit would record it as them.');
  console.error('  Remove SPARKLAB_DEMO_IDENTITY, or remove the OIDC settings.\n');
  process.exit(1);
}

server.listen(PORT, HOST, () => {
  console.log(`\n  Spark Lab — Innovation Operating System`);
  console.log(`  Local preview : http://localhost:${PORT}`);
  console.log(`  Serving       : ${ROOT}`);
  console.log(`  Record store  : ${store.DATA_DIR}`);
  console.log(`  Projection API: /api/v1/projections/homepage ${LIVE_PROJECTION ? '(live stub)' : '(stub off → client uses embedded contract)'}`);
  if (REQUIRE_AUTH) {
    console.log('  Writes      : require sign-in');
    if (!OIDC.enabled && !TRUSTED_PROXY.length) {
      console.log('  WARNING     : nothing can be written - no identity source configured');
      console.log('                set SPARKLAB_OIDC=1, or SPARKLAB_TRUSTED_PROXY');
    }
  }
    if (DEMO_IDENTITY) {
      console.log('');
      console.log('  ************************************************************');
      console.log('  *  DEMONSTRATION IDENTITY IS ON                            *');
      console.log('  *  Any visitor can become anybody by visiting              *');
      console.log('  *  /demo-as?actor=<alias> - no sign-in and no password.     *');
      console.log('  *  Every page carries a red band saying so.                *');
      console.log('  *  Never set SPARKLAB_DEMO_IDENTITY in a deployment.       *');
      console.log('  ************************************************************');
    }
  console.log(`  Stop with Ctrl+C\n`);
});
