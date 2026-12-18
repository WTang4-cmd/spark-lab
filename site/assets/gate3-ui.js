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
  if (!G || !ui) return;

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

  /* Gate 3 reviews what the Sandbox produced. That is a record (its experiments and readings),
     not an experiment kept in this browser. */
  var RECORDS = [];

  function loadRecords() {
    if (!window.fetch) return Promise.resolve();
    return fetch('./api/v1/records', { headers: { accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (payload) {
        if (!payload || !Array.isArray(payload.records)) return;
        var wanted = payload.records.filter(function (r) {
          return r.stage === 'sandbox' || r.stage === 'validated';
        });
        return Promise.all(wanted.map(function (r) {
          return fetch('./api/v1/records/' + encodeURIComponent(r.code), { headers: { accept: 'application/json' } })
            .then(function (x) { return x.ok ? x.json() : null; })
            .then(function (b) { return b && b.record; })
            .catch(function () { return null; });
        })).then(function (list) { RECORDS = list.filter(Boolean); });
      })
      .catch(function () { RECORDS = []; });
  }

  function fromRecord(rec) {
    var exps = Array.isArray(rec.experiments) ? rec.experiments : [];
    var closed = exps.filter(function (e) { return e && e.closed_at; }).pop() || exps.slice().pop() || null;
    var runs = (closed && Array.isArray(closed.runs)) ? closed.runs : [];
    var kpis = Array.isArray(rec.kpis) ? rec.kpis : [];
    var readings = Array.isArray(rec.readings) ? rec.readings : [];
    var before = {}, after = {};
    kpis.forEach(function (k) {
      before[k.name] = k.baseline;
      var mine = readings.filter(function (r) { return r && r.kpi_id === k.id; });
      if (mine.length) after[k.name] = mine[mine.length - 1].value;
    });
    var d = rec.derived || {};
    var experiment = {
      code: rec.code, name: rec.title, business_line: rec.domain, alignment: rec.priority_id,
      hypothesis: rec.hypothesis || '',
      smallest_experiment: (closed && closed.smallest_experiment) || d.smallest_experiment || '',
      business_scope_label: d.business_scope || '',
      duration_label: d.duration || ''
    };
    var validation = {
      test_runs: runs, metrics_before: before, metrics_after: after,
      reproducibility: d.reproducibility || {},
      peer_review_state: d.peer_review_state || 'not_reviewed'
    };
    return { experiment: experiment, validation: validation };
  }

  function queueItems() {
    return RECORDS.map(function (rec) {
      var parts = fromRecord(rec);
      var a = G.assess(parts.experiment, parts.validation);
      return {
        code: rec.code, name: rec.title, isExample: false, exp: parts.experiment, rec: rec,
        business_line: rec.domain, alignment: rec.priority_id,
        scope: parts.experiment.business_scope_label, duration: parts.experiment.duration_label,
        hypothesis: rec.hypothesis || '', smallest: parts.experiment.smallest_experiment,
        validation: parts.validation, assessment: a,
        decided: rec.stage === 'validated',
        state: rec.stage === 'validated' ? 'validated'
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
    $('#g3-note').innerHTML = (list.length
        ? '<strong>' + list.length + (list.length === 1 ? ' result' : ' results') + '</strong> came out of the Sandbox' +
          (list.length === 1 ? ' and is' : ' and are') + ' waiting at Gate 3. '
        : 'No pilot has reached Gate 3 yet. A result appears here when its record is at stage <strong>sandbox</strong>. ') +
      'Gate 3 enforces one thing: a result cannot reach <em>validated</em> unless somebody else could repeat it, ' +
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

  /* A heading with a mark: the page had five uppercase labels in a row and nothing to tell them
     apart at a glance. */
  function headed(text, iconName, note) {
    /* A div, not a p: a <details> inside a <p> is invalid and the browser closes the paragraph, so
       the help mark was thrown out of the heading and rendered on its own line below it. */
    return '<div class="wb-h wb-h-row"><span class="wb-h-icon">' + ui.icon(iconName, 15, 1.7) + '</span>' +
      '<span>' + ui.esc(text) + '</span>' +
      (note ? '<details class="g2-help"><summary aria-label="What this is">?</summary><p>' + note + '</p></details>' : '') +
      '</div>';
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
      '</tr>';
    }).join('') : '<tr><td colspan="4" class="g3-empty">No run recorded</td></tr>';

    /* Read, not typed. The baseline was fixed at Gate 2 and the reading was recorded during the
       experiment; a reviewer typing either of them would be rewriting the evidence. */
    var beforeAfter = Object.keys(v.metrics_before || {});
    var metricRows = beforeAfter.length ? beforeAfter.map(function (k) {
      return '<tr><td>' + ui.esc(k) + '</td>' +
        '<td>' + ui.esc(v.metrics_before[k]) + '</td>' +
        '<td><strong>' + ui.esc((v.metrics_after || {})[k] || '—') + '</strong></td></tr>';
    }).join('') : '';

    var decided = !!v.decision;
    var decisionPanel = decided
      ? '<section class="wb-panel"><p class="wb-h">Validation recorded</p>' +
          '<div class="gate2-verdict" data-outcome="' + (v.decision === 'validate' ? 'validated' : 'running') + '">' + ui.esc(v.decision_label) + '</div>' +
          '<div class="assessment-rows" style="margin-top:14px">' +
            '<div class="assessment-row"><span class="assessment-key">Outcome</span><span class="assessment-value">' + ui.esc(v.outcome) + '</span></div>' +
            '<div class="assessment-row"><span class="assessment-key">Recorded by the owner</span><span class="assessment-value">' + ui.esc(v.decided_by) + '</span></div>' +
            '<div class="assessment-row"><span class="assessment-key">Validated by</span><span class="assessment-value">' + ui.esc(v.reviewed_by) + '</span></div>' +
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
      : '<section class="wb-panel">' + headed('Gate 3 decision', 'i-shield') +
          '<div class="gate2-readiness" data-rec="' + ui.esc(a.recommendation.key) + '">' +
            '<span class="gate2-rec-key">Spark Lab readiness</span>' +
            '<span class="gate2-rec-val">' + ui.esc(a.recommendation.label) + '</span>' +
            '<span class="gate2-rec-note">' + ui.esc(a.recommendation.reason) + '</span></div>' +
          (a.i3_satisfied ? '' : '<p class="g3-blocker">Nothing says where the material is or how somebody else would repeat it, so the result cannot be checked yet.</p>') +
          /* Two names, because the person who ran it and the person who validates it are
             different roles: the owner records the result, the COORD or CIC validates it. */
          inputRow('Who ran it <span class="gate2-req">required</span>', 'id="g3-owner" maxlength="80" placeholder="Name"', '') +
          inputRow('Validated by — COORD or CIC <span class="gate2-req">required</span>', 'id="g3-reviewer" maxlength="80" title="Whoever validates cannot be the person who ran the experiment: a result signed by its own owner is not checked by anyone." placeholder="the validator, not the owner"') +
          /* Peer review and HSE were two more dropdowns asking what "Validated by" already
             answers: the validator signs the page, and HSE is the OIC's question at Gate 5 - said here, so
             nobody looks for the field and concludes it was forgotten. */

          '<div class="field"><label>Reason <span class="gate2-req">required</span></label>' +
            '<textarea class="wb-textarea" id="g3-reason" rows="2" maxlength="400" placeholder="Why this decision — the audit record."></textarea></div>' +
          '<div class="wb-actions"><span class="wb-actions-key">Gate 3 Actions</span>' +
            '<button class="btn btn-primary btn-sm" type="button" data-action="g3-validate">Record Validation</button>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-action="g3-rerun">Require A Rerun</button>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-action="g3-reopen">Return To Sandbox</button>' +
          '</div>' +
          '<p class="wb-disclaimer">Validation deploys nothing. It records that the result can be checked.</p>' +
          '</section>';

    $('#g3-name').textContent = it.name;
    $('#g3-code').textContent = it.code + (it.isExample ? ' · example experiment' : ' · live experiment');
    $('#g3-body').innerHTML =
      '<div class="wb-grid"><div>' +
        '<section class="wb-panel">' + headed('What was tested', 'i-target') +
          '<p class="wb-hyp">' + ui.esc(it.hypothesis) + '</p>' +
          '<p class="wb-sub">Smallest proving experiment</p>' +
          '<p class="wb-smallest">' + ui.esc(it.smallest || '—') + '</p>' +
          '<div class="assessment-rows">' +
            '<div class="assessment-row"><span class="assessment-key">Business Line</span><span class="assessment-value">' + ui.esc(it.business_line || '—') + '</span></div>' +
            '<div class="assessment-row"><span class="assessment-key">Scope</span><span class="assessment-value">' + ui.esc(it.scope || '—') + '</span></div>' +
            '<div class="assessment-row"><span class="assessment-key">Ops-facing</span><span class="assessment-value">' + (a.ops_facing ? 'Yes — HSE is checked at Gate 5 by the OIC' : 'No') + '</span></div>' +
          '</div></section>' +

        '<section class="wb-panel">' + headed('Runs', 'i-flask', 'Repetition is what makes a result reproducible: one passing run is evidence of one run.') +
          '<table class="g3-table"><thead><tr><th>Params</th><th>Outcome</th><th>Duration</th><th></th></tr></thead>' +
          '<tbody id="g3-runs">' + runRows + '</tbody></table>' +
          /* No "Add run" here. A run is something the person who ran the experiment records;
             if the reviewer could add one, "validation" would mean signing your own evidence. */
          (runRows ? '' : '<p class="sbx-note">No run has been recorded. The person who ran the experiment ' +
            'adds them on the experiment page; they arrive here, they are not typed here.</p>') +
        '</section>' +

        '<section class="wb-panel">' + headed('Repeatable by someone else', 'i-layers', 'Nobody who was not in the room can check the result unless it says where the material is and what to do with it.') +
          inputRow('Where the material is', 'id="g3-where" maxlength="200" ' +
            'placeholder="job folder, report number, or a link"', repro.where) +
          inputRow('How to repeat it', 'id="g3-how" maxlength="600" ' +
            'placeholder="which data, which steps, which indicator to check"', repro.how) +
          '<div class="wb-actions" style="margin-top:16px">' +
            '<button class="btn btn-primary btn-sm" type="button" data-action="g3-save">Save Evidence</button>' +
          '</div>' +
        '</section>' +

        (metricRows ? '<section class="wb-panel">' + headed('Before and after', 'i-chart', 'The baseline was fixed at Gate 2; the after figure is the reading recorded while the experiment ran. Neither is typed here.') +
          '<table class="g3-table"><thead><tr><th>Metric</th><th>Before</th><th>After</th></tr></thead><tbody>' +
          metricRows + '</tbody></table>' +
          '</section>' : '') +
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
    var prevV = (state.item.validation || {});
    return {
      test_runs: runs,
      metrics_before: prevV.metrics_before || {},
      metrics_after: Object.assign({}, prevV.metrics_after || {}, after),
      reproducibility: {
        where: ($('#g3-where') || {}).value || '',
        how: ($('#g3-how') || {}).value || ''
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
        /* The record is where evidence has to live: a reproducibility note kept in sessionStorage
           is not something a second reviewer can read. Merged into record.derived. */
        var rec = state.item.rec || {};
        var derived = Object.assign({}, rec.derived || {}, {
          reproducibility: v.reproducibility, peer_review_state: v.peer_review_state
        });
        fetch('./api/v1/records/' + encodeURIComponent(state.item.code), {
          method: 'PATCH', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ derived: derived })
        }).then(function (r) {
          if (r.ok) { rec.derived = derived; ui.toast('Evidence saved', 'Reproducibility recorded on ' + state.item.code + '.'); }
          else ui.toast('Saved here only', 'The record refused the evidence (' + r.status + ').');
        }).catch(function () { ui.toast('Saved here only', 'The server did not answer.'); });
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
        /* A validation is a stage move on the record (sandbox -> validated, gate G3). The server
           checks the exit conditions itself, so its refusal is shown rather than swallowed. */
        if (res.decision === 'validate') {
          fetch('./api/v1/records/' + encodeURIComponent(state.item.code), {
            method: 'PATCH', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ stage: 'validated', gate: 'G3', reason: res.reason, decision: res })
          }).then(function (r) { return r.json().then(function (b) { return { ok: r.ok, status: r.status, b: b }; }); })
            .then(function (out) {
              if (out.ok) {
                state.item.rec = out.b.record || state.item.rec;
                ui.toast('Record validated', state.item.code + ' is now at validated.');
              } else {
                ui.toast('The record kept it in the sandbox',
                  (out.b && (out.b.detail || out.b.error)) || ('server said ' + out.status));
              }
            }).catch(function () { ui.toast('The record did not answer', 'The validation is recorded in this browser only.'); });
        }
        return;
      }
    });
  }

  function boot() {
    loadRecords().then(bootNow, bootNow);
  }

  function bootNow() {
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
    state.exp = found.exp;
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
