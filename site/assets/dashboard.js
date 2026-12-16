/* ============================================================================
   Dashboard — counts from the record store.

   Two rules govern this page:

   1. Every panel states its own sample size. A chart of four records looks as
      convincing as a chart of four hundred, so the count is printed rather than
      implied.
   2. No trend line. A line needs history; a few submissions over a few weeks
      would read as growth. The panel says so instead of drawing one.
   ========================================================================== */
(function () {
  var ui = window.SPARKLAB.ui;
  var CAT = window.SPARKLAB_CATALOG || {};
  var RECORDS = [];
  var state = { line: '', priority: '' };

  var PALETTE = ['#1750C8', '#3B82F6', '#7BA8F0'];

  /* The record stage enum from the store, which is a different taxonomy from the
     product stages used by the catalogue (foundry / sandbox / studio). The client
     had no label map for this one, so an earlier version silently found no match
     and drew nothing. Order matters: it is the order work travels. */
  var RECORD_STAGES = [
    { key: 'idea',          label: 'Idea' },
    { key: 'prioritised',   label: 'Prioritised' },
    { key: 'sandbox',       label: 'Sandbox' },
    { key: 'validated',     label: 'Validated' },
    { key: 'productising',  label: 'Production' },
    { key: 'deployed',      label: 'Deployed' },
    { key: 'realised',      label: 'Realised' },
    { key: 'parked',        label: 'Parked' },
    { key: 'rejected',      label: 'Rejected' }
  ];

  function esc(s) { return ui && ui.esc ? ui.esc(s) : String(s); }

  /* ---------------------------------------------------------------- source */
  function load() {
    return fetch('./api/v1/records', { headers: { accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('server responded ' + r.status); return r.json(); })
      .then(function (out) { RECORDS = (out && out.records) || []; })
      .catch(function () { RECORDS = []; });
  }

  /* --------------------------------------------------------------- helpers */
  function visible() {
    return RECORDS.filter(function (r) {
      if (state.line && (r.domain || '') !== state.line) return false;
      if (state.priority && (r.priority_id || '') !== state.priority) return false;
      return true;
    });
  }

  function countBy(list, keyFn) {
    var out = {};
    list.forEach(function (r) {
      var k = keyFn(r) || '(not set)';
      out[k] = (out[k] || 0) + 1;
    });
    return out;
  }

  function labelFor(map, key) {
    var hit = (map || []).filter(function (x) { return x.key === key; })[0];
    return hit ? hit.label : (key || '(not set)');
  }

  /* ------------------------------------------------------------------ bars */
  function bars(host, rows, emptyText) {
    if (!rows.length) { host.innerHTML = '<p class="dh-empty">' + esc(emptyText) + '</p>'; return; }
    var max = Math.max.apply(null, rows.map(function (r) { return r.value; })) || 1;
    host.innerHTML = rows.map(function (r) {
      var pct = Math.round((r.value / max) * 100);
      return '<div class="dh-bar-row' + (r.value === 0 ? ' dh-bar-zero' : '') + '">' +
        '<span class="dh-bar-label" title="' + esc(r.label) + '">' + esc(r.label) + '</span>' +
        '<span class="dh-bar-track"><span class="dh-bar-fill" style="width:' + (r.value === 0 ? 0 : Math.max(pct, 4)) + '%"></span></span>' +
        '<span class="dh-bar-value">' + r.value + '</span>' +
      '</div>';
    }).join('');
  }

  /* ----------------------------------------------------------------- donut */
  function donut(svg, legendHost, rows, total) {
    var R = 46, C = 2 * Math.PI * R;
    var parts = '', offset = 0;
    if (!total) {
      parts = '<circle cx="60" cy="60" r="' + R + '" fill="none" stroke="rgba(37,99,235,.12)" stroke-width="16"/>';
    } else {
      rows.forEach(function (r, i) {
        var frac = r.value / total;
        var len = frac * C;
        parts += '<circle cx="60" cy="60" r="' + R + '" fill="none" stroke="' + PALETTE[i % PALETTE.length] +
          '" stroke-width="16" stroke-dasharray="' + len + ' ' + (C - len) + '" ' +
          'stroke-dashoffset="' + (-offset) + '" transform="rotate(-90 60 60)"><title>' +
          esc(r.label) + ': ' + r.value + '</title></circle>';
        offset += len;
      });
    }
    parts += '<text class="dh-donut-total" x="60" y="58" text-anchor="middle">' + (total || 0) + '</text>' +
             '<text class="dh-donut-label" x="60" y="72" text-anchor="middle">records</text>';
    svg.innerHTML = parts;

    legendHost.innerHTML = rows.map(function (r, i) {
      return '<li><span class="dh-swatch" style="background:' + PALETTE[i % PALETTE.length] + '"></span>' +
        esc(r.label) + '<b>' + r.value + '</b></li>';
    }).join('');
  }

  /* --------------------------------------------------------------- filters */
  function chipRow(host, options, activeKey, onPick) {
    host.innerHTML = options.map(function (o) {
      return '<button class="dh-chip" type="button" aria-pressed="' + (o.key === activeKey) + '" ' +
        'data-key="' + esc(o.key) + '">' + esc(o.label) + '</button>';
    }).join('');
    host.querySelectorAll('.dh-chip').forEach(function (b) {
      b.addEventListener('click', function () { onPick(b.getAttribute('data-key')); });
    });
  }

  /* ---------------------------------------------------------------- render */
  function render() {
    var rows = visible();
    var n = rows.length;

    document.getElementById('dh-count').textContent =
      n === RECORDS.length
        ? n + ' record' + (n === 1 ? '' : 's')
        : n + ' of ' + RECORDS.length + ' records';

    // stage, in the order work travels, not alphabetically
    var byStage = countBy(rows, function (r) { return r.stage; });
    var known = RECORD_STAGES.map(function (x) { return x.key; });
    var stageRows = RECORD_STAGES
      .filter(function (x) { return byStage[x.key]; })
      .map(function (x) { return { label: x.label, value: byStage[x.key] }; });
    /* A stage the store knows but this list predates must still be shown rather
       than silently dropped. */
    Object.keys(byStage).forEach(function (k) {
      if (known.indexOf(k) < 0) stageRows.push({ label: k, value: byStage[k] });
    });
    bars(document.getElementById('dh-stage'), stageRows, 'No records in this filter.');
    document.getElementById('dh-stage-note').textContent =
      'Counted from ' + n + ' record' + (n === 1 ? '' : 's') + '. Nothing is estimated.';

    // priority — a donut, because the parts are a share of one total
    var byPriority = countBy(rows, function (r) { return r.priority_id; });
    var priorityRows = (CAT.ALIGNMENTS || []).map(function (a, i) {
      return { label: a.label, value: byPriority[a.key] || 0 };
    }).filter(function (r) { return r.value > 0; });
    donut(document.getElementById('dh-priority-donut'),
          document.getElementById('dh-priority-legend'),
          priorityRows, n);
    document.getElementById('dh-priority-note').textContent =
      priorityRows.length
        ? 'Share of ' + n + ' record' + (n === 1 ? '' : 's') + '.'
        : 'No records in this filter.';

    // business line
    var byLine = countBy(rows, function (r) { return r.domain; });
    var lineRows = (CAT.BUSINESS_LINES || []).map(function (l) {
      return { label: l, value: byLine[l] || 0 };
    });
    bars(document.getElementById('dh-line'), lineRows, 'No business lines configured.');
    document.getElementById('dh-line-note').textContent =
      'Counted from ' + n + ' record' + (n === 1 ? '' : 's') + '. A line with zero is shown rather than hidden.';

    /* Solution: what kind of work. Imported CI records carry it; older records do not. */
    var bySolution = countBy(rows, function (r) {
      return r.solution || '(not recorded)';
    });
    var solutionRows = Object.keys(bySolution).sort(function (a, b) { return bySolution[b] - bySolution[a]; })
      .map(function (k) { return { label: k, value: bySolution[k] }; });
    bars(document.getElementById('dh-solution'), solutionRows, 'No records in this filter.');
    document.getElementById('dh-solution-note').textContent =
      'Counted from ' + n + ' record' + (n === 1 ? '' : 's') + '.';

    /* Saving: only the numbers the records actually carry. Imported CI projects have a 2026 and a
       2027 figure; nothing is extrapolated. */
    var sum26 = 0, sum27 = 0, withSaving = 0;
    rows.forEach(function (r) {
      var sv = r.savings;
      if (!sv) return;
      sum26 += Number(sv.year_2026_total) || 0;
      sum27 += Number(sv.year_2027) || 0;
      withSaving += 1;
    });
    var fmt = function (v) { return v.toLocaleString('en-US', { maximumFractionDigits: 2 }); };
    document.getElementById('dh-saving').innerHTML =
      '<div class="dh-saving-row"><b>' + fmt(sum26) + '</b><span>KUSD saved in 2026</span></div>' +
      '<div class="dh-saving-row"><b>' + fmt(sum27) + '</b><span>KUSD expected in 2027</span></div>';
    document.getElementById('dh-saving-note').textContent =
      withSaving + ' of ' + n + ' record' + (n === 1 ? '' : 's') + ' carry a saving figure.';

    /* The five records with the largest 2026 saving. */
    var topRows = rows.filter(function (r) { return r.savings && Number(r.savings.year_2026_total); })
      .sort(function (a, b) { return Number(b.savings.year_2026_total) - Number(a.savings.year_2026_total); })
      .slice(0, 5)
      .map(function (r) {
        return { label: r.title || r.code, value: Number(r.savings.year_2026_total) };
      });
    bars(document.getElementById('dh-top'), topRows, 'No record carries a saving figure.');
    document.getElementById('dh-top-note').textContent =
      topRows.length ? 'KUSD in 2026, from the records with a saving figure.' : '';
  }

  /* ------------------------------------------------------------------ boot */
  function boot() {
    var lineHost = document.getElementById('dh-f-line');
    var prioHost = document.getElementById('dh-f-priority');
    if (!lineHost || !prioHost) return;

    var lineOpts = [{ key: '', label: 'All' }].concat(
      (CAT.BUSINESS_LINES || []).map(function (l) { return { key: l, label: l }; }));
    var prioOpts = [{ key: '', label: 'All' }].concat(
      (CAT.ALIGNMENTS || []).map(function (a) { return { key: a.key, label: a.label }; }));

    function wire() {
      chipRow(lineHost, lineOpts, state.line, function (k) { state.line = k; wire(); render(); });
      chipRow(prioHost, prioOpts, state.priority, function (k) { state.priority = k; wire(); render(); });
      render();
    }

    document.getElementById('dh-reset').addEventListener('click', function () {
      state.line = ''; state.priority = ''; wire();
    });

    load().then(wire);
  }

  if (ui && ui.iconsReady && ui.iconsReady.then) ui.iconsReady.then(boot, boot);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
