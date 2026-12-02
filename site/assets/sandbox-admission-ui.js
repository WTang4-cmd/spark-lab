/* ============================================================================
   Spark Lab — Sandbox Admission UI
   ----------------------------------------------------------------------------
   Drives the admission workflow that begins after Foundry selects
   "Move to Sandbox". Eight sections, then the Sandbox Admission Pack.

   Reuses the existing design system: .modal--foundry, .field, .btn, .level-chip,
   .gate1-rows, .sixpager. No component is redesigned here.
   ========================================================================== */
(function () {
  'use strict';

  var S = window.SPARKLAB_SANDBOX;
  var ui = window.SPARKLAB.ui;
  if (!S || !ui) return;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var state = { record: null, admission: null, pack: null, metricSeq: 0 };

  function levelChip(level) {
    var lv = String(level || 'Low');
    var tier = lv === 'High' ? '1' : lv === 'Medium' ? '2' : '3';
    return '<span class="level-chip" data-level="' + ui.esc(lv) + '" data-tier="' + tier + '">' + ui.esc(lv) + '</span>';
  }
  function dateShort(iso) {
    var d = new Date(iso);
    return isNaN(d) ? String(iso) : d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function scopeLabel(key) { return S.labelOf(S.BUSINESS_SCOPE, key); }
  function durationLabel(key) { return S.labelOf(S.DURATION, key); }

  /* ------------------------------------------------------------------ section 1 */
  function renderSummary(record) {
    var rows = [
      ['Idea Title', record.title],
      ['Business Line', record.derived ? record.derived.suggested_business_line : '—'],
      ['Foundry Recommendation', record.derived && record.derived.gate1 ? record.derived.gate1.readiness.label : '—'],
      ['Strategic Alignment', record.priority_id],
      ['Suggested Stage', record.derived ? record.derived.suggested_stage : 'Sandbox'],
      ['Owner Status', 'Unassigned — the business line manager names the pilot owner at Gate 2'],
      ['Created Date', dateShort(record.stage_entered_at || new Date().toISOString())],
      ['Innovation Code', record.code]
    ];
    $('#sbx-summary').innerHTML = rows.map(function (r) {
      return '<div class="sbx-summary-row">' +
        '<span class="sbx-summary-key">' + ui.esc(r[0]) + '</span>' +
        '<span class="sbx-summary-val">' + ui.esc(r[1] || '—') + '</span>' +
      '</div>';
    }).join('');
  }

  /* ------------------------------------------------------------------ section 3 */
  function metricRow(metric) {
    var id = ++state.metricSeq;
    var options = S.METRIC_LIBRARY.map(function (m) {
      return '<option value="' + ui.esc(m.label) + '"' +
        (metric && metric.name === m.label ? ' selected' : '') + '>' + ui.esc(m.label) + '</option>';
    }).join('');
    return '<div class="sbx-metric" data-metric-row="' + id + '">' +
      '<div class="sbx-metric-top">' +
        '<select class="sbx-metric-name" aria-label="Metric name">' + options + '</select>' +
        '<button class="sbx-remove" type="button" data-action="sbx-remove-metric" data-row="' + id + '" aria-label="Remove metric">Remove</button>' +
      '</div>' +
      '<div class="sbx-metric-fields">' +
        '<label class="sbx-mini">Baseline<input class="sbx-input sbx-baseline" type="text" maxlength="40" placeholder="e.g. 2 h/day" value="' + ui.esc((metric && metric.baseline) || '') + '" /></label>' +
        '<label class="sbx-mini">Target<input class="sbx-input sbx-target" type="text" maxlength="40" placeholder="e.g. 0.3 h/day" value="' + ui.esc((metric && metric.target) || '') + '" /></label>' +
        '<label class="sbx-mini">Unit<input class="sbx-input sbx-unit" type="text" maxlength="20" placeholder="hours" value="' + ui.esc((metric && metric.unit) || '') + '" /></label>' +
      '</div>' +
    '</div>';
  }
  function addMetric(metric) {
    $('#sbx-metrics').insertAdjacentHTML('beforeend', metricRow(metric));
  }
  function readMetrics() {
    return $$('#sbx-metrics .sbx-metric').map(function (row) {
      return {
        name: ($('.sbx-metric-name', row) || {}).value || '',
        baseline: ($('.sbx-baseline', row) || {}).value || '',
        target: ($('.sbx-target', row) || {}).value || '',
        unit: ($('.sbx-unit', row) || {}).value || ''
      };
    });
  }

  /* ------------------------------------------------------------ sections 4 + 5 */
  function renderScope() {
    $('#sbx-scope').innerHTML = S.BUSINESS_SCOPE.map(function (b) {
      return '<option value="' + ui.esc(b.key) + '"' + (b.key === 'single-team' ? ' selected' : '') + '>' + ui.esc(b.label) + '</option>';
    }).join('');
    $('#sbx-duration').innerHTML = S.DURATION.map(function (d) {
      return '<option value="' + ui.esc(d.key) + '"' + (d.key === '4-weeks' ? ' selected' : '') + '>' + ui.esc(d.label) + '</option>';
    }).join('');
  }
  function renderResources() {
    $('#sbx-resources').innerHTML = S.RESOURCE_FIELDS.map(function (f) {
      var groups = ['Low', 'Medium', 'High'].map(function (lv) {
        return '<label class="sbx-radio"><input type="radio" name="sbx-res-' + ui.esc(f.key) + '" value="' + lv + '"' +
          (lv === 'Medium' ? ' checked' : '') + ' /><span>' + lv + '</span></label>';
      }).join('');
      return '<div class="sbx-resource">' +
        '<span class="sbx-resource-key">' + ui.esc(f.label) + '</span>' +
        '<span class="sbx-radio-group">' + groups + '</span>' +
      '</div>';
    }).join('');
  }
  function readResources() {
    var out = {};
    S.RESOURCE_FIELDS.forEach(function (f) {
      var picked = $('input[name="sbx-res-' + f.key + '"]:checked');
      out[f.key] = picked ? picked.value : 'Low';
    });
    return out;
  }

  /* --------------------------------------------------------- sections 6 + 7 */
  function readAnswers() {
    return {
      hypothesis: ($('#sbx-hypothesis') || {}).value || '',
      smallest_experiment: ($('#sbx-smallest') || {}).value || '',
      metrics: readMetrics(),
      business_scope: ($('#sbx-scope') || {}).value || 'single-team',
      duration: ($('#sbx-duration') || {}).value || '4-weeks',
      resources: readResources()
    };
  }
  function refreshAssessment() {
    if (!state.record) return null;
    var admission = S.buildAdmission(state.record, readAnswers());
    state.admission = admission;

    $('#sbx-readiness').innerHTML = S.DIMENSIONS.map(function (d) {
      var got = admission.readiness[d.key];
      return '<div class="gate1-row" title="' + ui.esc(d.label + ': ' + got.note + ' — ' + d.question) + '">' +
        '<span class="gate1-row-key">' + ui.esc(d.label) + '</span>' +
        levelChip(got.level) +
      '</div>';
    }).join('');

    var rec = admission.recommendation;
    $('#sbx-recommendation').innerHTML =
      '<span class="readiness-value" data-readiness="' + ui.esc(rec.key) + '">' + ui.esc(rec.label) + '</span>' +
      '<span class="readiness-note">' + ui.esc(rec.reason) + '</span>';
    return admission;
  }

  /* ------------------------------------------------------- counters + limits */
  function refreshHypothesisCount() {
    var v = ($('#sbx-hypothesis') || {}).value || '';
    var el = $('#sbx-hypothesis-count');
    if (!el) return;
    el.textContent = v.trim().length + ' / 50';
    el.classList.toggle('is-met', v.trim().length >= 50);
  }

  /* ------------------------------------------------------------ the pack view */
  function renderPack(admission) {
    var pack = S.buildPack(admission);
    state.pack = pack;
    $('#sbx-pack-code').textContent = pack.code + ' · sandbox admission pack';
    $('#sbx-pack-title').textContent = pack.title;
    $('#sbx-pack-body').innerHTML = pack.sections.map(function (sec, i) {
      return '<section class="sixpager-section">' +
        '<h3 class="sixpager-h"><span class="sixpager-num">' + (i + 1) + '</span>' + ui.esc(sec.title) + '</h3>' +
        sec.body.map(function (p) { return '<p class="sixpager-p">' + ui.esc(p) + '</p>'; }).join('') +
        (sec.list ? '<ul class="sixpager-list">' + sec.list.map(function (li) {
          return '<li>' + ui.esc(li) + '</li>';
        }).join('') + '</ul>' : '') +
      '</section>';
    }).join('');
  }

  /* -------------------------------------------------------------------- steps */
  function showStep(id) {
    ['#foundry-intake', '#foundry-progress', '#foundry-result', '#foundry-sparkcard-view',
     '#foundry-sixpager', '#sandbox-admission', '#sandbox-pack'].forEach(function (sel) {
      var el = $(sel);
      if (el) el.hidden = (sel !== id);
    });
    var modal = $('.modal--foundry');
    if (modal) modal.scrollTop = 0;
  }

  /* ------------------------------------------------------------------- events */
  function init() {
    var modal = $('#idea-modal');
    if (!modal) return;

    /* live readiness as the pilot is defined */
    modal.addEventListener('input', function (e) {
      if (!state.record) return;
      if (e.target && e.target.id === 'sbx-hypothesis') refreshHypothesisCount();
      if (e.target && e.target.closest && e.target.closest('#sandbox-admission')) refreshAssessment();
    });
    modal.addEventListener('change', function (e) {
      if (!state.record) return;
      if (e.target && e.target.closest && e.target.closest('#sandbox-admission')) refreshAssessment();
    });

    modal.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-action]');
      if (!btn) return;
      var action = btn.getAttribute('data-action');
      if (action.indexOf('sbx-') !== 0) return;

      if (action === 'sbx-add-metric') { addMetric(); refreshAssessment(); return; }
      if (action === 'sbx-remove-metric') {
        var row = btn.closest('.sbx-metric');
        var all = $$('#sbx-metrics .sbx-metric');
        if (all.length <= 1) {
          /* keep at least one row, but clear it */
          $$('input', row).forEach(function (i) { i.value = ''; });
        } else if (row) {
          row.remove();
        }
        refreshAssessment();
        return;
      }
      if (action === 'sbx-back') { showStep('#sandbox-admission'); return; }
      if (action === 'sbx-print') { window.print(); return; }
      if (action === 'sbx-restart') { open(state.record); return; }

      var admission = state.admission || refreshAssessment();

      if (action === 'sbx-submit') {
        var answers = readAnswers();
        if (String(answers.hypothesis || '').trim().length < 50) {
          ui.toast('Pilot definition incomplete', 'What are we trying to prove? needs at least 50 characters.');
          var h = $('#sbx-hypothesis'); if (h) h.focus();
          return;
        }
        if (!String(answers.smallest_experiment || '').trim()) {
          ui.toast('Pilot definition incomplete', 'Name the smallest experiment that would prove the hypothesis.');
          var sm = $('#sbx-smallest'); if (sm) sm.focus();
          return;
        }
        if (!answers.metrics.filter(function (m) { return String(m.name || '').trim() && String(m.target || '').trim(); }).length) {
          ui.toast('Success metric required', 'At least one metric needs a name and a target before the pilot can be reviewed.');
          return;
        }
        renderPack(admission);
        /* hand the admitted pilot to the Sandbox workbench so it shows up as a
           live experiment rather than ending the flow at the pack */
        if (window.SPARKLAB_SANDBOX_PILOT) window.SPARKLAB_SANDBOX_PILOT.admit(admission);
        showStep('#sandbox-pack');
        ui.toast('Submitted for sandbox review',
          admission.code + ' · recommendation: ' + admission.recommendation.label +
          '. Business line manager sign-off at Gate 2 is still required.');
        return;
      }

      if (action === 'sbx-revision') {
        ui.toast('Revision requested',
          (admission ? admission.recommendation.reason : 'The pilot definition needs another pass.') +
          ' The record stays in Sandbox Admission until it is revised.');
        return;
      }

      if (action === 'sbx-return') {
        ui.toast('Returned to Foundry',
          (state.record ? state.record.code + ' · ' + state.record.title : 'The idea') +
          ' goes back to Foundry. No experiment is committed.');
        return;
      }
    });
  }

  /* ------------------------------------------------------------------- entry */
  /* Called by the Foundry Review Pack's "Move to Sandbox" action. */
  function open(record) {
    state.record = record;
    state.admission = null;
    state.pack = null;
    $('#sbx-code').textContent = (record && record.code ? record.code : '') + ' · from Foundry';

    renderSummary(record);
    renderScope();
    renderResources();
    $('#sbx-metrics').innerHTML = '';
    state.metricSeq = 0;
    addMetric({ name: 'Hours Saved' });

    /* prefill the hypothesis from the Foundry problem statement where useful */
    var h = $('#sbx-hypothesis');
    if (h) h.value = '';
    var sm = $('#sbx-smallest');
    if (sm) sm.value = '';
    refreshHypothesisCount();
    refreshAssessment();
    showStep('#sandbox-admission');
  }

  window.SPARKLAB_SANDBOX_UI = { open: open, state: state, showStep: showStep, readAnswers: readAnswers };

  function boot() { init(); }
  if (ui.iconsReady && ui.iconsReady.then) ui.iconsReady.then(boot, boot);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
