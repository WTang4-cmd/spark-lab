/* ============================================================================
   Spark Lab — Administration rendering.
   Reads and writes through admin.js. The weights shown are the ones the Gate 1
   engine actually uses, so this surface cannot misrepresent the system.
   ========================================================================== */
(function () {
  'use strict';

  var A = window.SPARKLAB_ADMIN;
  var ui = window.SPARKLAB.ui;
  if (!A || !ui) return;

  var $ = function (s) { return document.querySelector(s); };
  var draft = null;

  function currentDraft() {
    if (!draft) draft = A.readConfig();
    return draft;
  }

  /* ------------------------------------------------------- gate 1 weights -- */
  function renderWeights() {
    var cfg = currentDraft();
    var v = A.validateGate1(cfg.gate1_weights);
    var total = Math.round(v.sum * 1000) / 10;

    $('#ad-total').innerHTML =
      '<span class="ad-total-key">Total</span>' +
      '<span class="ad-total-val" data-ok="' + (v.ok ? '1' : '0') + '">' + total + '%</span>';

    $('#ad-weights').innerHTML = cfg.gate1_weights.map(function (d) {
      var pctWeight = Math.round(d.weight * 1000) / 10;
      return '<div class="ad-weight">' +
        '<div class="ad-weight-head">' +
          '<span class="ad-weight-label">' + ui.esc(d.label) + '</span>' +
          '<span class="ad-weight-value" data-weight-for="' + ui.esc(d.key) + '">' + pctWeight + '%</span>' +
        '</div>' +
        '<input type="range" min="0" max="60" step="5" value="' + Math.round(d.weight * 100) + '" ' +
          'data-weight-range="' + ui.esc(d.key) + '" aria-label="' + ui.esc(d.label + ' weight') + '" />' +
        '<p class="ad-weight-note">' + ui.esc(d.question) + '</p>' +
      '</div>';
    }).join('');

    var rv = currentDraft().gate1_review || { required_scores: 3, require_sme: false };
    var rev = A.validateGate1Review ? A.validateGate1Review(rv) : { ok: true, problems: [] };
    var note = $('#weights-note');
    note.innerHTML = (rev.ok ? '' :
      '<strong>Panel quorum is invalid.</strong> ' + ui.esc(rev.problems.join(' · ')) + '<br />') + (v.ok
      ? '<strong>These are the weights the Gate 1 engine uses.</strong> Gate 1 grades each dimension High, Medium or Low by explicit ' +
        'rule, so changing a weight changes the stated priority of a dimension, not a computed score — and no numeric score is ever ' +
        'displayed, per the Gate 1 definition.'
      : '<strong>Weights must total 100%.</strong> ' + ui.esc(v.problems.join(' · ')));
    note.innerHTML += '<div class="ad-field" style="margin-top:14px;max-width:320px">' +
      '<label class="ad-field-label" for="ad-required-scores">Required panel scores (I2)</label>' +
      '<input id="ad-required-scores" class="wb-metric-input" type="number" min="1" max="9" data-gate1-review="required_scores" value="' + Number(rv.required_scores) + '" />' +
      '<p class="ad-field-note">I2 requires at least 3. Lowering it changes the invariant, not just a setting.</p></div>' +
      '<label class="g4-toggle" style="max-width:320px"><input type="checkbox" data-gate1-review="require_sme"' + (rv.require_sme ? ' checked' : '') + ' /> One assigned seat must score it</label>';
  }

  /* ---------------------------------------------------------- gate 2 ------ */
  var GATE2_FIELDS = [
    { key: 'admission_window_weeks', label: 'Admission window (weeks)', note: 'The §7.3 question — "can we test this in six weeks?"' },
    { key: 'marginal_overrun_weeks', label: 'Marginal overrun (weeks)', note: 'Beyond this, an overrun is graded Low rather than a judgement call.' },
    { key: 'sla_days', label: 'Decision SLA (days)', note: 'The §7.2 target for a decision on a prioritised idea.' }
  ];

  function renderGate2() {
    var cfg = currentDraft();
    $('#ad-gate2').innerHTML = GATE2_FIELDS.map(function (f) {
      return '<div class="ad-field">' +
        '<label class="ad-field-label" for="ad-' + ui.esc(f.key) + '">' + ui.esc(f.label) + '</label>' +
        '<input id="ad-' + ui.esc(f.key) + '" class="wb-metric-input" type="number" min="1" max="120" ' +
          'data-gate2="' + ui.esc(f.key) + '" value="' + Number(cfg.gate2[f.key]) + '" />' +
        '<p class="ad-field-note">' + ui.esc(f.note) + '</p>' +
      '</div>';
    }).join('');
  }

  function renderTaxonomy() {
    var cfg = currentDraft();
    $('#ad-taxonomy').innerHTML =
      '<div class="ad-axes">' +
        '<p class="ad-axes-key">Business lines (fixed keys)</p>' +
        '<p class="ad-axes-vals">' + cfg.axes.business_lines.map(ui.esc).join(' · ') + '</p>' +
      '</div>' +
      cfg.axes.alignments.map(function (a) {
        return '<div class="ad-field">' +
          '<label class="ad-field-label" for="ad-align-' + ui.esc(a.key) + '">' + ui.esc(a.key) + '</label>' +
          '<input id="ad-align-' + ui.esc(a.key) + '" class="wb-metric-input" type="text" maxlength="60" ' +
            'data-alignment="' + ui.esc(a.key) + '" value="' + ui.esc(a.label) + '" />' +
          '<p class="ad-field-note">' + ui.esc(a.note || '') + '</p>' +
        '</div>';
      }).join('');
  }

  function renderAudit() {
    var log = A.readAudit();
    if (!log.length) {
      $('#ad-audit').innerHTML = '<p class="impact-lede">No configuration change has been recorded yet. ' +
        'Every change made here is appended with what changed, from what, and by whom.</p>';
      return;
    }
    $('#ad-audit').innerHTML =
      '<ol class="ad-audit">' + log.slice().reverse().map(function (e) {
        return '<li class="ad-audit-row">' +
          '<span class="ad-audit-when">' + ui.esc(new Date(e.at).toLocaleString('en-US', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) + '</span>' +
          '<span class="ad-audit-area">' + ui.esc(e.area) + '</span>' +
          '<span class="ad-audit-what">' + ui.esc(e.field) + '</span>' +
          '<span class="ad-audit-change"><code>' + ui.esc(String(e.from)) + '</code> → <code>' + ui.esc(String(e.to)) + '</code></span>' +
          '<span class="ad-audit-by">' + ui.esc(e.changed_by || 'unattributed') + '</span>' +
        '</li>';
      }).join('') + '</ol>';
  }

  /* ---------------------------------------------------------------- events -- */
  function collect() {
    var weights = Array.prototype.map.call(document.querySelectorAll('[data-weight-range]'), function (r) {
      return { key: r.getAttribute('data-weight-range'), weight: Number(r.value) / 100 };
    });
    var gate2 = {};
    Array.prototype.forEach.call(document.querySelectorAll('[data-gate2]'), function (i) {
      gate2[i.getAttribute('data-gate2')] = Number(i.value);
    });
    var alignments = Array.prototype.map.call(document.querySelectorAll('[data-alignment]'), function (i) {
      return { key: i.getAttribute('data-alignment'), label: i.value };
    });
    var review = { required_scores: Number((document.getElementById('ad-required-scores') || {}).value || 3) };
    var smeBox = document.querySelector('[data-gate1-review="require_sme"]');
    /* Falls back to false like everything else here: a missing control must not switch a
       requirement back on, and the default is that the assignment matrix decides who scores. */
    review.require_sme = smeBox ? smeBox.checked : false;
    return { gate1_weights: weights, gate1_review: review, gate2: gate2, axes: { alignments: alignments } };
  }

  function init() {
    document.addEventListener('input', function (e) {
      var t = e.target;
      if (t && t.hasAttribute && t.hasAttribute('data-weight-range')) {
        var out = t.parentNode.querySelector('[data-weight-for="' + t.getAttribute('data-weight-range') + '"]');
        if (out) out.textContent = (Number(t.value)) + '%';
        /* update the total live so an invalid split is obvious before saving */
        var weights = Array.prototype.map.call(document.querySelectorAll('[data-weight-range]'), function (r) {
          return { key: r.getAttribute('data-weight-range'), weight: Number(r.value) / 100 };
        });
        var v = A.validateGate1(weights);
        var totalEl = $('.ad-total-val');
        if (totalEl) {
          totalEl.textContent = (Math.round(v.sum * 1000) / 10) + '%';
          totalEl.setAttribute('data-ok', v.ok ? '1' : '0');
        }
      }
    });

    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-action]');
      if (!b) return;
      var a = b.getAttribute('data-action');
      if (a === 'ad-save') {
        var by = ($('#ad-by') || {}).value || '';
        if (!String(by).trim()) {
          ui.toast('Cannot save', 'A configuration change must name who made it. That is the audit trail.');
          return;
        }
        var res = A.apply(collect(), String(by).trim());
        if (!res.ok) {
          ui.toast('Cannot save that configuration', res.problems.join(' · '));
          return;
        }
        if (!res.applied.length) {
          ui.toast('Nothing changed', 'The configuration already matches what you entered.');
          return;
        }
        draft = null;
        renderWeights(); renderGate2(); renderTaxonomy(); renderAudit();
        /* The engines read this from the server. Saying "saved" before the server
           has accepted would be the same lie the page told when it wrote to
           session storage. */
        var summary = res.applied.length + ' change' + (res.applied.length === 1 ? '' : 's') +
          ' applied and attributed to ' + by.trim() + '.';
        if (res.save && res.save.then) {
          res.save.then(function () { ui.toast('Configuration saved', summary); })
            .catch(function (err) {
              /* Nothing is in force if the server refused it, so the tab stops
                 showing it. A page that keeps displaying a rejected rule is the
                 reason this change exists. */
              if (A.discardLocal) A.discardLocal();
              renderWeights(); renderGate2(); renderTaxonomy(); renderAudit();
              ui.toast('Not applied', 'The server refused it: ' + err.message);
            });
        } else {
          ui.toast('Configuration saved', summary);
        }
        return;
      }
      if (a === 'ad-reset') {
        var who = ($('#ad-by') || {}).value || '';
        if (!String(who).trim()) {
          ui.toast('Cannot restore', 'Restoring defaults must also name who made the change.');
          return;
        }
        var restored = A.reset(String(who).trim());
        draft = null;
        renderWeights(); renderGate2(); renderTaxonomy(); renderAudit();
        if (restored && restored.save && restored.save.then) {
          restored.save.then(function () { ui.toast('Defaults restored', 'The engines are back on the published Gate definitions.'); })
            .catch(function (err) {
              if (A.discardLocal) A.discardLocal();
              renderWeights(); renderGate2(); renderTaxonomy(); renderAudit();
              ui.toast('Not restored', 'The server refused it: ' + err.message);
            });
        } else {
          ui.toast('Defaults restored', 'The engines are back on the published Gate definitions.');
        }
        return;
      }
    });
  }

  function boot() {
    renderWeights();
    renderGate2();
    renderTaxonomy();
    renderAudit();
    init();
  }

  if (ui.iconsReady && ui.iconsReady.then) ui.iconsReady.then(boot, boot);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
