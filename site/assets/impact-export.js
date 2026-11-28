/* ============================================================================
   Spark Lab — Impact export
   ----------------------------------------------------------------------------
   The cockpit displays; this puts the same figures somewhere they can be sent
   to somebody. Two outputs, because they answer different questions:

     · Excel — the numbers, as numbers, so a reader can re-total them.
     · Print — the page itself, for a PDF that looks like the page.

   TWO RULES, carried over from the cockpit (§7.5 contract):

   1. One source. Every figure comes from window.SPARKLAB_IMPACT, the module the
      page renders from. Nothing is recomputed here, so an export can never
      disagree with the screen it was taken from.
   2. Every number keeps its basis. The workbook carries what each column means,
      which of the two value totals it belongs to, and what is *not* measured —
      because a spreadsheet with no provenance is exactly the artefact that gets
      forwarded, misread, and quoted back at a review.

   The live record store is exported alongside, clearly separated: the cockpit
   describes the catalogue read model; the store is the authoritative records.
   They are different populations and are never merged into one total.
   ========================================================================== */
(function () {
  'use strict';

  var I = window.SPARKLAB_IMPACT;
  var X = window.SPARKLAB_XLSX;
  var ui = window.SPARKLAB.ui || {};

  function toast(title, body) {
    if (ui.toast) ui.toast(title, body);
  }
  function esc(value) {
    return ui.esc ? ui.esc(value) : String(value === null || value === undefined ? '' : value);
  }

  /* -------------------------------------------------------------- format --- */
  function money(v) {
    var n = Number(v) || 0;
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
    if (Math.abs(n) >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
    return '$' + n.toFixed(0);
  }
  function pct(v) { return (Math.round((Number(v) || 0) * 1000) / 10) + '%'; }
  function num(v) { return Number(v || 0).toLocaleString(); }
  function moneyCell(v) { return { value: Number(v) || 0, type: 'money' }; }
  function pctCell(v) { return { value: Number(v) || 0, type: 'pct' }; }
  function note(text) { return { value: text, type: 'note' }; }
  function section(text) { return { value: text, type: 'note' }; }

  function dayString(d) {
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function stampString(d) {
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return dayString(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  /* --------------------------------------------------------------- sheets -- */
  var PROVENANCE = {
    contract: 'Approved value contract (§5.4) — the figure the DGM approved; finance-validated where the tile says so.',
    attributed: 'Attributed value per listing — the catalogue read model. Broader than the contract figure, and not added to it.',
    store: 'Record store — the live records, as served by /api/v1/records.',
    session: 'Recorded in this browser session (Gate 2 decisions). Not seeded examples.'
  };

  function summarySheet() {
    var K = I.contractMetrics();
    var recon = I.reconciliation();
    var reuse = I.reuseMultiplier();
    var kill = I.killDiscipline();
    var sla = I.slaCompliance();
    var cycle = I.cycleTime();
    var mix = I.funnel().portfolio;

    var rows = [
      [section('Contract metrics — the five headline figures')],
      [section('')]
    ];

    K.forEach(function (k) {
      var type = k.unit === 'Cost Reduction' || k.unit === 'Revenue Enabled' ? 'money' : null;
      rows.push([
        k.label || k.key,
        type ? moneyCell(k.value) : k.value,
        k.display,
        k.unit,
        k.note,
        PROVENANCE.contract
      ]);
    });

    rows.push([section('')]);
    rows.push([section('Portfolio and discipline')]);
    rows.push([
      'Products in the portfolio (catalogue + pipeline)', mix.rows[0].count, num(mix.rows[0].count), 'listings',
      mix.note, PROVENANCE.contract
    ]);
    rows.push([
      'In Sandbox experimentation', mix.rows[1].count, num(mix.rows[1].count), 'listings',
      'Sandbox and Cognitive Studio are parallel engines; these are counts, not a conversion.', PROVENANCE.attributed
    ]);
    rows.push([
      'Deployed and available for adoption', mix.rows[2].count, num(mix.rows[2].count), 'listings',
      'Listed in the Solution Catalog.', PROVENANCE.attributed
    ]);
    rows.push([
      'Reuse multiplier', pctCell(reuse.rate), pct(reuse.rate), 'share of portfolio',
      reuse.listings + ' of ' + reuse.total + ' products are consumable by another team rather than bespoke.', PROVENANCE.attributed
    ]);
    rows.push([
      'Gate 2 decisions recorded', kill.decided, num(kill.decided), 'decisions',
      'Admitted ' + kill.admitted + ' · parked ' + kill.parked + ' · deferred ' + kill.deferred + '.', PROVENANCE.session
    ]);
    rows.push([
      'Kill rate', pctCell(kill.rate), pct(kill.rate), 'share of decisions',
      'A recorded no is a healthy signal, not a failure: capacity is released and the reason is kept.', PROVENANCE.session
    ]);
    rows.push([
      'Gate 2 decisions inside the ' + sla.target_days + '-day SLA',
      pctCell(sla.rate), pct(sla.rate), 'share',
      sla.within + ' of ' + sla.decided + ' recorded decisions.', PROVENANCE.session
    ]);
    rows.push([
      'Median / p90 cycle time', 'not instrumented', 'not instrumented', '—',
      cycle.note, PROVENANCE.session
    ]);
    rows.push([section('')]);
    rows.push([section('Two totals, two meanings')]);
    rows.push([
      'Contract total (cost reduction + revenue)', moneyCell(recon.contract_total), money(recon.contract_total), 'USD',
      'Sum of the two contract figures.', PROVENANCE.contract
    ]);
    rows.push([
      'Attributed value, all listings', moneyCell(recon.attributed_total), money(recon.attributed_total), 'USD',
      'Sum of the value attributed to each listing on adoption.', PROVENANCE.attributed
    ]);
    rows.push([
      'Difference', moneyCell(recon.difference), money(recon.difference), 'USD',
      recon.explain, 'Both'
    ]);

    return {
      name: 'Summary',
      freeze: true,
      columns: [
        { header: 'Metric', width: 42 },
        { header: 'Value', width: 15 },
        { header: 'As displayed', width: 15 },
        { header: 'Unit', width: 18 },
        { header: 'What it measures', width: 60, type: 'note' },
        { header: 'Basis', width: 62, type: 'note' }
      ],
      rows: rows
    };
  }

  function prioritySheet() {
    var rows = I.byPriority();
    var totalListings = rows.reduce(function (s, r) { return s + r.listings; }, 0);
    var totalValue = rows.reduce(function (s, r) { return s + r.value; }, 0);
    var totalHours = rows.reduce(function (s, r) { return s + r.hours; }, 0);
    var totalUsers = rows.reduce(function (s, r) { return s + r.users; }, 0);

    return {
      name: 'By priority',
      columns: [
        { header: 'Strategic priority', width: 30 },
        { header: 'Listings', width: 10 },
        { header: 'Attributed value (USD)', width: 22, type: 'money' },
        { header: 'Hours saved', width: 12 },
        { header: 'Users', width: 10 },
        { header: 'Share of attributed value', width: 22, type: 'pct' },
        { header: 'What it stands for', width: 60, type: 'note' }
      ],
      rows: rows.map(function (r) {
        return [r.label, r.listings, r.value, r.hours, r.users, r.share, r.note || ''];
      }).concat([
        null,
        ['Total across priorities', totalListings, totalValue, totalHours, totalUsers, totalValue ? 1 : 0,
          note('Attributed value, not the contract total. ' + PROVENANCE.attributed)]
      ])
    };
  }

  function businessLineSheet() {
    var rows = I.byBusinessLine();
    return {
      name: 'By business line',
      columns: [
        { header: 'Business line', width: 18 },
        { header: 'Listings', width: 10 },
        { header: 'Attributed value (USD)', width: 22, type: 'money' },
        { header: 'Counted', width: 60, type: 'note' }
      ],
      rows: rows.map(function (r) {
        return [r.label, r.listings, r.value, 'One listing can serve more than one business line, so it is counted once per line.'];
      }).concat([
        null,
        [note('These rows do not add up to the portfolio total, by design: a listing serving two lines appears in both. ' + PROVENANCE.attributed)]
      ])
    };
  }

  function stageSheet() {
    var rows = I.byStage();
    return {
      name: 'By stage',
      freeze: true,
      columns: [
        { header: 'Lifecycle stage', width: 26 },
        { header: 'Listings', width: 10 },
        { header: 'Attributed value (USD)', width: 22, type: 'money' },
        { header: 'Basis', width: 70, type: 'note' }
      ],
      rows: rows.map(function (r) {
        return [r.label, r.listings, r.value, PROVENANCE.attributed];
      })
    };
  }

  function flowSheet() {
    var all = I.funnel();
    var kill = I.killDiscipline();

    var rows = [
      [section('Portfolio mix — where the products sit today')]
    ];
    all.portfolio.rows.forEach(function (r) {
      rows.push(['Portfolio', r.label, r.count, pctCell(r.share), all.portfolio.note]);
    });
    rows.push([section('')]);
    rows.push([section('Recorded flow this session — transitions, not seeded examples')]);
    all.session.rows.forEach(function (r) {
      rows.push(['This session', r.label, r.count, pctCell(r.share), r.gate ? 'Recorded at ' + r.gate + '.' : '']);
    });
    rows.push(['This session', 'Note', null, null, all.session.note]);
    rows.push([section('')]);
    rows.push([section('Parked — every recorded no, with its reason')]);
    if (!kill.reasons.length) {
      rows.push(['Parked', 'None recorded', 0, pctCell(0), 'Nothing has been parked in this session.']);
    } else {
      kill.reasons.forEach(function (r) {
        rows.push(['Parked', r.code, 1, null, r.reason]);
      });
    }

    return {
      name: 'Flow',
      columns: [
        { header: 'View', width: 16 },
        { header: 'Item', width: 46 },
        { header: 'Count', width: 10 },
        { header: 'Share', width: 12, type: 'pct' },
        { header: 'Note / reason', width: 70, type: 'note' }
      ],
      rows: rows
    };
  }

  function notesSheet() {
    var bases = I.VALUE_BASIS || {};
    var rows = [
      [section('Where every figure came from')]
    ];
    Object.keys(bases).forEach(function (key) {
      rows.push([bases[key].label, bases[key].note]);
    });
    rows.push(['Record store', PROVENANCE.store]);
    rows.push(['Session decisions', PROVENANCE.session]);
    rows.push([section('')]);
    rows.push([section('What this workbook is, and is not')]);
    rows.push(['Source page', 'Impact Cockpit — /impact.html of this deployment']);
    rows.push(['Generated', stampString(new Date())]);
    rows.push(['Generated by', 'this browser session, from the same modules the page renders from']);
    rows.push(['Figures', 'No figure is recomputed for the export. If a figure is wrong here, it is wrong on the page too — which is the point.']);
    rows.push(['Not measured', 'Cycle time per stage: stage durations are not recorded yet, so no median or p90 is reported. The page and this sheet both say so rather than estimating.']);
    rows.push(['Seeded vs observed', 'The homepage projection labels each figure observed or seeded. The contract metrics above are the approved (seeded) programme figures; the portfolio and session rows are derived from the catalogue read model and this session.']);
    rows.push(['Two totals', 'The contract total and the attributed total measure different things and are deliberately not reconciled into one number. Do not add them.']);

    return {
      name: 'Notes',
      freeze: false,
      columns: [
        { header: 'Item', width: 26 },
        { header: 'Statement', width: 110, type: 'note' }
      ],
      rows: rows
    };
  }

  /* The store is fetched, not assumed: the cockpit is a read model, and a reader
     of the export is entitled to see the records underneath it. If the session is
     not signed in the sheet says so instead of showing an empty table, because an
     empty table reads as "no records". */
  function storeSheet() {
    return fetch('./api/v1/records', { headers: { accept: 'application/json' } })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (body) {
        var records = (body && (body.records || body)) || [];
        if (!Array.isArray(records)) records = Object.keys(records).map(function (k) { return records[k]; });
        var rows = records.map(function (r) {
          return [
            r.code || '', r.title || '', r.stage || '', r.type || '', r.priority_id || '',
            r.created_by || '', (r.created_at || '').slice(0, 10),
            (r.updated_at || '').slice(0, 10)
          ];
        });
        /* The read API does not expose `identity_note`, so it cannot be a column
           here. What it says is worth carrying anyway: records written before
           sign-in was wired up are self-declared, and a reader of the export
           should not assume every name in this sheet was authenticated. */
        if (!records.length) {
          rows.push([note('The store returned no records.')]);
        } else {
          rows.push([note('Attribution: created_by is as stored on the record. Records written before ' +
            'sign-in was wired up carry identity_note "self-declared — no login is wired up yet"; ' +
            'the read API does not expose that field, so it is stated here rather than shown per row.')]);
        }
        return {
          name: 'Record store',
          freeze: true,
          columns: [
            { header: 'Code', width: 24 },
            { header: 'Title', width: 52 },
            { header: 'Stage', width: 14 },
            { header: 'Type', width: 10 },
            { header: 'Priority', width: 22 },
            { header: 'Created by', width: 14 },
            { header: 'Created', width: 12 },
            { header: 'Updated', width: 12 }
          ],
          rows: rows
        };
      })
      .catch(function (err) {
        return {
          name: 'Record store',
          freeze: false,
          columns: [
            { header: 'Record store', width: 20 },
            { header: 'Status', width: 100, type: 'note' }
          ],
          rows: [
            note('Not exported: ' + (err && err.message ? err.message : 'the store could not be read') +
              '. Reads require a signed-in SLB identity in this deployment, so an unsigned session gets no records — ' +
              'this is not evidence that the store is empty.')
          ]
        };
      });
  }

  /* --------------------------------------------------------------- build --- */
  function fileName() {
    return 'spark-lab-impact-' + dayString(new Date()) + '.xlsx';
  }

  function build() {
    return storeSheet().then(function (store) {
      var sheets = [
        summarySheet(),
        prioritySheet(),
        businessLineSheet(),
        stageSheet(),
        flowSheet(),
        store,
        notesSheet()
      ];
      return X.build({ name: fileName(), sheets: sheets });
    });
  }

  function save(bytes, name) {
    var blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      a.remove();
      URL.revokeObjectURL(url);
    }, 2000);
  }

  /* ---------------------------------------------------------------- wire --- */
  function exportExcel(button) {
    if (!X) { toast('Export unavailable', 'The workbook writer did not load.'); return; }
    var original = button ? button.textContent : '';
    if (button) { button.disabled = true; button.textContent = 'Building…'; }
    build().then(function (out) {
      save(out.bytes, out.name);
      toast('Workbook ready', out.name + ' · ' + out.sheets.length + ' sheets');
    }).catch(function (err) {
      toast('Export failed', (err && err.message) || 'unknown error');
    }).then(function () {
      if (button) { button.disabled = false; button.textContent = original; }
    });
  }

  function printPage() {
    var head = document.getElementById('print-head');
    if (head) {
      head.innerHTML =
        '<p class="print-eyebrow">Spark Lab · Impact Cockpit</p>' +
        '<h1 class="print-title">What the portfolio is worth</h1>' +
        '<p class="print-meta">Generated ' + esc(stampString(new Date())) +
        ' · figures are the ones on this page, from the catalogue read model and this session\'s Gate 2 decisions.</p>';
    }
    /* One frame's delay: the browser lays out the print-only header before it
       starts composing pages, otherwise the first page prints without it. */
    setTimeout(function () { window.print(); }, 60);
  }

  function boot() {
    document.addEventListener('click', function (ev) {
      var el = ev.target.closest ? ev.target.closest('[data-action]') : null;
      if (!el) return;
      var action = el.getAttribute('data-action');
      if (action === 'impact-xlsx') { ev.preventDefault(); exportExcel(el); }
      else if (action === 'impact-print') { ev.preventDefault(); printPage(); }
    });
  }

  /* Exposed for the test suite; the page only ever uses the buttons. */
  window.SPARKLAB_IMPACT_EXPORT = {
    build: build, fileName: fileName, summarySheet: summarySheet,
    prioritySheet: prioritySheet, businessLineSheet: businessLineSheet,
    stageSheet: stageSheet, flowSheet: flowSheet, notesSheet: notesSheet,
    storeSheet: storeSheet
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
