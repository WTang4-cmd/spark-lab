/* ============================================================================
   Spark Lab — Gate 5: Deployment readiness
   ----------------------------------------------------------------------------
   Architecture §7.3:
     G5 Deploy — "Can operations safely carry it?"
       evidence required: readiness checklist, rollback, ops owner, telemetry,
                          HSE/risk sign-off, TCC classification
       decision rights:   Platform Ops (+HSE, +TCC)
   §5.2.8 Deployment / Release
     id, product_id, version, scope (global · region · asset · rig),
     rollout_plan, readiness_checklist_result, deployed_at, deployed_by,
     telemetry_connector, adoption_snapshot{}, incidents[], rollback_ref
   §7.2  productising -> deployed when the readiness checklist passes
   I4    transition to `deployed` requires a Release + rollback plan + a NAMED
         operational owner
   I7    and, since §7.6, a trade-compliance classification

   THE INVARIANT THAT MATTERS HERE
     I4 names three things, and the third — a *named* operational owner — is the
     one organisations skip. Software with no ops owner is software nobody is
     responsible for when it breaks. It is enforced as a hard gate.
   ========================================================================== */
(function () {
  'use strict';

  var LEVELS = { HIGH: 'High', MEDIUM: 'Medium', LOW: 'Low' };

  var SCOPES = [
    { key: 'rig',     label: 'Single Rig' },
    { key: 'asset',   label: 'Asset' },
    { key: 'region',  label: 'Region' },
    { key: 'global',  label: 'Global' }
  ];

  var RECOMMENDATION = {
    deploy: { key: 'deploy', label: 'Ready To Deploy' },
    hold:   { key: 'hold',   label: 'Not Ready' }
  };

  /* §7.3's evidence list, made checkable. */
  var EVIDENCE = [
    { key: 'readiness',  label: 'Readiness Checklist', question: 'Has the checklist been completed?' },
    { key: 'rollback',   label: 'Rollback Plan',       question: 'Is there a way back if it goes wrong?' },
    { key: 'ops_owner',  label: 'Operational Owner',   question: 'Is a named person accountable for running it?' },
    { key: 'telemetry',  label: 'Telemetry',           question: 'Will anyone be able to see that it is working?' },
    { key: 'compliance', label: 'HSE / TCC Sign-off',  question: 'Have safety and trade compliance cleared it?' }
  ];

  /* The checklist itself. Each item is a boolean with an owner, so an empty
     checklist cannot be mistaken for a passed one. */
  var CHECKLIST = [
    { key: 'monitoring',   label: 'Monitoring and alerting configured' },
    { key: 'access',       label: 'Access and permissions defined' },
    { key: 'data',         label: 'Data stewards have approved the data use' },
    { key: 'support',      label: 'Support route agreed with the ops owner' },
    { key: 'training',     label: 'Users briefed on intended and out-of-scope use' },
    { key: 'decommission', label: 'Decommissioning path recorded' }
  ];

  function esc(s) { return String(s == null ? '' : s); }
  function filled(v) {
    if (v == null) return false;
    if (Array.isArray(v)) return v.length > 0;
    if (typeof v === 'object') return Object.keys(v).length > 0;
    return esc(v).trim() !== '';
  }

  function isOpsFacing(p) {
    var scope = esc(p && p.scope).toLowerCase();
    var text = scope + ' ' + esc(p && p.rollout_plan).toLowerCase();
    return /rig|asset|region|global|field|site|well/.test(text);
  }

  function assess(draft, context) {
    var d = draft || {};
    var ctx = context || {};
    var checklist = d.checklist || {};
    var done = CHECKLIST.filter(function (c) { return checklist[c.key] === true; });
    var remaining = CHECKLIST.filter(function (c) { return checklist[c.key] !== true; });
    var opsFacing = isOpsFacing(d);

    /* --- readiness checklist --------------------------------------------- */
    var readiness;
    if (!done.length) {
      readiness = { level: LEVELS.LOW, note: 'the readiness checklist has not been started (' + CHECKLIST.length + ' items)' };
    } else if (remaining.length) {
      readiness = { level: LEVELS.MEDIUM, note: done.length + ' of ' + CHECKLIST.length + ' checklist items complete — ' +
        remaining.slice(0, 2).map(function (c) { return c.label.toLowerCase(); }).join(', ') + (remaining.length > 2 ? ' and ' + (remaining.length - 2) + ' more' : '') };
    } else {
      readiness = { level: LEVELS.HIGH, note: 'all ' + CHECKLIST.length + ' checklist items complete' };
    }

    /* --- rollback --------------------------------------------------------- */
    var rollback;
    if (!filled(d.rollback_plan)) {
      rollback = { level: LEVELS.LOW, note: 'no rollback plan is recorded — I4 requires one' };
    } else if (filled(d.rollback_ref)) {
      rollback = { level: LEVELS.HIGH, note: 'a rollback plan with a release reference to revert to' };
    } else {
      rollback = { level: LEVELS.MEDIUM, note: 'a rollback plan is described but no reversion reference is pinned' };
    }

    /* --- operational owner (I4) ------------------------------------------ */
    var ops_owner;
    if (!filled(d.ops_owner)) {
      ops_owner = { level: LEVELS.LOW, note: 'no operational owner is named — I4 requires one, and software nobody owns is nobody\'s responsibility' };
    } else if (filled(d.ops_owner_team)) {
      ops_owner = { level: LEVELS.HIGH, note: esc(d.ops_owner) + ' owns it in operation, with a supporting team' };
    } else {
      /* I4 requires a NAMED owner, not a team. A name satisfies the invariant, so
         grading this Medium would make the gate demand more than the architecture
         does. The missing team is worth saying, not worth blocking. */
      ops_owner = { level: LEVELS.HIGH, note: esc(d.ops_owner) + ' is named as the accountable owner; no supporting team recorded' };
    }

    /* --- telemetry -------------------------------------------------------- */
    var telemetry;
    if (!filled(d.telemetry_connector)) {
      telemetry = { level: LEVELS.LOW, note: 'no telemetry connector is configured, so nobody will see it fail' };
    } else {
      /* §7.3 asks for telemetry. A connected connector satisfies it; the adoption
         metric is a useful extra, and adoption is measured properly at Gate 6. */
      telemetry = {
        level: LEVELS.HIGH,
        note: 'telemetry connected (' + esc(d.telemetry_connector) + ')' +
          (filled(d.adoption_metric) ? ' with an adoption metric defined' : '; no adoption metric defined yet')
      };
    }

    /* --- compliance: HSE where ops-facing, TCC always (I7) --------------- */
    var hse = d.hse_review_state || (opsFacing ? 'pending' : 'not_required');
    var tcc = (d.tcc && d.tcc.classification) || 'unregistered';
    var compliance;
    if (tcc === 'unregistered') {
      compliance = { level: LEVELS.LOW, note: 'I7: not registered in DPM, so no export activity — including this deployment — is permitted' };
    } else if (tcc === 'requested') {
      compliance = { level: LEVELS.LOW, note: 'I7: classification is requested but not granted, so deployment must wait' };
    } else if (opsFacing && hse === 'pending') {
      compliance = { level: LEVELS.LOW, note: 'this is ops-facing and HSE/Risk has not cleared it' };
    } else if (opsFacing && hse === 'blocked') {
      compliance = { level: LEVELS.LOW, note: 'HSE/Risk blocked this deployment' };
    } else if (!opsFacing && tcc === 'classified') {
      compliance = { level: LEVELS.HIGH, note: 'trade compliance classified; HSE not required for this scope' };
    } else {
      compliance = { level: LEVELS.HIGH, note: 'trade compliance classified' + (opsFacing ? ' and HSE/Risk cleared' : '') };
    }

    var evidence = {
      readiness: readiness, rollback: rollback, ops_owner: ops_owner,
      telemetry: telemetry, compliance: compliance
    };
    var levels = EVIDENCE.map(function (e) { return evidence[e.key].level; });
    var low = levels.filter(function (l) { return l === LEVELS.LOW; }).length;

    var recommendation;
    var canDeploy = false;
    if (low === 0 && levels.every(function (l) { return l === LEVELS.HIGH; })) {
      canDeploy = true;
      recommendation = { key: 'deploy', label: RECOMMENDATION.deploy.label,
        reason: 'checklist complete, rollback pinned, an owner named, telemetry live and compliance cleared' };
    } else if (low > 0) {
      var missing = EVIDENCE.filter(function (e) { return evidence[e.key].level === LEVELS.LOW; })
        .map(function (e) { return e.label; });
      recommendation = { key: 'hold', label: RECOMMENDATION.hold.label,
        reason: missing.length + ' of the five readiness items are not in place: ' + missing.join(', ') };
    } else {
      var partial = EVIDENCE.filter(function (e) { return evidence[e.key].level === LEVELS.MEDIUM; })[0];
      recommendation = { key: 'hold', label: RECOMMENDATION.hold.label,
        reason: partial ? partial.label + ' is only partial — ' + evidence[partial.key].note
          : 'the readiness evidence is not yet complete' };
    }

    return {
      evidence: evidence, ops_facing: opsFacing, hse_review_state: hse,
      checklist_done: done.length, checklist_total: CHECKLIST.length,
      recommendation: recommendation, can_deploy: canDeploy,
      i4_satisfied: filled(d.ops_owner) && filled(d.rollback_plan),
      i7_satisfied: tcc === 'classified' || tcc === 'exempt' || tcc === 'restricted',
      target_stage: 'deployed'
    };
  }

  /* ------------------------------------------------------------- decisions -- */
  var G5_KEY = 'sparklab.gate5.releases.v1';

  function readReleases() {
    try { var r = window.sessionStorage.getItem(G5_KEY); return r ? JSON.parse(r) : {}; }
    catch (e) { return {}; }
  }
  function writeReleases(m) {
    try { window.sessionStorage.setItem(G5_KEY, JSON.stringify(m)); } catch (e) {}
  }
  function save(code, draft) {
    if (!code) return { error: 'A product code is required.' };
    var m = readReleases();
    m[code] = Object.assign({}, m[code] || {}, draft, { updated_at: new Date().toISOString() });
    writeReleases(m);
    return m[code];
  }
  function forCode(code) { return readReleases()[code] || null; }

  /* §7.3 gives G5 to Platform Ops, with HSE consulted when ops-facing. */
  function decide(code, draft, decision) {
    var d = decision || {};
    if (!code) return { error: 'A product code is required.' };
    if (!esc(d.platform_ops).trim()) return { error: 'A release must name the Platform Ops approver.' };
    if (!esc(d.reason).trim()) return { error: 'A release must record a reason.' };
    var a = assess(draft, {});
    if (d.key === 'deploy' && !a.can_deploy) {
      return { error: 'Cannot release: ' + a.recommendation.reason };
    }
    var now = new Date().toISOString();
    var map = readReleases();
    var approving = d.key === 'deploy';
    var entry = {
      record_code: code,
      decision: d.key,
      decision_label: approving ? 'Deployed' : 'Held',
      approved: approving,
      decided_at: now,
      platform_ops: esc(d.platform_ops).trim(),
      hse_approver: esc(d.hse_approver || '').trim() || null,
      reason: esc(d.reason).trim(),
      /* §5.2.8 Release */
      release: approving ? {
        product_id: code,
        version: esc(d.version).trim() || '1.0.0',
        scope: (draft || {}).scope || 'rig',
        rollout_plan: (draft || {}).rollout_plan || null,
        readiness_checklist_result: {
          complete: a.checklist_done === a.checklist_total,
          done: a.checklist_done, total: a.checklist_total
        },
        deployed_at: now,
        deployed_by: esc(d.platform_ops).trim(),
        operations_owner_id: (draft || {}).ops_owner || null,
        telemetry_connector: (draft || {}).telemetry_connector || null,
        rollback_ref: (draft || {}).rollback_ref || null,
        incidents: []
      } : null,
      /* §7.4 */
      transition: {
        from: 'productising',
        to: approving ? 'deployed' : 'productising',
        gate: 'G5',
        decided_by: esc(d.platform_ops).trim() + (d.hse_approver ? ' + ' + esc(d.hse_approver).trim() : ''),
        reason: esc(d.reason).trim(),
        at: now
      }
    };
    map[code] = Object.assign({}, map[code] || {}, draft, entry);
    writeReleases(map);
    /* Attached, not discarded: a gate that needs two signatures answers 202 and the record

       does not move, so the page must be able to tell the difference. */

    map[code]._send = persistToRecord(code, map[code]);
    return map[code];
  }

  /* The entry above already describes a transition, and the record has a place for
     one with `from`, `to`, `gate`, `decided_by`, `reason` and `at`. Nothing was ever
     sending it: the decision stopped at sessionStorage, so it ceased to exist when
     the tab closed. The local copy is kept as a draft, the server copy is the record. */
  function persistToRecord(code, entry) {
    if (!code || !entry || !entry.transition) return Promise.resolve(null);
    /* Only send when the code is a record code. A gate screen driven with a made-up
       code has no record to write to, and a request that must 404 only puts noise in
       the console - the browser logs the 404 itself, so it cannot be caught here. */
    if (!/^SLB-[A-Za-z0-9]+-[A-Za-z0-9]+-\d{4}$/.test(String(code))) return Promise.resolve(null);
    var body = {
      gate: entry.transition.gate,
      reason: entry.transition.reason,
      decision: entry
    };
    /* Only a real stage change is sent as a stage change; a refusal leaves the
       record where it was and is still recorded as a decision. */
    if (entry.approved && entry.transition.to && entry.transition.to !== entry.transition.from) {
      body.stage = entry.transition.to;
    }
    return fetch('./api/v1/records/' + encodeURIComponent(code), {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (r) {
      return r.json().then(function (body) { return { saved: r.ok, status: r.status, body: body }; });
    }).catch(function (e) {
      return { saved: false, status: 0, body: { error: (e && e.message) || 'network' } };
    });
  }

  function reopen(code) {
    var m = readReleases();
    if (m[code]) {
      ['decision', 'decision_label', 'approved', 'decided_at', 'transition', 'release']
        .forEach(function (k) { delete m[code][k]; });
      writeReleases(m);
    }
    return m[code] || null;
  }

  function deployedCount() {
    var m = readReleases();
    return Object.keys(m).filter(function (k) { return m[k].approved === true; }).length;
  }

  /* Incident recording — a deployment that nobody maintains is the failure mode
     this whole gate exists to prevent. */
  function addIncident(code, incident) {
    var m = readReleases();
    if (!m[code] || !m[code].release) return { error: 'That product has no live release.' };
    if (!esc(incident && incident.note).trim()) return { error: 'An incident needs a description.' };
    m[code].release.incidents = (m[code].release.incidents || []).concat([{
      note: esc(incident.note).trim(),
      severity: esc(incident.severity || 'minor'),
      at: new Date().toISOString()
    }]);
    writeReleases(m);
    return m[code];
  }

  window.SPARKLAB_GATE5 = {
    LEVELS: LEVELS, SCOPES: SCOPES, RECOMMENDATION: RECOMMENDATION,
    EVIDENCE: EVIDENCE, CHECKLIST: CHECKLIST, G5_KEY: G5_KEY,
    isOpsFacing: isOpsFacing, assess: assess, save: save, forCode: forCode,
    decide: decide, reopen: reopen, addIncident: addIncident,
    readReleases: readReleases, deployedCount: deployedCount
  };
})();
