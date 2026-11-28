/* ============================================================================
   Spark Lab — Model registry
   ----------------------------------------------------------------------------
   I6 says an AI model carries a model card reviewed within 180 days, and Gate 4
   refuses an approval without one. Refusal is only half a rule: without a view,
   the first time anyone learns a card is stale is when a gate says no, which is
   the worst moment to find out.

   Two things this page refuses to do:

   1. Invent a card. A record that is not an AI model is counted, not listed - the
      page says "9 records, none of them AI models" rather than showing nine empty
      rows.
   2. Decide the rule itself. The 180 days and the four required fields come from
      `gate4.js`, the same module the gate uses; the state below is that module's
      grading, rendered.
   ========================================================================== */
(function () {
  'use strict';

  var ui = window.SPARKLAB.ui || {};
  function esc(v) { return ui.esc ? ui.esc(v) : String(v === null || v === undefined ? '' : v); }
  function toast(t, b) { if (ui.toast) ui.toast(t, b); }
  var $ = function (s) { return document.querySelector(s); };

  var STATE = {
    current:   { label: 'Current',        cls: 'is-ok',      note: 'reviewed inside the 180-day limit' },
    due_soon:  { label: 'Review due',     cls: 'is-warn',    note: 'inside 180 days, but the review date is near' },
    stale:     { label: 'Stale',          cls: 'is-bad',     note: 'beyond 180 days, or never reviewed' },
    incomplete:{ label: 'Incomplete',     cls: 'is-bad',     note: 'missing a field I6 requires' },
    missing:   { label: 'No card',        cls: 'is-bad',     note: 'an AI model with no model card at all' }
  };

  var state = { filter: 'attention', payload: null };

  function ageBar(m) {
    if (m.age_days === null || m.age_days === undefined) return '';
    var max = m.max_age_days || 180;
    var pct = Math.max(0, Math.min(100, Math.round((m.age_days / max) * 100)));
    var cls = m.state === 'stale' ? 'is-bad' : (pct > 83 ? 'is-warn' : 'is-ok');
    return '<span class="mdl-age">' +
      '<span class="mdl-age-bar"><i class="' + cls + '" style="width:' + pct + '%"></i></span>' +
      '<span class="mdl-age-text">' + (m.age_days === 0 ? 'today' : m.age_days + 'd') + ' of ' + max + '</span>' +
    '</span>';
  }

  function row(m) {
    var s = STATE[m.state] || { label: m.state, cls: '', note: '' };
    var bits = [];
    if (m.approved_by) bits.push('approved by ' + esc(m.approved_by));
    if (m.outside_estate) bits.push(m.egress_recorded ? 'outside estate, egress recorded' : 'outside estate, no egress assessment');
    if (m.missing && m.missing.length) bits.push('missing: ' + m.missing.join(', '));

    return '<tr class="mdl-row ' + (s.cls || '') + '">' +
      '<td class="mdl-name"><b>' + esc(m.title) + '</b><span class="mdl-code">' + esc(m.code) + '</span></td>' +
      '<td><span class="mdl-state ' + (s.cls || '') + '">' + esc(s.label) + '</span></td>' +
      '<td>' + ageBar(m) + '<span class="mdl-reviewed">' +
        (m.last_reviewed_at ? 'reviewed ' + esc(String(m.last_reviewed_at).slice(0, 10)) : 'never reviewed') +
      '</span></td>' +
      '<td class="mdl-bits">' + (bits.length ? esc(bits.join(' · ')) : '<span class="mdl-muted">' + esc(s.note) + '</span>') + '</td>' +
      '<td class="mdl-action"><a class="btn btn-ghost btn-sm" href="./gate4.html">Open Gate 4</a></td>' +
    '</tr>';
  }

  function renderKpis(p) {
    var s = p.summary || {};
    var tiles = [
      { n: s.registered, label: 'Registered models', note: 'records that are AI models or carry a card' },
      { n: s.current, label: 'Current', note: 'card reviewed inside ' + (s.max_age_days || 180) + ' days' },
      { n: s.stale + s.incomplete + s.missing, label: 'Needing action', note: 'stale, incomplete or absent' },
      { n: s.due_soon, label: 'Review due', note: 'inside the limit, review date near' },
      { n: s.not_required, label: 'Not AI models', note: 'no card required by I6' }
    ];
    $('#mdl-kpis').innerHTML = tiles.map(function (t) {
      return '<div class="kpi-card">' +
        '<span class="kpi-num">' + esc(String(t.n === undefined ? 0 : t.n)) + '</span>' +
        '<span class="kpi-label">' + esc(t.label) + '</span>' +
        '<span class="kpi-note">' + esc(t.note) + '</span>' +
      '</div>';
    }).join('');
    var max = $('#mdl-max-age');
    if (max && s.max_age_days) max.textContent = String(s.max_age_days);
  }

  function render() {
    var p = state.payload || { models: [], summary: {} };
    renderKpis(p);

    var list = p.models || [];
    var shown = state.filter === 'all'
      ? list
      : list.filter(function (m) { return m.state !== 'current'; });

    if (!list.length) {
      $('#mdl-list').innerHTML =
        '<p class="mdl-empty">No model is registered yet. ' +
        (p.summary && p.summary.records
          ? 'The store holds ' + p.summary.records + ' record' + (p.summary.records === 1 ? '' : 's') +
            ', none of them an AI model.'
          : 'The store is empty.') +
        ' A record appears here when its type is <code>ai_model</code>, or when a Gate 4 decision attaches a model card to it.</p>';
    } else if (!shown.length) {
      $('#mdl-list').innerHTML = '<p class="mdl-empty">Every registered model has a current card. Nothing to review today.</p>';
    } else {
      $('#mdl-list').innerHTML =
        '<table class="mdl-table">' +
          '<thead><tr><th>Model</th><th>State</th><th>Card age</th><th>Evidence</th><th></th></tr></thead>' +
          '<tbody>' + shown.map(row).join('') + '</tbody>' +
        '</table>';
    }

    $('#mdl-note').innerHTML = state.filter === 'attention'
      ? 'Showing only what needs attention. Switch to <b>All</b> to see the current ones too.'
      : 'Showing every registered model, current or not.';
  }

  function load() {
    fetch('./api/v1/models', { headers: { accept: 'application/json' } })
      .then(function (res) {
        return res.json().then(function (json) {
          if (!res.ok) {
            var err = new Error((json && (json.detail || json.error)) || ('HTTP ' + res.status));
            throw err;
          }
          return json;
        });
      })
      .then(function (payload) { state.payload = payload; render(); })
      .catch(function (err) {
        $('#mdl-list').innerHTML = '<p class="mdl-empty">The registry could not be read: ' + esc(err.message) + '</p>';
      });
  }

  function boot() {
    if (!$('#mdl-list')) return;
    document.addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('[data-mdl-filter]') : null;
      if (!btn) return;
      ev.preventDefault();
      state.filter = btn.getAttribute('data-mdl-filter');
      Array.prototype.forEach.call(document.querySelectorAll('[data-mdl-filter]'), function (b) {
        b.classList.toggle('is-on', b === btn);
      });
      render();
    });
    load();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
