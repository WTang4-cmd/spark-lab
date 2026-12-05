/* ============================================================================
   Spark Lab — Gate 3: Validate
   ----------------------------------------------------------------------------
   Architecture §7.3:
     G3 Validate — "Did it actually work, reproducibly?"
       evidence required: test runs, metrics before/after, reproducibility
                          artefact, peer review
       decision rights:   BLM + reviewer
     §3.3 Accountable: Sandbox Lead / BLM
           Responsible: Sandbox Engineer, Data Scientist
           Consulted:   HSE/Risk when ops-facing

   BINDING INVARIANT (I3)
     "Transition to `validated` requires >=1 ValidationResult with
      outcome = passed AND enough written down that somebody else could repeat it."
     That is enforced here as a hard gate, not as advice. A passing run with nothing
     written about where the material is and how to repeat it CANNOT reach validated,
     because the result cannot be checked by anyone who was not in the room.

   §5.2.4 Experiment   id, hypothesis, method, environment_id, dataset_ids[],
                       test_runs[] (params_hash, outcome, duration, cost_units),
                       result_summary, reproducibility (where, how), status
   §5.2.5 ValidationResult
                       outcome (passed · failed · inconclusive), evidence[],
                       metrics_before/after, reviewed_by[], peer_review_state,
                       hse_review_state, validated_at
   ========================================================================== */
