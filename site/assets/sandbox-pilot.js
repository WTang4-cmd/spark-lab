/* ============================================================================
   Spark Lab — Sandbox Experiment Workbench
   ----------------------------------------------------------------------------
   Sandbox admission defines what we will try to prove. This module is what
   happens next: running the experiment, reading the metrics against baseline and
   target, recording observations and blockers, and reaching a validation
   conclusion.

   Sandbox owns VALIDATION (Foundry owns prioritisation). Nothing here approves,
   funds or deploys anything — the outcome is a recommendation of what to do with
   the experiment: continue, iterate, or stop.

   Two sources of experiments:
     1. A pilot actually admitted in this session (carried from the admission
        workflow), stored in sessionStorage so the workbench survives refresh.
     2. Seed experiments derived from the real Sandbox-stage products in
        window.SPARKLAB_CATALOG, clearly flagged as EXAMPLE data.
   ========================================================================== */
(function () {
  'use strict';

  var LEVELS = { HIGH: 'High', MEDIUM: 'Medium', LOW: 'Low' };

  var STORE_KEY = 'sparklab.sandbox.experiments.v1';
  /* Edits to a seeded (example) experiment are kept as overrides, so the seed
     literal stays immutable and a demo edit survives a refresh. */
  var OVERRIDE_KEY = 'sparklab.sandbox.overrides.v1';

  var OUTCOME = {
    validated:  { key: 'validated',  label: 'Validated' },
    partial:    { key: 'partial',    label: 'Partially Validated' },
    failed:     { key: 'failed',     label: 'Not Validated' },
    running:    { key: 'running',    label: 'In Progress' }
  };

  var RECOMMENDATION = {
    continue_: { key: 'continue', label: 'Continue To Deployment Review' },
    iterate:   { key: 'iterate',  label: 'Iterate The Experiment' },
    stop:      { key: 'stop',     label: 'Stop And Record The Learning' }
  };

  var STATUS = {
    running:   'Running',
    analysing: 'Analysing',
    closed:    'Closed'
  };

  /* ------------------------------------------------------------- parsing ----- */

  /* Metrics arrive as free text from the admission form ("2 h/day", "0.3 h/day",
     "100 %"). Parse a leading number and treat a "/unit" suffix as a rate so two
     readings are compared on the same basis. */
  function parseMetric(text) {
    var s = String(text || '').trim();
    var m = s.match(/(-?\d+(?:\.\d+)?)/);
    if (!m) return { value: null, per: null, raw: s };
    var per = s.match(/\/\s*([a-zA-Z]+)/);
    return {
      value: parseFloat(m[1]),
      per: per ? per[1].toLowerCase() : null,
      raw: s
    };
  }

  /* Direction: for a reduction metric the target is below the baseline. */
  function directionOf(baseline, target) {
    if (baseline.value === null || target.value === null) return 'unknown';
    if (target.value < baseline.value) return 'decrease';
    if (target.value > baseline.value) return 'increase';
    return 'equal';
  }

  /* --------------------------------------------------------- progress -------- */

  /* How far a reading has travelled from baseline toward target, 0..1.
     Returns null when the numbers cannot be compared. */
  function progressOf(metric, reading) {
    var base = parseMetric(metric.baseline);
    var targ = parseMetric(metric.target);
    var now = parseMetric(reading);
    if (base.value === null || targ.value === null || now.value === null) return null;
    /* compare only readings on the same basis (both rates or both totals) */
    if ((base.per || null) !== (targ.per || null)) return null;
    if ((base.per || null) !== (now.per || null)) return null;
    var span = targ.value - base.value;
    if (span === 0) return now.value === targ.value ? 1 : 0;
    var done = (now.value - base.value) / span;
    return Math.max(0, Math.min(1, done));
  }

  /* Did this reading reach the target? Allow a small tolerance for rounding in
     the readings a person types in. */
  function reachedTarget(metric, reading) {
    var targ = parseMetric(metric.target);
    var now = parseMetric(reading);
    if (targ.value === null || now.value === null) return false;
    if ((targ.per || null) !== (now.per || null)) return false;
    var p = progressOf(metric, reading);
    return p !== null && p >= 0.98;
  }

  /* Per-metric verdict, used by the workbench and the conclusion. */
  function metricVerdict(metric, reading) {
    var p = progressOf(metric, reading);
    /* A metric whose numbers cannot be compared (missing reading, or a unit
       mismatch) is NOT a failed metric — it is simply unmeasurable so far. */
    var comparable = p !== null;
    var hit = comparable && reachedTarget(metric, reading);
    var base = parseMetric(metric.baseline);
    var now = parseMetric(reading);
    var moved = (base.value !== null && now.value !== null) ? now.value !== base.value : null;
    return {
      name: metric.name,
      baseline: metric.baseline,
      target: metric.target,
      unit: metric.unit || '',
      reading: reading || '',
      progress: p,
      reached: hit,
      comparable: comparable,
      moved: moved,
      direction: directionOf(base, parseMetric(metric.target)),
      measurable: p !== null
    };
  }

  /* ------------------------------------------------------- conclusion -------- */

  /* The validation outcome for an experiment, from its readings and blockers.
     Grades only — no score, no percentage of "success". */
  function validate(experiment) {
    var metrics = (experiment.metrics || []);
    var readings = experiment.readings || {};
    var verdicts = metrics.map(function (m) {
      return metricVerdict(m, readings[m.name]);
    });
    var measurable = verdicts.filter(function (v) { return v.measurable; });
    var hit = measurable.filter(function (v) { return v.reached; });
    var progressed = measurable.filter(function (v) { return v.progress > 0 && !v.reached; });
    var blockers = (experiment.blockers || []).filter(function (b) { return String(b || '').trim(); });
    var hasReadings = measurable.length > 0;

    var dims = {
      hypothesis_answered: { level: LEVELS.LOW, note: 'no reading has been recorded yet' },
      metric_outcome: { level: LEVELS.LOW, note: 'no measurable metric has a reading' },
      evidence_strength: { level: LEVELS.LOW, note: 'nothing has been observed yet' },
      operational_fit: { level: LEVELS.LOW, note: 'the experiment has not produced a result' }
    };

    var outcome, reason;

    if (!hasReadings) {
      return {
        outcome: OUTCOME.running, recommendation: {
          key: 'iterate', label: RECOMMENDATION.iterate.label,
          reason: 'the experiment is still running — no reading has been recorded against a metric yet'
        },
        dimensions: dims, verdicts: verdicts, complete: false, blockers: blockers.length
      };
    }

    var allHit = hit.length === measurable.length;
    var anyHit = hit.length > 0;
    var anyProgress = measurable.some(function (v) { return v.progress > 0; });

    if (allHit && !blockers.length) {
      outcome = OUTCOME.validated;
      reason = measurable.length + ' of ' + measurable.length +
        ' measurable metrics reached target, with no blockers recorded';
    } else if (anyHit || progressed.length) {
      outcome = OUTCOME.partial;
      reason = hit.length + ' of ' + measurable.length + ' metrics reached target' +
        (blockers.length ? ', and ' + blockers.length + ' blocker' + (blockers.length === 1 ? ' is' : 's are') + ' recorded' : '');
    } else {
      outcome = OUTCOME.failed;
      reason = anyProgress
        ? 'readings moved in the right direction but none reached target'
        : 'no metric moved toward its target';
    }

    /* Five dimensions of the validation itself. */
    dims.hypothesis_answered = allHit
      ? { level: LEVELS.HIGH, note: 'the hypothesis was answered directly by the metrics' }
      : anyHit
        ? { level: LEVELS.MEDIUM, note: 'the hypothesis was partly answered' }
        : { level: LEVELS.LOW, note: 'the hypothesis was not confirmed by any metric' };

    dims.metric_outcome = allHit
      ? { level: LEVELS.HIGH, note: 'every measurable metric reached its target' }
      : (anyHit || progressed.length)
        ? { level: LEVELS.MEDIUM, note: hit.length + ' of ' + measurable.length +
            ' metrics reached target, and ' + progressed.length + ' moved part of the way' }
        : { level: LEVELS.LOW, note: 'no metric moved toward its target' };

    dims.evidence_strength = measurable.length >= 2 && allHit
      ? { level: LEVELS.HIGH, note: 'multiple independent metrics agree' }
      : (anyHit || progressed.length)
        ? { level: LEVELS.MEDIUM, note: progressed.length
            ? 'the readings show movement, but not yet enough to confirm the hypothesis'
            : 'a single line of measurement supports the result' }
        : { level: LEVELS.LOW, note: 'the evidence does not support the claim' };

    dims.operational_fit = blockers.length
      ? { level: LEVELS.LOW, note: blockers.length + ' blocker' + (blockers.length === 1 ? '' : 's') + ' recorded during the experiment' }
      : allHit
        ? { level: LEVELS.HIGH, note: 'the experiment ran to completion without blockers' }
        : { level: LEVELS.MEDIUM, note: 'the experiment ran without blockers but the target was not met' };

    /* A partially-met metric is progress, so the hypothesis is partly answered
       rather than unanswered — but never HIGH without reaching target. */
    if (!allHit && progressed.length) {
      dims.hypothesis_answered = { level: LEVELS.MEDIUM,
        note: 'the hypothesis is partly supported — the metric moved toward target without reaching it' };
    }

    /* Recommendation: continue / iterate / stop. Stop is reserved for a
       negative result or a blocker — never for a governance decision. */
    var recommendation;
    if (outcome === OUTCOME.validated) {
      recommendation = {
        key: 'continue', label: RECOMMENDATION.continue_.label,
        reason: 'the hypothesis is supported — take it to the deployment readiness review'
      };
    } else if (outcome === OUTCOME.failed && blockers.length) {
      recommendation = {
        key: 'stop', label: RECOMMENDATION.stop.label,
        reason: 'the hypothesis was not supported and a blocker prevents a clean retest — record the learning and stop'
      };
    } else if (outcome === OUTCOME.failed) {
      recommendation = {
        key: 'stop', label: RECOMMENDATION.stop.label,
        reason: 'the hypothesis was not supported by any metric — fail fast and record the learning'
      };
    } else {
      recommendation = {
        key: 'iterate', label: RECOMMENDATION.iterate.label,
        reason: blockers.length
          ? 'partial result with blockers — resolve them and rerun the narrowest test'
          : 'partial result — narrow the experiment further and rerun'
      };
    }

    return {
      outcome: outcome, recommendation: recommendation, dimensions: dims,
      verdicts: verdicts, complete: true, blockers: blockers.length
    };
  }

  /* --------------------------------------------------------- experiments ----- */

  var SEEDS = [
    {
      slug: 'failure-report-generator', name: 'Failure Report Generator',
      hypothesis: 'Can we cut root-cause report writing from four hours to under one hour by drafting it from sensor and maintenance evidence?',
      smallest_experiment: 'One rig, one reliability engineer, six weeks, one failure category.',
      metrics: [
        { name: 'Hours Saved', baseline: '4 h/report', target: '1 h/report', unit: 'hours' },
        { name: 'Cycle Time Reduction', baseline: '3 days', target: '1 day', unit: 'days' }
      ],
      readings: { 'Hours Saved': '1 h/report', 'Cycle Time Reduction': '1 day' },
      observations: 'Draft quality was usable after the first week. Engineers edited rather than rewrote.',
      duration_label: '4 Weeks', business_scope_label: 'Single Team', data_access: 'High',
      blockers: []
    },
    {
      slug: 'well-integrity-sentinel', name: 'Well Integrity Sentinel',
      hypothesis: 'Can continuous barrier monitoring surface developing integrity issues earlier than the sampling review?',
      smallest_experiment: 'One asset, two wells, four weeks, one barrier type.',
      metrics: [
        { name: 'Cycle Time Reduction', baseline: '14 days', target: '3 days', unit: 'days' }
      ],
      readings: { 'Cycle Time Reduction': '9 days' },
      observations: 'Detection was earlier than the review cycle, but the alert threshold produced false positives.',
      duration_label: '6 Weeks', business_scope_label: 'Single Location', data_access: 'Low',
      blockers: ['Historian feed for the second well was not available during the pilot window']
    },
    {
      slug: 'rig-move-optimizer', name: 'Rig Move Optimizer',
      hypothesis: 'Can we cut rig move planning effort by replacing the planner spreadsheet?',
      smallest_experiment: 'One rig, one planner, one move.',
      metrics: [
        { name: 'Hours Saved', baseline: '16 h/move', target: '4 h/move', unit: 'hours' }
      ],
      readings: { 'Hours Saved': '17 h/move' },
      observations: 'The permit change mid-move invalidated the plan, and the tooling did not re-plan fast enough to help.',
      duration_label: '8 Weeks', business_scope_label: 'Single Location', data_access: 'Low',
      blockers: ['Permit dependency is not modelled by the current tooling']
    },
    {
      slug: 'remote-nuclear-calibration', name: 'Remote Semi-Automatic Nuclear Calibration',
      hypothesis: 'Can remote semi-automatic calibration reduce radiation exposure and calibration time on ADN4/6/8?',
      smallest_experiment: 'One calibration bay, one tool, one calibration cycle.',
      metrics: [
        { name: 'Cost Reduction', baseline: '9.5 h/calibration', target: '6 h/calibration', unit: 'hours' },
        { name: 'Hours Saved', baseline: '0 h/year', target: '469.5 h/year', unit: 'hours' },
        { name: 'Automation %', baseline: '0 %', target: '80 %', unit: 'percent' }
      ],
      readings: {},
      observations: 'Not yet run — this experiment is queued.',
      duration_label: '8 Weeks', business_scope_label: 'Single Location', data_access: 'Low',
      blockers: []
    }
  ];

  /* Pull the real product metadata so experiments stay consistent with the
     catalog instead of inventing sponsors or business lines. */
  function productFor(slug) {
    var C = window.SPARKLAB_CATALOG;
    if (!C || !C.pipelineItems) return null;
    return C.pipelineItems().filter(function (p) { return p.slug === slug; })[0] || null;
  }

  function seedExperiments() {
    return SEEDS.map(function (seed) {
      var product = productFor(seed.slug);
      var exp = {
        code: 'SBX-' + seed.slug.toUpperCase().replace(/[^A-Z0-9]+/g, '-').slice(0, 18),
        slug: seed.slug,
        name: seed.name,
        source: 'example',
        isExample: true,
        stage: 'sandbox',
        status: 'running',
        admitted_at: null,
        duration_label: seed.duration_label || '6 Weeks',
        business_scope_label: seed.business_scope_label || 'Single Location',
        data_access: seed.data_access || 'Medium',
        business_line: product && product.businessLines ? product.businessLines[0] : null,
        alignment: product ? product.alignment : null,
        sponsors: product ? product.sponsors : null,
        hypothesis: seed.hypothesis,
        smallest_experiment: seed.smallest_experiment,
        metrics: seed.metrics,
        readings: seed.readings,
        observations: seed.observations,
        blockers: seed.blockers
      };
      return exp;
    });
  }

  /* ------------------------------------------------------------- storage ----- */

  function readStore() {
    try {
      var raw = window.sessionStorage.getItem(STORE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function writeStore(list) {
    try { window.sessionStorage.setItem(STORE_KEY, JSON.stringify(list)); } catch (e) {}
  }
  function readOverrides() {
    try {
      var raw = window.sessionStorage.getItem(OVERRIDE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  }
  function writeOverrides(map) {
    try { window.sessionStorage.setItem(OVERRIDE_KEY, JSON.stringify(map)); } catch (e) {}
  }

  /* Record an admitted pilot so the workbench can work on it. Called by the
     admission workflow when a pack is submitted. */
  function admit(admission) {
    if (!admission || !admission.code) return null;
    var list = readStore() || [];
    var already = list.filter(function (e) { return e.code === admission.code; })[0];
    if (already) return already;

    var exp = {
      code: admission.code,
      slug: null,
      name: admission.summary.idea_title,
      source: 'session',
      isExample: false,
      stage: 'sandbox',
      status: 'running',
      admitted_at: admission.created_at,
      duration_label: admission.duration_label,
      business_scope_label: admission.business_scope_label,
      business_line: admission.summary.business_line,
      alignment: admission.summary.strategic_alignment,
      sponsors: null,
      hypothesis: admission.hypothesis,
      smallest_experiment: admission.smallest_experiment,
      metrics: admission.metrics,
      readings: {},
      observations: '',
      blockers: []
    };
    list.push(exp);
    writeStore(list);
    return exp;
  }

  /* Persist edits. Session-admitted experiments are patched in place; seeded
     experiments are patched in an override map, so both cases survive. */
  function update(code, patch) {
    var list = readStore() || [];
    var found = null;
    list = list.map(function (e) {
      if (e.code !== code) return e;
      found = Object.assign({}, e, patch);
      return found;
    });
    if (found) {
      writeStore(list);
      return found;
    }
    var overrides = readOverrides();
    overrides[code] = Object.assign({}, overrides[code] || {}, patch);
    writeOverrides(overrides);
    return bySlugOrCode(code);
  }

  /* Every experiment: the session ones first, then the examples. */
  function experiments() {
    var overrides = readOverrides();
    var apply = function (e) {
      return overrides[e.code] ? Object.assign({}, e, overrides[e.code]) : e;
    };
    var session = (readStore() || []).filter(function (e) { return e.source === 'session'; }).map(apply);
    return session.concat(seedExperiments().map(apply));
  }

  function bySlugOrCode(id) {
    return experiments().filter(function (e) { return e.code === id || e.slug === id; })[0] || null;
  }

  /* Summary for the workbench list. */
  function summarise(exp) {
    var v = validate(exp);
    return {
      code: exp.code, name: exp.name, isExample: exp.isExample,
      status: exp.status, source: exp.source,
      business_line: exp.business_line, alignment: exp.alignment,
      scope: exp.business_scope_label, duration: exp.duration_label,
      metric_count: (exp.metrics || []).length,
      outcome: v.outcome, recommendation: v.recommendation,
      verdicts: v.verdicts, dimensions: v.dimensions, blockers: v.blockers
    };
  }

  function all() { return experiments().map(summarise); }

  function stats() {
    var list = all();
    var running = list.filter(function (e) { return e.outcome.key === 'running'; }).length;
    var validated = list.filter(function (e) { return e.outcome.key === 'validated'; }).length;
    var partial = list.filter(function (e) { return e.outcome.key === 'partial'; }).length;
    var failed = list.filter(function (e) { return e.outcome.key === 'failed'; }).length;
    return {
      total: list.length, running: running,
      validated: validated, partial: partial, failed: failed,
      examples: list.filter(function (e) { return e.isExample; }).length
    };
  }

  window.SPARKLAB_SANDBOX_PILOT = {
    LEVELS: LEVELS, OUTCOME: OUTCOME, RECOMMENDATION: RECOMMENDATION, STATUS: STATUS,
    STORE_KEY: STORE_KEY, OVERRIDE_KEY: OVERRIDE_KEY,
    parseMetric: parseMetric, progressOf: progressOf, reachedTarget: reachedTarget,
    metricVerdict: metricVerdict, validate: validate,
    admit: admit, update: update, experiments: experiments, bySlugOrCode: bySlugOrCode,
    summarise: summarise, all: all, stats: stats,
    seedExperiments: seedExperiments
  };
})();
