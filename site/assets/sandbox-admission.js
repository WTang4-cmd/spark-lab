/* ============================================================================
   Spark Lab — Sandbox Admission
   ----------------------------------------------------------------------------
   The stage that begins after Foundry selects "Move to Sandbox".

     Foundry answers: is this idea worth exploring?
     Sandbox answers:  what exactly are we trying to prove?

   Sandbox is a controlled experimentation environment for rapid prototyping,
   field validation and fail-fast testing. It is NOT deployment, NOT funding and
   NOT governance — nothing here approves anything.

   This module owns:
     - the admission record, built from an Innovation Record + the pilot answers
     - the automatic Sandbox Readiness assessment (grades only, no scores)
     - the recommendation logic
     - the Sandbox Admission Pack (the official Sandbox record)

   It reads the Foundry record but never writes to it, and it does not touch
   Gate 1.
   ========================================================================== */
(function () {
  'use strict';

  var LEVELS = { HIGH: 'High', MEDIUM: 'Medium', LOW: 'Low' };

  /* The fixed vocabularies for section 4. Kept here so the UI and the readiness
     logic can never disagree about what a value means. */
  var BUSINESS_SCOPE = [
    { key: 'single-user',     label: 'Single User',     breadth: 0 },
    { key: 'single-team',     label: 'Single Team',     breadth: 1 },
    { key: 'single-location', label: 'Single Location', breadth: 2 },
    { key: 'multi-location',  label: 'Multi Location',  breadth: 3 },
    { key: 'chg-wide',        label: 'CHG Wide',        breadth: 4 }
  ];

  var DURATION = [
    { key: '2-weeks',  label: '2 Weeks',  weeks: 2 },
    { key: '4-weeks',  label: '4 Weeks',  weeks: 4 },
    { key: '8-weeks',  label: '8 Weeks',  weeks: 8 },
    { key: '12-weeks', label: '12 Weeks', weeks: 12 },
    { key: '12-plus',  label: 'Longer Than 12 Weeks', weeks: 16 }
  ];

  /* Section 5 — graded rather than quantified, for the same reason as Gate 1. */
  var RESOURCE_FIELDS = [
    { key: 'people',              label: 'People' },
    { key: 'budget',              label: 'Budget' },
    { key: 'systems_access',      label: 'Systems Access' },
    { key: 'data_availability',   label: 'Data Availability' }
  ];

  var METRIC_LIBRARY = [
    { key: 'hours-saved',      label: 'Hours Saved' },
    { key: 'cycle-time',       label: 'Cycle Time Reduction' },
    { key: 'cost-reduction',   label: 'Cost Reduction' },
    { key: 'user-adoption',    label: 'User Adoption' },
    { key: 'customer-sat',     label: 'Customer Satisfaction' },
    { key: 'automation',       label: 'Automation %' },
    { key: 'custom',           label: 'Custom Metric' }
  ];

  var DIMENSIONS = [
    { key: 'problem_clarity',      label: 'Problem Clarity',       question: 'Is the hypothesis specific and falsifiable?' },
    { key: 'pilot_scope',          label: 'Pilot Scope Definition', question: 'Is the smallest proving experiment defined?' },
    { key: 'metric_quality',       label: 'Metric Quality',        question: 'Is at least one metric measurable?' },
    { key: 'resource_availability', label: 'Resource Availability', question: 'Are people, budget, systems and data in reach?' },
    { key: 'validation_potential', label: 'Validation Potential',  question: 'Can the result actually be observed?' }
  ];

  var RECOMMENDATION = {
    ready:    { key: 'ready',    label: 'Ready For Sandbox' },
    revision: { key: 'revision', label: 'Needs Pilot Revision' },
    foundry:  { key: 'foundry',  label: 'Return To Foundry' }
  };

  function labelOf(list, key) {
    var found = list.filter(function (x) { return x.key === key; })[0];
    return found ? found.label : key;
  }

  /* ------------------------------------------------------------ readiness ---- */

  /* Problem Clarity — is the hypothesis specific and falsifiable? */
  function problemClarity(hypothesis, ideaText) {
    var h = String(hypothesis || '').trim();
    var t = String(ideaText || '').toLowerCase();
    if (h.length < 50) return { level: LEVELS.LOW, note: 'the hypothesis is too short to be testable' };
    var vague = /(unclear|not sure|maybe|perhaps|no idea|generally|somehow|etc\b)/.test(t + ' ' + h.toLowerCase());
    var specific = /(reduce|eliminate|increase|decrease|faster|automat|replace|shorten|improve)/.test(h.toLowerCase());
    /* a falsifiable hypothesis names a direction of change */
    if (specific && !vague) return { level: LEVELS.HIGH, note: 'the hypothesis names a specific change that could be disproved' };
    if (specific || h.length >= 120) return { level: LEVELS.MEDIUM, note: 'the hypothesis is testable but loosely framed' };
    return { level: LEVELS.LOW, note: 'the hypothesis does not state what would change' };
  }

  /* Pilot Scope Definition — is the smallest proving experiment defined, and is
     it actually small? */
  function pilotScope(smallest, scopeKey) {
    var s = String(smallest || '').trim();
    var scope = BUSINESS_SCOPE.filter(function (x) { return x.key === scopeKey; })[0];
    var breadth = scope ? scope.breadth : 0;
    if (!s) return { level: LEVELS.LOW, note: 'the smallest proving experiment has not been stated' };
    var bounded = /(one|single|1)\s+(rig|engineer|team|week|month|report|well|site|shift|process|type)/.test(s.toLowerCase());
    if (breadth >= 4) return { level: LEVELS.LOW, note: 'the business scope is CHG-wide, which is not a bounded pilot' };
    if (breadth === 3 && !bounded) return { level: LEVELS.LOW, note: 'the scope spans multiple locations without a small proving case' };
    if (bounded && s.length >= 15) return { level: LEVELS.HIGH, note: 'a single bounded case is named as the proving experiment' };
    if (s.length >= 15) return { level: LEVELS.MEDIUM, note: 'an experiment is described but not narrowed to a single case' };
    return { level: LEVELS.LOW, note: 'the experiment description is too brief to be bounded' };
  }

  /* Metric Quality — is at least one metric measurable? */
  function metricQuality(metrics) {
    var usable = (metrics || []).filter(function (m) {
      return m && String(m.name || '').trim() && String(m.baseline || '').trim() && String(m.target || '').trim();
    });
    var partial = (metrics || []).filter(function (m) {
      return m && String(m.name || '').trim();
    });
    if (!partial.length) return { level: LEVELS.LOW, note: 'no success metric has been defined' };
    if (!usable.length) return { level: LEVELS.LOW, note: 'a metric is named but its baseline and target are missing, so it cannot be measured' };
    var units = usable.filter(function (m) { return String(m.unit || '').trim(); });
    if (usable.length >= 2 || units.length >= 1) {
      return { level: LEVELS.HIGH, note: usable.length + ' metric' + (usable.length === 1 ? '' : 's') + ' defined with baseline and target' };
    }
    return { level: LEVELS.MEDIUM, note: 'one measurable metric is defined' };
  }

  /* Resource Availability — people, budget, systems and data. Graded Low/Medium/
     High per item; the weakest item decides the dimension. */
  function resourceAvailability(resources) {
    var grades = RESOURCE_FIELDS.map(function (f) {
      var v = (resources || {})[f.key];
      var tier = v === 'High' ? 2 : v === 'Medium' ? 1 : 0;
      return { field: f, value: v || 'Low', tier: tier };
    });
    var weakest = grades.slice().sort(function (a, b) { return a.tier - b.tier; })[0];
    if (weakest.tier === 2) return { level: LEVELS.HIGH, note: 'people, budget, systems and data are all available without escalation' };
    if (weakest.tier === 1) {
      return { level: LEVELS.MEDIUM, note: 'available, with ' + weakest.field.label.toLowerCase() + ' the constraint' };
    }
    return { level: LEVELS.LOW, note: weakest.field.label.toLowerCase() + ' is not yet available, which would block the experiment' };
  }

  /* Validation Potential — can the result actually be observed? */
  function validationPotential(metrics, durationKey, scopeKey) {
    var usable = (metrics || []).filter(function (m) {
      return m && String(m.name || '').trim() && String(m.target || '').trim();
    });
    var duration = DURATION.filter(function (x) { return x.key === durationKey; })[0];
    var scope = BUSINESS_SCOPE.filter(function (x) { return x.key === scopeKey; })[0];
    var tooLong = duration && duration.weeks > 12;
    var tooWide = scope && scope.breadth >= 4;
    if (!usable.length) return { level: LEVELS.LOW, note: 'nothing measurable is in place, so the outcome could not be observed' };
    if (tooLong && tooWide) return { level: LEVELS.LOW, note: 'a CHG-wide, multi-quarter pilot cannot fail fast' };
    if (tooLong || tooWide) return { level: LEVELS.MEDIUM, note: tooLong ? 'the duration is long enough to weaken fail-fast' : 'the scope is wide enough to dilute the signal' };
    return { level: LEVELS.HIGH, note: 'a short, bounded pilot with a defined target can produce a clear result' };
  }

  /* ------------------------------------------------------- recommendation ---- */
  function recommend(g, ctx) {
    var dims = DIMENSIONS.map(function (d) { return g[d.key]; });
    var low = dims.filter(function (x) { return x.level === LEVELS.LOW; }).length;
    var metricCount = (ctx.metrics || []).filter(function (m) {
      return m && String(m.name || '').trim() && String(m.target || '').trim();
    }).length;

    /* Return To Foundry: the problem itself cannot be tested */
    if (g.problem_clarity.level === LEVELS.LOW || g.validation_potential.level === LEVELS.LOW) {
      var why;
      if (g.problem_clarity.level === LEVELS.LOW && g.validation_potential.level === LEVELS.LOW) {
        why = 'the problem is not framed as a testable hypothesis and nothing measurable is in place';
      } else if (g.problem_clarity.level === LEVELS.LOW) {
        why = 'the problem is unclear, so a pilot could not prove or disprove anything';
      } else {
        why = 'the outcome could not be observed, which makes validation impossible';
      }
      return { key: 'foundry', label: RECOMMENDATION.foundry.label, reason: why };
    }
    /* Needs Pilot Revision: one weak spot or a scope that is too broad */
    var scope = BUSINESS_SCOPE.filter(function (x) { return x.key === ctx.business_scope; })[0];
    var tooBroad = scope && scope.breadth >= 4;
    if (tooBroad) {
      return { key: 'revision', label: RECOMMENDATION.revision.label,
        reason: 'the scope is CHG-wide; narrow it to the smallest case that would prove the hypothesis' };
    }
    if (low >= 2) {
      return { key: 'revision', label: RECOMMENDATION.revision.label,
        reason: low + ' of the five readiness dimensions are Low' };
    }
    if (low === 1) {
      var which = DIMENSIONS.filter(function (d) { return g[d.key].level === LEVELS.LOW; })[0];
      return { key: 'revision', label: RECOMMENDATION.revision.label,
        reason: which.label + ' is Low — ' + g[which.key].note };
    }
    if (metricCount === 0) {
      return { key: 'revision', label: RECOMMENDATION.revision.label,
        reason: 'a success metric is still missing' };
    }

    return { key: 'ready', label: RECOMMENDATION.ready.label,
      reason: 'no dimension is Low, the pilot scope is bounded, and ' + metricCount +
        ' measurable success metric' + (metricCount === 1 ? ' is' : 's are') + ' defined' };
  }

  /* ------------------------------------------------------------ admission ---- */
  /* Build the Sandbox Admission record from the Foundry record + pilot answers. */
  function buildAdmission(record, answers) {
    var a = answers || {};
    var metrics = (a.metrics || []).filter(function (m) {
      return m && (String(m.name || '').trim() || String(m.baseline || '').trim() ||
        String(m.target || '').trim() || String(m.unit || '').trim());
    });
    var ctx = {
      hypothesis: a.hypothesis,
      smallest_experiment: a.smallest_experiment,
      metrics: metrics,
      business_scope: a.business_scope,
      duration: a.duration,
      resources: a.resources
    };

    var gate1 = record && record.derived ? record.derived.gate1 : null;
    var g = {
      problem_clarity: problemClarity(a.hypothesis, record && record.source_text),
      pilot_scope: pilotScope(a.smallest_experiment, a.business_scope),
      metric_quality: metricQuality(metrics),
      resource_availability: resourceAvailability(a.resources),
      validation_potential: validationPotential(metrics, a.duration, a.business_scope)
    };
    var recommendation = recommend(g, ctx);

    return {
      kind: 'sandbox-admission',
      code: (record && record.code ? record.code : 'SLB-WC-DRAFT') + '/SBX',
      created_at: new Date().toISOString(),
      stage: 'sandbox',
      /* --- Section 1: carried over from Foundry, read-only ---------------- */
      summary: {
        idea_title: record ? record.title : '',
        business_line: record && record.derived ? record.derived.suggested_business_line : '',
        foundry_recommendation: gate1 ? gate1.readiness.label : '',
        strategic_alignment: record ? record.priority_id : '',
        suggested_stage: record && record.derived ? record.derived.suggested_stage : '',
        owner_status: 'Unassigned — the business line manager names the pilot owner at Gate 2',
        created_date: record && record.stage_entered_at ? record.stage_entered_at : new Date().toISOString(),
        innovation_code: record ? record.code : ''
      },
      /* --- Section 2: pilot definition ------------------------------------ */
      hypothesis: String(a.hypothesis || '').trim(),
      smallest_experiment: String(a.smallest_experiment || '').trim(),
      /* --- Section 3: success metrics ------------------------------------- */
      metrics: metrics.map(function (m) {
        return {
          name: String(m.name || '').trim(),
          baseline: String(m.baseline || '').trim(),
          target: String(m.target || '').trim(),
          unit: String(m.unit || '').trim()
        };
      }),
      /* --- Section 4: pilot scope ----------------------------------------- */
      business_scope: a.business_scope,
      business_scope_label: labelOf(BUSINESS_SCOPE, a.business_scope),
      duration: a.duration,
      duration_label: labelOf(DURATION, a.duration),
      /* --- Section 5: resources ------------------------------------------- */
      resources: RESOURCE_FIELDS.map(function (f) {
        return { key: f.key, label: f.label, level: (a.resources || {})[f.key] || LEVELS.LOW };
      }),
      /* --- Section 6 + 7 -------------------------------------------------- */
      readiness: g,
      recommendation: recommendation
    };
  }

  /* ---------------------------------------------------------------- the pack -- */
  function buildPack(admission) {
    var a = admission;
    var s = a.summary;
    var metrics = a.metrics.length
      ? a.metrics.map(function (m) {
          return m.name + ': baseline ' + (m.baseline || '—') + ' → target ' + (m.target || '—') +
            (m.unit ? ' ' + m.unit : '');
        })
      : ['No measurable success metric was defined.'];

    return {
      kind: 'sandbox-admission-pack',
      code: a.code,
      title: s.idea_title + ' — Sandbox Admission Pack',
      recommendation: a.recommendation,
      sections: [
        {
          key: 'executive_summary', title: 'Executive Summary',
          body: [
            s.idea_title + ' (' + s.innovation_code + ') enters the Sandbox from the ' + s.business_line +
              ' business line, aligned to ' + s.strategic_alignment + '.',
            'Foundry recommendation: ' + s.foundry_recommendation + '. The pilot is scoped to ' +
              a.business_scope_label.toLowerCase() + ' over ' + a.duration_label.toLowerCase() + '.',
            'Sandbox recommendation: ' + a.recommendation.label + ' — ' + a.recommendation.reason + '.'
          ]
        },
        {
          key: 'hypothesis', title: 'What we expect to change',
          body: [a.hypothesis],
          list: ['Smallest experiment that would prove it: ' + a.smallest_experiment]
        },
        {
          key: 'pilot_scope', title: 'Pilot Scope',
          body: ['The pilot runs inside a controlled environment. It is not a deployment and carries no production commitment.'],
          list: [
            'Business scope: ' + a.business_scope_label,
            'Expected duration: ' + a.duration_label,
            'Environment: a bounded, reversible test area — fail fast is the objective'
          ]
        },
        {
          key: 'success_metrics', title: 'Success Metrics',
          body: ['Each metric is captured against the stated baseline so the outcome is observable, not asserted.'],
          list: metrics
        },
        {
          key: 'resources_required', title: 'Resources Required',
          body: ['Graded rather than costed at admission; a Low item blocks the experiment.'],
          list: a.resources.map(function (r) { return r.label + ': ' + r.level; })
        },
        {
          key: 'sandbox_readiness', title: 'Sandbox Readiness',
          body: ['Five dimensions, graded. No score and no percentage is produced.'],
          list: DIMENSIONS.map(function (d) {
            return d.label + ': ' + a.readiness[d.key].level + ' — ' + a.readiness[d.key].note;
          })
        },
        {
          key: 'recommendation', title: 'Recommendation',
          body: [a.recommendation.label + '. ' + a.recommendation.reason + '.'],
          list: [
            'This is a prioritisation recommendation, not an approval, a funding decision or a governance outcome.',
            'Sandbox exists to validate a hypothesis quickly: fail fast, experiment rapidly, validate in the field, and prove the concept is ready to scale.'
          ]
        }
      ]
    };
  }

  window.SPARKLAB_SANDBOX = {
    LEVELS: LEVELS,
    BUSINESS_SCOPE: BUSINESS_SCOPE,
    DURATION: DURATION,
    RESOURCE_FIELDS: RESOURCE_FIELDS,
    METRIC_LIBRARY: METRIC_LIBRARY,
    DIMENSIONS: DIMENSIONS,
    RECOMMENDATION: RECOMMENDATION,
    labelOf: labelOf,
    buildAdmission: buildAdmission,
    buildPack: buildPack,
    /* rule-level helpers, exported so the recommendation logic can be tested directly */
    _problemClarity: problemClarity,
    _pilotScope: pilotScope,
    _metricQuality: metricQuality,
    _resourceAvailability: resourceAvailability,
    _validationPotential: validationPotential,
    _recommend: recommend
  };
})();
