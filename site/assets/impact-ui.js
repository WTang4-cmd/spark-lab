/* ============================================================================
   Spark Lab — Impact Cockpit rendering.
   All figures come from impact.js so the cockpit, the catalogue and the homepage
   cannot drift apart.
   ========================================================================== */
(function () {
  'use strict';

  var I = window.SPARKLAB_IMPACT;
  var ui = window.SPARKLAB.ui;
  if (!I || !ui) return;

  var $ = function (s) { return document.querySelector(s); };

  function money(v) {
    if (v >= 1000000) return '$' + (v / 1000000).toFixed(2).replace(/\.00$/, '') + 'M';
    if (v >= 1000) return '$' + Math.round(v / 1000) + 'K';
    return '$' + v;
  }
  function hours(v) {
    return v >= 1000 ? (v / 1000).toFixed(1).replace(/\.0$/, '') + 'K' : String(v);
  }
  function pct(v) { return Math.round(v * 100) + '%'; }

  /* ------------------------------------------------------- contract tiles --- */
  function renderKpis() {
    var host = $('#impact-kpis');
    if (!host) return;
    host.innerHTML = I.contractMetrics().map(function (k) {
      return '<article class="glass kpi-card reveal" data-delay="0">' +
        '<span class="kpi-icon">' + ui.icon(k.icon, 18, 1.6) + '</span>' +
        '<span class="kpi-figure">' +
          '<span class="kpi-value">' + ui.esc(k.display) + '</span>' +
          '<span class="kpi-unit">' + ui.esc(k.unit) + '</span>' +
        '</span>' +
        '<span class="kpi-label">' + ui.esc(k.label) + '</span>' +
        '<span class="kpi-note">' + ui.esc(k.note) + '</span>' +
      '</article>';
    }).join('');
    if (ui.observeReveal) ui.observeReveal(host);
  }

  /* ------------------------------------------------------------- priority --- */
  function renderPriority() {
    var rows = I.byPriority();
    $('#impact-priority').innerHTML = rows.map(function (r) {
      var w = Math.max(2, Math.round(r.share * 100));
      return '<article class="impact-prio">' +
        '<div class="impact-prio-head">' +
          '<span class="impact-prio-name">' + ui.esc(r.label) + '</span>' +
          '<span class="impact-prio-value">' + ui.esc(money(r.value)) + '</span>' +
        '</div>' +
        '<div class="impact-bar"><span class="impact-bar-fill" style="width:' + w + '%"></span></div>' +
        '<div class="impact-prio-meta">' +
          '<span>' + r.listings + ' listing' + (r.listings === 1 ? '' : 's') + '</span>' +
          '<span>' + ui.esc(hours(r.hours)) + ' hours saved</span>' +
          '<span>' + ui.esc(String(r.users)) + ' users</span>' +
          '<span class="impact-prio-share">' + pct(r.share) + ' of value</span>' +
        '</div>' +
        '<p class="impact-prio-note">' + ui.esc(r.note) + '</p>' +
      '</article>';
    }).join('');

    var b = I.VALUE_BASIS.attributed;
    $('#basis-note').innerHTML = '<strong>' + ui.esc(b.label) + '.</strong> ' + ui.esc(b.note);
  }

  /* ------------------------------------------------------------------ mix --- */
  function renderMix() {
    var mix = I.funnel().portfolio;
    $('#impact-mix').innerHTML =
      '<p class="impact-lede">' + ui.esc(mix.note) + '</p>' +
      mix.rows.map(function (r) {
        var w = Math.max(1, Math.round(r.share * 100));
        return '<div class="impact-row">' +
          '<div class="impact-row-head">' +
            '<span class="impact-row-label">' + ui.esc(r.label) + '</span>' +
            '<span class="impact-row-count">' + r.count + '</span>' +
          '</div>' +
          '<div class="impact-bar"><span class="impact-bar-fill" style="width:' + w + '%"></span></div>' +
        '</div>';
      }).join('');

    var lines = I.byBusinessLine();
    var max = Math.max.apply(null, lines.map(function (l) { return l.value; }).concat([1]));
    $('#impact-lines').innerHTML = lines.map(function (l) {
      var w = Math.max(2, Math.round((l.value / max) * 100));
      return '<div class="impact-row">' +
        '<div class="impact-row-head">' +
          '<span class="impact-row-label">' + ui.esc(l.key) + '</span>' +
          '<span class="impact-row-count">' + ui.esc(money(l.value)) + ' · ' + l.listings + '</span>' +
        '</div>' +
        '<div class="impact-bar"><span class="impact-bar-fill" style="width:' + w + '%"></span></div>' +
      '</div>';
    }).join('');
  }

  /* -------------------------------------------------------------- funnel ---- */
  function renderFunnel() {
    var s = I.funnel().session;
    if (s.empty) {
      $('#impact-funnel').innerHTML = '<p class="impact-lede">' + ui.esc(s.note) + '</p>' +
        s.rows.map(function (r) {
          return '<div class="impact-row impact-row--empty">' +
            '<div class="impact-row-head">' +
              '<span class="impact-row-label">' + ui.esc(r.label) + '</span>' +
              '<span class="impact-row-count">0</span>' +
            '</div>' +
            '<div class="impact-bar"><span class="impact-bar-fill" style="width:0%"></span></div>' +
          '</div>';
        }).join('');
    } else {
      $('#impact-funnel').innerHTML = '<p class="impact-lede">' + ui.esc(s.note) + '</p>' +
        s.rows.map(function (r) {
          var w = Math.max(1, Math.round(r.share * 100));
          return '<div class="impact-row">' +
            '<div class="impact-row-head">' +
              '<span class="impact-row-label">' + ui.esc(r.label) + '</span>' +
              '<span class="impact-row-count">' + r.count + '</span>' +
            '</div>' +
            '<div class="impact-bar"><span class="impact-bar-fill" style="width:' + w + '%"></span></div>' +
          '</div>';
        }).join('');
    }
  }

  function renderDiscipline() {
    var k = I.killDiscipline();
    var r = I.reuseMultiplier();
    var s = I.slaCompliance();
    var c = I.cycleTime();

    var blocks = [
      { label: 'Kill discipline', value: k.decided ? pct(k.rate) : '—',
        note: k.decided ? k.parked + ' of ' + k.decided + ' decisions parked' : 'no Gate 2 decision recorded yet' },
      { label: 'Reuse multiplier', value: pct(r.rate),
        note: r.listings + ' of ' + r.total + ' products are available to reuse rather than rebuild' },
      { label: 'Gate 2 SLA', value: s.decided ? pct(s.rate) : '—',
        note: s.decided ? s.within + ' of ' + s.decided + ' decided within ' + s.target_days + ' days' : 'no decision recorded yet' },
      { label: 'Cycle time', value: 'Not instrumented',
        note: c.note }
    ];

    $('#impact-discipline').innerHTML = blocks.map(function (b) {
      return '<div class="impact-stat">' +
        '<div class="impact-stat-head">' +
          '<span class="impact-stat-label">' + ui.esc(b.label) + '</span>' +
          '<span class="impact-stat-value">' + ui.esc(b.value) + '</span>' +
        '</div>' +
        '<p class="impact-stat-note">' + ui.esc(b.note) + '</p>' +
      '</div>';
    }).join('') +
    (k.reasons.length
      ? '<div class="impact-reasons"><p class="wb-h">Why things were parked</p>' +
        k.reasons.map(function (x) {
          return '<p class="impact-reason"><strong>' + ui.esc(x.code) + '</strong> — ' + ui.esc(x.reason) +
            ' <span class="impact-reason-by">' + ui.esc(x.by) + '</span></p>';
        }).join('') + '</div>'
      : '');

    $('#gap-note').innerHTML = '<strong>Not yet instrumented.</strong> Stage durations are not recorded, so median and p90 ' +
      'cycle time cannot be reported. The cockpit says so rather than showing a figure it cannot support.';
  }

  /* --------------------------------------------------- reconciliation ------- */
  function renderRecon() {
    var r = I.reconciliation();
    $('#impact-recon').innerHTML =
      '<div class="impact-recon-grid">' +
        '<div class="impact-recon-col">' +
          '<span class="impact-recon-key">' + ui.esc(I.VALUE_BASIS.contract.label) + '</span>' +
          '<span class="impact-recon-val">' + ui.esc(money(r.contract_total)) + '</span>' +
          '<span class="impact-recon-detail">' + ui.esc(money(r.contract_cost)) + ' cost reduction + ' +
            ui.esc(money(r.contract_revenue)) + ' revenue enabled</span>' +
        '</div>' +
        '<div class="impact-recon-col">' +
          '<span class="impact-recon-key">' + ui.esc(I.VALUE_BASIS.attributed.label) + '</span>' +
          '<span class="impact-recon-val">' + ui.esc(money(r.attributed_total)) + '</span>' +
          '<span class="impact-recon-detail">summed across ' + I.byPriority().reduce(function (n, x) { return n + x.listings; }, 0) + ' listings</span>' +
        '</div>' +
        '<div class="impact-recon-col impact-recon-col--delta">' +
          '<span class="impact-recon-key">Difference</span>' +
          '<span class="impact-recon-val">' + ui.esc(money(Math.abs(r.difference))) + '</span>' +
          '<span class="impact-recon-detail">' + (r.difference >= 0 ? 'attributed exceeds validated' : 'validated exceeds attributed') + '</span>' +
        '</div>' +
      '</div>' +
      '<p class="impact-recon-explain">' + ui.esc(r.explain) + '</p>';
  }

  function boot() {
    renderKpis();
    renderPriority();
    renderMix();
    renderFunnel();
    renderDiscipline();
    renderRecon();
  }

  if (ui.iconsReady && ui.iconsReady.then) ui.iconsReady.then(boot, boot);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
