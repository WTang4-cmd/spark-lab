/* ============================================================================
   Spark Lab — Gate 1 review (Foundry inbox)
   ----------------------------------------------------------------------------
   Architecture §5.2.3 Prioritisation:
     value (1–5), feasibility (1–5), effort (S/M/L/XL), risk (1–5),
     confidence (1–5), weighted_total (weights from Priority config),
     scored_by[], decision (advance · park · reject), decision_reason, decided_at

   §7.3  G1 Prioritise — "Is this worth scarce capacity?"
         decision rights: DGM + panel
   §3.3  Accountable: DGM (= DGM in CHG Well Construction)
         Responsible: scorer panel — TDM, BLM, HRM
   §7.2  `prioritised` — "Scored by >=3 (incl. 1 SME), decision = advance"
         target 10 days
   I2    transition to `prioritised` requires >=3 scores AND a recorded decision
   I9    the decision may be overridden by the DGM in either direction,
         but an override must NOT remove or alter the recorded scores — it
         overrides the verdict, not the evidence

   WHY THE SCORES ARE KEPT EVEN WHEN OVERRIDDEN
     §7.5 measures "kill discipline: % parked/rejected and the reasons". If an
     override rewrote the scores, that measurement would silently become wrong and
     the panel's judgement would vanish from the record. The scores are evidence;
     the decision is a judgement on that evidence. They are stored separately and
     displayed separately.
   ========================================================================== */
