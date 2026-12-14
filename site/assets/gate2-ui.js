/* ============================================================================
   Spark Lab — Gate 2 surface
     gate2.html                decision queue
     gate2.html?a=<code>       the review workbench for one admission

   Rendering only. The evidence grading and decision recording live in gate2.js.

   The one rule this file must never break: Spark Lab may RECOMMEND, but it must
   never present its own recommendation as the decision. Every decided item shows
   the named human who decided and why.
   ========================================================================== */
(function () {
  'use strict';

  var G = window.SPARKLAB_GATE2;
  var P = window.SPARKLAB_SANDBOX_PILOT;
  var C = window.SPARKLAB_CATALOG;
  var ui = window.SPARKLAB.ui;
  if (!G || !ui) return;

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var state = { filter: 'all', code: null, admission: null, records: [] };

  /* The queue used to be built from this browser tab's session and from four seeded examples -
     it never read the record store. A BLM opening this page saw four ideas that were not in the
     portal at all, while the three real ones waiting for a decision were invisible here. */
  /* The page covers the whole sandbox, so the status of a record is where it sits in it:
     waiting to be admitted, running an experiment, ready for validation, or finished. */
  var STAGE_STATUS = { prioritised: 'waiting', sandbox: 'running', parked: 'ended',
                       validated: 'checking', productising: 'checking',
                       deployed: 'ended', realised: 'ended', rejected: 'ended' };

  function sandboxStatus(rec) {
    var status = STAGE_STATUS[rec.stage] || 'waiting';
    if (rec.stage !== 'sandbox') return status;
    var exps = rec.experiments || [];
    var closed = exps.some(function (e) { return e && e.closed_at; });
    return closed ? 'checking' : 'running';
  }

  function evidenceFromRecord(rec) {
    var d = (rec && rec.derived) || {};
    return {
      hypothesis: rec && rec.hypothesis,
      /* prepare() reads metrics as a list, not a count. */
      metrics: ((rec && rec.kpis) || []).map(function (k) { return k.name || k.id; }),
      duration_label: d.duration || null,
      business_scope_label: null,
      resources: [
        { key: 'data_availability', level: d.data_access ? 'High' : 'Low' },
        { key: 'systems_access', level: d.environment ? 'High' : 'Low' }
      ]
    };
  }

  /* The workbench reads a decision object with an outcome, a label and a transition. A record
     stores that as its last Gate 2 transition, so it is rebuilt here rather than assumed. */
  function decisionFromRecord(rec) {
    if (!rec || rec.stage === 'prioritised') return null;
    /* The decision is the Gate 2 transition. `rec.decision` is often empty even when a move was
       recorded, so keying on it offered the BLM a second decision form for a record already in
       the sandbox. */
    var t = (rec.transitions || []).filter(function (x) { return x && x.gate === 'G2'; }).pop();
    if (!t) return null;
    t = t || {};
    var admitted = rec.stage !== 'parked' && rec.stage !== 'rejected';
    return {
      outcome: admitted ? 'admitted' : 'parked',
      decision_label: admitted ? 'Admit To Sandbox' : 'Decline And Park',
      decided_by: rec.decided_by || t.decided_by || null,
      decided_at: t.at || rec.stage_entered_at || rec.updated_at || null,
      reason: rec.reason || t.reason || null,
      transition: { from: t.from || 'prioritised', to: t.to || rec.stage, gate: 'G2' }
    };
  }

  function recordToItem(rec) {
    var exit = (window.GateExit && window.GateExit.check)
      ? window.GateExit.check(rec, 'G2') : { ok: true, items: [] };
    var entered = rec.stage_entered_at || rec.created_at || rec.updated_at;
    return {
      code: rec.code,
      name: rec.title || rec.code,
      business_line: ((rec.derived || {}).suggested_business_line) || null,
      alignment: rec.priority_id,
      submitted_at: entered,
      isExample: false,
      kind: 'record',
      record: rec,
      exit: exit,
      status: sandboxStatus(rec),
      decision: decisionFromRecord(rec),
      prep: (window.SPARKLAB_GATE2 && window.SPARKLAB_GATE2.prepare)
        ? window.SPARKLAB_GATE2.prepare(evidenceFromRecord(rec))
        : { recommendation: { key: 'review', label: '—', reason: '' }, measurable_metrics: 0, evidence: {} },
      sla: window.SPARKLAB_GATE2 ? window.SPARKLAB_GATE2.sla(entered, rec.decided_at) : { status: 'on-track', label: '' }
    };
  }

  function loadRecords() {
    return fetch('./api/v1/records', { headers: { accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : { records: [] }; })
      .then(function (d) {
        var wanted = (d.records || []).filter(function (r) {
          return STAGE_STATUS[r.stage] && r.stage !== 'idea';
        });
        return Promise.all(wanted.map(function (r) {
          return fetch('./api/v1/records/' + encodeURIComponent(r.code))
            .then(function (x) { return x.ok ? x.json() : null; })
            .then(function (j) { return j && j.record; })
            .catch(function () { return null; });
        }));
      })
      .then(function (full) { state.records = full.filter(Boolean).map(recordToItem); })
      .catch(function () { state.records = []; });
  }

  function alignmentLabel(key) {
    if (!key) return '—';
    if (C && C.alignmentLabel) return C.alignmentLabel(key);
    return key;
  }

  /* ------------------------------------------------------------ the queue --- */
  /* A Gate 2 item is an admission that has been submitted. Seeded admissions let
     the queue be demonstrated before anyone submits a real one. */
  function queueItems() {
    var items = [];

    /* What the record store holds. This is the queue. */
    (state.records || []).forEach(function (it) { items.push(it); });

    /* anything admitted from the Foundry in this session */
    if (P) {
      P.experiments().filter(function (e) { return e.source === 'session'; }).forEach(function (e) {
        items.push({
          code: e.code,
          name: e.name,
          business_line: e.business_line,
          alignment: e.alignment,
          submitted_at: e.admitted_at || new Date().toISOString(),
          isExample: false,
          source: 'session',
          evidence_source: e
        });
      });
    }

    /* Seeded examples, only when nothing real exists: a demonstration aid, never counted. */
    if (P && !items.length) {
      P.seedExperiments().forEach(function (e) {
        items.push({
          code: e.code,
          name: e.name,
          business_line: e.business_line,
          alignment: e.alignment,
          submitted_at: new Date(Date.now() - (11 - items.length * 3) * 86400000).toISOString(),
          isExample: true,
          source: 'example',
          /* The evidence must reflect the admission that was actually submitted,
             so the duration, the scope and the resources are carried through
             rather than invented here — otherwise the queue contradicts the
             record it is reviewing. */
          evidence_source: {
            metrics: e.metrics,
            hypothesis: e.hypothesis,
            smallest_experiment: e.smallest_experiment,
            duration_label: e.duration_label,
            business_scope_label: e.business_scope_label,
            resources: [
              { key: 'data_availability', level: e.data_access || 'Medium' },
              { key: 'systems_access', level: e.systems_access || 'High' }
            ],
            readiness: null,
            recommendation: null
          }
        });
      });
    }

    return items.map(function (it) {
      /* A record already carries its own state: its stage decided the status, its own fields are
         the evidence, and GateExit.check is the requirement. Rebuilding it here from
         `evidence_source` threw all three away and graded an empty record. */
      if (it.kind === 'record') {
        it.sla = G.sla(it.submitted_at, it.record && it.record.decided_at);
        return it;
      }
      var prep = G.prepare(it.evidence_source);
      var decision = G.decisionFor(it.code);
      return {
        code: it.code, name: it.name,
        business_line: it.business_line, alignment: it.alignment,
        submitted_at: it.submitted_at, isExample: it.isExample,
        prep: prep,
        decision: decision,
        status: decision ? decision.outcome : 'waiting',
        sla: G.sla(it.submitted_at, decision ? decision.decided_at : null)
      };
    }).sort(function (a, b) {
      /* undecided and overdue first — the queue exists to surface what is waiting */
      var rank = function (x) {
        if (x.status === 'waiting' && x.sla.status === 'overdue') return 0;
        if (x.status === 'waiting') return 1;
        return 2;
      };
      return rank(a) - rank(b) || new Date(a.submitted_at) - new Date(b.submitted_at);
    });
  }

  /* A card that only reports is a card the reader tries to click. Each one carries the filter it
     sets, and the queue below shows that place. */
  /* Icon and number, nothing else. The label is the tooltip and the accessible name: a reader
     who does not know what the flask means gets it on hover, and a screen reader gets it always.
     The grey sentence under each card was a caption for a picture that does not need one. */
  function kpi(value, label, note, icon, status) {
    var tag = status ? 'button' : 'article';
    return '<' + tag + ' class="glass kpi-card kpi-compact reveal" data-delay="0"' +
        (status ? ' type="button" data-kpi-filter="' + ui.esc(status) + '"' : '') +
        ' title="' + ui.esc(label) + '" aria-label="' + ui.esc(label + ': ' + value) + '">' +
      '<span class="kpi-icon">' + ui.icon(icon || 'i-shield', 30, 1.5) + '</span>' +
      '<span class="kpi-value">' + ui.esc(String(value)) + '</span>' +
      '<span class="kpi-tip" role="tooltip">' + ui.esc(label) + '</span>' +
    '</' + tag + '>';
  }

  function renderLegend() {
    $('#g2-evidence-legend').innerHTML = G.EVIDENCE.map(function (e) {
      return '<div class="reuse-step">' +
        '<i><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><use href="#i-check"/></svg></i>' +
        '<span>' + ui.esc(e.label) + '<em>' + ui.esc(e.question) + '</em></span>' +
      '</div>';
    }).join('');
  }

  function renderKpis() {
    /* Examples are never counted here: a number in the KPI strip is a statement about the
       portfolio, and four seeded ideas are not the portfolio. */
    var list = queueItems().filter(function (x) { return !x.isExample; });
    var waiting = list.filter(function (x) { return x.status === 'waiting'; });
    var overdue = waiting.filter(function (x) { return x.sla.status === 'overdue'; });
    var decided = list.filter(function (x) { return x.status !== 'waiting'; });
    /* The four boxes are the four places a record can be in this stage, and each one filters the
       queue to that place. They used to count "past the 10-day SLA", which is a phrase only the
       person who wrote the rule understands. */
    var by = function (k) { return list.filter(function (x) { return x.status === k; }).length; };
    $('#gate2-kpis').innerHTML =
      kpi(by('waiting'), 'Waiting for a decision', 'submitted for Sandbox admission', 'i-hourglass', 'waiting') +
      kpi(by('running'), 'In experiment', 'running in the sandbox now', 'i-flask', 'running') +
      kpi(by('checking'), 'Awaiting validation', 'experiment closed, Gate 3 next', 'i-target', 'checking') +
      kpi(by('ended'), 'Finished', 'parked, or past the sandbox', 'i-check', 'ended');
  }

  function renderFilters() {
    var list = queueItems();
    var count = function (k) { return list.filter(function (x) { return k === 'all' || x.status === k; }).length; };
    var groups = [
      { key: 'all', label: 'All' },
      { key: 'waiting', label: 'Waiting for a decision' },
      { key: 'running', label: 'In experiment' },
      { key: 'checking', label: 'Awaiting validation' },
      { key: 'ended', label: 'Finished' }
    ];
    $('#g2-filters').innerHTML = groups.map(function (g) {
      return '<button class="sbx-chip" type="button" data-status="' + g.key + '" aria-pressed="' +
        (state.filter === g.key) + '">' + ui.esc(g.label) +
        ' <span class="sbx-chip-count">' + count(g.key) + '</span></button>';
    }).join('');
  }

  function evidenceStrip(prep) {
    return '<div class="gate2-evidence">' + G.EVIDENCE.map(function (e) {
      var got = prep.evidence[e.key];
      var tier = got.level === 'High' ? '1' : got.level === 'Medium' ? '2' : '3';
      return '<div class="gate2-ev" title="' + ui.esc(e.label + ': ' + got.note) + '">' +
        '<span class="gate2-ev-key">' + ui.esc(e.label) + '</span>' +
        '<span class="level-chip" data-tier="' + tier + '">' + ui.esc(got.level) + '</span>' +
      '</div>';
    }).join('') + '</div>';
  }

  function renderQueue() {
    var list = queueItems();
    var shown = state.filter === 'all' ? list : list.filter(function (x) { return x.status === state.filter; });
    var examples = list.filter(function (x) { return x.isExample; }).length;

    $('#g2-note').innerHTML = (examples
      ? '<strong>Example admissions.</strong> ' + examples + ' of these were seeded so the queue can be demonstrated before real ' +
        'submissions exist. Decisions you record here are stored for the session only, and nothing is a real governance outcome. '
      : '') +
      'Gate 2 does not score or decide. It shows the required evidence, states its readiness, and records the BLM\u2019s call.';

    if (!shown.length) {
      $('#gate2-grid').innerHTML = '<p class="sbx-note">Nothing in the queue with that status.</p>';
      return;
    }

    $('#gate2-grid').innerHTML = shown.map(function (it, i) {
      var rec = it.prep.recommendation;
      var slaClass = it.sla.status;
      return '<article class="gate2-card reveal" data-delay="' + (i % 4) + '">' +
        '<div class="gate2-card-top">' +
          '<span class="exp-code">' + ui.esc(it.code) + '</span>' +
          (it.isExample ? '<span class="exp-flag">Example</span>' : '<span class="exp-flag">Live</span>') +
        '</div>' +
        '<h3 class="exp-name">' + ui.esc(it.name) + '</h3>' +
        '<div class="gate2-meta">' + ui.esc(it.business_line || '—') + ' · ' +
          ui.esc(alignmentLabel(it.alignment)) + '</div>' +

        '<div class="gate2-status">' +
          '<span class="exp-outcome" data-outcome="' +
            (it.status === 'checking' ? 'validated' : it.status === 'ended' ? 'failed' : 'running') + '">' +
            (it.status === 'waiting' ? 'Waiting for a decision'
              : it.status === 'running' ? 'In experiment'
              : it.status === 'checking' ? 'Awaiting validation' : 'Finished') +
          '</span>' +
          (it.status === 'waiting'
            ? '<span class="gate2-sla" data-sla="' + ui.esc(slaClass) + '">' + ui.esc(it.sla.label) + '</span>'
            : '<span class="gate2-sla" data-sla="closed">' + ui.esc(it.sla.label) + '</span>') +
        '</div>' +

        evidenceStrip(it.prep) +

        /* For a record, the requirement the card states is the one the server enforces:
           GateExit.check, the same function that refuses the move. The four-item readiness box
           described a different set, so a card could say "Ready To Admit" and then be refused. */
        (it.kind === 'record' && it.exit
          ? '<div class="gate2-rec" data-rec="' + (it.exit.ok ? 'sandbox' : 'clarify') + '">' +
              '<span class="gate2-rec-key">Gate 2 requirements</span>' +
              '<span class="gate2-rec-val">' + (it.exit.ok
                ? 'All ' + it.exit.items.length + ' in place'
                : it.exit.items.filter(function (i) { return !i.ok; }).length + ' of ' +
                  it.exit.items.length + ' still missing') + '</span>' +
              '<span class="gate2-rec-note">' + (it.exit.ok ? 'The record can be admitted.'
                : it.exit.items.filter(function (i) { return !i.ok; })
                    .map(function (i) { return i.label; }).slice(0, 3).join(' · ')) + '</span>' +
            '</div>'
          : it.status === 'waiting'
            ? '<div class="gate2-rec" data-rec="' + ui.esc(rec.key) + '">' +
                '<span class="gate2-rec-key">Spark Lab readiness</span>' +
                '<span class="gate2-rec-val">' + ui.esc(rec.label) + '</span>' +
                '<span class="gate2-rec-note">' + ui.esc(rec.reason) + '</span>' +
              '</div>'
            : '<div class="gate2-decided">' +
                '<span class="gate2-decided-by">Recorded by ' + ui.esc(it.decision.decided_by) + '</span>' +
                '<span class="gate2-decided-reason">' + ui.esc(it.decision.reason) + '</span>' +
              '</div>') +

        '<div class="exp-foot">' +
          '<span class="exp-meta">Submitted ' + ui.esc(new Date(it.submitted_at).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })) + '</span>' +
          /* Each card goes where its next action is: a decision here, an experiment on the
             record page, a validation at Gate 3, and a finished record to its own page. */
          '<a class="exp-link" href="' + (
              it.status === 'waiting' ? './gate2.html?a=' + encodeURIComponent(it.code)
            : it.status === 'checking' ? './gate3.html?e=' + encodeURIComponent(it.code)
            : './experiment?code=' + encodeURIComponent(it.code)) + '">' +
            (it.status === 'waiting' ? 'Review and decide'
              : it.status === 'running' ? 'Open the experiment'
              : it.status === 'checking' ? 'Validate it at Gate 3' : 'Open record') + ' ' +
            '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><use href="#i-arrow-r"/></svg>' +
          '</a>' +
        '</div>' +
      '</article>';
    }).join('');

    if (ui.observeReveal) ui.observeReveal();
  }

  /* --------------------------------------------------------- the workbench -- */
  /* ------------------------------------------------------------------ proposal ---
     The gate cannot admit a record that does not say what will be measured. These
     inputs are what the record is missing, so they are written to the record before the
     decision, not held in the browser beside it. Indicators are numbers with a unit, not
     free text: a baseline written as "2 h/day" cannot be compared with a reading. */
  /* The nine-item checklist is the reason the gate exists, but nine lines of "needs ..." make
     the page look like a form somebody has to read before they can think. Collapsed to a count
     by default; the state survives a re-render so a save does not close it under the operator. */
  var exitOpen = false;

  /* The checklist answers "can I record this?", so it sits under the button that records it -
     not at the bottom of the proposal column, where it read as a footnote to the form. */
  function exitPanelHTML(exit) {
    var list = exit.items.map(function (i) {
      return '<li class="' + (i.ok ? 'g2-x-ok' : 'g2-x-missing') + '">' +
        '<span class="g2-x-mark">' + (i.ok ? '✓' : '—') + '</span>' +
        '<span>' + ui.esc(i.label) + (i.ok ? '' : '<em> needs ' + ui.esc(i.ask) + '</em>') + '</span></li>';
    }).join('');
    var missing = exit.items.filter(function (i) { return !i.ok; }).length;
    return '<div class="g2-exit-block">' +
      '<p class="wb-h">Before this can be admitted</p>' +
      '<details class="g2-exit" id="g2-exit"' + (exitOpen ? ' open' : '') + '>' +
        '<summary class="g2-exit-sum">' +
          (exit.ok
            ? '<span class="g2-exit-ok">Everything the gate needs is on the record</span>'
            : '<span class="g2-exit-count">' + missing + ' item(s) still missing</span>' +
              '<span class="g2-exit-hint">the record will refuse the admission</span>') +
        '</summary>' +
        '<ul class="g2-exit-list">' + list + '</ul>' +
      '</details>' +
    '</div>';
  }

  var PROPOSAL_FIELDS = [
    { key: 'hypothesis',  label: 'Expectations', top: true, placeholder: 'If we do this, then that — and here is how we would know it failed', rows: 3 },
    /* The header block says "smallest proving experiment", and until now only the seeded
       examples carried one - a real record showed a dash there. The BLM is deciding exactly
       this question, so the field belongs on the form that decides it. */
    /* Not `top`: that flag routes a field into the record's hypothesis. This one belongs in
       derived, where the header block reads it. */
    { key: 'smallest_experiment', label: 'Smallest proving experiment',
      placeholder: 'e.g. one bay, one tool, one cycle', rows: 2 },
    { key: 'data_access', label: 'Data access',       placeholder: 'Where the data comes from, and that it is reachable' },
    { key: 'environment', label: 'Experiment environment', placeholder: 'Somewhere reversible to run it' },
    { key: 'effort',      label: 'Effort estimate',   placeholder: 'e.g. two weeks of one engineer' },
    /* Weeks, not prose: the server dates the sandbox window from this number when the BLM
       admits the record, and a sentence cannot be dated. */
    { key: 'duration_weeks', label: 'Experiment period (weeks)', placeholder: '6', numeric: true }
  ];

  function recordOf() { return state.item || {}; }
  function derivedOf() {
    var d = recordOf().derived;
    return d && typeof d === 'object' ? d : {};
  }

  function saveProposal(patch) {
    var code = state.item && state.item.code;
    if (!code) return Promise.resolve({ saved: false, body: { error: 'no record' } });
    return fetch('./api/v1/records/' + encodeURIComponent(code), {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(patch)
    }).then(function (r) {
      return r.json().then(function (b) { return { saved: r.ok, status: r.status, body: b }; });
    }).catch(function (e) {
      return { saved: false, status: 0, body: { error: (e && e.message) || 'network' } };
    });
  }

  function readProposal() {
    var derived = Object.assign({}, derivedOf());
    var patch = {};
    PROPOSAL_FIELDS.forEach(function (f) {
      var el = document.getElementById('g2-p-' + f.key);
      var v = el ? String(el.value || '').trim() : '';
      if (f.top) patch.hypothesis = v;
      else if (f.numeric) {
        /* stored as a number so it can be dated, and mirrored into the older text field so a
           record reads the same whether it was written before or after this change */
        var n = Number(v);
        derived[f.key] = isFinite(n) && n > 0 ? n : null;
        if (isFinite(n) && n > 0) derived.duration = n + (n === 1 ? ' week' : ' weeks');
      } else derived[f.key] = v;
    });
    patch.derived = derived;

    var kpis = [];
    var rows = document.querySelectorAll('[data-g2-kpi-row]');
    Array.prototype.forEach.call(rows, function (row) {
      var get = function (n) { var el = row.querySelector('[data-k="' + n + '"]'); return el ? el.value : ''; };
      var sel = row.querySelector('[data-k="name-select"]');
      var other = row.querySelector('[data-k="name-other"]');
      var picked = sel ? String(sel.value || '') : '';
      var name = picked === '__other' ? String(other ? other.value : '').trim() : picked.trim();
      if (!name) return;
      var num = function (v) { var n = Number(String(v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : null; };
      kpis.push({
        id: row.getAttribute('data-id') || undefined,
        name: name,
        unit: String(get('unit') || '').trim(),
        baseline: num(get('baseline')),
        target: num(get('target')),
        direction: String(get('direction') || 'down')
      });
    });
    patch.kpis = kpis;
    return patch;
  }

  /* A free text box produced the same indicator under four names, and an indicator that is
     spelled differently per record cannot be compared across records - which is the whole
     point of measuring it. A short controlled list with an escape hatch: the list is what
     keeps the portfolio comparable, "Other" is what stops a legitimate measurement being
     forced into the wrong name. */
  var INDICATOR_LIBRARY = [
    'Time per job', 'Cost per job', 'Manual hours removed', 'Rework or correction rate',
    'Report cycle time', 'Non-productive time', 'Equipment utilisation',
    'Safety incidents', 'Radiation exposure', 'Adoption rate', 'Data quality'
  ];

  function indicatorCell(current) {
    var v = current == null ? '' : String(current);
    var known = INDICATOR_LIBRARY.indexOf(v) >= 0;
    var opts = ['<option value=""' + (v ? '' : ' selected') + '>choose…</option>']
      .concat(INDICATOR_LIBRARY.map(function (n) {
        return '<option value="' + ui.esc(n) + '"' + (n === v ? ' selected' : '') + '>' + ui.esc(n) + '</option>';
      }))
      .concat(['<option value="__other"' + (v && !known ? ' selected' : '') + '>Other…</option>'])
      .join('');
    /* When the stored value is not in the list the free-text box is shown and seeded, so
       reopening a record never silently replaces somebody's indicator with "choose…". */
    var other = '<input class="wb-metric-input g2-kpi-other" data-k="name-other" maxlength="80" ' +
      'placeholder="name it" title="What is measured" value="' + ui.esc(v && !known ? v : '') + '" ' +
      (v && !known ? '' : 'hidden ') + '/>';
    return '<td class="g2-kpi-name">' +
      '<select class="wb-metric-input" data-k="name-select">' + opts + '</select>' + other + '</td>';
  }

  function kpiRow(k) {
    var kk = k || {};
    var cell = function (n, val, extra) {
      return '<td><input class="wb-metric-input" data-k="' + n + '" value="' +
        ui.esc(val == null ? '' : String(val)) + '" ' + (extra || '') + ' /></td>';
    };
    return '<tr data-g2-kpi-row data-id="' + ui.esc(kk.id || '') + '">' +
      /* Short placeholders: the column headers already say what each cell is, and a long hint
     was clipped to "What is measu" - unreadable, and it pushed the columns apart. */
      indicatorCell(kk.name) +
      cell('unit', kk.unit, 'placeholder="unit" maxlength="20"') +
      cell('baseline', kk.baseline, 'type="number" step="any" placeholder="base" title="Baseline"') +
      cell('target', kk.target, 'type="number" step="any" placeholder="target"') +
      /* The arrow says which way is better, and the word says what that means. "down" alone
         reads like a description of the value, not a judgement about it. */
      '<td><select class="wb-metric-input" data-k="direction" title="Which direction is better">' +
        '<option value="down"' + (kk.direction === 'up' ? '' : ' selected') + '>↓ lower</option>' +
        '<option value="up"' + (kk.direction === 'up' ? ' selected' : '') + '>↑ higher</option>' +
      '</select></td>' +
      '<td><button class="btn btn-ghost btn-sm" type="button" data-action="g2-kpi-remove">Remove</button></td>' +
    '</tr>';
  }

  function renderProposal() {
    var rec = recordOf();
    var derived = derivedOf();
    var kpis = Array.isArray(rec.kpis) ? rec.kpis : [];
    /* The Foundry estimate is the baseline until an experiment says otherwise: Current is what it
       costs today, Expected is where it should end up. Carried in here so the panel confirms a number
       it already agreed on, instead of retyping it from memory. */
    if (!kpis.length && rec.estimate && rec.estimate.current != null) {
      kpis = [{
        name: rec.estimate.measure || 'The measure in the Foundry estimate',
        unit: rec.estimate.unit || '',
        baseline: rec.estimate.current,
        target: rec.estimate.expected,
        direction: 'up'
      }];
    }
    var exit = window.GateExit ? window.GateExit.check(rec, 'G2') : { ok: true, items: [] };
    var CAPEX_FLOOR = 5000;
    var capex = rec && rec.capex_usd != null ? Number(rec.capex_usd) : null;

    var fields = PROPOSAL_FIELDS.map(function (f) {
      var v = f.top ? (rec[f.key] || '') : (derived[f.key] || '');
      var id = 'g2-p-' + f.key;
      var input = f.rows
        ? '<textarea id="' + id + '" class="wb-textarea" rows="' + f.rows + '" maxlength="600" placeholder="' +
            ui.esc(f.placeholder) + '">' + ui.esc(String(v)) + '</textarea>'
        : f.numeric
          ? '<input id="' + id + '" class="wb-metric-input" type="number" min="1" max="52" step="1" placeholder="' +
              ui.esc(f.placeholder) + '" value="' + ui.esc(String(v)) + '" />'
          : '<input id="' + id + '" class="wb-metric-input" type="text" maxlength="200" placeholder="' +
              ui.esc(f.placeholder) + '" value="' + ui.esc(String(v)) + '" />';
      return '<div class="g2-p-field"><label for="' + id + '">' + ui.esc(f.label) + '</label>' + input + '</div>';
    }).join('');

    var prevExit = document.getElementById('g2-exit');
    if (prevExit) exitOpen = prevExit.open === true;

    var checklist = exit.items.map(function (i) {
      return '<li class="' + (i.ok ? 'g2-x-ok' : 'g2-x-missing') + '">' +
        '<span class="g2-x-mark">' + (i.ok ? '✓' : '—') + '</span>' +
        '<span>' + ui.esc(i.label) + (i.ok ? '' : '<em> needs ' + ui.esc(i.ask) + '</em>') + '</span></li>';
    }).join('');

    return '<section class="wb-panel" id="g2-proposal">' +
      /* The ? sits inside the heading, where the reader is already looking, instead of on a
         line of its own above the first field. */
      /* A div, not a p: the browser closes a p at a details element, which put the ? on a line
         of its own above the first field. */
      '<div class="wb-h wb-h-row">The proposal Gate 2 decides on ' +
        '<span class="gate2-opt">written to the record</span>' +
        '<details class="g2-help"><summary aria-label="Why these fields">?</summary>' +
          '<p>A record cannot be admitted if it does not say what will be measured. Saving here ' +
          'writes to the record, so the decision below is a decision about something.</p></details></div>' +
      fields +
      '<p class="wb-h" style="margin-top:18px">Indicators</p>' +
      '<table class="g2-kpi-table"><thead><tr>' +
        '<th>Indicator</th><th>Unit</th><th>Baseline</th><th>Target</th><th>Direction</th><th></th>' +
      '</tr></thead><tbody id="g2-kpi-body">' +
        (kpis.length ? kpis.map(kpiRow).join('') : kpiRow(null)) +
      '</tbody></table>' +
      '<div class="g2-p-actions">' +
        '<button class="btn btn-ghost btn-sm" type="button" data-action="g2-kpi-add">Add an indicator</button>' +
        '<button class="btn btn-primary btn-sm" type="button" data-action="g2-save-proposal">Save to the record</button>' +
      '</div>' +
      /* The capital figure decides whether the six pages are required, and it belongs to the
         admission, not to a reviewer's record page. Folded: below the threshold it is one input
         nobody needs to look at. */
      '<details class="g2-capex"><summary>Capital needed and the six pages' +
        (capex != null && capex >= CAPEX_FLOOR ? ' <span class="gate2-opt">required above $' + CAPEX_FLOOR + '</span>' : '') +
      '</summary>' +
        '<div class="g2-capex-row">' +
          '<label for="g2-capex">Capital needed (USD)</label>' +
          '<input id="g2-capex" class="wb-metric-input" type="number" min="0" step="100" ' +
            'value="' + (capex != null ? ui.esc(String(capex)) : '') + '" placeholder="0" />' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="g2-capex-save">Save</button>' +
          '<span class="g2-capex-note">' + (capex != null && capex >= CAPEX_FLOOR
            ? 'above $' + CAPEX_FLOOR + ', so the six pages are required'
            : 'below $' + CAPEX_FLOOR + ', so the one-page card is enough') + '</span>' +
        '</div>' +
        (capex != null && capex >= CAPEX_FLOOR
          ? '<textarea id="g2-sixpager" class="wb-textarea" rows="6" maxlength="20000" ' +
              'placeholder="Paste the six pages here.">' + ui.esc(rec.six_pager || '') + '</textarea>' +
            '<div class="wb-actions" style="margin-top:8px">' +
              '<button class="btn btn-ghost btn-sm" type="button" data-action="g2-sixpager-save">Save the six pages</button>' +
            '</div>'
          : '') +
      '</details>' +
      /* Directly under the button that writes to the record: save, and this tells you what is
         still missing. Collapsed to its count, because nine lines of "needs ..." read as a
         form somebody has to study before they can start. */
      exitPanelHTML(exit) +
    '</section>';
  }

  function renderWorkbench() {
    var it = state.item;
    var prep = it.prep;
    var decision = it.decision;

    var evRows = G.EVIDENCE.map(function (e) {
      var got = prep.evidence[e.key];
      var tier = got.level === 'High' ? '1' : got.level === 'Medium' ? '2' : '3';
      return '<div class="assessment-row" title="' + ui.esc(e.question) + '">' +
        '<span class="assessment-key">' + ui.esc(e.label) + '</span>' +
        '<span class="level-chip" data-tier="' + tier + '">' + ui.esc(got.level) + '</span>' +
      '</div>' +
      '<p class="gate2-ev-note">' + ui.esc(got.note) + '</p>';
    }).join('');

    var decisionPanel;
    if (decision) {
      decisionPanel =
        '<section class="wb-panel">' +
          '<p class="wb-h">Decision recorded</p>' +
          '<div class="gate2-verdict" data-outcome="' +
            (decision.outcome === 'admitted' ? 'validated' : decision.outcome === 'parked' ? 'failed' : 'running') + '">' +
            ui.esc(decision.decision_label) +
          '</div>' +
          '<div class="assessment-rows" style="margin-top:14px">' +
            '<div class="assessment-row"><span class="assessment-key">Decided by</span><span class="assessment-value">' + ui.esc(decision.decided_by) + '</span></div>' +
            '<div class="assessment-row"><span class="assessment-key">Decided at</span><span class="assessment-value">' + ui.esc(new Date(decision.decided_at).toLocaleString('en-US', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) + '</span></div>' +
            (decision.sandbox_engineer ? '<div class="assessment-row"><span class="assessment-key">Sandbox Engineer</span><span class="assessment-value">' + ui.esc(decision.sandbox_engineer) + '</span></div>' : '') +
          '</div>' +
          '<p class="wb-sub" style="margin-top:14px">Reason</p>' +
          '<p class="gate2-reason">' + ui.esc(decision.reason) + '</p>' +
          (decision.transition ? '<p class="wb-h" style="margin-top:18px">Stage transition</p>' +
          '<div class="gate2-transition">' +
            '<code>' + ui.esc(decision.transition.from) + '</code>' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><use href="#i-arrow-r"/></svg>' +
            '<code>' + ui.esc(decision.transition.to) + '</code>' +
            '<span class="gate2-transition-gate">' + ui.esc(decision.transition.gate) + '</span>' +
          '</div>' : '') +
          '<p class="wb-disclaimer">This record is the audit trail. It names who decided, when, and why.</p>' +
          '<div class="wb-actions">' +
            '<span class="wb-actions-key">Gate 2 Actions</span>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-action="g2-revise">Revise The Decision</button>' +
          '</div>' +
        '</section>';
    } else {
      decisionPanel =
        '<section class="wb-panel">' +
          '<p class="wb-h">BLM decision</p>' +
          '<div class="gate2-readiness" data-rec="' + ui.esc(prep.recommendation.key) + '" ' +
            'title="A readiness statement, not a decision. The decision below belongs to the BLM.">' +
            '<span class="gate2-rec-key">Spark Lab readiness</span>' +
            '<span class="gate2-rec-val">' + ui.esc(prep.recommendation.label) + '</span>' +
            '<span class="gate2-rec-note">' + ui.esc(prep.recommendation.reason) + '</span>' +
          '</div>' +
          '<p class="gate2-advisory">Readiness, not a decision.</p>' +

          '<div class="field" style="margin-top:16px">' +
            '<label>Decision</label>' +
            '<div class="gate2-choices" id="g2-choices">' +
              G.DECISIONS.map(function (d) {
                /* Admitting needs a record that says what will be measured. The server
                   refuses it otherwise, so the control says so first - and says why,
                   because a greyed option with no reason is its own kind of failure.
                   Deferring and declining stay available: stopping a record must always
                   be possible. */
                var blocked = d.key === 'admit' && !(window.GateExit &&
                  window.GateExit.check(state.item || {}, 'G2').ok);
                var why = '';
                if (blocked) {
                  var miss = window.GateExit.missing(state.item || {}, 'G2');
                  why = '<span class="g2-choice-note">Cannot be admitted yet: ' + miss.length +
                    ' item' + (miss.length === 1 ? '' : 's') + ' missing.</span>';
                }
                return '<label class="gate2-choice"' + (blocked ? ' data-blocked="1"' : '') + '>' +
                  '<input type="radio" name="g2-decision" value="' + ui.esc(d.key) + '"' +
                    (blocked ? ' disabled' : '') + ' />' +
                  (blocked ? why : '') +
                  '<span class="gate2-choice-body">' +
                    '<span class="gate2-choice-label">' + ui.esc(d.label) + '</span>' +
                    '<span class="gate2-choice-help">' + ui.esc(d.help) + '</span>' +
                  '</span>' +
                '</label>';
              }).join('') +
            '</div>' +
          '</div>' +

          '<div class="field">' +
            (function () {
              /* The server records the decider from the session, not from this box: a typed
                 name is discarded when there is an identity. So the box shows the identity
                 and cannot be edited - asking somebody to type a name that will be thrown
                 away is worse than not asking. With sign-in off there is nobody to read, and
                 the field stays editable so a local walk-through can still record a name. */
              var who = (window.SPARKLAB && window.SPARKLAB.identity) || {};
              var actor = who.actor || '';
              return '<label for="g2-decided-by">Decided by <span class="req-mark" ' +
                  'title="Required" aria-label="required">*</span>' +
                  (actor ? ' <span class="gate2-opt">from your sign-in</span>' : '') + '</label>' +
                '<input id="g2-decided-by" class="wb-metric-input" type="text" maxlength="80" ' +
                  'placeholder="BLM, e.g. Sarah Chen" value="' + ui.esc(actor) + '"' +
                  (actor ? ' readonly title="Recorded from the account you are signed in with"' : '') + ' />';
            })() +
          '</div>' +

          '<div class="field">' +
            '<label for="g2-reason">Reason <span class="req-mark" title="Required" aria-label="required">*</span></label>' +
            '<textarea id="g2-reason" class="wb-textarea" rows="3" maxlength="500" ' +
              'placeholder="Why this decision, in a sentence someone can read a year from now."></textarea>' +
          '</div>' +

          /* Picking a person, not typing a name: the record has to point at somebody the portal
             knows, or "who runs this" is a sentence rather than an assignment. The list comes from
             /api/v1/people, which is the directory when SSO is live and the roles file today. */
          '<div class="field">' +
            '<label for="g2-engineer">Sandbox Engineer <span class="gate2-req">required to admit — who runs the experiment</span></label>' +
            '<input id="g2-engineer" class="wb-metric-input" type="text" maxlength="80" list="g2-people" ' +
              'placeholder="Search a name or an email" autocomplete="off" />' +
            '<datalist id="g2-people"></datalist>' +
            '<p class="ad-field-note" id="g2-engineer-picked">Nobody selected yet.</p>' +
          '</div>' +

          '<div class="wb-actions">' +
            '<span class="wb-actions-key">Gate 2 Actions</span>' +
            '<button class="btn btn-primary btn-sm" type="button" data-action="g2-record">Record Decision</button>' +
          '</div>' +
          '<details class="g2-help"><summary aria-label="What recording a decision does">?</summary>' +
            '<p>Recording a decision does not deploy anything. Parked ideas keep their record and can ' +
            'return to prioritisation with new evidence.</p></details>' +
        '</section>';
    }

    $('#g2-name').textContent = it.name;
    $('#g2-code').textContent = it.code + (it.isExample ? ' · example admission' : ' · live admission');
    $('#g2-flag').textContent = it.isExample
      ? 'Example admission — seeded so the queue can be demonstrated. Not a real governance record.'
      : 'Live admission — submitted from the Foundry in this session.';

    /* People search for the assignment field. The datalist is filled once and the browser does the
       filtering, so typing a name or an email works and nothing is sent per keystroke. */
    var peopleLoaded = false;
    function loadPeople() {
      if (peopleLoaded) return;
      peopleLoaded = true;
      fetch('./api/v1/people', { headers: { accept: 'application/json' } })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          var list = $('#g2-people');
          if (!list) return;
          list.innerHTML = (d.people || []).map(function (p) {
            return '<option value="' + ui.esc(p.alias) + '">' + ui.esc(p.name) + ' · ' +
              ui.esc(p.email) + (p.title ? ' · ' + ui.esc(p.title) : '') + '</option>';
          }).join('');
        })
        .catch(function () { peopleLoaded = false; });
    }

    loadPeople();
    $('#g2-body').innerHTML =
      '<div class="wb-grid">' +
        '<div>' +
          '<section class="wb-panel">' +
            '<p class="wb-h">What is being proposed</p>' +
            '<p class="wb-hyp">' + ui.esc(state.source.hypothesis || '—') + '</p>' +
            '<p class="wb-sub">Smallest proving experiment</p>' +
            '<p class="wb-smallest">' + ui.esc(
              (recordOf().derived && recordOf().derived.smallest_experiment) ||
              state.source.smallest_experiment || '—') + '</p>' +
            '<div class="assessment-rows">' +
              '<div class="assessment-row"><span class="assessment-key">Business Line</span><span class="assessment-value">' + ui.esc(it.business_line || '—') + '</span></div>' +
              '<div class="assessment-row"><span class="assessment-key">Alignment</span><span class="assessment-value">' + ui.esc(alignmentLabel(it.alignment)) + '</span></div>' +
              '<div class="assessment-row"><span class="assessment-key">Scope</span><span class="assessment-value">' + ui.esc(state.source.business_scope_label || '—') + '</span></div>' +
              '<div class="assessment-row"><span class="assessment-key">Duration</span><span class="assessment-value">' + ui.esc(state.source.duration_label || '—') + '</span></div>' +
              '<div class="assessment-row"><span class="assessment-key">Measurable Metrics</span><span class="assessment-value">' + it.prep.measurable_metrics + '</span></div>' +
            '</div>' +
          '</section>' +
          renderProposal() +
        '</div>' +
        '<div>' + decisionPanel +
          /* The readiness statement names one below-the-bar item and this list is the reason:
             one row per evidence item with the level it reached. It sat at the bottom of the
             proposal column, where it read as an appendix to a form, and left the two columns
             ending at different heights. Beside the decision it explains it. */
          '<section class="wb-panel" style="margin-top:20px">' +
            '<p class="wb-h">Evidence required at Gate 2</p>' +
            '<div class="gate2-ev-list">' + evRows + '</div>' +
          '</section>' +
        '</div>' +
      '</div>';
  }

  /* One listener for the indicator selects, delegated: rows are added and removed, so a
     listener per row would leak and a listener per render would double up. */
  document.addEventListener('change', function (e) {
    var sel = e.target;
    if (!sel || !sel.matches || !sel.matches('#g2-kpi-body [data-k="name-select"]')) return;
    var row = sel.closest('[data-g2-kpi-row]');
    var other = row ? row.querySelector('[data-k="name-other"]') : null;
    if (!other) return;
    var isOther = sel.value === '__other';
    other.hidden = !isOther;
    if (isOther) other.focus();
  });

  /* ---------------------------------------------------------------- events -- */
  function initQueue() {
    renderLegend();
    renderKpis();
    renderFilters();
    renderQueue();
    /* The four cards and the chips set the same filter. */
    $('#gate2-kpis').addEventListener('click', function (e) {
      var b = e.target.closest('[data-kpi-filter]');
      if (!b) return;
      state.filter = b.getAttribute('data-kpi-filter');
      renderFilters();
      renderQueue();
      var q = document.getElementById('queue');
      if (q && q.scrollIntoView) q.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    $('#g2-filters').addEventListener('click', function (e) {
      var b = e.target.closest('[data-status]');
      if (!b) return;
      state.filter = b.getAttribute('data-status');
      renderFilters();
      renderQueue();
    });
  }

  function initWorkbench() {
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-action]');
      if (!b) return;
      var a = b.getAttribute('data-action');
      if (a === 'g2-kpi-add') {

        var kbody = document.getElementById('g2-kpi-body');

        if (kbody) kbody.insertAdjacentHTML('beforeend', kpiRow(null));

        return;

      }

      /* Choosing "Other…" reveals the box; going back to a listed name hides it again, so a
         record cannot carry both a chosen name and a leftover free-text value. */
      if (a === 'g2-kpi-other-toggle') return;

      if (a === 'g2-capex-save' || a === 'g2-sixpager-save') {
        var patch = {};
        if (a === 'g2-capex-save') {
          var raw = String((document.getElementById('g2-capex') || {}).value || '').trim();
          patch.capex_usd = raw === '' ? null : Number(raw);
        } else {
          patch.six_pager = String((document.getElementById('g2-sixpager') || {}).value || '');
        }
        saveProposal(patch).then(function (out) {
          if (!out.saved) { ui.toast('Could not save it', (out.body && out.body.error) || 'refused'); return; }
          state.item = (out.body && out.body.record) || state.item;
          renderWorkbench();
          ui.toast('Saved to the record', 'The admission requirements were recalculated.');
        });
        return;
      }

      if (a === 'g2-kpi-remove') {

        var krow = b.closest('[data-g2-kpi-row]');

        if (krow) krow.parentNode.removeChild(krow);

        return;

      }

      if (a === 'g2-save-proposal') {

        saveProposal(readProposal()).then(function (res) {

          if (!res.saved) {

            ui.toast('Could not save the proposal',

              (res.body && (res.body.detail || res.body.error)) || 'the record refused it');

            return;

          }

          state.item = res.body.record || state.item;

          ui.toast('Proposal saved', 'Written to the record. The gate reads it from there.');

          renderWorkbench();

        });

        return;

      }

      if (a === 'g2-record') {
        var picked = document.querySelector('input[name="g2-decision"]:checked');
        if (!picked) {
          ui.toast('Choose a decision', 'Admit, defer, or decline — the BLM picks one.');
          return;
        }
        var entry = G.record(state.item.code, {
          key: picked.value,
          decided_by: ($('#g2-decided-by') || {}).value || '',
          reason: ($('#g2-reason') || {}).value || '',
          sandbox_engineer: ($('#g2-engineer') || {}).value || ''
        });
        if (entry && entry.error) {
          ui.toast('Cannot record that', entry.error);
          return;
        }
        state.item.decision = entry;
          renderWorkbench();
          /* Wait for the record to answer. Saying "admitted" over a failed save is the
             one thing this screen must never do: it would put a decision on the glass
             that the audit trail does not have. */
          var send = entry._send || Promise.resolve({ saved: true });
          send.then(function (res) {
            if (!res || !res.saved) {
              var body = (res && res.body) || {};
              var items = body.items || [];
              var missing = items.filter(function (i) { return !i.ok; })
                .map(function (i) { return i.label; }).join(', ');
              ui.toast('The record refused this decision',
                (body.detail || body.error || 'the record did not move') +
                (missing ? ' Missing: ' + missing + '.' : ''));
              return;
            }
            ui.toast(entry.decision_label,
              entry.decided_by + ' · ' + (entry.outcome === 'admitted'
                ? 'the pilot is admitted to Sandbox'
                : entry.outcome === 'parked'
                  ? 'parked with the reason recorded — it can return with new evidence'
                  : 'deferred pending further evidence'));
          });
          return;
      }
      if (a === 'g2-revise') {
        G.clear(state.item.code);
        state.item.decision = null;
        ui.toast('Decision reopened', 'The previous record is cleared for this session so the call can be revised.');
        renderWorkbench();
        return;
      }
    });
  }

  function boot() {
    var code = new URLSearchParams(window.location.search).get('a');
    /* The queue and the workbench both need the record store, so it is read before either
       renders - otherwise the page paints four examples and then replaces them. */
    loadRecords().then(function () {
      if (!code) { initQueue(); return; }
      startWorkbench(code);
    }).catch(function () {
      if (!code) { initQueue(); return; }
      startWorkbench(code);
    });
  }

  function startWorkbench(code) {

    var items = queueItems();
    var found = items.filter(function (x) { return x.code === code; })[0];
    var section = $('#queue');

    if (!found) {
      section.innerHTML = '<p class="sbx-note">No admission with that code.</p>';
      renderLegend(); renderKpis();
      return;
    }

    /* the source admission, for the fields the queue does not carry */
    var source = (P && P.experiments().filter(function (e) { return e.code === code; })[0]) || null;
    state.source = {
      hypothesis: source ? source.hypothesis : '',
      smallest_experiment: source ? source.smallest_experiment : '',
      business_scope_label: source ? source.business_scope_label : '',
      duration_label: source ? source.duration_label : ''
    };
    state.item = found;
    document.body.classList.add('is-workbench');

    section.setAttribute('aria-labelledby', 'g2-name');
    section.innerHTML =
      '<div class="wb-head">' +
        '<div>' +
          '<p class="eyebrow" id="g2-code"></p>' +
          '<h2 class="mp-title" id="g2-name" style="font-size:30px"></h2>' +
          '<p class="sbx-note" id="g2-flag" style="margin-top:12px"></p>' +
        '</div>' +
        '<a class="btn btn-ghost btn-sm" href="./gate2.html">Back to queue</a>' +
      '</div>' +
      '<div id="g2-body"></div>';

    renderLegend();
    renderKpis();
    renderWorkbench();
    initWorkbench();
  }

  if (ui.iconsReady && ui.iconsReady.then) ui.iconsReady.then(boot, boot);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