(function () {
  'use strict';

  var LEVELS = { HIGH: 'High', MEDIUM: 'Medium', LOW: 'Low' };

  var OUTCOME = {
    passed:       { key: 'passed',       label: 'Passed' },
    failed:       { key: 'failed',       label: 'Failed' },
    inconclusive: { key: 'inconclusive', label: 'Inconclusive' }
  };

  var PEER = {
    not_reviewed: { key: 'not_reviewed', label: 'Not Reviewed' },
    in_review:    { key: 'in_review',    label: 'In Review' },
    reviewed:     { key: 'reviewed',     label: 'Reviewed' },
    challenged:   { key: 'challenged',   label: 'Challenged' }
  };

  var HSE = {
    not_required: { key: 'not_required', label: 'Not Required' },
    pending:      { key: 'pending',      label: 'Pending' },
    cleared:      { key: 'cleared',      label: 'Cleared' },
    blocked:      { key: 'blocked',      label: 'Blocked' }
  };

  var RECOMMENDATION = {
    validated: { key: 'validated', label: 'Ready To Validate' },
    rerun:     { key: 'rerun',     label: 'Rerun Required' },
    reopen:    { key: 'reopen',    label: 'Return To Sandbox' }
  };

  /* The four things Gate 3 needs. §7.3 evidence list, made checkable. */
  /* The four things Gate 3 needs, in the words of the work rather than of software engineering.
     "Reproducibility artefact" meant a notebook, a commit and a container digest - three things
     that do not exist in a rig experiment, and none of which answer the question that matters:
     could somebody else do this again from what is written here? */
  var EVIDENCE = [
    { key: 'test_runs',      label: 'Runs',             question: 'Was it run, more than once, with the outcome recorded?' },
    { key: 'before_after',   label: 'Before and after', question: 'Is there a measurement from before, and one from after?' },
    { key: 'reproducibility', label: 'Repeatable by someone else', question: 'Could another person repeat it from what is written here?' },
    { key: 'peer_review',    label: 'A second person looked', question: 'Has somebody other than the owner checked the result?' }
  ];

  function esc(s) { return String(s == null ? '' : s); }
  function isOpsFacing(experiment) {
    /* §3.3: HSE/Risk is consulted "when ops-facing". An experiment whose scope is
       a live location, rig or well touches operations; a single user does not. */
    var scope = esc(experiment && experiment.business_scope_label).toLowerCase();
    var text = scope + ' ' + esc(experiment && experiment.smallest_experiment).toLowerCase();
    return /location|rig|well|site|asset|field|bay|facility|plant/.test(text);
  }

  /* ----------------------------------------------------- evidence grading --- */
  function gradeEvidence(experiment, validation) {
    var runs = (validation && validation.test_runs) || [];
    var repro = (validation && validation.reproducibility) || {};
    var peer = (validation && validation.peer_review_state) || 'not_reviewed';
    var before = validation && validation.metrics_before;
    var after = validation && validation.metrics_after;

    /* --- test runs ------------------------------------------------------- */
    var reproduced = runs.filter(function (r) { return r.params_hash && r.outcome; });
    var passes = runs.filter(function (r) { return r.outcome === 'passed'; });
    var test_runs;
    if (!runs.length) {
      test_runs = { level: LEVELS.LOW, note: 'no test run has been recorded' };
    } else if (reproduced.length >= 2 && passes.length >= 1) {
      test_runs = { level: LEVELS.HIGH, note: reproduced.length + ' runs recorded with parameters, ' + passes.length + ' passing' };
    } else if (passes.length >= 1) {
      test_runs = { level: LEVELS.MEDIUM, note: 'a single passing run is recorded — repetition is what makes it reproducible' };
    } else {
      test_runs = { level: LEVELS.LOW, note: 'no run passed' };
    }

    /* --- before/after metrics ------------------------------------------- */
    var hasBefore = !!(before && Object.keys(before).length);
    var hasAfter = !!(after && Object.keys(after).length);
    var comparable = 0;
    if (hasBefore && hasAfter) {
      Object.keys(after).forEach(function (k) {
        if (k in before && esc(after[k]).trim() !== '' && esc(before[k]).trim() !== '') comparable++;
      });
    }
    var before_after;
    if (!hasBefore && !hasAfter) {
      before_after = { level: LEVELS.LOW, note: 'no before/after measurements are recorded' };
    } else if (!hasBefore || !hasAfter) {
      before_after = { level: LEVELS.LOW, note: hasBefore ? 'the after measurements are missing' : 'the before measurements are missing' };
    } else if (comparable >= 2) {
      before_after = { level: LEVELS.HIGH, note: comparable + ' metrics recorded before and after' };
    } else {
      before_after = { level: LEVELS.MEDIUM, note: 'one metric recorded before and after' };
    }

    /* --- reproducibility artefact (I3) ---------------------------------- */
    /* Where the material is, and what somebody does with it. Two fields, both in the language of
       the work: a job folder or a procedure reference, and the steps to follow. */
    var where = esc(repro.where).trim();
    var how = esc(repro.how).trim();
    var reproducibility;
    if (!where && !how) {
      reproducibility = { level: LEVELS.LOW, note: 'nothing is written down about where the material is or how to repeat it' };
    } else if (where && how) {
      reproducibility = { level: LEVELS.HIGH, note: 'where the material is, and the steps to repeat it' };
    } else {
      reproducibility = { level: LEVELS.MEDIUM,
        note: where ? 'the material is named but the steps are not written down'
                    : 'the steps are written but the material is not named' };
    }

    /* --- peer review ----------------------------------------------------- */
    var peer_review;
    if (peer === 'reviewed') {
      peer_review = { level: LEVELS.HIGH, note: 'independently reviewed and signed off' };
    } else if (peer === 'challenged') {
      peer_review = { level: LEVELS.LOW, note: 'the reviewer challenged the result, so it cannot stand as validated' };
    } else if (peer === 'in_review') {
      peer_review = { level: LEVELS.MEDIUM, note: 'review is under way' };
    } else {
      peer_review = { level: LEVELS.LOW, note: 'no independent reviewer has looked at this' };
    }

    return {
      test_runs: test_runs,
      before_after: before_after,
      reproducibility: reproducibility,
      peer_review: peer_review
    };
  }

  /* ------------------------------------------------------------ outcome ---- */
  function deriveOutcome(validation) {
    var runs = (validation && validation.test_runs) || [];
    var passes = runs.filter(function (r) { return r.outcome === 'passed'; }).length;
    var fails = runs.filter(function (r) { return r.outcome === 'failed'; }).length;
    if (!runs.length) return OUTCOME.inconclusive;
    if (passes && !fails) return OUTCOME.passed;
    if (passes && fails) return OUTCOME.inconclusive;
    return OUTCOME.failed;
  }

  /* ------------------------------------------------------------- the rule ---
     Gate 3 asks one question: did the readings reach the targets that Gate 2 admitted? Not
     whether the work was clever, not whether anybody liked it - the targets were fixed before the
     experiment started, so they are the only thing that cannot be moved afterwards. */
  function targetsMet(record) {
    var kpis = (record && record.kpis) || [];
    var readings = (record && record.readings) || [];
    if (!kpis.length) return { ok: false, why: 'no indicator was admitted', met: [], missed: [] };
    var met = [], missed = [], unmeasured = [];
    kpis.forEach(function (k) {
      var mine = readings.filter(function (r) { return r && r.kpi_id === k.id; });
      if (!mine.length) { unmeasured.push(k.name); return; }
      var latest = mine[mine.length - 1];
      var value = Number(latest.value), target = Number(k.target);
      if (!isFinite(value) || !isFinite(target)) { unmeasured.push(k.name); return; }
      /* lower is better unless the record says otherwise */
      var reached = (k.direction === 'up') ? value >= target : value <= target;
      (reached ? met : missed).push({ name: k.name, value: value, target: target, unit: k.unit });
    });
    var ok = missed.length === 0 && unmeasured.length === 0 && met.length > 0;
    return {
      ok: ok,
      met: met, missed: missed, unmeasured: unmeasured,
      why: ok ? 'every indicator reached its target'
        : missed.length ? missed.map(function (m) { return m.name; }).join(', ') + ' did not reach the target'
        : unmeasured.join(', ') + ' has no reading yet'
    };
  }

  /* Who judges, by what the idea is about. Technical work goes to the CIC; work about the
     operation and the commercial side goes to the TDM. The mapping is one table so it can be
     corrected in one place rather than guessed at in three. */
  var JUDGE_BY_CATEGORY = {
    ai: 'CIC', automation: 'CIC',
    operations: 'COORD', customer: 'COORD', productivity: 'COORD'
  };

  function judgeFor(record) {
    var cats = (record && record.categories) || [];
    for (var i = 0; i < cats.length; i++) {
      var role = JUDGE_BY_CATEGORY[cats[i]];
      if (role) return role;
    }
    /* No category at all is the common case for older records; the operation is the default
       because that is where most of them come from. */
    return 'COORD';
  }

  /* ----------------------------------------------------- recommendation ---- */
  function assess(experiment, validation) {
    var v = validation || {};
    var evidence = gradeEvidence(experiment, v);
    var outcome = v.outcome_override || deriveOutcome(v);
    var levels = EVIDENCE.map(function (e) { return evidence[e.key].level; });
    var low = levels.filter(function (l) { return l === LEVELS.LOW; }).length;
    var opsFacing = isOpsFacing(experiment);
    var hse = v.hse_review_state || (opsFacing ? 'pending' : 'not_required');

    var recommendation;
    var canValidate = false;

    if (outcome.key === 'failed') {
      recommendation = { key: 'reopen', label: RECOMMENDATION.reopen.label,
        reason: 'the hypothesis was not supported — record the learning and return it to Sandbox or park it' };
    } else if (outcome.key === 'inconclusive' && !(v.test_runs || []).length) {
      recommendation = { key: 'rerun', label: RECOMMENDATION.rerun.label,
        reason: 'no run has been recorded yet, so there is nothing to validate' };
    } else if (outcome.key !== 'passed') {
      /* I3 requires outcome = passed. A mixed or inconclusive result cannot be
         validated however good the evidence looks — the ambiguity is the finding. */
      var mix = (v.test_runs || []).filter(function (r) { return r.outcome === 'failed'; }).length;
      recommendation = { key: 'rerun', label: RECOMMENDATION.rerun.label,
        reason: mix
          ? 'the runs disagree: ' + mix + ' failed, so the result is inconclusive and cannot be validated'
          : 'the runs did not produce a passing outcome, so there is nothing to validate' };
    } else if (evidence.reproducibility.level === LEVELS.LOW) {
      /* I3 is a hard gate: this is the one condition that cannot be talked around */
      recommendation = { key: 'rerun', label: RECOMMENDATION.rerun.label,
        reason: 'nothing says where the material is or how somebody else would repeat it, so the result cannot be checked' };
    } else if (evidence.peer_review.level === LEVELS.LOW) {
      recommendation = { key: 'rerun', label: RECOMMENDATION.rerun.label,
        reason: 'an independent reviewer has not signed this off' };
    } else if (evidence.before_after.level === LEVELS.LOW) {
      recommendation = { key: 'rerun', label: RECOMMENDATION.rerun.label,
        reason: 'the before/after measurements are incomplete, so the result cannot be compared' };
    } else if (hse === 'blocked') {
      recommendation = { key: 'rerun', label: RECOMMENDATION.rerun.label,
        reason: 'HSE/Risk review blocked this result, and it is ops-facing' };
    } else if (hse === 'pending') {
      recommendation = { key: 'rerun', label: RECOMMENDATION.rerun.label,
        reason: 'this is ops-facing, so HSE/Risk clearance is required before validation' };
    } else if (low === 0 && levels.every(function (l) { return l === LEVELS.HIGH; })) {
      canValidate = true;
      recommendation = { key: 'validated', label: RECOMMENDATION.validated.label,
        reason: 'a passing outcome, a reproducibility artefact and an independent review are all in place' };
    } else if (low === 0) {
      /* nothing is missing, but something is only partial — name it rather than
         claim the evidence is complete */
      var partial = EVIDENCE.filter(function (e) { return evidence[e.key].level === LEVELS.MEDIUM; })[0];
      recommendation = { key: 'rerun', label: RECOMMENDATION.rerun.label,
        reason: partial ? partial.label + ' is only partial — ' + evidence[partial.key].note
          : 'the evidence is not yet complete' };
    } else {
      var missing = EVIDENCE.filter(function (e) { return evidence[e.key].level === LEVELS.LOW; })
        .map(function (e) { return e.label; });
      recommendation = { key: 'rerun', label: RECOMMENDATION.rerun.label,
        reason: missing.length + ' of the four required evidence items are not in place: ' + missing.join(', ') };
    }

    return {
      evidence: evidence,
      outcome: outcome,
      ops_facing: opsFacing,
      hse_review_state: hse,
      hse_label: (HSE[hse] || HSE.not_required).label,
      recommendation: recommendation,
      can_validate: canValidate,
      /* I3, stated explicitly so the UI can show why a gate is closed */
      i3_satisfied: evidence.reproducibility.level !== LEVELS.LOW
    };
  }

  /* --------------------------------------------------------- decisions ----- */
  var G3_KEY = 'sparklab.gate3.validations.v1';

  function readValidations() {
    try {
      var raw = window.sessionStorage.getItem(G3_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  }
  function writeValidations(map) {
    try { window.sessionStorage.setItem(G3_KEY, JSON.stringify(map)); } catch (e) {}
  }

  function save(code, validation) {
    if (!code) return { error: 'An experiment code is required.' };
    var map = readValidations();
    map[code] = Object.assign({}, validation, { updated_at: new Date().toISOString() });
    writeValidations(map);
    return map[code];
  }

  function forCode(code) { return readValidations()[code] || null; }

  /* Record the Gate 3 decision. §7.3 gives decision rights to the BLM
     AND a reviewer — so both names are required, and the reviewer cannot be the
     same person as the owner, or it is not an independent review. */
  function decide(code, experiment, decision) {
    var d = decision || {};
    if (!code) return { error: 'An experiment code is required.' };
    /* Two names: the person who ran the experiment, and the judge who accepts or refuses it.
       Gate 3 is judged by the COORD for operational and commercial work, and by the CIC for
       technical work - never by the person whose result it is. */
    if (!esc(d.decided_by).trim()) return { error: 'A validation must name who ran the experiment.' };
    if (!esc(d.reviewed_by).trim()) return { error: 'A validation must name the judge (COORD or CIC).' };
    if (esc(d.decided_by).trim().toLowerCase() === esc(d.reviewed_by).trim().toLowerCase()) {
      return { error: 'The judge must be someone other than the person who ran it — a result signed by its own owner is not checked by anyone.' };
    }
    if (!esc(d.reason).trim()) return { error: 'A validation must record a reason.' };

    var v = forCode(code) || {};
    var a = assess(experiment, v);
    var passing = d.key === 'validate';

    if (passing && !a.can_validate) {
      return { error: 'Cannot validate: ' + a.recommendation.reason };
    }

    var map = readValidations();
    var entry = {
      experiment_code: code,
      outcome: passing ? 'passed' : (d.key === 'rerun' ? 'inconclusive' : 'failed'),
      decision: d.key,
      decision_label: passing ? 'Validated' : d.key === 'rerun' ? 'Rerun Required' : 'Returned To Sandbox',
      validated_at: new Date().toISOString(),
      decided_by: esc(d.decided_by).trim(),
      reviewed_by: esc(d.reviewed_by).trim(),
      reason: esc(d.reason).trim(),
      /* §5.2.5 reviewed_by[] and §7.4 StageTransition */
      reviewed_by_list: [esc(d.decided_by).trim(), esc(d.reviewed_by).trim()],
      peer_review_state: passing ? 'reviewed' : (v.peer_review_state || 'in_review'),
      transition: {
        from: 'sandbox',
        to: passing ? 'validated' : 'sandbox',
        gate: 'G3',
        decided_by: esc(d.decided_by).trim() + ' + ' + esc(d.reviewed_by).trim(),
        reason: esc(d.reason).trim(),
        evidence_refs: [
          v.reproducibility && v.reproducibility.where ? 'location' : null,
          v.reproducibility && v.reproducibility.how ? 'steps' : null
        ].filter(Boolean),
        at: new Date().toISOString()
      }
    };
    /* the gathered evidence travels with the result — §5.2.5 */
    map[code] = Object.assign({}, v, entry);
    writeValidations(map);
    return map[code];
  }

  function reopen(code) {
    var map = readValidations();
    if (map[code]) {
      delete map[code].decision;
      delete map[code].decision_label;
      delete map[code].validated_at;
      delete map[code].transition;
      writeValidations(map);
    }
    return map[code] || null;
  }

  /* §7.5 funnel: how many experiments actually reached validated */
  function validatedCount() {
    var map = readValidations();
    return Object.keys(map).filter(function (k) { return map[k].decision === 'validate'; }).length;
  }

  window.SPARKLAB_GATE3 = {
    LEVELS: LEVELS, OUTCOME: OUTCOME, PEER: PEER, HSE: HSE,
    RECOMMENDATION: RECOMMENDATION, EVIDENCE: EVIDENCE, G3_KEY: G3_KEY,
    isOpsFacing: isOpsFacing, gradeEvidence: gradeEvidence,
    deriveOutcome: deriveOutcome, assess: assess,
    targetsMet: targetsMet, judgeFor: judgeFor, JUDGE_BY_CATEGORY: JUDGE_BY_CATEGORY,
    save: save, forCode: forCode, decide: decide, reopen: reopen,
    readValidations: readValidations, validatedCount: validatedCount
  };
})();
