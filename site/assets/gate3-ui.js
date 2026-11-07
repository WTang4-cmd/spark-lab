/* ============================================================================
   Spark Lab — Gate 3 surface
     gate3.html?e=<code>   the validation workbench for one experiment

   Rendering only. Grading and the I3 gate live in gate3.js.
   ========================================================================== */
(function () {
  'use strict';

  var G = window.SPARKLAB_GATE3;
  var P = window.SPARKLAB_SANDBOX_PILOT;
  var C = window.SPARKLAB_CATALOG;
  var ui = window.SPARKLAB.ui;
  if (!G || !P || !ui) return;

  var $ = function (s) { return document.querySelector(s); };
  var state = { filter: 'all', code: null, exp: null };

  function alignmentLabel(key) {
    if (!key) return '—';
    return (C && C.alignmentLabel) ? C.alignmentLabel(key) : key;
  }
  function kpi(value, label, note, icon) {
    return '<article class="glass kpi-card reveal" data-delay="0">' +
      '<span class="kpi-icon">' + ui.icon(icon || 'i-check', 18, 1.6) + '</span>' +
      '<span class="kpi-figure"><span class="kpi-value">' + ui.esc(String(value)) + '</span></span>' +
      '<span class="kpi-label">' + ui.esc(label) + '</span>' +
      (note ? '<span class="kpi-note">' + ui.esc(note) + '</span>' : '') +
    '</article>';
  }

  /* Experiments that have finished running are what Gate 3 reviews. */
  function queueItems() {
    return P.experiments().map(function (e) {
      var v = G.forCode(e.code) || {};
      var a = G.assess(e, v);
      return {
        code: e.code, name: e.name, isExample: e.isExample,
        business_line: e.business_line, alignment: e.alignment,
        scope: e.business_scope_label, duration: e.duration_label,
        hypothesis: e.hypothesis, smallest: e.smallest_experiment,
        validation: v, assessment: a,
        decided: v.decision === 'validate',
        state: v.decision === 'validate' ? 'validated'
          : v.decision === 'rerun' ? 'rerun'
          : v.decision === 'reopen' ? 'reopen'
          : a.recommendation.key === 'validated' ? 'ready' : 'incomplete'
      };
    });
  }

  function renderLegend() {
    $('#g3-legend').innerHTML = G.EVIDENCE.map(function (e) {
      return '<div class="reuse-step">' +
        '<i><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><use href="#i-check"/></svg></i>' +
        '<span>' + ui.esc(e.label) + '<em>' + ui.esc(e.question) + '</em></span></div>';
    }).join('');
  }

  function renderKpis() {
    var list = queueItems();
    var ready = list.filter(function (x) { return x.state === 'ready'; }).length;
    var validated = list.filter(function (x) { return x.decided; }).length;
    var incomplete = list.filter(function (x) { return x.state === 'incomplete'; }).length;
    $('#gate3-kpis').innerHTML =
      kpi(list.length, 'Experiments', 'in the Sandbox', 'i-flask') +
      kpi(ready, 'Ready To Validate', 'evidence complete and reviewed', 'i-check') +
      kpi(validated, 'Validated', 'result recorded', 'i-shield') +
      kpi(incomplete, 'Evidence Incomplete', 'not yet reviewable', 'i-hourglass');
  }

  function renderFilters() {
    var list = queueItems();
    var count = function (k) { return list.filter(function (x) { return k === 'all' || x.state === k; }).length; };
    var groups = [
      { key: 'all', label: 'All' },
      { key: 'ready', label: 'Ready To Validate' },
      { key: 'validated', label: 'Validated' },
      { key: 'incomplete', label: 'Evidence Incomplete' }
    ];
    $('#g3-filters').innerHTML = groups.map(function (g) {
      return '<button class="sbx-chip" type="button" data-state="' + g.key + '" aria-pressed="' +
        (state.filter === g.key) + '">' + ui.esc(g.label) + ' <span class="sbx-chip-count">' + count(g.key) + '</span></button>';
    }).join('');
  }

  function evidenceStrip(a) {
    return '<div class="gate2-evidence">' + G.EVIDENCE.map(function (e) {
      var got = a.evidence[e.key];
      var tier = got.level === 'High' ? '1' : got.level === 'Medium' ? '2' : '3';
      return '<div class="gate2-ev" title="' + ui.esc(e.label + ': ' + got.note) + '">' +
        '<span class="gate2-ev-key">' + ui.esc(e.label) + '</span>' +
        '<span class="level-chip" data-tier="' + tier + '">' + ui.esc(got.level) + '</span>' +
      '</div>';
    }).join('') + '</div>';
  }

  function renderQueue() {
    var list = queueItems();
    var shown = state.filter === 'all' ? list : list.filter(function (x) { return x.state === state.filter; });
    var examples = list.filter(function (x) { return x.isExample; }).length;

    $('#g3-note').innerHTML =
      (examples ? '<strong>Example experiments.</strong> ' + examples + ' of these are seeded samples so the validation queue can be ' +
        'demonstrated before real pilots finish. Validations you record are stored for this session only. ' : '') +
      'Gate 3 enforces invariant I3: a result cannot reach <em>validated</em> without a reproducibility artefact, ' +
      'however good the outcome looks.';

    if (!shown.length) {
      $('#gate3-grid').innerHTML = '<p class="sbx-note">Nothing with that state.</p>';
      return;
    }

    $('#gate3-grid').innerHTML = shown.map(function (it, i) {
      var badge = it.decided ? { t: 'validated', l: 'Validated' }
        : it.state === 'ready' ? { t: 'validated', l: 'Ready To Validate' }
        : it.state === 'rerun' ? { t: 'partial', l: 'Rerun Required' }
        : it.state === 'reopen' ? { t: 'failed', l: 'Returned To Sandbox' }
        : { t: 'running', l: 'Evidence Incomplete' };
      return '<article class="gate3-card reveal" data-delay="' + (i % 4) + '">' +
        '<div class="gate2-card-top">' +
          '<span class="exp-code">' + ui.esc(it.code) + '</span>' +
          (it.isExample ? '<span class="exp-flag">Example</span>' : '<span class="exp-flag">Live</span>') +
        '</div>' +
        '<h3 class="exp-name">' + ui.esc(it.name) + '</h3>' +
        '<div class="gate2-meta">' + ui.esc(it.business_line || '—') + ' · ' + ui.esc(alignmentLabel(it.alignment)) + '</div>' +
        '<div class="gate2-status"><span class="exp-outcome" data-outcome="' + badge.t + '">' + ui.esc(badge.l) + '</span>' +
          '<span class="gate2-sla" data-sla="' + (it.assessment.ops_facing ? 'due-soon' : 'closed') + '">' +
            (it.assessment.ops_facing ? 'HSE: ' + ui.esc(it.assessment.hse_label) : 'Not ops-facing') + '</span></div>' +
        evidenceStrip(it.assessment) +
        '<div class="gate2-rec" data-rec="' + ui.esc(it.assessment.recommendation.key) + '">' +
          '<span class="gate2-rec-key">Spark Lab readiness</span>' +
          '<span class="gate2-rec-val">' + ui.esc(it.assessment.recommendation.label) + '</span>' +
          '<span class="gate2-rec-note">' + ui.esc(it.assessment.recommendation.reason) + '</span>' +
        '</div>' +
        '<div class="exp-foot">' +
          '<span class="exp-meta">' + ui.esc(it.scope || '—') + ' · ' + ui.esc(it.duration || '—') + '</span>' +
          '<a class="exp-link" href="./gate3.html?e=' + encodeURIComponent(it.code) + '">Open validation ' +
            '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><use href="#i-arrow-r"/></svg></a>' +
        '</div>' +
      '</article>';
    }).join('');
    if (ui.observeReveal) ui.observeReveal();
  }

  /* --------------------------------------------------------- workbench ----- */
  function inputRow(label, attrs, value, note) {
    /* NOTE: the label is deliberately NOT escaped — callers pass markup such as
       <span class="gate2-req">required</span>. Only the value is escaped, and
       values come from the record rather than the caller. */
    return '<div class="field"><label>' + label + '</label>' +
      '<input class="wb-metric-input" ' + attrs + ' value="' + ui.esc(value || '') + '" />' +
      (note ? '<p class="ad-field-note">' + ui.esc(note) + '</p>' : '') + '</div>';
  }

  function renderWorkbench() {
    var it = state.item;
    var v = it.validation || {};
    var a = it.assessment;
    var runs = v.test_runs || [];
    var repro = v.reproducibility || {};

    var runRows = runs.length ? runs.map(function (r, i) {
      return '<tr class="g3-run">' +
        '<td><code>' + ui.esc(r.params_hash || '—') + '</code></td>' +
        '<td><span class="level-chip" data-tier="' + (r.outcome === 'passed' ? '1' : r.outcome === 'failed' ? '3' : '2') + '">' + ui.esc(r.outcome || '—') + '</span></td>' +
        '<td>' + ui.esc(String(r.duration || '—')) + 's</td>' +
        '<td><button class="sbx-remove" type="button" data-action="g3-del-run" data-run="' + i + '">Remove</button></td>' +
      '</tr>';
    }).join('') : '<tr><td colspan="4" class="g3-empty">No run recorded. A single passing run is not enough — repetition is what makes it reproducible.</td></tr>';

    var beforeAfter = Object.keys(v.metrics_before || {});
    var metricRows = beforeAfter.length ? beforeAfter.map(function (k) {
      return '<tr><td>' + ui.esc(k) + '</td>' +
        '<td><input class="wb-metric-input" data-metric-before="' + ui.esc(k) + '" value="' + ui.esc(v.metrics_before[k]) + '" readonly /></td>' +
        '<td><input class="wb-metric-input" data-metric-after="' + ui.esc(k) + '" value="' + ui.esc((v.metrics_after || {})[k] || '') + '" /></td></tr>';
    }).join('') : '';

    var decided = !!v.decision;
    var decisionPanel = decided
      ? '<section class="wb-panel"><p class="wb-h">Validation recorded</p>' +
          '<div class="gate2-verdict" data-outcome="' + (v.decision === 'validate' ? 'validated' : 'running') + '">' + ui.esc(v.decision_label) + '</div>' +
          '<div class="assessment-rows" style="margin-top:14px">' +
            '<div class="assessment-row"><span class="assessment-key">Outcome</span><span class="assessment-value">' + ui.esc(v.outcome) + '</span></div>' +
            '<div class="assessment-row"><span class="assessment-key">Project Owner</span><span class="assessment-value">' + ui.esc(v.decided_by) + '</span></div>' +
            '<div class="assessment-row"><span class="assessment-key">Independent reviewer</span><span class="assessment-value">' + ui.esc(v.reviewed_by) + '</span></div>' +
            '<div class="assessment-row"><span class="assessment-key">Peer review</span><span class="assessment-value">' + ui.esc((G.PEER[v.peer_review_state] || {}).label || v.peer_review_state) + '</span></div>' +
          '</div>' +
          '<p class="wb-sub" style="margin-top:14px">Reason</p>' +
          '<p class="gate2-reason">' + ui.esc(v.reason) + '</p>' +
          '<p class="wb-h" style="margin-top:18px">Stage transition</p>' +
          '<div class="gate2-transition"><code>' + ui.esc(v.transition.from) + '</code>' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><use href="#i-arrow-r"/></svg>' +
            '<code>' + ui.esc(v.transition.to) + '</code><span class="gate2-transition-gate">' + ui.esc(v.transition.gate) + '</span></div>' +
          (v.transition.evidence_refs && v.transition.evidence_refs.length
            ? '<p class="ad-field-note">Evidence attached: ' + ui.esc(v.transition.evidence_refs.join(', ')) + '</p>' : '') +
          '<div class="wb-actions"><span class="wb-actions-key">Gate 3 Actions</span>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-action="g3-reopen">Reopen Validation</button></div></section>'
      : '<section class="wb-panel"><p class="wb-h">Gate 3 decision</p>' +
          '<div class="gate2-readiness" data-rec="' + ui.esc(a.recommendation.key) + '">' +
            '<span class="gate2-rec-key">Spark Lab readiness</span>' +
            '<span class="gate2-rec-val">' + ui.esc(a.recommendation.label) + '</span>' +
            '<span class="gate2-rec-note">' + ui.esc(a.recommendation.reason) + '</span></div>' +
          (a.i3_satisfied ? '' : '<p class="g3-blocker">Invariant I3 is not satisfied — validation is blocked until a reproducibility artefact exists.</p>') +
          inputRow('Project Owner <span class="gate2-req">required</span>', 'id="g3-owner" maxlength="80" placeholder="Name"', '') +
          inputRow('Independent Reviewer <span class="gate2-req">required</span>', 'id="g3-reviewer" maxlength="80" placeholder="someone other than the owner"', '', 'A review by the same person who owns the result is not a review.') +
          '<div class="field"><label>Peer review state</label><select class="wb-metric-input" id="g3-peer">' +
            Object.keys(G.PEER).map(function (k) {
              return '<option value="' + k + '"' + ((v.peer_review_state || 'not_reviewed') === k ? ' selected' : '') + '>' + ui.esc(G.PEER[k].label) + '</option>';
            }).join('') + '</select></div>' +
          (a.ops_facing ? '<div class="field"><label>HSE / Risk review <span class="gate2-req">required — ops-facing</span></label>' +
            '<select class="wb-metric-input" id="g3-hse">' + Object.keys(G.HSE).map(function (k) {
              return '<option value="' + k + '"' + ((v.hse_review_state || 'pending') === k ? ' selected' : '') + '>' + ui.esc(G.HSE[k].label) + '</option>';
            }).join('') + '</select></div>' : '') +
          '<div class="field"><label>Reason <span class="gate2-req">required</span></label>' +
            '<textarea class="wb-textarea" id="g3-reason" rows="2" maxlength="400" placeholder="Why this decision — the audit record."></textarea></div>' +
          '<div class="wb-actions"><span class="wb-actions-key">Gate 3 Actions</span>' +
            '<button class="btn btn-primary btn-sm" type="button" data-action="g3-validate">Record Validation</button>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-action="g3-rerun">Require A Rerun</button>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-action="g3-reopen">Return To Sandbox</button>' +
          '</div>' +
          '<p class="wb-disclaimer">Validation does not deploy anything. It records that the result is reproducible and independently reviewed.</p>' +
          '</section>';

    $('#g3-name').textContent = it.name;
    $('#g3-code').textContent = it.code + (it.isExample ? ' · example experiment' : ' · live experiment');
    $('#g3-body').innerHTML =
      '<div class="wb-grid"><div>' +
        '<section class="wb-panel"><p class="wb-h">What was tested</p>' +
          '<p class="wb-hyp">' + ui.esc(it.hypothesis) + '</p>' +
          '<p class="wb-sub">Smallest proving experiment</p>' +
          '<p class="wb-smallest">' + ui.esc(it.smallest || '—') + '</p>' +
          '<div class="assessment-rows">' +
            '<div class="assessment-row"><span class="assessment-key">Business Line</span><span class="assessment-value">' + ui.esc(it.business_line || '—') + '</span></div>' +
            '<div class="assessment-row"><span class="assessment-key">Scope</span><span class="assessment-value">' + ui.esc(it.scope || '—') + '</span></div>' +
            '<div class="assessment-row"><span class="assessment-key">Ops-facing</span><span class="assessment-value">' + (a.ops_facing ? 'Yes — HSE required' : 'No') + '</span></div>' +
          '</div></section>' +

        '<section class="wb-panel"><p class="wb-h">Test runs</p>' +
          '<table class="g3-table"><thead><tr><th>Params</th><th>Outcome</th><th>Duration</th><th></th></tr></thead>' +
          '<tbody id="g3-runs">' + runRows + '</tbody></table>' +
          '<div class="g3-add"><input class="wb-metric-input" id="g3-params" placeholder="params hash, e.g. a1f4" />' +
            '<select class="wb-metric-input" id="g3-outcome">' +
              '<option value="passed">passed</option><option value="failed">failed</option><option value="inconclusive">inconclusive</option></select>' +
            '<input class="wb-metric-input" id="g3-duration" placeholder="seconds" />' +
            '<button class="btn btn-ghost btn-sm" type="button" data-action="g3-add-run">Add run</button></div>' +
        '</section>' +

        '<section class="wb-panel"><p class="wb-h">Reproducibility artefact <span class="gate2-req">I3 requires this</span></p>' +
          inputRow('Notebook URL', 'id="g3-notebook" maxlength="200" placeholder="https://…"', repro.notebook_url) +
          inputRow('Commit SHA', 'id="g3-commit" maxlength="80" placeholder="abc123…"', repro.commit_sha) +
          inputRow('Container digest', 'id="g3-digest" maxlength="120" placeholder="sha256:…"', repro.container_digest) +
          '<button class="btn btn-primary btn-sm" type="button" data-action="g3-save">Save Evidence</button>' +
        '</section>' +

        (metricRows ? '<section class="wb-panel"><p class="wb-h">Metrics before / after</p>' +
          '<table class="g3-table"><thead><tr><th>Metric</th><th>Before</th><th>After</th></tr></thead><tbody>' +
          metricRows + '</tbody></table></section>' : '') +
      '</div><div>' +
        '<section class="wb-panel"><p class="wb-h">Evidence required at Gate 3</p>' +
          '<div class="gate2-ev-list">' + G.EVIDENCE.map(function (e) {
            var got = a.evidence[e.key];
            var tier = got.level === 'High' ? '1' : got.level === 'Medium' ? '2' : '3';
            return '<div class="assessment-row" title="' + ui.esc(e.question) + '">' +
              '<span class="assessment-key">' + ui.esc(e.label) + '</span>' +
              '<span class="level-chip" data-tier="' + tier + '">' + ui.esc(got.level) + '</span></div>' +
              '<p class="gate2-ev-note">' + ui.esc(got.note) + '</p>';
          }).join('') + '</div></section>' +
        decisionPanel +
      '</div></div>';
  }

  function readWorkbench() {
    var runs = Array.prototype.map.call(document.querySelectorAll('.g3-run'), function (tr) {
      return {
        params_hash: (tr.querySelector('code') || {}).textContent || '',
        outcome: (tr.querySelector('.level-chip') || {}).textContent || '',
        duration: parseFloat(String((tr.children[2] || {}).textContent || '').replace(/[^0-9.]/g, '')) || null
      };
    });
    var after = {};
    Array.prototype.forEach.call(document.querySelectorAll('[data-metric-after]'), function (i) {
      after[i.getAttribute('data-metric-after')] = i.value;
    });
    return {
      test_runs: runs,
      metrics_before: (state.item.validation || {}).metrics_before || {},
      metrics_after: after,
      reproducibility: {
        notebook_url: ($('#g3-notebook') || {}).value || '',
        commit_sha: ($('#g3-commit') || {}).value || '',
        container_digest: ($('#g3-digest') || {}).value || ''
      },
      peer_review_state: ($('#g3-peer') || {}).value || (state.item.validation || {}).peer_review_state || 'not_reviewed',
      hse_review_state: ($('#g3-hse') || {}).value || (state.item.validation || {}).hse_review_state
    };
  }

  function refresh() {
    state.item.validation = G.save(state.item.code, readWorkbench());
    state.item.assessment = G.assess(state.exp, state.item.validation);
  }

  function initWorkbench() {
    document.addEventListener('input', function (e) {
      var t = e.target;
      if (!t || !t.hasAttribute) return;
      if (t.hasAttribute('data-metric-after') || t.id === 'g3-peer' || t.id === 'g3-hse') {
        refresh();
        /* only the assessment changes, so the inputs are not rebuilt */
        renderWorkbench();
      }
    });

    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-action]');
      if (!b) return;
      var a = b.getAttribute('data-action');
      if (a.indexOf('g3-') !== 0) return;

      if (a === 'g3-save') {
        var v = G.save(state.item.code, readWorkbench());
        state.item.validation = v;
        state.item.assessment = G.assess(state.exp, v);
        renderWorkbench();
        ui.toast('Evidence saved', 'Reproducibility and runs recorded for ' + state.item.code + '.');
        return;
      }
      if (a === 'g3-add-run') {
        var params = ($('#g3-params') || {}).value || '';
        if (!String(params).trim()) { ui.toast('Cannot add that run', 'A run needs a parameters hash so it can be compared with the others.'); return; }
        var runs = (state.item.validation.test_runs || []).slice();
        runs.push({ params_hash: String(params).trim(), outcome: ($('#g3-outcome') || {}).value || 'passed',
          duration: parseFloat(($('#g3-duration') || {}).value) || null });
        state.item.validation = G.save(state.item.code, Object.assign(readWorkbench(), { test_runs: runs }));
        state.item.assessment = G.assess(state.exp, state.item.validation);
        renderWorkbench();
        return;
      }
      if (a === 'g3-del-run') {
        var i = parseInt(b.getAttribute('data-run'), 10);
        var list = (state.item.validation.test_runs || []).slice();
        list.splice(i, 1);
        state.item.validation = G.save(state.item.code, Object.assign(readWorkbench(), { test_runs: list }));
        state.item.assessment = G.assess(state.exp, state.item.validation);
        renderWorkbench();
        return;
      }

      if (a === 'g3-validate' || a === 'g3-rerun' || a === 'g3-reopen') {
        refresh();
        var key = a === 'g3-validate' ? 'validate' : a === 'g3-rerun' ? 'rerun' : 'reopen';
        var res = G.decide(state.item.code, state.exp, {
          key: key,
          decided_by: ($('#g3-owner') || {}).value || '',
          reviewed_by: ($('#g3-reviewer') || {}).value || '',
          reason: ($('#g3-reason') || {}).value || ''
        });
        if (res && res.error) { ui.toast('Cannot record that', res.error); return; }
        state.item.validation = res;
        state.item.decided = res.decision === 'validate';
        ui.toast(res.decision_label, res.decided_by + ' and ' + res.reviewed_by + ' · ' + res.reason.slice(0, 70));
        renderWorkbench();
        return;
      }
    });
  }

  function boot() {
    var code = new URLSearchParams(window.location.search).get('e');
    if (!code) {
      renderLegend(); renderKpis(); renderFilters(); renderQueue();
      $('#g3-filters').addEventListener('click', function (e) {
        var b = e.target.closest('[data-state]');
        if (!b) return;
        state.filter = b.getAttribute('data-state');
        renderFilters(); renderQueue();
      });
      return;
    }

    var items = queueItems();
    var found = items.filter(function (x) { return x.code === code; })[0];
    var section = $('#queue');
    if (!found) {
      section.innerHTML = '<p class="sbx-note">No experiment with that code.</p>';
      renderLegend(); renderKpis();
      return;
    }
    state.item = found;
    state.exp = P.bySlugOrCode(code);
    /* offer the experiment's own readings as the before/after starting point */
    if (!found.validation.metrics_before) {
      var readings = (state.exp && state.exp.readings) || {};
      found.validation = G.save(code, Object.assign({ metrics_before: {}, metrics_after: {} }, found.validation));
      Object.keys(readings).forEach(function (k) {
        found.validation.metrics_before[k] = found.validation.metrics_before[k] || 'baseline';
        found.validation.metrics_after[k] = readings[k];
      });
      found.validation = G.save(code, found.validation);
    }
    found.assessment = G.assess(state.exp, found.validation);
    document.body.classList.add('is-workbench');
    section.setAttribute('aria-labelledby', 'g3-name');
    section.innerHTML =
      '<div class="wb-head"><div>' +
        '<p class="eyebrow" id="g3-code"></p>' +
        '<h2 class="mp-title" id="g3-name" style="font-size:30px"></h2></div>' +
        '<a class="btn btn-ghost btn-sm" href="./gate3.html">Back to queue</a></div>' +
      '<div id="g3-body"></div>';
    renderLegend(); renderKpis(); renderWorkbench(); initWorkbench();
  }

  if (ui.iconsReady && ui.iconsReady.then) ui.iconsReady.then(boot, boot);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
