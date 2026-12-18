/* ============================================================================
   Solution Catalog — the released records, not the demo products.

   The page, its layout and its card grid are kept. What a card says comes from the record store:
   title, CI solution, business line, owner, saving and completion date. Fields the records do not
   carry (users, locations, model confidence) are gone rather than filled with fiction.
   ============================================================================ */
(function () {
  'use strict';

  var CATS = ['DfHSE', 'Engineering Efficiency', 'Operating Model', 'SparkLab',
    'Step Change in Supply', 'Waste Elimination', '(Blanks)'];
  var state = { line: '', cat: '', q: '' };
  var ROWS = [];
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var $ = function (s) { return document.querySelector(s); };

  function savingOf(r) {
    return r.savings && r.savings.year_2026_total != null ? Number(r.savings.year_2026_total) : null;
  }
  function categoryOf(r) {
    return (r.solution && String(r.solution).trim()) || '(Blanks)';
  }
  function filterRows() {
    var q = state.q.toLowerCase();
    return ROWS.filter(function (r) {
      if (state.line && r.domain !== state.line) return false;
      if (state.cat && categoryOf(r) !== state.cat) return false;
      if (q && (String(r.title) + ' ' + String(r.owner_id || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }

  function render() {
    var grid = $('#product-grid');
    if (!grid) return;
    var rows = filterRows();
    var count = $('#result-count');
    if (count) count.innerHTML = 'Showing <b>' + rows.length + '</b> of ' + ROWS.length + ' released records';
    grid.innerHTML = rows.map(function (r) {
      var s = savingOf(r);
      return '<article class="glass product-card case-card" data-code="' + esc(r.code) + '">' +
        '<div class="product-body">' +
          '<div>' +
            '<p class="case-cat">' + esc(categoryOf(r)) + '</p>' +
            '<h3 class="product-name"><a href="./inbox.html?code=' + encodeURIComponent(r.code) + '">' +
              esc(r.title) + '</a></h3>' +
            '<p class="product-desc">' + esc(r.code) + '</p>' +
          '</div>' +
          '<div class="identity-grid identity-grid--2">' +
            '<div class="identity"><span class="identity-key">Business Line</span><span class="identity-val">' +
              esc(r.domain || '—') + '</span></div>' +
            '<div class="identity"><span class="identity-key">Stage</span><span class="identity-val">Studio</span></div>' +
            '<div class="identity"><span class="identity-key">Owner</span><span class="identity-val">' +
              esc(r.owner_id || '—') + '</span></div>' +
            '<div class="identity"><span class="identity-key">Saving 2026</span><span class="identity-val">' +
              (s == null ? '—' : esc(s.toLocaleString('en-US', { maximumFractionDigits: 2 })) + ' KUSD') + '</span></div>' +
          '</div>' +
          '<div class="product-foot">' +
            '<span class="updated">' + esc((r.savings && r.savings.year_2026_q4 == null) ? '' : '') + '</span>' +
            '<a class="btn-open" href="./inbox.html?code=' + encodeURIComponent(r.code) + '">Open record →</a>' +
          '</div>' +
        '</div>' +
      '</article>';
    }).join('');
    if (!rows.length) {
      grid.innerHTML = '<div class="glass empty-state" style="grid-column:1/-1">No released records match those filters.</div>';
    }
  }

  /* Same checkbox row the catalog already uses, so the filter panel keeps its look. */
  function chips(host, options, value, onPick) {
    if (!host) return;
    host.innerHTML = options.map(function (o) {
      return '<label class="check"><input type="checkbox" value="' + esc(o.value) + '"' +
        (o.value === value ? ' checked' : '') + '/>' +
        '<span class="box"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
        'stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><use href="#i-check-sm"/></svg></span>' +
        '<span>' + esc(o.label) + '</span></label>';
    }).join('');
    host.querySelectorAll('input').forEach(function (box) {
      box.addEventListener('change', function () {
        if (box.checked) onPick(box.value); else onPick('');
      });
    });
  }

  function apply(payload) {
      if (!payload || !Array.isArray(payload.records)) {
        /* Not signed in: the API answers 401. Show no demo products and no fake numbers - ask for a
           sign-in instead. A visitor without an account should not see the four demo solutions
           presented as the catalogue. */
        ['#featured', '#ranking', '#categories'].forEach(function (sel) {
          var sec = $(sel);
          if (sec) sec.style.display = 'none';
        });
        var g = $('#product-grid');
        if (g) g.innerHTML = '<div class="glass empty-state" style="grid-column:1/-1">' +
          'Sign in with your SLB account to see the released cases.</div>';
        return;
      }
      ROWS = payload.records.filter(function (r) {
        return r.stage === 'realised' || r.stage === 'deployed';
      });
      if (!ROWS.length) return;

      /* The demo-only sections go: the demo products, the adoption ranking, the product-type grid. */
      ['#featured', '#ranking', '#categories'].forEach(function (sel) {
        var sec = $(sel);
        if (sec) sec.style.display = 'none';
      });
      document.querySelectorAll('.filter-group').forEach(function (g) {
        if (g.querySelector('#filter-stages') || g.querySelector('#filter-alignments')) g.style.display = 'none';
      });
      var sortField = document.querySelector('.select-field');
      if (sortField) sortField.style.display = 'none';

      /* KPI strip and the intro counters are counts of real records. */
      var kpi = $('#kpi-strip');
      if (kpi) {
        var sum = ROWS.reduce(function (a, r) { return a + (savingOf(r) || 0); }, 0);
        kpi.innerHTML =
          '<article class="glass kpi-card"><span class="kpi-figure"><span class="kpi-value">' + ROWS.length +
            '</span></span><span class="kpi-label">Released cases</span></article>' +
          '<article class="glass kpi-card"><span class="kpi-figure"><span class="kpi-value">' +
            sum.toLocaleString('en-US', { maximumFractionDigits: 2 }) +
            '</span><span class="kpi-unit">KUSD</span></span><span class="kpi-label">Saving in 2026</span></article>';
      }
      var np = $('#note-products'); if (np) np.textContent = String(ROWS.length);
      var nu = $('#note-users'); if (nu) nu.parentNode.parentNode && (nu.parentNode.parentNode.style.display = 'none');
      var nl = $('#note-locations'); if (nl) nl.parentNode.parentNode && (nl.parentNode.parentNode.style.display = 'none');

      chips($('#filter-lines'), [{ value: '', label: 'All' }].concat(
        ['WCD', 'WCF', 'WCM', 'WCE'].map(function (l) { return { value: l, label: l }; })),
        state.line, function (v) { state.line = v; render(); });
      chips($('#filter-categories'), [{ value: '', label: 'All' }].concat(
        CATS.map(function (c) { return { value: c, label: c }; })),
        state.cat, function (v) { state.cat = v; render(); });

      /* Catalog.js owns the old search; clone it so the listeners go with the old element. */
      var oldSearch = $('#mp-search');
      if (oldSearch && oldSearch.parentNode) {
        var fresh = oldSearch.cloneNode(true);
        oldSearch.parentNode.replaceChild(fresh, oldSearch);
        fresh.addEventListener('input', function () { state.q = fresh.value; render(); });
      }
      render();
  }

  /* catalog.js boots its own render when the icon sprite is ready; that promise resolves after
     this file has fetched. Registering here puts our render after theirs, so the demo cards cannot
     land on top of the real ones. */
  var ui = window.SPARKLAB && window.SPARKLAB.ui;
  var go = function () {
    fetch('./api/v1/records', { headers: { accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(apply)
      .catch(function (e) {
        /* Say it out loud. Swallowing this left the demo products on screen with no hint that the
           real cards had failed to render. */
        if (window.console && console.error) console.error('catalog-records:', e);
        var rc = $('#result-count');
        if (rc) rc.textContent = 'The released cases could not be loaded (' + ((e && e.message) || 'error') + ').';
      });
  };
  if (ui && ui.iconsReady && ui.iconsReady.then) ui.iconsReady.then(go, go);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go);
  else go();
})();
