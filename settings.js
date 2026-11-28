/* ============================================================================
   Spark Lab — server settings that are numbers somebody may want to change

   Deliberately not in the browser's stored config: that lives in sessionStorage
   and vanishes with a profile, which is fine for a display toggle and useless
   for a threshold that gates a stage.

   The gate rules live here now. Administration used to write them to the
   browser, which meant the page could show a changed weight and the engines never
   saw it - the worst kind of setting, because it looks applied. What is in this
   file is what the server enforces, and the same object is handed to every page
   in its HTML so the browser renders against the rule the server holds rather
   than against a copy that may be stale.

   A missing key falls back to the default in code, so a missing or partial file
   is never an error.
   ========================================================================== */
'use strict';

const fs = require('fs');
const path = require('path');

/* The five Gate 1 dimensions and the weight each carries. These mirror the
   values published in the architecture (§5.2.3); the browser keeps its own copy
   only as an offline fallback, and the page is served this one. */
const GATE1_WEIGHTS = [
  { key: 'strategic_alignment', label: 'Strategic Alignment', question: 'How strongly does this support Spark Lab strategy?', weight: 0.30 },
  { key: 'business_value', label: 'Business Value', question: 'If successful, how valuable would this be?', weight: 0.25 },
  { key: 'feasibility', label: 'Feasibility', question: 'Can this realistically be executed within 6 months?', weight: 0.20 },
  { key: 'scalability', label: 'Scalability', question: 'How broadly could this solution be reused?', weight: 0.15 },
  { key: 'evidence_quality', label: 'Evidence Quality', question: 'How strong is the evidence supporting the idea?', weight: 0.10 }
];

const DEFAULTS = {
  six_pager: { capex_threshold_usd: 5000 },
  gate: {
    gate1_weights: GATE1_WEIGHTS,
    gate1_review: { required_scores: 3, require_sme: false },
    gate2: { sla_days: 10, admission_window_weeks: 6, marginal_overrun_weeks: 8 }
  }
};

function num(v, fallback) {
  const n = Number(v);
  return isFinite(n) ? n : fallback;
}

/* Validation lives here rather than in the route, because the same rules have to
   hold for a file somebody edited by hand and for a request from the page. A
   weight set that does not sum to 1 is not a preference, it is a broken score. */
function validateGate(input) {
  const problems = [];
  const src = input || {};

  const weights = Array.isArray(src.gate1_weights) ? src.gate1_weights : null;
  if (weights) {
    if (weights.length !== GATE1_WEIGHTS.length) {
      problems.push('Gate 1 has ' + GATE1_WEIGHTS.length + ' dimensions; ' + weights.length + ' were supplied');
    }
    let sum = 0;
    GATE1_WEIGHTS.forEach((d) => {
      const hit = weights.filter((w) => w && w.key === d.key)[0];
      const n = hit ? Number(hit.weight) : NaN;
      if (!isFinite(n) || n < 0 || n > 1) problems.push(d.label + ' weight must be between 0 and 1');
      else sum += n;
    });
    if (Math.abs(sum - 1) > 0.001) problems.push('Gate 1 weights must sum to 100%, they sum to ' + Math.round(sum * 100) + '%');
  }

  const review = src.gate1_review;
  if (review) {
    if ('required_scores' in review) {
      const n = Number(review.required_scores);
      if (!isFinite(n) || n < 1 || n > 9 || Math.floor(n) !== n) problems.push('required panel scores must be a whole number from 1 to 9');
    }
    if ('require_sme' in review && typeof review.require_sme !== 'boolean') problems.push('require_sme must be true or false');
  }

  const g2 = src.gate2;
  if (g2) {
    ['sla_days', 'admission_window_weeks', 'marginal_overrun_weeks'].forEach((k) => {
      if (!(k in g2)) return;
      const n = Number(g2[k]);
      if (!isFinite(n) || n < 1 || n > 520) problems.push(k + ' must be a positive number of days or weeks');
    });
    if (g2.admission_window_weeks && g2.marginal_overrun_weeks &&
        Number(g2.marginal_overrun_weeks) < Number(g2.admission_window_weeks)) {
      problems.push('the marginal-overrun window cannot be shorter than the admission window');
    }
  }

  return problems;
}

