/* ============================================================================
   Spark Lab — Sandbox surfaces
     sandbox.html             experiment list (outcome filters + KPI strip)
     sandbox.html?e=<code>    experiment workbench (editable readings + result)

   Rendering only. All judgement lives in sandbox-pilot.js so it can be tested
   without a browser.
   ========================================================================== */
(function () {
  'use strict';

  var P = window.SPARKLAB_SANDBOX_PILOT;
  var C = window.SPARKLAB_CATALOG;
  var ui = window.SPARKLAB.ui;
  if (!P || !ui) return;

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var state = { filter: 'all', id: null, exp: null };

  function lineLabel(key) { return key || '—'; }
  function alignmentLabel(key) {
    if (!key) return '—';
    if (C && C.alignmentLabel) return C.alignmentLabel(key);
    return key;
  }
  /* matches the real .kpi-card markup used by the catalog and pipeline */
  /* Icon and number, with the label as the tooltip. See the note in inbox-ui: four captions and
     four grey sentences took the space the numbers needed. */
  function kpi(value, label, note, icon) {
    return '<article class="glass kpi-card kpi-compact reveal" data-delay="0"' +
        ' title="' + ui.esc(label) + '" aria-label="' + ui.esc(label + ': ' + value) + '">' +
      '<span class="kpi-icon">' + ui.icon(icon || 'i-flask', 30, 1.5) + '</span>' +
      '<span class="kpi-value">' + ui.esc(String(value)) + '</span>' +
      '<span class="kpi-tip" role="tooltip">' + ui.esc(label) + '</span>' +
    '</article>';
  }

  /* ------------------------------------------------------------------- list */

  /* ---------------------------------------------------- admitted from the record ---
     The page used to read only the seeded catalogue, so a record that had been moved
     to sandbox changed nothing here. This reads the record store and shows the two
     states that matter: what is in the sandbox, and what is waiting to be admitted.
     One read, no writes; if it fails the section stays hidden and the page still works. */
  function renderAdmitted() {
    var section = $('#admitted');
    var grid = $('#admitted-grid');
    var note = $('#admitted-note');
    if (!section || !grid) return;
    fetch('./api/v1/records').then(function (r) {
      if (r.status === 401) return null;
      return r.json();
    }).then(function (data) {
      if (!data || !data.records) return;
      var admitted = data.records.filter(function (x) { return x.stage === 'sandbox'; });
      var waiting = data.records.filter(function (x) { return x.stage === 'prioritised'; });
      if (!admitted.length && !waiting.length) return;

      var card = function (rec, kind) {
        var t = rec.transitions || [];
        var last = t.length ? t[t.length - 1] : null;
        var when = last && last.at ? new Date(last.at).toLocaleDateString('en-GB',
          { day: 'numeric', month: 'short', year: 'numeric' }) : '';
        var who = last && last.decided_by ? last.decided_by : '';
        var block = kind === 'waiting'
          ? 'Waiting to be admitted'
          : 'In the sandbox' + (when ? ' \u00b7 ' + esc(when) : '');
        return '<a class="admitted-card" href="./inbox.html?code=' + encodeURIComponent(rec.code) + '">' +
          '<span class="admitted-kind">' + block + '</span>' +
          '<strong class="admitted-title">' + esc(rec.title || rec.code) + '</strong>' +
          '<span class="admitted-meta">' + esc(rec.code) +
            (rec.domain ? ' \u00b7 ' + esc(rec.domain) : '') +
            (who ? ' \u00b7 ' + esc(who) : '') + '</span>' +
          '</a>';
      };

      var html = admitted.map(function (x) { return card(x, 'in'); }).join('') +
                 waiting.map(function (x) { return card(x, 'waiting'); }).join('');
      grid.innerHTML = html;
      note.innerHTML = admitted.length + ' in the sandbox' +
        (waiting.length ? ', ' + waiting.length + ' waiting to be admitted' : '') +
        '. These come from the Foundry record store, not from the sample experiments below.';
      section.hidden = false;
    }).catch(function () { /* the catalogue below still renders */ });
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; });
  }

  /* The four numbers are the record store's, when it has anything to say. They used to be the
     sample data's counts no matter what, which is the sort of figure that is wrong the first time
     somebody compares it with the list below it. Samples are a fallback for an empty portal, and
     are labelled as samples when they are used. */
  /* "Only mine" is a filter on the rendered cards, because the assignment lives on the record and
     the card is where it is read. */
  function applyMineFilter(host) {
    if (!host) return;
    Array.prototype.forEach.call(host.querySelectorAll('.experiment-card'), function (card) {
      var mine = card.getAttribute('data-mine') === '1';
      card.hidden = onlyMine && !mine;
    });
    var empty = host.querySelector('.exp-none');
    var visible = Array.prototype.filter.call(host.querySelectorAll('.experiment-card'), function (c) { return !c.hidden; }).length;
    if (!visible && !empty) {
      var p = document.createElement('p');
      p.className = 'exp-none';
      p.textContent = 'Nothing is assigned to you in the sandbox.';
      host.appendChild(p);
    } else if (visible && empty) {
      empty.remove();
    }
  }

  function renderKpis(counts) {
    var s = counts || P.stats();
    var sampled = !counts;
    $('#sandbox-kpis').innerHTML =
      kpi(s.total, 'Experiments', sampled ? 'sample data' : 'in the Sandbox now', 'i-flask') +
      kpi(s.running, 'In Progress', sampled ? 'sample data' : 'still collecting readings', 'i-hourglass') +
      kpi(s.validated, 'Validated', sampled ? 'sample data' : 'hypothesis supported', 'i-check') +
      kpi(s.needs, 'Needs A Decision', sampled ? 'sample data' : 'closed, Gate 3 not yet recorded', 'i-target');
    var note = document.getElementById('sandbox-kpi-note');
    if (note) {
      note.hidden = false;
      note.textContent = sampled
        ? 'No experiment has been admitted yet, so these four counts are the sample data below.'
        : 'Counted from the record store: experiments admitted at Gate 2 and what has happened to them since.';
    }
  }

  function renderFilters() {
    var s = P.stats();
    var groups = [
      { key: 'all', label: 'All', count: s.total },
      { key: 'running', label: 'In Progress', count: s.running },
      { key: 'validated', label: 'Validated', count: s.validated },
      { key: 'partial', label: 'Partially Validated', count: s.partial },
      { key: 'failed', label: 'Not Validated', count: s.failed }
    ];
    $('#outcome-filters').innerHTML = groups.map(function (g) {
      return '<button class="sbx-chip" type="button" data-outcome="' + g.key + '" aria-pressed="' +
        (state.filter === g.key) + '">' + ui.esc(g.label) +
        ' <span class="sbx-chip-count">' + g.count + '</span></button>';
    }).join('');
  }

  function metricBars(exp) {
    var v = P.validate(exp);
    if (!v.verdicts.length) return '';
    return '<div class="exp-metrics">' + v.verdicts.map(function (m) {
      var pct = m.progress === null ? 0 : Math.round(m.progress * 100);
      var reading = m.reading ? m.reading : 'no reading yet';
      return '<div class="exp-metric">' +
        '<div class="exp-metric-head">' +
          '<span class="exp-metric-name">' + ui.esc(m.name) + '</span>' +
          '<span class="exp-metric-val' + (m.reached ? ' is-reached' : '') + '">' + ui.esc(reading) + '</span>' +
        '</div>' +
        '<div class="exp-bar"><span class="exp-bar-fill" data-reached="' + m.reached + '"' +
          (m.progress === null ? ' data-none="true"' : '') +
          ' style="width:' + pct + '%"></span></div>' +
      '</div>';
    }).join('') + '</div>';
  }

  /* The experiments that exist on records, as opposed to the seeded samples. Every line

     here comes from the store: what is being measured, how many runs, and the readings

     against their targets. */

  /* Who is looking. An experiment is assigned at Gate 2, so the page can say which of these are
     yours - an assignment nobody can see is a sentence in a system, not a job. */
  var ME = { actor: null };
  fetch('./whoami', { headers: { accept: 'application/json' } })
    .then(function (r) { return r.json(); })
    .then(function (w) { ME.actor = w.actor || null; })
    .catch(function () { });
  var onlyMine = false;

  function renderLiveExperiments() {

    var host = document.getElementById('live-exp-grid');

    var note = document.getElementById('live-exp-note');

    if (!host) return;

    fetch('./api/v1/records')

      .then(function (r) { return r.ok ? r.json() : null; })

      .then(function (out) {

        var wanted = ((out && out.records) || []).filter(function (r) {

          return ['sandbox', 'validated', 'productising', 'deployed', 'realised'].indexOf(r.stage) >= 0;

        });

        var kpiNote = document.getElementById('sandbox-kpi-note');

        if (!wanted.length) {

          host.innerHTML = '';

          if (note) note.textContent = 'Nothing is in the sandbox yet. An idea arrives here once Gate 2 ' +

            'admits it, and its experiment is recorded on its own page.';

          /* Say out loud where the four counts above come from. Without this line the page
             contradicts itself: four experiments at the top, "nothing yet" in the middle. */
          if (kpiNote) {

            kpiNote.hidden = false;

            kpiNote.textContent = 'No experiment has been admitted yet, so these four counts are the ' +

              'sample data below.';

          }

          return null;

        }

        if (kpiNote) {

          kpiNote.hidden = false;

          kpiNote.textContent = 'The counts above include the example experiments. The live ones are ' +

            'listed under "Experiments on the record".';

        }

        return Promise.all(wanted.map(function (r) {

          return fetch('./api/v1/records/' + encodeURIComponent(r.code))

            .then(function (x) { return x.ok ? x.json() : null; })

            .then(function (d) { return d && d.record; })

            .catch(function () { return null; });

        })).then(function (full) {

          var cards = [];

          full.filter(Boolean).forEach(function (rec) {

            (rec.experiments || []).forEach(function (x) {

              var runs = x.runs || [];

              var reads = (rec.readings || []).filter(function (r) { return (x.kpi_ids || []).indexOf(r.kpi_id) >= 0; });

              var kpis = (rec.kpis || []).filter(function (k) { return (x.kpi_ids || []).indexOf(k.id) >= 0; });

              var assignee = (rec.decision && rec.decision.sandbox_engineer) || rec.owner_id || null;
              var mine = !!(ME.actor && assignee &&
                String(assignee).toLowerCase() === String(ME.actor).toLowerCase());
              cards.push('<article class="experiment-card' + (mine ? ' is-mine' : '') + '"' +
                ' data-mine="' + (mine ? '1' : '0') + '">' +

                '<p class="exp-code">' + ui.esc(rec.code) + ' \u00b7 ' + ui.esc(rec.stage) +
                  (mine ? ' <span class="exp-mine">Assigned to you</span>' : '') + '</p>' +

                '<h4 class="exp-title">' + ui.esc(x.hypothesis) + '</h4>' +

                '<p class="exp-meta">' + runs.length + ' run' + (runs.length === 1 ? '' : 's') +

                  ' \u00b7 ' + (x.closed_at ? 'closed' : 'running') + '</p>' +

                (kpis.length ? '<ul class="exp-kpis">' + kpis.map(function (k) {

                  var r = reads.filter(function (y) { return y.kpi_id === k.id; }).pop();

                  return '<li>' + ui.esc(k.name) + ' \u2014 ' +

                    (r ? ui.esc(String(r.value)) + ' ' + ui.esc(r.unit) + ' (target ' + ui.esc(String(k.target)) + ')'

                       : 'not yet measured') + '</li>';

                }).join('') + '</ul>' : '') +

                '<p class="exp-foot">' +
                  (assignee ? 'Assigned to ' + ui.esc(assignee) + '. ' : '') +
                  'Recorded by the people who ran it. Gate 3 judges it.</p></article>');

            });

          });

          host.innerHTML = cards.join('');
          applyMineFilter(host);

          /* The counts come from the same records the cards were built from, so the strip and the
             list cannot disagree - which is exactly what happened when the strip read the samples. */
          var all = [];
          full.filter(Boolean).forEach(function (rec) {
            (rec.experiments || []).forEach(function (x) { all.push({ rec: rec, exp: x }); });
          });
          renderKpis({
            total: all.length || full.filter(Boolean).length,
            running: all.filter(function (e) { return !e.exp.closed_at; }).length,
            validated: all.filter(function (e) { return e.rec.stage === 'validated' ||
              ['productising', 'deployed', 'realised'].indexOf(e.rec.stage) >= 0; }).length,
            needs: all.filter(function (e) { return e.exp.closed_at && e.rec.stage === 'sandbox'; }).length
          });

          if (note) note.textContent = cards.length

            ? 'What the record store holds right now. Every line comes from an experiment somebody ran.'

            : 'Records are in the sandbox but none has an experiment yet.';

        });

      })

      .catch(function () { if (note) note.textContent = 'The record store could not be reached.'; });

  }



  function renderList() {
    var list = P.all();
    var shown = state.filter === 'all' ? list : list.filter(function (e) { return e.outcome.key === state.filter; });

    var examples = P.stats().examples;
    $('#example-note').innerHTML = examples
      ? '<strong>Example data.</strong> ' + examples + ' of these experiments are seeded samples so the workbench can be ' +
        'demonstrated before pilots complete. Anything admitted from the Foundry in this session appears alongside them ' +
        'and is marked as live. Nothing here is a real measurement.'
      : '';

    if (!shown.length) {
      $('#experiment-grid').innerHTML = '<p class="sbx-note">No experiments with that outcome.</p>';
      return;
    }

    $('#experiment-grid').innerHTML = shown.map(function (e, i) {
      var exp = P.bySlugOrCode(e.code);
      return '<article class="experiment-card reveal" data-delay="' + (i % 4) + '">' +
        '<div class="exp-top">' +
          '<span class="exp-code">' + ui.esc(e.code) + '</span>' +
          (e.isExample ? '<span class="exp-flag">Example</span>' : '<span class="exp-flag">Live</span>') +
        '</div>' +
        '<h3 class="exp-name">' + ui.esc(e.name) + '</h3>' +
        '<p class="exp-hyp">' + ui.esc(exp.hypothesis) + '</p>' +
        '<span class="exp-outcome" data-outcome="' + ui.esc(e.outcome.key) + '">' + ui.esc(e.outcome.label) + '</span>' +
        metricBars(exp) +
        '<div class="exp-foot">' +
          '<span class="exp-meta">' + ui.esc(e.business_line || '—') + ' · ' + ui.esc(e.scope || '—') +
            ' · ' + ui.esc(e.duration || '—') + '</span>' +
          '<a class="exp-link" href="./sandbox.html?e=' + encodeURIComponent(e.code) + '">Open workbench ' +
            '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><use href="#i-arrow-r"/></svg>' +
          '</a>' +
        '</div>' +
      '</article>';
    }).join('');

    if (ui.observeReveal) ui.observeReveal();
  }

  /* -------------------------------------------------------------- workbench */
  function renderWorkbench() {
    var exp = state.exp;
    var v = P.validate(exp);

    var metricRows = (exp.metrics || []).map(function (m, i) {
      var reading = (exp.readings || {})[m.name] || '';
      var verdict = v.verdicts[i];
      var pct = verdict.progress === null ? 0 : Math.round(verdict.progress * 100);
      return '<div class="wb-metric" data-metric="' + ui.esc(m.name) + '">' +
        '<div class="wb-metric-top">' +
          '<span class="wb-metric-name">' + ui.esc(m.name) + '</span>' +
          '<span class="level-chip" data-tier="' + (verdict.reached ? '1' : verdict.progress > 0 ? '2' : '3') + '">' +
            (verdict.reached ? 'Target Met' : verdict.progress > 0 ? 'In Progress' : 'Below Target') + '</span>' +
        '</div>' +
        '<div class="wb-metric-scale">' +
          '<span>Baseline <strong>' + ui.esc(m.baseline || '—') + '</strong></span>' +
          '<span>Target <strong>' + ui.esc(m.target || '—') + '</strong></span>' +
          (m.unit ? '<span>Unit ' + ui.esc(m.unit) + '</span>' : '') +
        '</div>' +
        '<input class="wb-metric-input" type="text" data-reading="' + ui.esc(m.name) + '" ' +
          'placeholder="Actual reading, e.g. ' + ui.esc(m.target || '0') + '" value="' + ui.esc(reading) + '" />' +
        '<div class="wb-readout">' +
          '<span class="wb-readout-lbl">' + (verdict.measurable
            ? 'Progress from baseline to target'
            : 'Not yet comparable — enter a reading on the same basis as the baseline') + '</span>' +
          '<span class="exp-metric-val' + (verdict.reached ? ' is-reached' : '') + '">' +
            (verdict.measurable ? pct + '%' : '—') + '</span>' +
        '</div>' +
        '<div class="exp-bar"><span class="exp-bar-fill" data-reached="' + verdict.reached + '"' +
          (verdict.measurable ? '' : ' data-none="true"') + ' style="width:' + pct + '%"></span></div>' +
      '</div>';
    }).join('');

    $('#wb-code').textContent = exp.code;
    $('#wb-name').textContent = exp.name;
    $('#wb-flag').textContent = exp.isExample ? 'Example experiment — seeded for demonstration' : 'Live experiment — admitted in this session';

    $('#wb-body').innerHTML =
      '<div class="wb-grid">' +
        '<div>' +
          '<section class="wb-panel">' +
            '<p class="wb-h">What we set out to prove</p>' +
            '<p class="wb-hyp">' + ui.esc(exp.hypothesis) + '</p>' +
            '<p class="wb-sub">Smallest proving experiment</p>' +
            '<p class="wb-smallest">' + ui.esc(exp.smallest_experiment || '—') + '</p>' +
            '<p class="wb-h">Success metrics — read against baseline and target</p>' +
            '<div id="wb-metrics">' + (metricRows || '<p class="sbx-note">No success metric was defined at admission.</p>') + '</div>' +
          '</section>' +
          '<section class="wb-panel">' +
            '<p class="wb-h">What actually happened</p>' +
            '<textarea class="wb-textarea" id="wb-observations" rows="4" ' +
              'placeholder="Observations from the experiment — what worked, what did not, and anything that surprised you.">' +
              ui.esc(exp.observations || '') + '</textarea>' +
            '<p class="wb-h" style="margin-top:18px">Blockers</p>' +
            '<textarea class="wb-textarea" id="wb-blockers" rows="2" ' +
              'placeholder="One blocker per line. Leave empty if the experiment ran cleanly.">' +
              ui.esc((exp.blockers || []).join('\n')) + '</textarea>' +
          '</section>' +
        '</div>' +
        '<div>' +
          '<section class="wb-panel">' +
            '<p class="wb-h">Validation</p>' +
            '<div id="wb-verdict"></div>' +
            '<p class="wb-h" style="margin-top:18px">Result graded on four dimensions</p>' +
            '<div class="assessment-rows" id="wb-dims"></div>' +
          '</section>' +
          '<section class="wb-panel">' +
            '<p class="wb-h">Experiment</p>' +
            '<div class="assessment-rows">' +
              '<div class="assessment-row"><span class="assessment-key">Business Line</span><span class="assessment-value">' + ui.esc(lineLabel(exp.business_line)) + '</span></div>' +
              '<div class="assessment-row"><span class="assessment-key">Alignment</span><span class="assessment-value">' + ui.esc(alignmentLabel(exp.alignment)) + '</span></div>' +
              '<div class="assessment-row"><span class="assessment-key">Scope</span><span class="assessment-value">' + ui.esc(exp.business_scope_label || '—') + '</span></div>' +
              '<div class="assessment-row"><span class="assessment-key">Duration</span><span class="assessment-value">' + ui.esc(exp.duration_label || '—') + '</span></div>' +
            '</div>' +
          '</section>' +
        '</div>' +
      '</div>' +
      '<div class="wb-actions">' +
        '<span class="wb-actions-key">Sandbox Validation Actions</span>' +
        '<button class="btn btn-primary btn-sm" type="button" data-action="wb-save">Save Readings</button>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-action="wb-continue">Continue To Deployment Review</button>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-action="wb-iterate">Iterate The Experiment</button>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-action="wb-stop">Stop And Record The Learning</button>' +
      '</div>' +
      '<p class="wb-disclaimer">Sandbox validates a hypothesis; it does not deploy, fund or approve anything. ' +
        'Continuing means the evidence is ready for a deployment readiness review, where the decision is made by others.</p>';

    refreshVerdict(v);
  }

  /* Update ONLY the parts that depend on the validation. The metric inputs are
     never re-rendered, so typing in them is not interrupted. */
  function refreshVerdict(v) {
    var dims = ['hypothesis_answered', 'metric_outcome', 'evidence_strength', 'operational_fit'];
    var dimLabels = {
      hypothesis_answered: 'Hypothesis Answered',
      metric_outcome: 'Metric Outcome',
      evidence_strength: 'Evidence Strength',
      operational_fit: 'Operational Fit'
    };
    var dimRows = dims.map(function (k) {
      var d = v.dimensions[k];
      var tier = d.level === 'High' ? '1' : d.level === 'Medium' ? '2' : '3';
      return '<div class="assessment-row" title="' + ui.esc(d.note) + '">' +
        '<span class="assessment-key">' + ui.esc(dimLabels[k]) + '</span>' +
        '<span class="level-chip" data-tier="' + tier + '">' + ui.esc(d.level) + '</span>' +
      '</div>';
    }).join('');

    var verdictHost = $('#wb-verdict');
    if (verdictHost) {
      verdictHost.innerHTML =
        '<div class="wb-rec">' +
          '<span class="readiness-value" data-readiness="' + ui.esc(v.outcome.key === 'validated' ? 'sandbox' : v.outcome.key === 'failed' ? 'backlog' : 'clarify') + '">' +
            ui.esc(v.outcome.label) + '</span>' +
          '<span class="wb-rec-note">' + ui.esc(v.recommendation.label) + ' — ' + ui.esc(v.recommendation.reason) + '</span>' +
        '</div>';
    }
    var dimHost = $('#wb-dims');
    if (dimHost) dimHost.innerHTML = dimRows;

    /* per-metric verdict chip + progress, without touching the input value */
    Array.prototype.forEach.call(document.querySelectorAll('.wb-metric'), function (row) {
      var name = row.getAttribute('data-metric');
      var verdict = null;
      for (var i = 0; i < v.verdicts.length; i++) {
        if (v.verdicts[i].name === name) { verdict = v.verdicts[i]; break; }
      }
      if (!verdict) return;
      var chip = row.querySelector('.level-chip');
      if (chip) {
        chip.textContent = verdict.reached ? 'Target Met' : verdict.progress > 0 ? 'In Progress' : 'Below Target';
        chip.setAttribute('data-tier', verdict.reached ? '1' : verdict.progress > 0 ? '2' : '3');
      }
      var pct = verdict.progress === null ? 0 : Math.round(verdict.progress * 100);
      var bar = row.querySelector('.exp-bar-fill');
      if (bar) {
        bar.style.width = pct + '%';
        bar.setAttribute('data-reached', String(verdict.reached));
        if (verdict.measurable) bar.removeAttribute('data-none');
        else bar.setAttribute('data-none', 'true');
      }
      var out = row.querySelector('.exp-metric-val');
      if (out) {
        out.textContent = verdict.measurable ? pct + '%' : '—';
        out.className = 'exp-metric-val' + (verdict.reached ? ' is-reached' : '');
      }
      var lbl = row.querySelector('.wb-readout-lbl');
      if (lbl) {
        lbl.textContent = verdict.measurable
          ? 'Progress from baseline to target'
          : 'Not yet comparable — enter a reading on the same basis as the baseline';
      }
    });
  }

  function readWorkbench() {
    var readings = {};
    Array.prototype.forEach.call(document.querySelectorAll('[data-reading]'), function (input) {
      readings[input.getAttribute('data-reading')] = input.value;
    });
    var blockers = ($('#wb-blockers') || {}).value || '';
    return {
      readings: readings,
      observations: ($('#wb-observations') || {}).value || '',
      blockers: blockers.split('\n').map(function (b) { return b.trim(); }).filter(Boolean)
    };
  }

  /* ---------------------------------------------------------------- events */
  function initList() {
    renderKpis();
    renderAdmitted();
    renderFilters();
    renderList();
    $('#outcome-filters').addEventListener('click', function (e) {
      var b = e.target.closest('[data-outcome]');
      if (!b) return;
      state.filter = b.getAttribute('data-outcome');
      renderFilters();
      renderList();
    });
  }

  function initWorkbench() {
    var save = function () {
      var patch = readWorkbench();
      P.update(state.exp.code, patch);
      state.exp = Object.assign({}, state.exp, patch);
      ui.toast('Readings saved', state.exp.code + ' · validation recalculated from the readings you entered.');
      renderWorkbench();
    };

    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-action]');
      if (!b) return;
      var a = b.getAttribute('data-action');
      if (a.indexOf('wb-') !== 0) return;
      var v = P.validate(state.exp);
      if (a === 'wb-save') return save();
      if (a === 'wb-continue') {
        if (v.outcome.key !== 'validated') {
          ui.toast('Not yet validated', 'The result is "' + v.outcome.label + '". Record readings that meet every target before continuing.');
          return;
        }
        ui.toast('Ready for deployment review', state.exp.code + ' — validated. The readiness decision belongs to the deployment gate, not to Sandbox.');
        return;
      }
      if (a === 'wb-iterate') {
        ui.toast('Iterate the experiment', 'Narrow the experiment and rerun. Current result: ' + v.outcome.label + '.');
        return;
      }
      if (a === 'wb-stop') {
        ui.toast('Stop and record the learning', state.exp.code + ' — the learning is recorded either way. No experiment is wasted.');
        return;
      }
    });

    /* live recalculation as readings are typed */
    var live = function () {
      var patch = readWorkbench();
      P.update(state.exp.code, patch);
      state.exp = Object.assign({}, state.exp, patch);
      /* update the verdicts only — the inputs keep their focus and caret */
      refreshVerdict(P.validate(state.exp));
    };
    document.addEventListener('input', function (e) {
      if (e.target && e.target.hasAttribute && e.target.hasAttribute('data-reading')) return live();
      /* observations and blockers also feed the result */
      if (e.target && (e.target.id === 'wb-observations' || e.target.id === 'wb-blockers')) return live();
    });
  }

  /* The toggle lives in the page markup; wire it once. */
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('#live-exp-mine') : null;
    if (!b) return;
    onlyMine = !onlyMine;
    b.setAttribute('aria-pressed', onlyMine ? 'true' : 'false');
    b.classList.toggle('is-on', onlyMine);
    applyMineFilter(document.getElementById('live-exp-grid'));
  });

  function boot() {
    renderLiveExperiments();

    var params = new URLSearchParams(window.location.search);
    var id = params.get('e');
    if (id) {
      state.exp = P.bySlugOrCode(id);
      if (!state.exp) {
        $('#experiment-grid') && ($('#experiment-grid').innerHTML = '<p class="sbx-note">No experiment with that code.</p>');
        initList();
        return;
      }
      document.body.classList.add('is-workbench');
      var host = $('#experiment-grid');
      /* rebuild the page into workbench shape */
      var section = $('#experiments');
      section.setAttribute('aria-labelledby', 'wb-name');
      section.innerHTML =
        '<div class="wb-head">' +
          '<div>' +
            '<p class="eyebrow" id="wb-code"></p>' +
            '<h2 class="mp-title" id="wb-name" style="font-size:30px"></h2>' +
            '<p class="sbx-note" id="wb-flag" style="margin-top:12px"></p>' +
          '</div>' +
          '<a class="btn btn-ghost btn-sm" href="./sandbox.html">Back to experiments</a>' +
        '</div>' +
        '<div id="wb-body"></div>';
      renderKpis();
      renderWorkbench();
      initWorkbench();
      return;
    }
    initList();

  }

  if (ui.iconsReady && ui.iconsReady.then) ui.iconsReady.then(boot, boot);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
