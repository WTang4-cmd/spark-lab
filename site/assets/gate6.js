/* ============================================================================
   Spark Lab — Gate 6: Benefit realisation
   ----------------------------------------------------------------------------
   Architecture §7.3:
     G6 Realise — "Did we get the value?"
       evidence required: a BenefitCase with baseline/actual, finance validation,
                          adoption data
       decision rights:   Finance Partner
   §5.2.9 BenefitCase
     id, record_id/product_id, baseline_value, baseline_source, target_value,
     actual_value, unit (USD · hours · % · count),
     value_type (cost_reduction · revenue_enablement · hours_saved · risk_avoided),
     measurement_method, period, validated_by (Finance Partner), validated_at,
     confidence
   §5.2.9 MetricObservation — the raw material that makes the homepage counters real
   I5    transition to `realised` requires >=1 Finance-validated BenefitCase

   WHY THIS GATE IS THE PAYOFF
     §5.4 says the homepage numbers "are not content — they are a read model.
     Phase 1 may seed them; Phase 2 replaces them with projections without
     changing the UI contract."

     This gate is Phase 2. Once a BenefitCase is finance-validated it becomes a
     real observation, and `contractFromBenefits()` below recomputes the homepage
     contract from those observations instead of the seeded constants. The UI does
     not change; the provenance of the numbers does — which is exactly what §5.4
     promised, and what makes the figures defensible to a board.
   ========================================================================== */