function effective(dataDir) {
  let parsed = null;
  try {
    parsed = JSON.parse(fs.readFileSync(path.join(dataDir, 'config.json'), 'utf8'));
  } catch (e) {
    parsed = null;
  }

  const six = (parsed && parsed.six_pager) || {};
  const gate = (parsed && parsed.gate) || {};
  const weightsIn = Array.isArray(gate.gate1_weights) ? gate.gate1_weights : null;
  const reviewIn = gate.gate1_review || {};
  const g2In = gate.gate2 || {};

  /* A hand-edited file is applied only where it is valid, key by key: one bad
     number should not throw away the rest of somebody's configuration. */
  const weights = GATE1_WEIGHTS.map((d) => {
    const hit = weightsIn ? weightsIn.filter((w) => w && w.key === d.key)[0] : null;
    const n = hit ? Number(hit.weight) : NaN;
    return { key: d.key, label: d.label, question: d.question,
      weight: isFinite(n) && n >= 0 && n <= 1 ? n : d.weight };
  });
  const weightSum = weights.reduce((s, w) => s + w.weight, 0);

  return {
    six_pager: {
      capex_threshold_usd: num(six.capex_threshold_usd, DEFAULTS.six_pager.capex_threshold_usd) > 0
        ? num(six.capex_threshold_usd, DEFAULTS.six_pager.capex_threshold_usd)
        : DEFAULTS.six_pager.capex_threshold_usd
    },
    gate: {
      /* If the file's weights do not add to 1, the defaults are used rather than a
         score that cannot be compared with anything. */
      gate1_weights: Math.abs(weightSum - 1) <= 0.001 ? weights : DEFAULTS.gate.gate1_weights,
      gate1_review: {
        required_scores: Math.floor(num(reviewIn.required_scores, DEFAULTS.gate.gate1_review.required_scores)) >= 1
          ? Math.floor(num(reviewIn.required_scores, DEFAULTS.gate.gate1_review.required_scores))
          : DEFAULTS.gate.gate1_review.required_scores,
        require_sme: typeof reviewIn.require_sme === 'boolean'
          ? reviewIn.require_sme
          : DEFAULTS.gate.gate1_review.require_sme
      },
      gate2: {
        sla_days: num(g2In.sla_days, DEFAULTS.gate.gate2.sla_days) > 0
          ? num(g2In.sla_days, DEFAULTS.gate.gate2.sla_days) : DEFAULTS.gate.gate2.sla_days,
        admission_window_weeks: num(g2In.admission_window_weeks, DEFAULTS.gate.gate2.admission_window_weeks) > 0
          ? num(g2In.admission_window_weeks, DEFAULTS.gate.gate2.admission_window_weeks) : DEFAULTS.gate.gate2.admission_window_weeks,
        marginal_overrun_weeks: num(g2In.marginal_overrun_weeks, DEFAULTS.gate.gate2.marginal_overrun_weeks) > 0
          ? num(g2In.marginal_overrun_weeks, DEFAULTS.gate.gate2.marginal_overrun_weeks) : DEFAULTS.gate.gate2.marginal_overrun_weeks
      }
    },
    source: {
      file: parsed ? 'data/config.json' : 'defaults (no config.json)',
      gate_stored: !!(parsed && parsed.gate)
    }
  };
}

function save(dataDir, settings) {
  const problems = validateGate(settings && settings.gate);
  if (problems.length) return { ok: false, problems };

  const current = effective(dataDir);
  const next = {
    six_pager: Object.assign({}, current.six_pager,
      settings && settings.six_pager ? { capex_threshold_usd: num(settings.six_pager.capex_threshold_usd, current.six_pager.capex_threshold_usd) } : {}),
    gate: Object.assign({}, current.gate, settings && settings.gate ? {
      gate1_weights: (settings.gate.gate1_weights || current.gate.gate1_weights).map((w) => ({
        key: w.key,
        weight: num(w.weight, 0)
      })),
      gate1_review: Object.assign({}, current.gate.gate1_review, settings.gate.gate1_review || {}),
      gate2: Object.assign({}, current.gate.gate2, settings.gate.gate2 || {})
    } : {})
  };

  const file = path.join(dataDir, 'config.json');
  const tmp = file + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2) + '\n');
  fs.renameSync(tmp, file);
  return { ok: true, settings: effective(dataDir) };
}

module.exports = { effective, save, validateGate, DEFAULTS, GATE1_WEIGHTS, FILE: 'config.json' };
