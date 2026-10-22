/* ============================================================================
   Spark Lab — Foundry inbox.
   Reads and writes through the record API, so this is the first surface that
   works on what colleagues actually submitted rather than on catalogue fixture.
   ========================================================================== */
(function () {
  'use strict';

  var R = window.SPARKLAB_GATE1_REVIEW;
  var C = window.SPARKLAB_CATALOG;
  var ui = window.SPARKLAB.ui;
  if (!R || !ui) return;

  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var state = { records: [], filter: 'all', q: '', code: null, current: null };

  /* The five structured elements, in the intake's own order and wording, so the
     panel reads exactly what the submitter reviewed. */
  var ELEMENTS = [
    { key: 'overview',          label: 'Overview' },
    { key: 'problem_statement', label: 'Problem Statement' },
    { key: 'current_state',     label: 'Current State' },
    { key: 'proposed_solution', label: 'Proposed Solution' },
    { key: 'business_value',    label: 'Expected Business Value' }
  ];

  function alignmentLabel(k) {
    if (!k) return '—';
    return (C && C.alignmentLabel) ? C.alignmentLabel(k) : k;
  }
  function daysAgo(iso) {
    var t = new Date(iso).getTime();
    if (isNaN(t)) return null;
    return Math.floor((Date.now() - t) / 86400000);
  }
  function kpi(v, label, note, icon) {
    return '<article class="glass kpi-card reveal" data-delay="0">' +
      '<span class="kpi-icon">' + ui.icon(icon || 'i-bulb', 18, 1.6) + '</span>' +
      '<span class="kpi-figure"><span class="kpi-value">' + ui.esc(String(v)) + '</span></span>' +
      '<span class="kpi-label">' + ui.esc(label) + '</span>' +
      (note ? '<span class="kpi-note">' + ui.esc(note) + '</span>' : '') + '</article>';
  }

  /* ------------------------------------------------------------------ API --- */
  function api(path, options) {
    return fetch('./api/v1/records' + (path || ''), options).then(function (r) {
      if (!r.ok) return r.json().then(function (b) { throw new Error(b.error || ('HTTP ' + r.status)); });
      return r.json();
    });
  }
  function patch(code, body) {
    return api('/' + encodeURIComponent(code), {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
    });
  }

  function load() {
    return api('').then(function (out) {
      state.records = out.records || [];
      render();
    }).catch(function (err) {
      $('#ib-note').innerHTML = '<strong>The record store is unreachable.</strong> ' +
        'Submissions could not be loaded (' + ui.esc(err.message) + '). The API is served by server.js — ' +
        'if you opened this file directly rather than through the server, that is the cause.';
      $('#ib-grid').innerHTML = '';
      renderKpis();
    });
  }

  /* --------------------------------------------------------------- legend --- */
  function renderLegend() {
    $('#ib-legend').innerHTML = [
      { t: 'Colleagues submit', d: 'One free-text description, structured automatically' },
      { t: 'The panel scores', d: 'TDM, BLM and HRM score value, feasibility, effort, risk and confidence' },
      { t: 'The Foundry Lead decides', d: 'Advance or park, with a reason — and can override the panel' }
    ].map(function (x) {
      return '<div class="reuse-step">' +
        '<i><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><use href="#i-check"/></svg></i>' +
        '<span>' + ui.esc(x.t) + '<em>' + ui.esc(x.d) + '</em></span></div>';
    }).join('');
  }

  function stageLabel(s) {
    var map = { idea: 'New', prioritised: 'Prioritised', sandbox: 'Sandbox', parked: 'Parked', deployed: 'Deployed', realised: 'Realised' };
    return map[s] || s;
  }

  function renderKpis() {
    var total = state.records.length;
    var fresh = state.records.filter(function (r) { return r.stage === 'idea'; }).length;
    var done = state.records.filter(function (r) { return r.stage === 'prioritised'; }).length;
    var parked = state.records.filter(function (r) { return r.stage === 'parked'; }).length;
    $('#inbox-kpis').innerHTML =
      kpi(total, 'Submissions', 'collected from colleagues', 'i-bulb') +
      kpi(fresh, 'Awaiting Triage', 'not yet scored by the panel', 'i-hourglass') +
      kpi(done, 'Prioritised', 'advanced at Gate 1', 'i-check') +
      kpi(parked, 'Parked', 'a recorded no is a healthy signal', 'i-box');
  }

  function renderFilters() {
    var groups = [
      { key: 'all', label: 'All' },
      { key: 'idea', label: 'New' },
      { key: 'prioritised', label: 'Prioritised' },
      { key: 'parked', label: 'Parked' }
    ];
    $('#ib-filters').innerHTML = groups.map(function (g) {
      var n = g.key === 'all' ? state.records.length
        : state.records.filter(function (r) { return r.stage === g.key; }).length;
      return '<button class="sbx-chip" type="button" data-stage="' + g.key + '" aria-pressed="' +
        (state.filter === g.key) + '">' + ui.esc(g.label) + ' <span class="sbx-chip-count">' + n + '</span></button>';
    }).join('');
  }

  function render() {
    renderKpis(); renderFilters();
    var list = state.records.slice();
    if (state.filter !== 'all') list = list.filter(function (r) { return r.stage === state.filter; });
    if (state.q) {
      var q = state.q.toLowerCase();
      list = list.filter(function (r) {
        return (String(r.title) + ' ' + String(r.code)).toLowerCase().indexOf(q) >= 0;
      });
    }

    $('#ib-note').innerHTML = state.records.length
      ? 'Each row is a real submission from the record store. A record cannot advance until <strong>I2</strong> is satisfied — three scores including a domain SME.'
      : '';

    if (!state.records.length) {
      $('#ib-grid').innerHTML = '<div class="ib-empty">' +
        '<p class="ib-empty-title">No ideas have been submitted yet</p>' +
        '<p class="ib-empty-note">This is the real inbox, not a fixture. Submit one from the homepage and it will appear here immediately — ' +
        'that is the whole point of the write path.</p>' +
        '<a class="btn btn-primary btn-sm" href="./index.html">Submit an idea</a></div>';
      return;
    }
    if (!list.length) { $('#ib-grid').innerHTML = '<p class="sbx-note">Nothing matches that filter.</p>'; return; }

    var cfg = R.config();
    $('#ib-grid').innerHTML = '<div class="ib-grid">' + list.map(function (r) {
      var full = r; /* the list endpoint returns a projection; scores come with the detail */
      var age = daysAgo(r.created_at);
      var overdue = r.stage === 'idea' && age !== null && age > 10;
      return '<article class="ib-card reveal" data-delay="0" data-code="' + ui.esc(r.code) + '">' +
        '<div class="ib-top"><span class="exp-code">' + ui.esc(r.code) + '</span>' +
          '<span class="ib-stage" data-stage="' + ui.esc(r.stage) + '">' + ui.esc(stageLabel(r.stage)) + '</span></div>' +
        '<h3 class="ib-title">' + ui.esc(r.title) + '</h3>' +
        '<p class="ib-problem">' + ui.esc(r.problem_statement || 'No problem statement recorded.') + '</p>' +
        '<div class="ib-meta">' +
          '<span>' + ui.esc(r.created_by || 'unattributed') + '</span>' +
          '<span>' + ui.esc(alignmentLabel(r.priority_id)) + '</span>' +
          '<span>' + (age === null ? '—' : age + 'd old') + '</span></div>' +
        '<div class="ib-progress"><span class="ib-sla" data-state="' + (overdue ? 'overdue' : 'ok') + '">' +
          (overdue ? 'Past the 10-day SLA' : 'Within SLA') + '</span></div>' +
        '<div class="exp-foot"><span class="exp-meta">' + ui.esc(r.type || '—') + '</span>' +
          '<a class="exp-link" href="./inbox.html?code=' + encodeURIComponent(r.code) + '">Open and triage ' +
          '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><use href="#i-arrow-r"/></svg></a></div>' +
      '</article>';
    }).join('') + '</div>';
    if (ui.observeReveal) ui.observeReveal();
  }

  /* ------------------------------------------------------------ workbench --- */
  function scoreRow(s) {
    var role = (R.ROLES.filter(function (r) { return r.key === s.role; })[0] || {}).label || s.role;
    return '<div class="ib-scorer">' +
      '<div class="ib-scorer-head"><span class="ib-scorer-name">' + ui.esc(s.scorer) + '</span>' +
        '<span class="ib-scorer-role" data-sme="' + (s.role === 'SME') + '">' + ui.esc(role) + '</span></div>' +
      '<div class="ib-scorer-dims">' + R.DIMENSIONS.map(function (d) {
        return '<div class="ib-dim"><span class="ib-dim-key">' + ui.esc(d.label) + '</span>' +
          '<span class="ib-dim-val">' + ui.esc(String(s[d.key] == null ? '—' : s[d.key])) + '</span></div>';
      }).join('') + '</div>' +
      (s.note ? '<p class="ib-scorer-note">' + ui.esc(s.note) + '</p>' : '') +
    '</div>';
  }

  function renderWorkbench() {
    var rec = state.current;
    var a = R.assess(rec, rec.__dup);
    var decided = rec.decision && rec.decision !== 'none';

    var scoringPanel =
      '<section class="wb-panel"><p class="wb-h">Panel scores <span class="gate2-req">three required, one a domain SME</span></p>' +
      (rec.scores && rec.scores.length
        ? '<div class="ib-scorers">' + rec.scores.map(scoreRow).join('') + '</div>'
        : '<p class="g4-required-note">No score has been recorded yet.</p>') +
      '<div class="ib-i2" data-ok="' + a.i2.satisfied + '">' +
        (a.i2.satisfied
          ? 'Invariant I2 satisfied — ' + a.i2.count + ' scores including a domain SME.'
          : 'Invariant I2 not satisfied: ' + ui.esc(a.i2.missing.join('; '))) + '</div>' +
      (decided ? '' :
        '<p class="wb-h" style="margin-top:18px">Add a score</p>' +
        '<div class="ib-score-form">' +
          '<div><label>Scorer</label><input class="wb-metric-input" id="ib-scorer" maxlength="60" placeholder="Name" /></div>' +
          '<div><label>Role</label><select class="wb-metric-input" id="ib-role">' +
            R.ROLES.map(function (r) { return '<option value="' + r.key + '">' + ui.esc(r.label) + '</option>'; }).join('') +
          '</select></div>' +
          '<div><label>Value 1–5</label><input class="wb-metric-input" id="ib-value" type="number" min="1" max="5" /></div>' +
          '<div><label>Feasibility 1–5</label><input class="wb-metric-input" id="ib-feas" type="number" min="1" max="5" /></div>' +
          '<div><label>Effort</label><select class="wb-metric-input" id="ib-effort">' +
            (R.DIMENSIONS.filter(function (d) { return d.key === 'effort'; })[0].options)
              .map(function (o) { return '<option value="' + o + '">' + o + '</option>'; }).join('') +
          '</select></div>' +
          '<div><label>Risk 1–5</label><input class="wb-metric-input" id="ib-risk" type="number" min="1" max="5" /></div>' +
          '<div><label>Confidence 1–5</label><input class="wb-metric-input" id="ib-conf" type="number" min="1" max="5" /></div>' +
        '</div>' +
        '<div class="field" style="margin-top:10px"><label>Justification <span class="gate2-req">required</span></label>' +
          '<input class="wb-metric-input" id="ib-snote" maxlength="200" placeholder="One line on why you scored it that way" /></div>' +
        '<div class="wb-actions"><span class="wb-actions-key">Panel Actions</span>' +
          '<button class="btn btn-primary btn-sm" type="button" data-action="ib-add-score">Record Score</button></div>') +
      '</section>';

    var panel = a.panel;
    var g1t = (rec.transitions || []).filter(function (t) { return t.gate === 'G1'; }).pop();
    var g1Decider = rec.decided_by || (g1t && g1t.decided_by) || null;
    var g1At = (g1t && g1t.at) || null;
    var g1Reason = (g1t && g1t.reason) || rec.reason || null;
    var decisionPanel = decided
      ? '<section class="wb-panel"><p class="wb-h">Gate 1 decision</p>' +
        '<div class="gate2-verdict" data-outcome="' + (rec.decision === 'advance' ? 'validated' : 'failed') + '">' +
          ui.esc(rec.decision === 'advance' ? 'Advanced' : 'Parked') + '</div>' +
        (a.i2.scores && a.i2.scores.length && rec.__override
          ? '<p class="ib-override" style="margin-top:12px">Overridden by the Foundry Lead</p>' : '') +
        '<div class="assessment-rows" style="margin-top:14px">' +
          '<div class="assessment-row"><span class="assessment-key">Panel average</span><span class="assessment-value">' + ui.esc(String(panel.average == null ? '—' : panel.average)) + ' of 5</span></div>' +
          '<div class="assessment-row"><span class="assessment-key">Panel verdict</span><span class="assessment-value">' + ui.esc(panel.verdict ? panel.verdict.label : '—') + '</span></div>' +
          /* The decision was recorded with a name and then never shown, so the page
             looked as though nobody had decided it. */
          '<div class="assessment-row"><span class="assessment-key">Decided by</span><span class="assessment-value" id="ib-decided-by">' + ui.esc(g1Decider || 'not recorded') + '</span></div>' +
          '<div class="assessment-row"><span class="assessment-key">Decided on</span><span class="assessment-value">' + ui.esc(g1At ? (ui.dateLong ? ui.dateLong(g1At) : g1At) : '—') + '</span></div>' +
          (g1Reason ? '<div class="assessment-row"><span class="assessment-key">Reason</span><span class="assessment-value">' + ui.esc(g1Reason) + '</span></div>' : '') +
        '</div>' +
        '<p class="wb-disclaimer">The scores above are the evidence and are never altered by a decision. ' +
          'An override changes the verdict, not the record.</p></section>'
      : '<section class="wb-panel"><p class="wb-h">Foundry Lead decision</p>' +
        '<div class="gate2-readiness" data-rec="' + (panel.verdict && panel.verdict.key === 'advance' ? 'sandbox' : 'clarify') + '">' +
          '<span class="gate2-rec-key">Panel position</span>' +
          '<span class="gate2-rec-val">' + ui.esc(panel.verdict ? panel.verdict.label : 'Not yet scored') + '</span>' +
          '<span class="gate2-rec-note">' + (panel.average == null
            ? 'Once three scores exist the panel position is calculated from them.'
            : 'Average ' + panel.average + ' of 5 across ' + panel.count + ' scores. A neutral threshold of ' + panel.threshold + ' is used, and the Lead may depart from it.') + '</span></div>' +
        '<div class="field" style="margin-top:14px"><label>Decided by <span class="gate2-req">required</span></label>' +
          '<input class="wb-metric-input" id="ib-by" maxlength="80" placeholder="Foundry Lead (DGM)" /></div>' +
        '<div class="field"><label>Reason <span class="gate2-req">required</span></label>' +
          '<textarea class="wb-textarea" id="ib-reason" rows="2" maxlength="400" placeholder="Why this decision — the audit record."></textarea></div>' +
        '<label class="ib-override-switch"><input type="checkbox" id="ib-override" />' +
          '<span><span class="ib-override-label">Override the panel</span>' +
          '<p class="ib-override-help">Use this when the decision departs from the panel result — in either direction. ' +
          'The scores are kept exactly as recorded, and the override is marked in the audit trail so it is never mistaken for a normal pass.</p></span></label>' +
        '<div class="wb-actions"><span class="wb-actions-key">Foundry Actions</span>' +
          '<button class="btn btn-primary btn-sm" type="button" data-action="ib-advance">Advance</button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="ib-park">Park</button></div>' +
        '<p class="wb-disclaimer">The system will not advance a record while I2 is unsatisfied, and an override cannot bypass that — ' +
          'it overrides the verdict, not the requirement for evidence.</p></section>';

    $('#ib-code').textContent = rec.code + ' · submitted ' + (rec.created_at || '').slice(0, 10);
    $('#ib-title-el').textContent = rec.title;
    $('#ib-body').innerHTML =
      '<div class="wb-grid"><div>' +
        /* The structured record is what the panel decides on, so the structured
           record is what the panel is shown. The author's raw paragraph sits
           underneath, folded away: it is the source of the structured fields, not
           a substitute for them. Showing only the raw text made the structuring
           step look pointless and pushed the actual brief off the screen. */
        '<section class="wb-panel"><p class="wb-h">The submission ' +
          '<span class="gate2-req">structured record</span></p>' +
          ELEMENTS.map(function (el) {
            var v = el.key === 'problem_statement' ? rec.problem_statement
              : (rec.derived || {})[el.key];
            var corrected = ((rec.derived || {}).field_corrections || {})[el.key];
            return '<div class="ib-element">' +
              '<p class="wb-sub">' + ui.esc(el.label) +
                (corrected ? ' <span class="ib-corrected">corrected by the submitter</span>' : '') + '</p>' +
              '<p class="ib-element-text">' + ui.esc(v || 'Not recorded.') + '</p></div>';
          }).join('') +
          (rec.hypothesis ? '<div class="ib-element"><p class="wb-sub">Hypothesis</p>' +
            '<p class="ib-element-text">' + ui.esc(rec.hypothesis) + '</p></div>' : '') +
          (rec.source_text
            ? '<details class="ib-source"><summary>As submitted, in the author\u2019s words</summary>' +
              '<p class="ib-scorer-note">' + ui.esc(rec.source_text) + '</p></details>'
            : '') +
          '<div class="assessment-rows" style="margin-top:16px" id="ib-identity">' +
            '<div class="assessment-row"><span class="assessment-key">Submitted by</span><span class="assessment-value">' + ui.esc(rec.created_by || 'not recorded') + '</span></div>' +
            '<div class="assessment-row"><span class="assessment-key">Priority</span><span class="assessment-value">' + ui.esc(alignmentLabel(rec.priority_id)) + '</span></div>' +
            '<div class="assessment-row"><span class="assessment-key">Type</span><span class="assessment-value">' + ui.esc(rec.type || '—') + '</span></div>' +
            '<div class="assessment-row"><span class="assessment-key">Domain</span><span class="assessment-value">' + ui.esc(rec.domain || '—') + '</span></div>' +
          '</div>' +
          (rec.identity_note
            ? '<p class="wb-disclaimer">' + ui.esc(rec.identity_note) + '</p>' : '') +
          '<div class="wb-actions"><span class="wb-actions-key">Record details</span>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-action="ib-edit-identity">Correct these</button></div>' +
          '</section>' +
        '</div><div>' +
        scoringPanel + decisionPanel +
        '</div></div>';
  }

  function readScore() {
    return {
      scorer: ($('#ib-scorer') || {}).value || '',
      role: ($('#ib-role') || {}).value || '',
      value: Number(($('#ib-value') || {}).value),
      feasibility: Number(($('#ib-feas') || {}).value),
      effort: ($('#ib-effort') || {}).value || '',
      risk: Number(($('#ib-risk') || {}).value),
      confidence: Number(($('#ib-conf') || {}).value),
      note: ($('#ib-snote') || {}).value || ''
    };
  }

  function initWorkbench() {
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-action]');
      if (!b) return;
      var a = b.getAttribute('data-action');
      if (a.indexOf('ib-') !== 0) return;

      if (a === 'ib-edit-identity') {
        var box = document.getElementById('ib-identity');
        if (!box) return;
        var rec0 = state.current;
        var cat = window.SPARKLAB_CATALOG || {};
        var prios = cat.ALIGNMENTS || [];
        var doms = cat.BUSINESS_LINES || ['WCD', 'WCF', 'WCM', 'WCE'];
        var tys = ['process', 'automation', 'analytics', 'digital_product', 'ai_model'];
        function opts(list, cur) {
          return list.map(function (x) {
            var v = typeof x === 'string' ? x : x.key, l = typeof x === 'string' ? x : x.label;
            return '<option value="' + ui.esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + ui.esc(l) + '</option>';
          }).join('');
        }
        box.innerHTML =
          '<div class="ib-edit-row"><label>Submitted by</label>' +
            '<input class="wb-metric-input" id="ib-e-by" maxlength="60" value="' + ui.esc(rec0.created_by || '') + '" placeholder="Name of the person who submitted it" /></div>' +
          '<div class="ib-edit-row"><label>Priority</label><select class="wb-metric-input" id="ib-e-prio">' + opts(prios, rec0.priority_id) + '</select></div>' +
          '<div class="ib-edit-row"><label>Type</label><select class="wb-metric-input" id="ib-e-type">' + opts(tys, rec0.type) + '</select></div>' +
          '<div class="ib-edit-row"><label>Domain</label><select class="wb-metric-input" id="ib-e-domain">' + opts(doms, rec0.domain) + '</select></div>' +
          ((rec0.scores && rec0.scores.length)
            ? '<p class="ib-override">The panel scored this against the current priority and domain. Changing either leaves that evidence stale.</p>'
            : '') +
          '<div class="wb-actions"><span class="wb-actions-key">Save</span>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-action="ib-cancel-identity">Cancel</button>' +
            '<button class="btn btn-primary btn-sm" type="button" data-action="ib-save-identity">Save</button></div>';
        return;
      }

      if (a === 'ib-cancel-identity') { renderWorkbench(); return; }

      if (a === 'ib-save-identity') {
        var by = (document.getElementById('ib-e-by') || {}).value || '';
        var next = {
          created_by: by.trim() || null,
          priority_id: (document.getElementById('ib-e-prio') || {}).value || state.current.priority_id,
          type: (document.getElementById('ib-e-type') || {}).value || state.current.type,
          domain: (document.getElementById('ib-e-domain') || {}).value || state.current.domain
        };
        patch(state.current.code, next).then(function () {
          return api('/' + encodeURIComponent(state.current.code));
        }).then(function (out) {
          state.current = out.record;
          renderWorkbench();
          ui.toast('Record details saved', next.created_by || 'no submitter recorded');
        }).catch(function (err) { ui.toast('Could not save', err.message); });
        return;
      }

      if (a === 'ib-add-score') {
        var score = readScore();
        var v = R.validateScore(score);
        if (!v.ok) { ui.toast('Cannot record that score', v.problems.join('; ')); return; }
        var scores = (state.current.scores || []).slice();
        scores.push(score);
        patch(state.current.code, { scores: scores }).then(function () {
          return api('/' + encodeURIComponent(state.current.code));
        }).then(function (out) {
          state.current = out.record;
          renderWorkbench();
          ui.toast('Score recorded', score.scorer + ' (' + score.role + ') · ' +
            [score.value, score.feasibility, score.effort, score.risk, score.confidence].join('/'));
        }).catch(function (err) { ui.toast('Could not save', err.message); });
        return;
      }

      if (a === 'ib-advance' || a === 'ib-park') {
        var key = a === 'ib-advance' ? 'advance' : 'park';
        var out2 = R.decide(state.current, {
          key: key,
          decided_by: ($('#ib-by') || {}).value || '',
          reason: ($('#ib-reason') || {}).value || '',
          override: ($('#ib-override') || {}).checked === true
        });
        if (out2.error) { ui.toast('Cannot record that decision', out2.error); return; }
        patch(state.current.code, {
          stage: out2.transition.to,
          scores: out2.patch.scores,
          decision: out2.patch.decision,
          reason: out2.decision.decision_reason,
          /* the decider was being collected and then dropped, which left every
             decision unattributed in the store */
          decided_by: out2.decision.decided_by,
          gate: 'G1'
        }).then(function () {
          state.current.stage = out2.transition.to;
          state.current.decision = out2.patch.decision;
          state.current.__override = out2.decision.override;
          renderWorkbench();
          ui.toast(out2.decision.label + (out2.decision.override ? ' (override)' : ''),
            out2.decision.decided_by + ' · ' + out2.decision.decision_reason +
            (out2.decision.override ? ' · panel said ' + out2.decision.panel_verdict : ''));
        }).catch(function (err) { ui.toast('Could not save the decision', err.message); });
        return;
      }
    });
  }

  function boot() {
    var code = new URLSearchParams(window.location.search).get('code');
    renderLegend();

    if (!code) {
      render();
      $('#ib-filters').addEventListener('click', function (e) {
        var b = e.target.closest('[data-stage]');
        if (!b) return;
        state.filter = b.getAttribute('data-stage');
        render();
      });
      var s = $('#ib-search');
      if (s) s.addEventListener('input', function () { state.q = s.value; render(); });
      var rf = $('#ib-refresh');
      if (rf) rf.addEventListener('click', function () { load().then(function () { ui.toast('Refreshed', 'Reloaded from the record store.'); }); });
      load();
      return;
    }

    api('/' + encodeURIComponent(code)).then(function (out) {
      state.current = out.record;
      document.body.classList.add('is-workbench');
      var section = $('#list');
      section.setAttribute('aria-labelledby', 'ib-title-el');
      section.innerHTML =
        '<div class="wb-head"><div><p class="eyebrow" id="ib-code"></p>' +
        '<h2 class="mp-title" id="ib-title-el" style="font-size:30px"></h2></div>' +
        '<a class="btn btn-ghost btn-sm" href="./inbox.html">Back to inbox</a></div><div id="ib-body"></div>';
      renderLegend(); renderKpis(); renderWorkbench(); initWorkbench();
    }).catch(function (err) {
      $('#list').innerHTML = '<p class="sbx-note">Could not load ' + ui.esc(code) + ': ' + ui.esc(err.message) + '</p>';
    });
  }

  if (ui.iconsReady && ui.iconsReady.then) ui.iconsReady.then(boot, boot);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
