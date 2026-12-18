/* ============================================================================
   Spark Lab — record store
   ----------------------------------------------------------------------------
   The portal's write path. Colleagues submit ideas; the Foundry, Gate 2, Gate 3
   and Benefit surfaces all read and update the same records. Without this the
   portal can only demonstrate — it cannot collect.

   Design constraints, deliberately chosen:
     · ZERO dependencies. Node's own fs only. The server must run on the
       colleague's box with nothing to install.
     · SINGLE FILE per collection, written atomically (tmp + rename). A crash
       mid-write must never leave a half-written records file.
     · SERIALISED writes. Node is single-threaded but `await` interleaves, so
       every mutation goes through one promise chain. Two simultaneous
       submissions must not lose one of them.
     · The store is NOT under the static root, so it can never be fetched as an
       asset. Path traversal in a code parameter is refused.
     · Shape follows SPARK-LAB-ARCHITECTURE.md §5.2.1 (InnovationRecord) rather
       than a shape invented here.

   NOT DONE, and deliberately not faked: authentication. There is no login yet,
   so `created_by` is self-declared and recorded as such. Real identity needs an
   IT decision (SSO/Entra); claiming otherwise would be a false assurance.
   ========================================================================== */
'use strict';

const fs = require('fs');
/* The scoring engine, shared with the browser. The server recomputes the panel position on
   every write rather than trusting what the client sent, so a record cannot claim a verdict
   its own scores do not support. */
const REVIEW = require('./site/assets/gate1-review');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = process.env.SPARKLAB_DATA_DIR || path.join(__dirname, 'data');
const RECORDS_FILE = path.join(DATA_DIR, 'records.json');
const AUDIT_FILE = path.join(DATA_DIR, 'audit.json');

/* §5.2.1 enumerations — kept here so an invalid stage cannot be written. */
const STAGES = ['idea', 'prioritised', 'sandbox', 'validated', 'productising', 'deployed', 'realised', 'parked', 'rejected'];

/* Which stage may follow which. Until this existed the server only checked that the new
   stage was a known name, so a panel member could move prioritised straight to
   productising and skip two gates - an exit check downstream would have been decoration.

   `parked` can flow back: an idea stopped for missing evidence is not one that was
   rejected. `deployed` can be parked because a live application can be retired. */
const TRANSITIONS = {
  idea:         ['prioritised', 'parked', 'rejected'],
  prioritised:  ['sandbox', 'parked', 'rejected'],
  sandbox:      ['validated', 'parked', 'rejected'],
  validated:    ['productising', 'parked', 'rejected'],
  productising: ['deployed', 'parked', 'rejected'],
  deployed:     ['realised', 'parked'],
  parked:       ['idea', 'prioritised'],
  rejected:     [],
  realised:     []
};

/* Tenets are the constraints the work will not trade away - "we will not connect
   an outside service to get live sooner". They live on the record rather than in
   the six-factor document because they hold at every gate, not in one document.
   Capped, because a list that grows without limit stops constraining anything. */
const MAX_TENETS = 6;
const MAX_TENET_LENGTH = 160;

/* Sandbox evidence photos. Capped, because the point is a handful of pictures
   that show what changed, not a camera roll. The caption is required: an
   uncaptioned photo in a review is an object nobody can attribute, and it is the
   only thing that says what the picture shows and whose equipment is in it. */
const MAX_PHOTOS = 5;
/* The browser re-encodes through a canvas before sending, so what is stored is a few
   hundred KB whatever arrived. This limit is about what a person may pick, not about what
   ends up on disk. */
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_CAPTION_LENGTH = 160;
/* `discarded` is a draft its author cancelled before submitting. It is not deleted: the
   record of somebody starting and stopping is worth keeping, and it is what tells a queue
   that nobody is waiting on it. */
const STATUSES = ['draft', 'active', 'blocked', 'on_hold', 'closed', 'discarded'];
const TYPES = ['digital_product', 'ai_model', 'automation', 'analytics', 'process'];
const SENSITIVITY = ['open', 'domain', 'confidential'];
const PRIORITIES = ['half-the-cost', 'double-the-value', 'continuous-improvement'];

function ensureDir() {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (e) {}
}