(function () {
  'use strict';

  /* The five scored dimensions, with the weights they carry (§5.2.3 says the
     weights come from configuration, so they are read from the admin config). */
  /* Each scale carries the five levels written out, because "Value 4" means nothing to
     somebody scoring for the first time and means something different to each of the five
     seats. The text is what the question mark beside each label shows.

     Risk runs the other way: 5 is low risk. Every other scale rewards a high number, so the
     label says so rather than relying on the reader to remember. */
  var DIMENSIONS = [
    { key: 'value', label: 'Value', kind: 'scale', min: 1, max: 5,
      ask: 'What the change is worth if it works.',
      levels: [
        [5, 'Worth changing how we work for'],
        [4, 'Clearly worth doing'],
        [3, 'Useful, but not urgent'],
        [2, 'Of little use'],
        [1, 'Hard to say what it is for']
      ] },
    { key: 'feasibility', label: 'Feasibility', kind: 'scale', min: 1, max: 5,
      ask: 'Whether we can build it with what we have.',
      levels: [
        [5, 'The tools and people we have can do it'],
        [4, 'Needs something small and new'],
        [3, 'Needs a project'],
        [2, 'Needs a capability we do not have'],
        [1, 'Cannot be built yet']
      ] },
    { key: 'effort', label: 'Effort', kind: 'scale', min: 1, max: 5,
      ask: 'How small the work is: 5 is days for one person, 1 is beyond two months.',
      levels: [
        [5, 'Days, one person'],
        [4, 'Under two weeks, one or two people'],
        [3, 'Two to four weeks, a small team'],
        [2, 'Four to eight weeks, a team'],
        [1, 'Beyond two months — not something this table funds']
      ] },
    { key: 'risk', label: 'Risk', kind: 'scale', min: 1, max: 5, inverted: true,
      ask: '5 is low risk, 1 is severe. Higher is always better on every scale here.',
      levels: [
        [5, 'A failure stays in this one place'],
        [4, 'Limited impact, and reversible'],
        [3, 'Would affect the adjacent process'],
        [2, 'Could affect delivery or compliance'],
        [1, 'Would touch safety, compliance, or a customer']
      ] },
    { key: 'confidence', label: 'Confidence', kind: 'scale', min: 1, max: 5,
      ask: 'How much of this is evidence rather than assertion.',
      levels: [
        [5, 'There is data, and a precedent'],
        [4, 'Somebody has done it before'],
        [3, 'There is a reason, but no evidence'],
        [2, 'Mostly judgement'],
        [1, 'Mostly a guess']
      ] }
  ];

  /* The standing panel. TDM and BLM are the commercial seats, SME is the domain
     expert that §7.2 requires, and the Finance Controller joins only where money
     is being committed.

     HRM is deliberately not a standing seat: an HR Manager comes in for a
     specific project through Other, when a project actually needs one. That was
     a decision, not an omission.

     A scorer may carry more than one. */
  var ROLES = [
    { key: 'TDM', label: 'TDM' },
    { key: 'BLM', label: 'BLM' },
    { key: 'DA', label: 'D&A Lead' },
    { key: 'TLM', label: 'TLM' },
    /* Finance is not an assessing seat: it verifies a number at Gate 6, which is a decision about
       a result rather than a judgement about an idea. */
    { key: 'FC', label: 'Finance Controller', retired: true },
    /* The sponsor is a panel role because Gate 2 is a decision: the business owner
       backs the idea and signs for the experiment. Binding them to a decision rather
       than to a consultation is the point - a sponsor who is only informed does not
       participate in the platform's operation. */
    { key: 'OUPSD', label: 'OUPSD (Sponsor)' },
    { key: 'other', label: 'Other' }
  ];

  /* HRM was a standing seat before that decision, and one score was recorded
     under it. It is no longer offered, but the key stays readable so the record
     still shows a person with a title rather than the string "HRM". Existing
     scores are never rewritten to fit a new role list - the history is what it
     was. */
  var RETIRED_ROLES = { HRM: 'HRM (retired seat)' };

  function roleLabel(key) {
    var live = ROLES.filter(function (r) { return r.key === key; })[0];
    if (live) return live.label;
    return RETIRED_ROLES[key] || key;
  }

  function isKnownRole(key) {
    if (ROLES.some(function (r) { return r.key === key; })) return true;
    return Object.prototype.hasOwnProperty.call(RETIRED_ROLES, key);
  }

  /* Effort is a size, not a score: smaller is better. Normalised onto 1–5 so it
     can take part in a weighted total without inverting the others. */
  /* Five sizes for five points. The earlier table went S, M, L, XL to 5, 4, 2, 1 - it
     skipped 3, so a large piece of work scored the same as an extra large one and the
     scale the form offers (5,4,3,2,1) did not match the table behind it. */
  var EFFORT_POINTS = { S: 5, M: 4, L: 3, XL: 2, XXL: 1 };

  var DECISION = {
    /* Three outcomes, and the two that stop a record are not the same thing. Park means "not
       yet, bring evidence"; reject means "not this". The model has had both stages from the
       start; the interface only offered two buttons, so reject was unreachable. */
    advance: { key: 'advance', label: 'Approve', target: 'prioritised' },
    park:    { key: 'park',    label: 'Park',    target: 'parked' },
    reject:  { key: 'reject',  label: 'Reject',  target: 'rejected' }
  };

  /* `require_sme` is off. Who scores is decided by the assignment matrix, not by a fixed role,
   and the old flag asked for a seat half the panel does not hold - which is why approvals were
   blocked with a message naming a seat nobody had. */
  var DEFAULTS = { required_scores: 3, require_sme: false };

  function esc(s) { return String(s == null ? '' : s); }
  function num(v) { var n = Number(v); return isFinite(n) ? n : null; }

  /* Config from /app/admin/gates, so the panel size is not hardcoded. */
  function config() {
    var A = window.SPARKLAB_ADMIN;
    var cfg = (A && A.readConfig) ? A.readConfig() : {};
    var g1 = cfg.gate1_review || {};
    return {
      required_scores: num(g1.required_scores) || DEFAULTS.required_scores,
      require_sme: g1.require_sme !== undefined ? !!g1.require_sme : DEFAULTS.require_sme,
      weights: (cfg.gate1_weights || []).reduce(function (acc, d) {
        acc[d.key] = d.weight; return acc;
      }, {})
    };
  }

  /* --------------------------------------------------------------- scoring -- */
  function validateScore(score) {
    var problems = [];
    if (!score) return { ok: false, problems: ['a score is required'] };
    /* The scorer and the seat are not validated here: both come from the session and the
       assignment matrix now, and asking the form to certify them was asking the person to
       vouch for themselves. The server refuses a score with no identity, which is the real
       control; this is only the shape of the numbers. */

    DIMENSIONS.forEach(function (d) {
      var v = score[d.key];
      if (d.kind === 'size') {
        if (v && d.options.indexOf(v) < 0) problems.push('effort must be one of ' + d.options.join('/'));
      } else {
        var n = num(v);
        if (n === null) problems.push(d.label + ' is required');
        else if (n < d.min || n > d.max) problems.push(d.label + ' must be between ' + d.min + ' and ' + d.max);
      }
    });
    if (!esc(score.note).trim()) problems.push('a short justification is required');
    return { ok: problems.length === 0, problems: problems };
  }

  /* Weighted total over the scored dimensions, using the configured weights.
     Effort is normalised first. Risk is inverted, because a high risk score is
     bad while a high value score is good. */
  function weightedTotal(score, weights) {
    var w = weights || {};
    var row = score || {};
    var pairs = [
      { key: 'value', v: num(row.value), invert: false },
      { key: 'feasibility', v: num(row.feasibility), invert: false },
      { key: 'risk', v: num(row.risk), invert: false },
      { key: 'confidence', v: num(row.confidence), invert: false },
      { key: 'effort', v: effortPoints(row.effort), invert: false }
    ];
    var sum = 0, weightSum = 0;
    pairs.forEach(function (p) {
      if (p.v === null) return;
      var share = typeof w[p.key] === 'number' ? w[p.key] : 0.2;
      var value = p.invert ? (6 - p.v) : p.v;
      sum += value * share;
      weightSum += share;
    });
    return weightSum ? sum / weightSum : null;
  }

  /* A dimension is one of five. Effort is stored either as a size (S/M/L/XL, the earlier form)
     or as a number, and the size table already existed - it just was not used here, so every
     record scored in the old form silently averaged four dimensions instead of five. */
  function effortPoints(v) {
    if (typeof v === 'string') {
      var key = v.trim().toUpperCase();
      if (EFFORT_POINTS[key] != null) return EFFORT_POINTS[key];
    }
    return num(v);
  }

  function dimensionValues(score) {
    var s = score || {};
    return [num(s.value), num(s.feasibility), effortPoints(s.effort),
      num(s.risk), num(s.confidence)].filter(function (v) { return v !== null; });
  }

  function average(score) {
    var vals = dimensionValues(score);
    if (!vals.length) return null;
    return vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
  }

  /* ------------------------------------------------------------ I2 status --- */
  /* How far the record is from satisfying I2, and precisely what is missing.
     "2 of 3 scores" is useless; "one more score, and it must be the domain expert"
     is actionable. */
  function i2Status(record, cfg) {
    var c = cfg || config();
    var scores = (record && record.scores) || [];
    var scorers = scores.filter(function (s) { return esc(s.scorer).trim(); });
    var sme = scorers.filter(function (s) { return s.role === 'DA' || s.sme === true; });

    var missing = [];
    if (scorers.length < c.required_scores) {
      missing.push((c.required_scores - scorers.length) + ' more score' +
        ((c.required_scores - scorers.length) === 1 ? '' : 's') + ' (has ' + scorers.length + ' of ' + c.required_scores + ')');
    }
    if (c.require_sme && !sme.length) missing.push('one of the assigned seats that assesses this category must score it');

    /* one scorer must not supply two scores — that would fake the quorum */
    var names = scorers.map(function (s) { return esc(s.scorer).trim().toLowerCase(); });
    var duplicates = names.filter(function (n, i) { return names.indexOf(n) !== i; });
    if (duplicates.length) missing.push('each score must come from a different person (' + duplicates[0] + ' scored twice)');

    return {
      satisfied: missing.length === 0,
      count: scorers.length,
      required: c.required_scores,
      sme: sme.length > 0,
      missing: missing,
      scores: scores
    };
  }

  /* -------------------------------------------------------------- decision -- */
  /* Build the Gate 1 decision. `override` is the I9 path: it changes the verdict
     while leaving `scores` untouched. */
  function decide(record, decision) {
    var d = decision || {};
    if (!record || !record.code) return { error: 'A record is required.' };
    if (!DECISION[d.key]) return { error: 'A decision of approve, park or reject is required.' };
    if (!esc(d.decided_by).trim()) return { error: 'A decision must name who made it.' };
    if (!esc(d.reason).trim()) return { error: 'A decision must record a reason.' };

    var cfg = config();
    var status = i2Status(record, cfg);
    var target = DECISION[d.key];

    /* I2 is a hard gate on the evidence. An override changes the verdict, not the
       requirement that the evidence exists — otherwise I2 would be decorative. */
    if (!status.satisfied) {
      return { error: 'Cannot decide yet — invariant I2 is not satisfied: ' + status.missing.join('; ') };
    }

    var panel = scoresSummary(record, cfg);
    var overrode = false;
    /* The override is inferred, not merely declared: it is true whenever the
       decision contradicts what the panel's own scores imply. */
    if (panel.verdict && panel.verdict.key !== d.key) overrode = true;
    if (d.override === true) overrode = true;

    if (overrode && !esc(d.reason).trim()) {
      return { error: 'An override must record why it departs from the panel result.' };
    }

    var now = new Date().toISOString();
    return {
      decision: {
        key: d.key,
        label: target.label,
        decision_reason: esc(d.reason).trim(),
        decided_at: now,
        decided_by: esc(d.decided_by).trim(),
        /* §5.2.3 stores the decision alongside the scores; I9 keeps scores intact */
        override: overrode,
        override_label: overrode ? 'Overridden by the DGM' : null,
        panel_verdict: panel.verdict ? panel.verdict.label : null,
        panel_average: panel.average,
        weighted_total: panel.weighted_total,
        scores_snapshot: (record.scores || []).slice()
      },
      /* §7.4 transition */
      transition: {
        from: record.stage || 'idea',
        to: target.target,
        gate: 'G1',
        decided_by: esc(d.decided_by).trim(),
        reason: esc(d.reason).trim(),
        override: overrode,
        at: now
      },
      /* what the caller should PATCH — scores are deliberately absent */
      patch: {
        stage: target.target,
        decision: d.key
      }
    };
  }

  /* What the panel's scores imply, so the UI can show where the decision sits
     relative to the evidence. */
  function scoresSummary(record, cfg) {
    var c = cfg || config();
    var scores = (record && record.scores) || [];
    var totals = scores.map(function (s) { return weightedTotal(s, c.weights); })
      .filter(function (v) { return v !== null; });
    var avg = scores.map(average).filter(function (v) { return v !== null; });
    var mean = avg.length ? avg.reduce(function (a, b) { return a + b; }, 0) / avg.length : null;
    /* A neutral threshold: 3.0 of 5. Stated openly so the panel can disagree. */
    var verdict = mean === null ? null
      : mean >= 3 ? DECISION.advance : DECISION.park;
    return {
      count: scores.length,
      average: mean === null ? null : Math.round(mean * 100) / 100,
      weighted_total: totals.length ? Math.round((totals.reduce(function (a, b) { return a + b; }, 0) / totals.length) * 100) / 100 : null,
      verdict: verdict,
      threshold: 3,
      spread: avg.length > 1 ? Math.round((Math.max.apply(null, avg) - Math.min.apply(null, avg)) * 100) / 100 : 0
    };
  }

  /* ---------------------------------------------------- review requirements - */
  /* The four things a Gate 1 review needs, mirroring the layout of the other
     gates so the surfaces stay consistent. */
  var EVIDENCE = [
    { key: 'scores',     label: 'Panel Scores',   question: 'Have three assigned seats scored it?' },
    { key: 'value_thesis', label: 'Value Thesis', question: 'Is the value stated, and against which priority?' },
    { key: 'alignment',  label: 'Priority Alignment', question: 'Which strategic priority does it serve?' },
    { key: 'duplication', label: 'Duplication Check', question: 'Is this already covered elsewhere in the portfolio?' }
  ];

  var LEVELS = { HIGH: 'High', MEDIUM: 'Medium', LOW: 'Low' };

  /* The five dimensions added, no weighting, 5 to 25. A person's score is the sum; the panel
     position is the mean of those sums, so a fourth or fifth assessor moves the position rather
     than diluting it. Every assessor counts - there is no trimming of the highest and lowest.

     Recomputed here and again on the server: the renderer must not be able to disagree with the
     record about what a panel decided. */
  function personSum(score) {
    if (!score) return null;
    var total = 0;
    for (var i = 0; i < DIMENSIONS.length; i++) {
      var d = DIMENSIONS[i];
      var v = d.key === 'effort' ? effortPoints(score.effort) : num(score[d.key]);
      if (v === null || v < d.min || v > d.max) return null;
      total += v;
    }
    return total;
  }

  /* The panel's position, on the same arithmetic the page shows: each person's average of the
     dimensions they scored, then the mean of those. This used to sit beside a second table of
     thresholds on five-dimension sums; nothing ever called it, and two scales for one verdict is
     how a page and its server end up disagreeing. */
  function panelPosition(record) {
    const people = ((record && record.scores) || [])
      .map((s) => ({ scorer: s && s.scorer, average: average(s) }))
      .filter((p) => p.average !== null);
    if (!people.length) return { count: 0, total: null, average: null, band: null, complete: false, people: [] };
    const sum = people.reduce((a, b) => a + b.average, 0);
    const mean = Math.round((sum / people.length) * 100) / 100;
    return {
      count: people.length,
      total: Math.round(sum * 100) / 100,
      average: mean,
      band: mean >= 3 ? { key: 'approve', label: 'Approve', min: 3 } : { key: 'park', label: 'Park', min: 0 },
      complete: people.length >= 3,
      people
    };
  }

  function assess(record, duplication) {
    var cfg = config();
    var status = i2Status(record, cfg);
    var r = record || {};
    var dup = duplication || {};

    var scores;
    if (!status.count) scores = { level: LEVELS.LOW, note: 'no panel score has been recorded' };
    else if (!status.satisfied) scores = { level: LEVELS.LOW, note: status.missing.join('; ') };
    else scores = { level: LEVELS.HIGH, note: status.count + ' scores recorded, from the seats assigned to this record' };

    var thesis = esc(r.hypothesis).trim() || esc((r.value_thesis || {}).summary).trim();
    var value_thesis = !thesis
      ? { level: LEVELS.LOW, note: 'no value thesis or hypothesis is recorded' }
      : esc((r.value_thesis || {}).summary).trim()
        ? { level: LEVELS.HIGH, note: 'a value thesis is stated' }
        : { level: LEVELS.MEDIUM, note: 'a hypothesis is stated but no separate value thesis' };

    var alignment = !esc(r.priority_id).trim()
      ? { level: LEVELS.LOW, note: 'no strategic priority is attached' }
      : { level: LEVELS.HIGH, note: 'aligned to ' + esc(r.priority_id) };

    var duplicationGrade;
    if (dup.checked === true && esc(dup.result).trim()) {
      duplicationGrade = dup.result === 'duplicate'
        ? { level: LEVELS.LOW, note: 'already covered: ' + esc(dup.note || 'an existing listing') }
        : { level: LEVELS.HIGH, note: 'checked against the portfolio — not already covered' };
    } else {
      duplicationGrade = { level: LEVELS.LOW, note: 'the duplication check has not been recorded' };
    }

    var evidence = {
      scores: scores, value_thesis: value_thesis,
      alignment: alignment, duplication: duplicationGrade
    };
    var levels = EVIDENCE.map(function (e) { return evidence[e.key].level; });
    var low = levels.filter(function (l) { return l === LEVELS.LOW; }).length;

    return {
      evidence: evidence,
      i2: status,
      can_decide: status.satisfied,
      panel: scoresSummary(record, cfg),
      ready: low === 0,
      blockers: EVIDENCE.filter(function (e) { return evidence[e.key].level === LEVELS.LOW; })
        .map(function (e) { return e.label; })
    };
  }

  var API = {
    DIMENSIONS: DIMENSIONS, ROLES: ROLES, RETIRED_ROLES: RETIRED_ROLES, DECISION: DECISION,
    roleLabel: roleLabel, isKnownRole: isKnownRole,
    EFFORT_POINTS: EFFORT_POINTS, DEFAULTS: DEFAULTS, EVIDENCE: EVIDENCE, LEVELS: LEVELS,
    config: config, validateScore: validateScore, weightedTotal: weightedTotal,
    average: average, i2Status: i2Status, scoresSummary: scoresSummary,
    decide: decide, assess: assess,
    panelPosition: panelPosition, personSum: personSum,
    };
  
  /* UMD, like gate-exit.js and gate-verdict.js: the server recomputes the same position
     the browser shows, from the same code, so the two cannot disagree about what a
     panel decided. */
  if (typeof module === 'object' && module.exports) module.exports = API;
  else window.SPARKLAB_GATE1_REVIEW = API;
})();