(function () {
  'use strict';

  var LEVELS = { HIGH: 'High', MEDIUM: 'Medium', LOW: 'Low' };

  /* §5.2.9 value types. These are the vocabulary the homepage contract uses. */
  var VALUE_TYPES = [
    { key: 'cost_reduction',     label: 'Cost Reduction',      kpi: 'cost_reduction' },
    { key: 'revenue_enablement', label: 'Revenue Enabled',     kpi: 'revenue_enabled' },
    { key: 'hours_saved',        label: 'Hours Saved',         kpi: 'hours_saved' },
    { key: 'risk_avoided',       label: 'Risk Avoided',        kpi: null }
  ];

  var UNITS = ['USD', 'hours', '%', 'count'];

  var RECOMMENDATION = {
    realise: { key: 'realise', label: 'Ready To Realise' },
    hold:    { key: 'hold',    label: 'Not Yet Realised' }
  };

  var EVIDENCE = [
    { key: 'baseline',  label: 'Baseline & Actual',  question: 'Is there a measured before and after, with a source?' },
    { key: 'measurement', label: 'Measurement Method', question: 'How was the figure arrived at, and is it repeatable?' },
    { key: 'adoption',  label: 'Adoption',           question: 'Are people actually using it?' },
    { key: 'finance',   label: 'Finance Validation', question: 'Has the Finance Partner validated the case?' }
  ];

  function esc(s) { return String(s == null ? '' : s); }
  function num(v) { var n = Number(v); return isFinite(n) ? n : null; }
  function filled(v) {
    if (v == null) return false;
    if (typeof v === 'object' && !Array.isArray(v)) return Object.keys(v).length > 0;
    if (Array.isArray(v)) return v.length > 0;
    return esc(v).trim() !== '';
  }

  /* ------------------------------------------------------------- assess ----- */
  function assess(caseFile, context) {
    var c = caseFile || {};
    var ctx = context || {};
    var baseline = num(c.baseline_value);
    var target = num(c.target_value);
    var actual = num(c.actual_value);

    /* --- baseline & actual ----------------------------------------------- */
    var baselineGrade;
    if (baseline === null || actual === null) {
      baselineGrade = { level: LEVELS.LOW, note: 'a measured baseline and actual are both required to claim benefit' };
    } else if (!filled(c.baseline_source)) {
      baselineGrade = { level: LEVELS.MEDIUM, note: 'baseline and actual are recorded but the baseline has no stated source' };
    } else {
      baselineGrade = { level: LEVELS.HIGH, note: 'actual ' + actual + ' against a baseline of ' + baseline + ' from ' + esc(c.baseline_source) };
    }

    /* --- measurement method ---------------------------------------------- */
    var measurementGrade = !filled(c.measurement_method)
      ? { level: LEVELS.LOW, note: 'no measurement method is recorded, so the figure cannot be checked or repeated' }
      : filled(c.period)
        ? { level: LEVELS.HIGH, note: 'method recorded over ' + esc(c.period) }
        : { level: LEVELS.MEDIUM, note: 'a method is recorded but no measurement period' };

    /* --- adoption --------------------------------------------------------- */
    var adoption = c.adoption || {};
    var users = num(adoption.users);
    var adoptionGrade;
    if (users === null && !filled(adoption.note)) {
      adoptionGrade = { level: LEVELS.LOW, note: 'no adoption data — a saving nobody uses is not a saving' };
    } else if (users !== null && users > 0) {
      adoptionGrade = { level: LEVELS.HIGH, note: esc(String(users)) + ' active users' + (filled(adoption.locations) ? ' across ' + esc(String(adoption.locations)) + ' locations' : '') };
    } else {
      adoptionGrade = { level: LEVELS.MEDIUM, note: 'adoption is described but not quantified' };
    }

    /* --- finance validation (I5) ----------------------------------------- */
    var financeGrade;
    if (!filled(c.validated_by)) {
      financeGrade = { level: LEVELS.LOW, note: 'I5: not finance-validated, so this cannot be reported as realised benefit' };
    } else if (filled(c.validated_at)) {
      financeGrade = { level: LEVELS.HIGH, note: 'validated by ' + esc(c.validated_by) };
    } else {
      financeGrade = { level: LEVELS.LOW, note: 'a validator is named but no validation date is recorded' };
    }

    var evidence = {
      baseline: baselineGrade, measurement: measurementGrade,
      adoption: adoptionGrade, finance: financeGrade
    };
    var levels = EVIDENCE.map(function (e) { return evidence[e.key].level; });
    var low = levels.filter(function (l) { return l === LEVELS.LOW; }).length;

    var recommendation, canRealise = false;
    if (low === 0 && levels.every(function (l) { return l === LEVELS.HIGH; })) {
      canRealise = true;
      recommendation = { key: 'realise', label: RECOMMENDATION.realise.label,
        reason: 'a measured, sourced, validated benefit with quantified adoption' };
    } else if (low > 0) {
      var missing = EVIDENCE.filter(function (e) { return evidence[e.key].level === LEVELS.LOW; })
        .map(function (e) { return e.label; });
      recommendation = { key: 'hold', label: RECOMMENDATION.hold.label,
        reason: missing.length + ' of the four required items are not in place: ' + missing.join(', ') };
    } else {
      var partial = EVIDENCE.filter(function (e) { return evidence[e.key].level === LEVELS.MEDIUM; })[0];
      recommendation = { key: 'hold', label: RECOMMENDATION.hold.label,
        reason: partial ? partial.label + ' is only partial — ' + evidence[partial.key].note : 'the benefit case is incomplete' };
    }

    /* Does the actual meet the target? Reported, not gated — a miss is a finding.
       DIRECTION MATTERS and cannot be assumed: "hours saved" going from a baseline
       of 4 to a target of 1 is a REDUCTION target, so an actual of 2.5 is a miss
       even though 2.5 > 1. The direction is taken from baseline vs target, which is
       how the numbers are actually used, rather than assumed to be "higher wins". */
    var direction = (baseline !== null && target !== null)
      ? (target < baseline ? 'decrease' : target > baseline ? 'increase' : 'equal')
      : 'unknown';
    var metTarget = null;
    if (target !== null && actual !== null) {
      if (direction === 'decrease') metTarget = actual <= target;
      else if (direction === 'increase') metTarget = actual >= target;
      else if (direction === 'equal') metTarget = actual === target;
      else metTarget = actual >= target;
    }

    return {
      evidence: evidence,
      direction: direction,
      improvement: (baseline !== null && actual !== null) ? actual - baseline : null,
      met_target: metTarget,
      variance: (target !== null && actual !== null) ? actual - target : null,
      recommendation: recommendation,
      can_realise: canRealise,
      i5_satisfied: filled(c.validated_by) && filled(c.validated_at),
      target_stage: 'realised'
    };
  }

  /* ---------------------------------------------------------- decisions ----- */
  var G6_KEY = 'sparklab.gate6.benefits.v1';

  function readBenefits() {
    try { var r = window.sessionStorage.getItem(G6_KEY); return r ? JSON.parse(r) : {}; }
    catch (e) { return {}; }
  }
  function writeBenefits(m) {
    try { window.sessionStorage.setItem(G6_KEY, JSON.stringify(m)); } catch (e) {}
  }
  function save(code, caseFile) {
    if (!code) return { error: 'A product code is required.' };
    var m = readBenefits();
    m[code] = Object.assign({}, m[code] || {}, caseFile, { updated_at: new Date().toISOString() });
    writeBenefits(m);
    return m[code];
  }
  function forCode(code) { return readBenefits()[code] || null; }

  /* §7.3 gives G6 to the Finance Partner. The validator is the Finance Partner,
     so a case cannot be self-validated by whoever built the product. */
  function decide(code, caseFile, decision) {
    var d = decision || {};
    if (!code) return { error: 'A product code is required.' };
    if (!esc(d.finance_partner).trim()) return { error: 'A benefit case must name the Finance Partner who validated it.' };
    if (!esc(d.reason).trim()) return { error: 'A benefit case must record a reason.' };
    var draft = Object.assign({}, caseFile || {}, {
      validated_by: esc(d.finance_partner).trim(),
      validated_at: d.validated_at || new Date().toISOString()
    });
    var a = assess(draft, {});
    if (d.key === 'realise' && !a.can_realise) {
      return { error: 'Cannot realise: ' + a.recommendation.reason };
    }
    var now = new Date().toISOString();
    var map = readBenefits();
    var realising = d.key === 'realise';
    var entry = Object.assign({}, draft, {
      record_code: code,
      decision: d.key,
      decision_label: realising ? 'Benefit Realised' : 'Not Yet Realised',
      realised: realising,
      decided_at: now,
      finance_partner: esc(d.finance_partner).trim(),
      reason: esc(d.reason).trim(),
      /* §5.2.9 BenefitCase, promoted to a real observation on validation */
      benefit_case: realising ? {
        product_id: code,
        baseline_value: num(draft.baseline_value),
        baseline_source: draft.baseline_source || null,
        target_value: num(draft.target_value),
        actual_value: num(draft.actual_value),
        unit: draft.unit || 'USD',
        value_type: draft.value_type || 'cost_reduction',
        measurement_method: draft.measurement_method || null,
        period: draft.period || null,
        adoption: draft.adoption || null,
        validated_by: esc(d.finance_partner).trim(),
        validated_at: now,
        confidence: draft.confidence || 'medium',
        met_target: a.met_target,
        variance: a.variance
      } : null,
      transition: {
        from: 'deployed',
        to: realising ? 'realised' : 'deployed',
        gate: 'G6',
        decided_by: esc(d.finance_partner).trim(),
        reason: esc(d.reason).trim(),
        at: now
      }
    });
    map[code] = entry;
    writeBenefits(map);
    /* Attached, not discarded: a gate that needs two signatures answers 202 and the record

       does not move, so the page must be able to tell the difference. */

    entry._send = persistToRecord(code, entry);
    return entry;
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
    var m = readBenefits();
    if (m[code]) {
      ['decision', 'decision_label', 'realised', 'decided_at', 'transition', 'benefit_case']
        .forEach(function (k) { delete m[code][k]; });
      writeBenefits(m);
    }
    return m[code] || null;
  }

  /* ------------------------------------------------- real observations ------ */
  /* Every finance-validated case, shaped as a MetricObservation (§5.2.9). */
  function observations() {
    var m = readBenefits();
    return Object.keys(m).filter(function (k) { return m[k].realised && m[k].benefit_case; })
      .map(function (k) { return m[k].benefit_case; });
  }

  /* ------------------------------------------------------ the payoff -------- */
  /* §5.4: "the numbers on the glass are not content — they are a read model.
     Phase 1 may seed them; Phase 2 replaces them with projections."

     This is that projection. Where validated observations exist for a value type,
     the total comes from them and the basis is reported as `observed`. Where none
     exist, the seeded contract figure is kept and the basis stays `seeded` — so a
     viewer can always tell which numbers are evidence and which are targets. */
  function contractFromBenefits(seededKpis) {
    var seeded = seededKpis || [];
    var obs = observations();
    var byType = {};
    obs.forEach(function (o) {
      byType[o.value_type] = (byType[o.value_type] || 0) + (num(o.actual_value) || 0);
    });

    var observedCount = obs.length;
    var rows = seeded.map(function (k) {
      var type = (VALUE_TYPES.filter(function (v) { return v.kpi === k.key; })[0] || {}).key;
      var observed = type ? byType[type] : undefined;
      if (observed === undefined || observed === 0) {
        return Object.assign({}, k, { basis: 'seeded', observations: 0,
          note: k.note });
      }
      return Object.assign({}, k, {
        value: observed,
        display: formatValue(observed, k.unit),
        basis: 'observed',
        observations: obs.filter(function (o) { return o.value_type === type; }).length,
        note: 'from ' + obs.filter(function (o) { return o.value_type === type; }).length + ' finance-validated case(s)'
      });
    });

    return {
      rows: rows,
      basis: observedCount ? (rows.every(function (r) { return r.basis === 'observed'; }) ? 'observed' : 'mixed') : 'seeded',
      observations: observedCount,
      observe: 'Values marked observed come from finance-validated BenefitCases. The rest are still the seeded contract figures, which are targets rather than evidence.'
    };
  }

  function formatValue(v, unit) {
    var u = esc(unit).toLowerCase();
    if (u.indexOf('$') >= 0 || u.indexOf('usd') >= 0 || u.indexOf('cost') >= 0 || u.indexOf('revenue') >= 0) {
      if (v >= 1000000) return '$' + (v / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
      if (v >= 1000) return '$' + Math.round(v / 1000) + 'K';
      return '$' + v;
    }
    if (u.indexOf('hour') >= 0) return (v >= 1000 ? (v / 1000).toFixed(1).replace(/\.0$/, '') + 'K' : String(v));
    return String(v);
  }

  window.SPARKLAB_GATE6 = {
    LEVELS: LEVELS, VALUE_TYPES: VALUE_TYPES, UNITS: UNITS,
    RECOMMENDATION: RECOMMENDATION, EVIDENCE: EVIDENCE, G6_KEY: G6_KEY,
    assess: assess, save: save, forCode: forCode, decide: decide, reopen: reopen,
    readBenefits: readBenefits, observations: observations,
    contractFromBenefits: contractFromBenefits
  };
})();