function readJson(file, fallback) {
  try {
    const raw = fs.readFileSync(file, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed;
  } catch (e) {
    /* a missing file is normal on first run; a corrupt file must not be hidden */
    if (e && e.code === 'ENOENT') return fallback;
    console.error('[store] could not read ' + path.basename(file) + ':', e.message);
    return fallback;
  }
}

/* Atomic write: write beside the target then rename, which is atomic on POSIX.
   A reader either sees the old file or the new one, never a partial one. */
function writeJsonAtomic(file, value) {
  ensureDir();
  const tmp = file + '.tmp-' + process.pid + '-' + Date.now();
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

/* ------------------------------------------------------------------ queue ---
   One chain for every mutation. Without this, two concurrent POSTs can both
   read the same array and the second write silently drops the first record. */
let chain = Promise.resolve();
function serialise(fn) {
  const run = chain.then(fn, fn);
  /* keep the chain alive even if a task rejects */
  chain = run.catch(() => {});
  return run;
}

/* ---------------------------------------------------------------- records --- */
function loadRecords() {
  const file = readJson(RECORDS_FILE, { version: 1, records: [] });
  if (!file || !Array.isArray(file.records)) return { version: 1, records: [] };
  return file;
}

function nextCode(records) {
  const year = new Date().getFullYear();
  const prefix = 'SLB-WEC-CHG-' + year + '-';
  let max = 0;
  records.forEach((r) => {
    const code = String(r.code || '');
    if (code.indexOf(prefix) === 0) {
      const n = parseInt(code.slice(prefix.length), 10);
      if (isFinite(n) && n > max) max = n;
    }
  });
  return prefix + String(max + 1).padStart(4, '0');
}

/* Validation kept server-side. The client validates for UX; the server validates
   because a client can be bypassed. */
function validateRecord(input) {
  const problems = [];
  const t = (v) => String(v == null ? '' : v).trim();

  if (!t(input.title)) problems.push('title is required');
  else if (t(input.title).length > 120) problems.push('title must be 120 characters or fewer');
  if (!t(input.problem_statement)) problems.push('problem_statement is required');
  if (t(input.priority_id) && PRIORITIES.indexOf(t(input.priority_id)) < 0) {
    problems.push('priority_id must be one of ' + PRIORITIES.join(', '));
  }
  if (input.stage && STAGES.indexOf(input.stage) < 0) problems.push('unknown stage');
  if (input.status && STATUSES.indexOf(input.status) < 0) problems.push('unknown status');
  if (input.type && TYPES.indexOf(input.type) < 0) problems.push('unknown type');
  if (input.sensitivity && SENSITIVITY.indexOf(input.sensitivity) < 0) problems.push('unknown sensitivity');

  if (input.tenets !== undefined && input.tenets !== null) {
    if (!Array.isArray(input.tenets)) problems.push('tenets must be a list');
    else {
      if (input.tenets.length > MAX_TENETS) problems.push('at most ' + MAX_TENETS + ' tenets');
      input.tenets.forEach((x, i) => {
        const v = t(x);
        if (!v) problems.push('tenet ' + (i + 1) + ' is empty');
        else if (v.length > MAX_TENET_LENGTH) {
          problems.push('tenet ' + (i + 1) + ' must be ' + MAX_TENET_LENGTH + ' characters or fewer');
        }
      });
    }
  }

  return problems;
}

function createRecord(input, actor) {
  return serialise(() => {
    const problems = validateRecord(input);
    if (problems.length) return { error: problems.join('; '), problems };

    const file = loadRecords();
    const now = new Date().toISOString();
    /* Only these may come from the client. id, code, audit fields and the
       transition log are server-owned: a caller must not be able to choose its
       own identity or forge history. */
    const CLIENT_FIELDS = ['title', 'problem_statement', 'hypothesis', 'priority_id', 'domain',
      'type', 'stage', 'status', 'sensitivity', 'owner_id', 'sponsor_id', 'contributors',
        'derived', 'maturity', 'tenets', 'categories', 'capex_usd',
        'value_thesis', 'kpis', 'linked_assets', 'artefacts', 'external_refs', 'source_text'];
      /* `scores` is absent on purpose: a score names the person who gave it and when, and
         both come from the session. It is appended through addScore(). */
    /* Which seats must assess this record comes from the categories it carries, and the intake has
       no category picker - so every record arrived with none, which left BLM and TDM able to score
       and nobody else: two scores, when the rule asks for three. The category is derived from the
       type here, and can still be overridden by a later patch. */
    const DEFAULT_CATEGORY = {
      process: 'workshop',
      automation: 'digital',
      analytics: 'digital',
      digital_product: 'digital',
      ai_model: 'digital'
    };
    if (input && (!Array.isArray(input.categories) || !input.categories.length)) {
      const guessed = DEFAULT_CATEGORY[String(input.type || '').trim()];
      if (guessed) input.categories = [guessed];
    }

    const clean = {};
    CLIENT_FIELDS.forEach((k) => { if (k in input) clean[k] = input[k]; });
    const record = Object.assign({}, clean, {
      id: crypto.randomUUID(),
      code: nextCode(file.records),
      /* §5.2.1: stage and status are required; an unset stage is `idea` */
      stage: clean.stage || 'idea',
      status: clean.status || 'draft',
      type: clean.type || 'digital_product',
      sensitivity: clean.sensitivity || 'open',
      maturity: clean.maturity || 'unscored',
      tenets: Array.isArray(clean.tenets) ? clean.tenets.map((x) => String(x).trim()).filter(Boolean) : [],
      /* Server-owned. A photo entry is only ever written by the upload route, in
         the same operation that writes the file, so a client cannot point a record
         at an image that does not exist. */
      photos: [],
      stage_entered_at: now,
      created_at: now,
      updated_at: now,
      created_by: actor || input.created_by || null,
      /* recorded explicitly, because there is no real authentication yet */
      identity_note: 'self-declared — no login is wired up yet',
      transitions: [{
        from: null, to: clean.stage || 'idea', gate: null,
        decided_by: actor || input.created_by || null,
        reason: 'record created',
        at: now
      }]
    });
    file.records.push(record);
    writeJsonAtomic(RECORDS_FILE, file);
    appendAudit({ at: now, action: 'record.created', code: record.code, by: actor || null });
    return record;
  });
}

/* What the tray needs, and only that. listRecords() is a deliberate projection
   (id, code, title, stage…) and does not carry the decision or the scores, so a
   queue built from it cannot tell a decided record from an undecided one. Rather
   than widen that projection - every reader would start receiving score data it
   has no use for - the queue gets its own narrow answer. */
function decisionQueue() {
  const file = loadRecords();
  return file.records
    .filter((r) => r && r.code && (r.stage === 'idea' || r.stage === 'prioritised'))
    .map((r) => ({
      code: r.code,
      title: r.title || r.code,
      stage: r.stage,
      stage_entered_at: r.stage_entered_at || r.updated_at || r.created_at || null,
      scored: Array.isArray(r.scores) ? r.scores.length : 0,
      decided: !!(r.decision && r.decision.outcome)
    }));
}

function listRecords(filter) {
  const f = filter || {};
  const file = loadRecords();
  let out = file.records.slice();
  if (f.stage) out = out.filter((r) => r.stage === f.stage);
  if (f.status) out = out.filter((r) => r.status === f.status);
  if (f.priority_id) out = out.filter((r) => r.priority_id === f.priority_id);
  if (f.q) {
    const q = String(f.q).toLowerCase();
    out = out.filter((r) => (String(r.title) + ' ' + String(r.code)).toLowerCase().indexOf(q) >= 0);
  }
  /* newest first — the inbox wants the latest submission on top */
  out.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
  return {
    total: file.records.length,
    returned: out.length,
    records: out.map((r) => ({
      id: r.id, code: r.code, title: r.title, stage: r.stage, status: r.status,
      priority_id: r.priority_id, type: r.type, domain: r.domain || null,
      created_at: r.created_at, updated_at: r.updated_at, created_by: r.created_by || null,
      /* What the dashboard groups by: the solution and the saving a record carries. */
      solution: (r.imported && r.imported.solution) || null,
      savings: r.savings || null,
      owner_id: r.owner_id || null
    }))
  };
}

function getRecord(code) {
  const file = loadRecords();
  return file.records.filter((r) => r.code === code)[0] || null;
}

/* `escalated` is not a field a client may write. It is set by the server when the actor
   holds the DGM seat, and passed in here as an instruction rather than arriving on the patch -
   otherwise anybody could send it and skip the signatures a gate requires. */

/* The estimate is two numbers and a unit; the third is arithmetic. Computed on the server so the
   record cannot carry a saving that is not the difference, whatever the page sent. */
const ESTIMATE_UNITS = ['KUSD per year', 'Hours per year', 'Days per year', 'Percent',
  'Count per year', 'tCO2e per year'];

function normaliseEstimate(input) {
  if (!input || typeof input !== 'object') return null;
  const unit = String(input.unit || '').trim();
  const current = Number(input.current);
  const expected = Number(input.expected);
  if (ESTIMATE_UNITS.indexOf(unit) < 0) return null;
  if (!isFinite(current) || !isFinite(expected)) return null;
  const value = Math.round((current - expected) * 100) / 100;
  return {
    unit,
    measure: String(input.measure || '').trim(),
    current, expected,
    saving: value,
    method: String(input.method || '').trim(),
    source: String(input.source || '').trim()
  };
}

function updateRecord(code, patch, actor, opts) {
  return serialise(() => {
    const file = loadRecords();
    const idx = file.records.findIndex((r) => r.code === code);
    if (idx < 0) return { error: 'No record with code ' + code };

    const before = file.records[idx];
    if (patch && patch.estimate !== undefined) {
      const e = normaliseEstimate(patch.estimate);
      if (!e) {
        return { error: 'an estimate needs a unit from the list and two numbers', status: 422 };
      }
      patch = Object.assign({}, patch, { estimate: e });
    }
    /* Scores arrive by their own endpoint. A patch that carries them is refused rather than
       quietly dropped: the caller was told the save succeeded and nothing was stored, which is
       the worst of both answers. */
    if (patch && Object.prototype.hasOwnProperty.call(patch, 'scores')) {
      return {
        error: 'scores are appended, not patched',
        detail: 'Use POST /api/v1/records/' + code + '/scores. A score records who gave it and when, and a patch cannot carry that.',
        status: 422
      };
    }

    const now = new Date().toISOString();
    const allowed = ['title', 'problem_statement', 'hypothesis', 'stage', 'status', 'priority_id',
      'domain', 'type', 'maturity', 'sensitivity', 'owner_id', 'sponsor_id',
      'value_thesis', 'kpis', 'capex_usd', 'categories', 'linked_assets', 'artefacts', 'external_refs',
      'derived', 'observations', 'blockers',
      /* `experiments` is absent for the same reason `readings` is: an experiment carries
         who started it, when, and what it measured, and a wholesale PATCH would let the
         client write all three. It is appended through startExperiment() and addRun(). */
      /* `readings` is deliberately absent. A reading carries who recorded it and when;
         if a PATCH could replace it wholesale, both would be whatever the client sent
         and the history could be rewritten silently. It is appended via addReading()
         and nowhere else. */
      /* §5.2.9 BenefitCase and §5.2.8 Release land on the record, because the
         record is the spine (§5.2.1) and the homepage contract is a read model
         over it (§5.4). Keeping them only in the browser would mean the numbers
         on the glass could never become real. */
      /* Gate evidence: Gate 4's productisation, Gate 5's deployment. The gate-exit check already
         read them from the request, but the merge below dropped them, so an approval moved the
         record and the evidence it was decided on was never stored on it. */
      'productisation', 'deployment',
      'benefit_case', 'release', 'decision', 'decided_by', 'reason', 'gate', 'tenets', 'estimate',
        /* The six-page document, when somebody pasted one in. It is authored text, so unlike
           readings and experiments it is editable: the author owns it and may rewrite it. */
        'six_pager',
          /* What the experiment owner says happens next. The sentence is theirs; who wrote it and
             when are the server's (see below), for the same reason `validated_by` is. */
          'next_step',
          /* written by the server above, never by the client, but it has to be in `allowed`
             for the merge loop to copy it onto the record */
          'panel_position', 'next_step_by', 'next_step_at'];
    /* created_by is deliberately absent. Identity is set once, from the actor, when
       the record is created - it should come from the sign-in, not from someone
       typing a name in later. Until sign-in exists it stays null and says so. */
    const next = Object.assign({}, before);
    /* A statement of what happens next belongs to the person who made it, so the server stamps
       it rather than accepting the client's idea of who and when. */
    if ('next_step' in patch) {
      const text = typeof patch.next_step === 'string' ? patch.next_step.trim() : '';
      patch.next_step = text || null;
      patch.next_step_by = text ? (actor || null) : null;
      patch.next_step_at = text ? new Date().toISOString() : null;
    }
    /* The panel position is recomputed here, from the scores as they will be stored, and
       written onto the record. A client that sends its own total is ignored: the thresholds
       decide whether an idea advances, so the number has to come from the scores rather than
       from whoever posted them. */
    const incomingScores = patch.scores !== undefined ? patch.scores : before.scores;
    if (incomingScores !== undefined) {
      const pos = REVIEW.panelPosition({ scores: incomingScores || [] });
      patch.panel_position = {
        count: pos.count,
        total: pos.total,
        average: pos.average,
        band: pos.band ? pos.band.key : null,
        computed_at: new Date().toISOString()
      };
    }

    /* Indicators need an identity before a reading can point at one, and the client has
       no business inventing it. One that arrives without an id is given one; one that
       arrives with an id keeps it, so readings already recorded stay attached. An
       indicator that disappears is kept, for the same reason a reading is kept: the
       measurements referencing it would otherwise dangle. */
    if (patch.kpis) {
      const priorKpis = Array.isArray(before.kpis) ? before.kpis : [];
      const incoming = Array.isArray(patch.kpis) ? patch.kpis : [];
      let n = 0;
      const assigned = incoming.map((k) => {
        if (!k || typeof k !== 'object') return null;
        const kept = k.id ? priorKpis.find((x) => x && x.id === k.id) : null;
        const byName = !k.id ? priorKpis.find((x) => x && x.name === k.name) : null;
        const match = kept || byName;
        const id = k.id || (match && match.id) || 'k' + (++n + priorKpis.length);
        return Object.assign({}, k, { id });
      }).filter(Boolean);
      /* An indicator may be removed - a typo in one blocks the gate for ever otherwise.
         It is kept only when a reading already points at it, because those measurements
         would otherwise reference something that no longer exists. */
      const referenced = new Set((Array.isArray(before.readings) ? before.readings : [])
        .map((r) => r && r.kpi_id).filter(Boolean));
      const dropped = priorKpis.filter((x) => x && !assigned.some((k) => k.id === x.id)
        && referenced.has(x && x.id));
      patch.kpis = assigned.concat(dropped);
    }
    const changed = [];
    /* Same normalisation on the way in as on the way out, so a patch cannot
       store a shape that create would have rejected. */
    if (Array.isArray(patch.tenets)) {
      patch = Object.assign({}, patch, {
        tenets: patch.tenets.map((x) => String(x).trim()).filter(Boolean)
      });
    }
    allowed.forEach((k) => {
      if (k in patch && JSON.stringify(patch[k]) !== JSON.stringify(before[k])) {
        next[k] = patch[k];
        changed.push(k);
      }
    });
    if (!changed.length) return { unchanged: true, record: before };

    /* §I1: a stage change must be recorded as a transition, not just overwritten */
    if (patch.stage && patch.stage !== before.stage) {
      if (STAGES.indexOf(patch.stage) < 0) return { error: 'unknown stage' };
      /* The stage names are a closed list; the order was not. Without this a panel
         member could move prioritised straight to productising and skip the gates whose
         exit conditions are checked on the way. */
      if ((TRANSITIONS[before.stage] || []).indexOf(patch.stage) < 0) {
        return {
          error: 'illegal transition',
          detail: 'A record in ' + before.stage + ' cannot move to ' + patch.stage + '.',
          allowed: TRANSITIONS[before.stage] || []
        };
      }

      /* Coming back from parked is not the same as moving forward. It needs a reason
         saying what changed, and where it goes back to depends on why it stopped: an
         idea parked at Gate 2 for thin evidence returns to prioritised with its scores
         intact; anything else starts again from idea. */
      if (before.stage === 'parked') {
        if (!patch.reason || !String(patch.reason).trim()) {
          return {
            error: 'a resumed idea must say what changed',
            detail: 'Returning from parked requires a reason, so the next reader knows what is different.',
            status: 422
          };
        }
        const intoParked = (before.transitions || []).filter((t) => t && t.to === 'parked').pop();
        const cameFromG2 = !!intoParked && intoParked.gate === 'G2';
        const allowedBack = cameFromG2 ? ['prioritised'] : ['idea'];
        if (allowedBack.indexOf(patch.stage) < 0) {
          return {
            error: 'illegal resume',
            detail: cameFromG2
              ? 'This record was parked at Gate 2, so it returns to prioritised with its scores.'
              : 'This record was not parked at Gate 2, so it restarts from idea and is scored again.',
            allowed: allowedBack
          };
        }
        patch.gate = 'REOPEN';
      }
      next.transitions = (before.transitions || []).concat([{
        from: before.stage, to: patch.stage, gate: patch.gate || null,
        /* An escalation is a decision taken over the gate's own roles. Recorded as such
           rather than as the gate agreeing, so a reader can tell the two apart. */
        escalated: !!(opts && opts.escalated === true),
        /* An authenticated actor is authoritative; a self-declared name is the
           fallback, and it is exactly as trustworthy as `created_by`, which is
           also self-declared until a login exists. */
        decided_by: actor || patch.decided_by || null, reason: patch.reason || null, at: now,
        /* What the system said before the person decided, and whether they agreed. Recorded on
           Gate 3 only today, because it is the one gate where the answer is computed from
           evidence rather than argued from a proposal. */
        recommendation: (opts && opts.recommendation) || null,
        /* Set only when the DGM approves their own idea at Gate 1, which is the one gate where
           that is allowed. The record says so rather than presenting it as a panel verdict. */
        self_submitted: !!(opts && opts.selfSubmitted === true),
        /* The seat whose authority allowed a stop, when it is not the gate's own decider. */
        stopped_by_seat: (opts && opts.stoppingSeat) || null,
        confirmed: (opts && opts.recommendation)
          ? ((opts.recommendation === 'validated') === (patch.stage === 'validated'))
          : null
      }]);
      next.stage_entered_at = now;
    }
    next.updated_at = now;
    file.records[idx] = next;
    writeJsonAtomic(RECORDS_FILE, file);
    appendAudit({ at: now,
        action: (opts && opts.selfSubmitted === true) ? 'record.g1.self_approved'
          : (opts && opts.escalated === true) ? 'record.escalated' : 'record.updated',
      code: code, fields: changed, by: actor || null });
    return { record: next, changed };
  });
}


/* Removing a record removes it whole: the experiments, the scores, the attachments and the
   photographs go with it, because half a record is worse than either. The audit line is written here,
   so the deletion is recorded even if the caller forgets. */
function deleteRecord(code, actor) {
  return serialise(() => {
    const file = loadRecords();
    const idx = file.records.findIndex((r) => r.code === code);
    if (idx < 0) return { error: 'not_found', detail: 'no record with code ' + code, status: 404 };
    const gone = file.records[idx];
    file.records.splice(idx, 1);
    writeJsonAtomic(RECORDS_FILE, file);
    appendAudit({ at: new Date().toISOString(), action: 'record.deleted', code,
      by: actor || null, title: gone.title || null });
    return { removed: gone };
  });
}

/* ------------------------------------------------------------------ audit --- */
function appendAudit(entry) {
  try {
    ensureDir();
    const log = readJson(AUDIT_FILE, []);
    const list = Array.isArray(log) ? log : [];
    list.push(entry);
    /* keep the log bounded; this is an operational trail, not an archive */
    const trimmed = list.length > 5000 ? list.slice(list.length - 5000) : list;
    writeJsonAtomic(AUDIT_FILE, trimmed);
  } catch (e) {
    console.error('[store] audit write failed:', e.message);
  }
}

function listAudit(limit) {
  const log = readJson(AUDIT_FILE, []);
  const list = Array.isArray(log) ? log : [];
  const n = Math.max(1, Math.min(Number(limit) || 100, 1000));
  return list.slice(Math.max(0, list.length - n)).reverse();
}

function stats() {
  const file = loadRecords();
  const byStage = {};
  file.records.forEach((r) => { byStage[r.stage] = (byStage[r.stage] || 0) + 1; });
  return { total: file.records.length, by_stage: byStage, data_dir: DATA_DIR };
}

/* Photos are appended here rather than through updateRecord, so that the file and
   the record entry are written by one call. If the file write fails the record is
   not touched; if the record write fails the file is removed by the caller. */
function addPhoto(code, photo, actor) {
  return serialise(() => {
    const file = loadRecords();
    const rec = file.records.find((r) => r.code === code);
    if (!rec) return { error: 'No record with code ' + code };
    rec.photos = Array.isArray(rec.photos) ? rec.photos : [];
    if (rec.photos.length >= MAX_PHOTOS) {
      return { error: 'at most ' + MAX_PHOTOS + ' photos per record', problems: ['too many photos'] };
    }
    rec.photos.push(photo);
    rec.updated_at = new Date().toISOString();
    writeJsonAtomic(RECORDS_FILE, file);
    appendAudit({ at: rec.updated_at, action: 'record.photo.added', code, by: actor || null,
      fields: ['photos'], detail: photo.id });
    return { record: rec, photo };
  });
}

/* --------------------------------------------------------------------- readings ---
   A reading is evidence, so it needs three things a replaceable field cannot carry:
   who recorded it, when, and which measurement it belongs to. Append only - the
   correction path is a new reading that supersedes the old one, not an edit. That is
   the difference between a number on a slide and a measurement somebody stands behind. */
/* ---------------------------------------------------------------- experiments ---
   An experiment is a hypothesis being tested, and a record may hold several: a first
   attempt that comes back partial is not replaced by a second one, because the readings
   of the first are evidence that the second is a different question.

   Both the experiment and its runs are appended. A run records what was run and how it
   ended; a run that is edited afterwards is not a record of anything. */
function startExperiment(code, input, actor) {
  return serialise(() => {
    const file = loadRecords();
    const rec = file.records.find((r) => r.code === code);
    if (!rec) return { error: 'No record with code ' + code, status: 404 };

    /* An experiment belongs to the sandbox stage. Starting one on a record that is not
       being experimented on would put runs where no gate reads them. */
    if (rec.stage !== 'sandbox') {
      return { error: 'experiments run in the sandbox',
               detail: 'This record is in ' + rec.stage + ', not sandbox.', status: 409 };
    }

    const hypothesis = String((input && input.hypothesis) || '').trim();
    if (!hypothesis) {
      return { error: 'an experiment needs a hypothesis',
               detail: 'Say what would prove this wrong.', status: 422 };
    }

    /* The indicators it will be measured against. Taken from the record, so an
       experiment cannot be pointed at a measurement the gate never approved. */
    const known = (Array.isArray(rec.kpis) ? rec.kpis : []).map((k) => k && k.id).filter(Boolean);
    const wanted = Array.isArray(input && input.kpi_ids) && input.kpi_ids.length
      ? input.kpi_ids.filter((id) => known.indexOf(id) >= 0)
      : known;
    if (!wanted.length) {
      return { error: 'no indicators to measure',
               detail: 'The record has no approved indicators.', status: 409 };
    }

    rec.experiments = Array.isArray(rec.experiments) ? rec.experiments : [];
    const at = new Date().toISOString();
    const experiment = {
      id: 'x' + (rec.experiments.length + 1),
      hypothesis,
      kpi_ids: wanted,
      started_at: at,
      started_by: actor || null,
      closed_at: null,
      outcome: null,
      runs: []
    };
    rec.experiments.push(experiment);
    rec.updated_at = at;
    writeJsonAtomic(RECORDS_FILE, file);
    appendAudit({ at, action: 'record.experiment.started', code, by: actor || null,
      fields: ['experiments'], detail: experiment.id });
    return { record: rec, experiment };
  });
}

function addRun(code, experimentId, input, actor) {
  return serialise(() => {
    const file = loadRecords();
    const rec = file.records.find((r) => r.code === code);
    if (!rec) return { error: 'No record with code ' + code, status: 404 };
    const list = Array.isArray(rec.experiments) ? rec.experiments : [];
    const exp = list.find((x) => x && x.id === experimentId);
    if (!exp) return { error: 'no such experiment', detail: 'No experiment ' + experimentId + '.', status: 409 };
    if (exp.closed_at) {
      return { error: 'this experiment is closed',
               detail: 'A closed experiment keeps the runs it had. Start another one.', status: 409 };
    }

    const hash = String((input && input.params_hash) || '').trim();
    if (!hash) {
      return { error: 'a run needs the parameters it ran with',
               detail: 'Without them the run cannot be reproduced.', status: 422 };
    }
    const outcome = String((input && input.outcome) || '').trim();
    if (['passed', 'failed', 'inconclusive'].indexOf(outcome) < 0) {
      return { error: 'a run needs an outcome of passed, failed or inconclusive', status: 422 };
    }

    const at = new Date().toISOString();
    const run = {
      id: experimentId + '-r' + (exp.runs.length + 1),
      params_hash: hash,
      outcome,
      note: input && input.note ? String(input.note).slice(0, 400) : null,
      by: actor || null,
      at
    };
    exp.runs.push(run);
    rec.updated_at = at;
    writeJsonAtomic(RECORDS_FILE, file);
    appendAudit({ at, action: 'record.experiment.run', code, by: actor || null,
      fields: ['experiments'], detail: run.id });
    return { record: rec, run };
  });
}

function closeExperiment(code, experimentId, input, actor) {
  return serialise(() => {
    const file = loadRecords();
    const rec = file.records.find((r) => r.code === code);
    if (!rec) return { error: 'No record with code ' + code, status: 404 };
    const exp = (Array.isArray(rec.experiments) ? rec.experiments : []).find((x) => x && x.id === experimentId);
    if (!exp) return { error: 'no such experiment', status: 409 };
    if (exp.closed_at) return { error: 'already closed', status: 409 };

    /* Closing an experiment is not a verdict. The owner says what they think happened;
       the conclusion belongs to Gate 3, where somebody else confirms it. Letting the
       owner close with an outcome was asking them to grade their own work. */
    const at = new Date().toISOString();
    exp.closed_at = at;
    exp.closed_by = actor || null;
    exp.closing_note = input && input.note ? String(input.note).slice(0, 600) : null;
    exp.owner_assessment = input && input.assessment ? String(input.assessment).slice(0, 600) : null;
    rec.updated_at = at;
    writeJsonAtomic(RECORDS_FILE, file);
    appendAudit({ at, action: 'record.experiment.closed', code, by: actor || null,
      fields: ['experiments'], detail: experimentId });
    return { record: rec, experiment: exp };
  });
}

/* ---------------------------------------------------------------- approvals ---
   Two gates need two people. Gate 4 asks the technical owner and the digital lead, who
   answer different questions; Gate 6 asks finance to check the number and the DGM to sign
   it. One signature moves nothing: the record waits, and the waiting is visible.

   The roles are passed in rather than looked up here, because the store has no idea who
   holds what - the server decides that and this decides what happens next. */
function applyApproval(code, input, actor) {
  return serialise(() => {
    const file = loadRecords();
    const rec = file.records.find((r) => r.code === code);
    if (!rec) return { error: 'No record with code ' + code, status: 404 };

    const gate = String(input.gate || '').trim();
    const required = Array.isArray(input.required) ? input.required.slice() : [];
    const role = String(input.role || '').trim();
    const action = String(input.action || 'approve');
    if (!gate || !required.length || !role) {
      return { error: 'an approval needs a gate, the roles it needs, and the role signing', status: 422 };
    }

    const pending = rec.pending_approvals && rec.pending_approvals.gate === gate
      ? rec.pending_approvals : null;
    const target = pending ? pending.target_stage : String(input.target || '').trim();
    if (!target) return { error: 'an approval needs the stage it moves to', status: 422 };

    if (action === 'reject') {
      if (!pending) return { error: 'nothing is waiting for a signature', status: 409 };
      if (!String(input.reason || '').trim()) {
        return { error: 'a rejection must say why', status: 422 };
      }
      const at = new Date().toISOString();
      rec.decision = rec.decision || {};
      rec.decision[gate + '_rejected'] = { by: actor || null, role, reason: String(input.reason).trim(), at };
      rec.pending_approvals = null;
      rec.updated_at = at;
      writeJsonAtomic(RECORDS_FILE, file);
      appendAudit({ at, action: 'record.approval.rejected', code, by: actor || null,
        fields: ['pending_approvals'], detail: gate });
      return { rejected: true, record: rec };
    }

    if (action === 'withdraw') {
      if (!pending) return { error: 'nothing is waiting for a signature', status: 409 };
      if (!String(input.reason || '').trim()) {
        return { error: 'a withdrawal must say why', status: 422 };
      }
      const mine = pending.signatures.filter((x) => String(x.by).toLowerCase() === String(actor).toLowerCase());
      if (!mine.length) return { error: 'you have not signed this', status: 409 };
      const at = new Date().toISOString();
      pending.signatures = pending.signatures.filter((x) => String(x.by).toLowerCase() !== String(actor).toLowerCase());
      pending.withdrawals = (pending.withdrawals || []).concat([{ by: actor || null, role, reason: String(input.reason).trim(), at }]);
      /* With the last signature gone there is nothing waiting. Leaving an empty shell on
         the record would make it look as though somebody still had to sign. */
      rec.pending_approvals = pending.signatures.length ? pending : null;
      rec.updated_at = at;
      writeJsonAtomic(RECORDS_FILE, file);
      appendAudit({ at, action: 'record.approval.withdrawn', code, by: actor || null,
        fields: ['pending_approvals'], detail: gate });
      return { withdrawn: true, pending: pending.signatures.length ? pending : null, record: rec };
    }

    /* Signing. One person signs once, and counts for one role only - holding two of the
       required roles is one vote, not two. */
    const already = pending && pending.signatures.some(
      (x) => String(x.by).toLowerCase() === String(actor || '').toLowerCase());
    if (already) return { error: 'you have already signed this', status: 409 };

    const signedRoles = pending ? pending.signatures.map((x) => x.role) : [];
    if (signedRoles.indexOf(role) >= 0) {
      return { error: 'that role has already signed', detail: role + ' has signed already.', status: 409 };
    }

    const at = new Date().toISOString();
    const signature = { role, by: actor || null, at, reason: input.reason ? String(input.reason).slice(0, 400) : null };
    const approvals = {
      gate,
      target_stage: target,
      opened_at: pending ? pending.opened_at : at,
      signatures: (pending ? pending.signatures : []).concat([signature]),
      withdrawals: pending ? (pending.withdrawals || []) : []
    };

    const complete = required.every((r) => approvals.signatures.some((x) => x.role === r));
    if (!complete) {
      rec.pending_approvals = approvals;
      rec.updated_at = at;
      writeJsonAtomic(RECORDS_FILE, file);
      appendAudit({ at, action: 'record.approval.signed', code, by: actor || null,
        fields: ['pending_approvals'], detail: gate + ' / ' + role });
      return { pending: approvals, record: rec };
    }

    /* Every required role has signed, so the record moves, and the transition names both
       people rather than pretending one of them decided. */
    if ((TRANSITIONS[rec.stage] || []).indexOf(target) < 0) {
      return {
        error: 'illegal transition',
        detail: 'A record in ' + rec.stage + ' cannot move to ' + target + '.',
        allowed: TRANSITIONS[rec.stage] || [],
        status: 409
      };
    }
    rec.transitions = (rec.transitions || []).concat([{
      from: rec.stage,
      to: target,
      gate,
      decided_by: approvals.signatures.map((x) => x.by).join(' + '),
      reason: approvals.signatures.map((x) => x.reason).filter(Boolean).join(' / ') || null,
      signatures: approvals.signatures,
      at
    }]);
    rec.stage = target;
    rec.stage_entered_at = at;
    /* The sandbox window is part of the admission decision, so the server dates it rather than
       leaving the page to infer one from a sentence somebody typed. The period is whatever the
       proposal states in weeks; the end date is the record's, and stays put. */
    if (target === 'sandbox') {
      const weeks = Number((rec.derived || {}).duration_weeks);
      rec.experiment_started_at = at;
      rec.experiment_ends_at = (isFinite(weeks) && weeks > 0)
        ? new Date(Date.parse(at) + weeks * 7 * 86400000).toISOString()
        : null;
    }
    rec.pending_approvals = null;
    rec.updated_at = at;
    writeJsonAtomic(RECORDS_FILE, file);
    appendAudit({ at, action: 'record.stage.changed', code, by: actor || null,
      fields: ['stage'], detail: gate + ' by ' + approvals.signatures.length + ' signatures' });
    return { moved: true, record: rec, signatures: approvals.signatures };
  });
}

/* ------------------------------------------------------------------ documents ---
   A deck somebody made elsewhere - Ace, PowerPoint, a colleague. It is an attachment, not
   evidence, so it lives beside the record the way photos do and the record keeps only what
   it needs to list and download them.

   PowerPoint only, 3 MB. A PPTX is a ZIP container, so the check is the ZIP signature and
   the extension from the name; the format cannot be sniffed more closely without a parser,
   and a wrong-format file that opens in PowerPoint is the only thing this has to avoid. */
/* Fifty megabytes was the wrong ceiling for the format people actually use: a slide deck with
   images is routinely twenty to thirty megabytes and sometimes fifty. A limit that rejects the
   real artefact is not a control, it is an obstacle.

   Sixty per file, one hundred in total per record. The total matters as much as the single file:
   five decks of fifty would be a quarter of a gigabyte against one idea, and the record store is a
   JSON file on a 128 GB disk. */
const MAX_FILES = 5;
/* One file is 20 MB and a record holds 60 MB. The nginx server in deploy/ allows 25 MB,
   which is deliberately larger: if the proxy refused first the user would see nginx's
   HTML error page instead of the application's own message about which file was too big. */
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_TOTAL_FILE_BYTES = 60 * 1024 * 1024;

function addFile(code, input, actor) {
  return serialise(() => {
    const file = loadRecords();
    const rec = file.records.find((r) => r.code === code);
    if (!rec) return { error: 'No record with code ' + code, status: 404 };
    rec.files = Array.isArray(rec.files) ? rec.files : [];
    if (rec.files.length >= MAX_FILES) {
      return { error: 'at most ' + MAX_FILES + ' documents per record', status: 409 };

      /* The total matters as much as the single file: five decks of fifty megabytes would be a
         quarter of a gigabyte against one idea, and the record is a JSON file on a 128 GB disk. */
      const already = rec.files.reduce((sum, f) => sum + (Number(f && f.bytes) || 0), 0);
      const incoming = Number(input.bytes) || 0;
      if (already + incoming > MAX_TOTAL_FILE_BYTES) {
        return { error: 'too much attached to this record',
          detail: 'Attachments total ' + Math.round((already + incoming) / (1024 * 1024)) +
            'MB; the limit is ' + Math.round(MAX_TOTAL_FILE_BYTES / (1024 * 1024)) + 'MB across all of them.',
          status: 413 };
      }
    }
    const doc = {
      /* The id is the name of the file on disk, so the caller sets it: generating a second
         one here wrote a file nobody could find. */
      id: input.id || crypto.randomUUID(),
      name: String(input.name || 'deck.pptx').slice(0, 120),
      bytes: input.bytes,
      kind: input.kind,
        ext: input.ext || '.pptx',
      at: new Date().toISOString(),
      by: actor || null
    };
    rec.files.push(doc);
    rec.updated_at = doc.at;
    writeJsonAtomic(RECORDS_FILE, file);
    appendAudit({ at: doc.at, action: 'record.file.added', code, by: actor || null,
      fields: ['files'], detail: doc.id });
    return { record: rec, file: doc };
  });
}

function removeFile(code, fileId, actor) {
  return serialise(() => {
    const file = loadRecords();
    const rec = file.records.find((r) => r.code === code);
    if (!rec) return { error: 'No record with code ' + code, status: 404 };
    const list = Array.isArray(rec.files) ? rec.files : [];
    const at = list.findIndex((x) => x && x.id === fileId);
    if (at < 0) return { error: 'No document ' + fileId + ' on ' + code, status: 404 };
    const [gone] = list.splice(at, 1);
    rec.files = list;
    rec.updated_at = new Date().toISOString();
    writeJsonAtomic(RECORDS_FILE, file);
    appendAudit({ at: rec.updated_at, action: 'record.file.removed', code, by: actor || null,
      fields: ['files'], detail: gone.id });
    return { record: rec, file: gone };
  });
}

/* A score is appended, never replaced. Somebody revisiting their own score does not edit the
   old one - it is marked as superseded and the new one stands, so a panel's reasoning can be
   read back in the order it happened.

   One person is one vote: if they already have a live score, this supersedes it rather than
   adding a second, which is what stops one assessor from supplying two of the three the
   invariant asks for. */
function addScore(code, input, actor) {
  return serialise(() => {
    const file = loadRecords();
    const rec = file.records.find((r) => r.code === code);
    if (!rec) return { error: 'No record with code ' + code, status: 404 };

    if (!actor) return { error: 'a score needs an identity', status: 401 };
    if (!input || typeof input !== 'object') return { error: 'a score is required', status: 400 };

    rec.scores = Array.isArray(rec.scores) ? rec.scores : [];
    const at = new Date().toISOString();
    const seat = input.seat ? String(input.seat) : null;

    /* supersede this person's previous score rather than writing beside it */
    let superseded = null;
    rec.scores.forEach((old) => {
      if (old && !old.superseded_by && String(old.scorer || '').toLowerCase() === String(actor).toLowerCase()) {
        superseded = old.id || null;
      }
    });

    const entry = {
      id: crypto.randomUUID(),
      scorer: actor,
      seat: seat,
      role: seat,
      value: input.value,
      feasibility: input.feasibility,
      effort: input.effort,
      risk: input.risk,
      confidence: input.confidence,
      note: input.note ? String(input.note).slice(0, 400) : '',
      at: at,
      supersedes: superseded
    };
    if (superseded) {
      rec.scores.forEach((old) => {
        if (old && old.id === superseded) old.superseded_by = entry.id;
      });
    }
    rec.scores.push(entry);

    /* the same recomputation the update path does, from the scores as they now stand */
    const live = rec.scores.filter((x) => x && !x.superseded_by);
    const pos = REVIEW.panelPosition({ scores: live });
    rec.panel_position = {
      count: pos.count,
      total: pos.total,
      average: pos.average,
      band: pos.band ? pos.band.key : null,
      computed_at: at
    };
    rec.updated_at = at;

    appendAudit({ at, action: superseded ? 'record.score.revised' : 'record.score.added',
        code, seat: seat, by: actor || null });
      writeJsonAtomic(RECORDS_FILE, file);
    return { score: entry, record: rec };
  });
}


function addReading(code, input, actor) {
  return serialise(() => {
    const file = loadRecords();
    const rec = file.records.find((r) => r.code === code);
    if (!rec) return { error: 'No record with code ' + code, status: 404 };

    /* Readings belong to the experiment, which is the sandbox stage. Recording one on a
       record that is not being experimented on would put evidence where no gate reads it. */
    if (rec.stage !== 'sandbox') {
      return { error: 'reads are recorded in the sandbox',
               detail: 'This record is in ' + rec.stage + ', not sandbox.', status: 409 };
    }

    const kpis = Array.isArray(rec.kpis) ? rec.kpis : [];
    const kpi = kpis.find((k) => k && k.id === input.kpi_id);
    if (!kpi) {
      return { error: 'no such indicator', detail: 'No indicator ' + input.kpi_id + ' on this record.',
               status: 409, known: kpis.map((k) => k.id) };
    }
    const value = Number(input.value);
    if (!isFinite(value)) return { error: 'value must be a number', status: 400 };
    if (!input.unit || String(input.unit).trim() !== String(kpi.unit)) {
      return { error: 'unit does not match the indicator',
               detail: 'The indicator is measured in ' + kpi.unit + '.', status: 409 };
    }

    rec.readings = Array.isArray(rec.readings) ? rec.readings : [];
    let supersedes = null;
    if (input.supersedes) {
      const prior = rec.readings.find((r) => r && r.id === input.supersedes);
      if (!prior) return { error: 'nothing to supersede',
                           detail: 'No reading ' + input.supersedes + ' on this record.', status: 409 };
      supersedes = prior.id;
    }

    const at = new Date().toISOString();
    const reading = {
      /* Short and stable: readings are append-only, so the ordinal cannot shift. */
      id: 'r' + (rec.readings.length + 1),
      kpi_id: kpi.id,
      value,
      unit: String(kpi.unit),
      note: input.note ? String(input.note).slice(0, 400) : null,
      /* Identity and time are set here, from the session. A client that sends them is
         ignored, for the same reason created_by is not patchable. */
      by: actor || null,
      at,
      supersedes
    };
    rec.readings.push(reading);
    rec.updated_at = at;
    writeJsonAtomic(RECORDS_FILE, file);
    appendAudit({ at, action: 'record.reading.added', code, by: actor || null,
      fields: ['readings'], detail: reading.id });
    return { record: rec, reading };
  });
}

function removePhoto(code, photoId, actor) {
  return serialise(() => {
    const file = loadRecords();
    const rec = file.records.find((r) => r.code === code);
    if (!rec) return { error: 'No record with code ' + code };
    const list = Array.isArray(rec.photos) ? rec.photos : [];
    const at = list.findIndex((x) => x.id === photoId);
    if (at < 0) return { error: 'No photo ' + photoId + ' on ' + code };
    const [gone] = list.splice(at, 1);
    rec.photos = list;
    rec.updated_at = new Date().toISOString();
    writeJsonAtomic(RECORDS_FILE, file);
    appendAudit({ at: rec.updated_at, action: 'record.photo.removed', code, by: actor || null,
      fields: ['photos'], detail: photoId });
    return { record: rec, removed: gone };
  });
}

function getPhoto(code, photoId) {
  const rec = getRecord(code);
  if (!rec) return null;
  return (rec.photos || []).find((x) => x.id === photoId) || null;
}

module.exports = {
  DATA_DIR, RECORDS_FILE, AUDIT_FILE,
  STAGES, TRANSITIONS, STATUSES, TYPES, SENSITIVITY, PRIORITIES,
  createRecord,
  importRecords,
  deleteRecord,
  addReading,
  addScore,
  startExperiment, addRun, closeExperiment, applyApproval,
  addFile, removeFile, MAX_FILES, MAX_FILE_BYTES, MAX_TOTAL_FILE_BYTES,
  addPhoto,
  removePhoto,
  getPhoto,
  MAX_PHOTOS,
  MAX_PHOTO_BYTES,
  MAX_CAPTION_LENGTH, listRecords, getRecord, updateRecord,
  listAudit, appendAudit, stats, validateRecord, decisionQueue
};

/* ---------------------------------------------------------------------------
   Importing finished CI projects.

   The CI ledger has its own numbering (WECCI-CN-2026-001) and these projects are already done:
   there is nothing for the gates to decide. They come in at the last stage, with their savings and
   a pointer back to the ledger row, and no transitions through gates. The code is chosen by the
   caller so the portal number matches the item number; a code that exists is refused, never
   overwritten.
   --------------------------------------------------------------------------- */
function importRecords(list, actor) {
  return serialise(() => {
    const file = loadRecords();
    const existing = new Set(file.records.map((r) => r.code));
    const now = new Date().toISOString();
    const done = [];
    const refused = [];
    (list || []).forEach((spec) => {
      const code = String((spec && spec.code) || '').trim();
      if (!/^[A-Za-z0-9._-]{1,64}$/.test(code)) { refused.push({ code, why: 'invalid code' }); return; }
      if (existing.has(code)) { refused.push({ code, why: 'a record with that code exists' }); return; }
      const title = String((spec && spec.title) || '').trim();
      if (!title) { refused.push({ code, why: 'no title' }); return; }
      const rec = {
        id: crypto.randomUUID(),
        code,
        title,
        problem_statement: String((spec && spec.problem_statement) || ('Completed CI project imported from the CHG WEC CI list.' + (spec && spec.ci_id ? ' Ledger ' + spec.ci_id + '.' : ''))),
        stage: 'realised',
        status: 'active',
        type: String((spec && spec.type) || 'process'),
        sensitivity: 'open',
        maturity: 'unscored',
        domain: spec && spec.domain ? String(spec.domain) : null,
        owner_id: spec && spec.owner ? String(spec.owner) : null,
        contributors: Array.isArray(spec && spec.contributors) ? spec.contributors : [],
        tenets: [],
        photos: [],
        files: [],
        categories: Array.isArray(spec && spec.categories) ? spec.categories : [],
        source_text: spec && spec.source_text ? String(spec.source_text) : null,
        imported: (spec && spec.imported) || null,
        savings: (spec && spec.savings) || null,
        stage_entered_at: now,
        created_at: now,
        updated_at: now,
        created_by: actor || null,
        transitions: [{
          from: null, to: 'realised', gate: null, decided_by: actor || null,
          reason: 'Imported: a completed CI project, recorded at the stage it reached', at: now
        }]
      };
      file.records.push(rec);
      existing.add(code);
      done.push(code);
    });
    if (done.length) writeJsonAtomic(RECORDS_FILE, file);
    done.forEach((code) => appendAudit({ at: now, action: 'record.imported', code, by: actor || null }));
    return { imported: done, refused };
  });
}
