/* ============================================================================
   Spark Lab — Foundry inbox.
   Reads and writes through the record API, so this is the first surface that
   works on what colleagues actually submitted rather than on catalogue fixture.
   ========================================================================== */
(function () {
  'use strict';

  var R = window.SPARKLAB_GATE1_REVIEW;
  var C = window.SPARKLAB_CATALOG;
  var ui = window.SPARKLAB.ui;
  if (!R || !ui) return;

  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var state = { records: [], filter: 'all', q: '', code: null, current: null };

  /* The five structured elements, in the intake's own order and wording, so the
     panel reads exactly what the submitter reviewed. */
  /* The record type is stored as a key; this is what somebody reads. */
  var TYPE_LABELS = {
    digital_product: 'Digital Product', ai_model: 'AI Model', automation: 'Automation',
    analytics: 'Analytics', process: 'Process'
  };
  function typeLabel(t) {
    if (!t) return '—';
    return TYPE_LABELS[t] || String(t).replace(/_/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }

  /* When the submitter picked a line the assistant had suggested otherwise, say both: a record
     that silently replaces a decision with a guess is the kind of detail that turns into an
     argument six months later. */
  function domainNote(rec) {
    var d = (rec && rec.derived) || {};
    var chosen = d.chosen_business_line, said = d.suggested_business_line;
    if (chosen && said && chosen !== said) return ' (chosen by the submitter; the assistant suggested ' + said + ')';
    return '';
  }

  var ELEMENTS = [
    { key: 'overview',          label: 'Overview' },
    { key: 'problem_statement', label: 'Problem Statement' },
    { key: 'current_state',     label: 'Current State' },
    { key: 'proposed_solution', label: 'Proposed Solution' },
    { key: 'business_value',    label: 'Expected Business Value' }
  ];

  function alignmentLabel(k) {
    if (!k) return '—';
    return (C && C.alignmentLabel) ? C.alignmentLabel(k) : k;
  }
  function daysAgo(iso) {
    var t = new Date(iso).getTime();
    if (isNaN(t)) return null;
    return Math.floor((Date.now() - t) / 86400000);
  }
  /* A card that reports a number is a card people click. Each one filters the list underneath to
     the records it counts, so "16 awaiting triage" answers "which sixteen?" in one click. */
  /* Icon and number. The label lives in the tooltip and the accessible name, not on the card:
     four cards with four captions and four grey sentences is a paragraph pretending to be a
     summary. */
  function kpi(v, label, note, icon, stage) {
    var tag = stage ? 'button' : 'article';
    return '<' + tag + ' class="glass kpi-card kpi-compact reveal" data-delay="0"' +
        (stage ? ' type="button" data-stage="' + ui.esc(stage) + '"' : '') +
        ' title="' + ui.esc(label) + '" aria-label="' + ui.esc(label + ': ' + v) + '">' +
      '<span class="kpi-icon">' + ui.icon(icon || 'i-bulb', 30, 1.5) + '</span>' +
      '<span class="kpi-value">' + ui.esc(String(v)) + '</span>' +
      '<span class="kpi-tip" role="tooltip">' + ui.esc(label) + '</span>' +
    '</' + tag + '>';
  }

  /* ------------------------------------------------------------------ API --- */
  function api(path, options) {
    return fetch('./api/v1/records' + (path || ''), options).then(function (r) {
      if (!r.ok) return r.json().then(function (b) { throw new Error(b.error || ('HTTP ' + r.status)); });
      return r.json();
    });
  }
  function patch(code, body) {
    return api('/' + encodeURIComponent(code), {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
    });
  }

  function load() {
    return api('').then(function (out) {
      state.records = out.records || [];
      render();
    }).catch(function (err) {
      $('#ib-note').innerHTML = '<strong>The record store is unreachable.</strong> ' +
        'Submissions could not be loaded (' + ui.esc(err.message) + '). The API is served by server.js — ' +
        'if you opened this file directly rather than through the server, that is the cause.';
      $('#ib-grid').innerHTML = '';
      renderKpis();
    });
  }

  /* --------------------------------------------------------------- legend --- */
  /* ---------------------------------------------------------------- stage bar ---
     The record already knows which stage it is in, when it entered it, and who moved
     it there. What it could not answer was the three things a reader actually asks:
     where am I, who has it now, and what makes it move. This is a generated view over
     data that is already recorded, not a new field. */
  var STAGE_LINE = ['idea', 'prioritised', 'sandbox', 'validated', 'productising', 'deployed', 'realised'];
  var STAGE_LABEL = {
    idea: 'Idea', prioritised: 'Prioritised', sandbox: 'Sandbox', validated: 'Validated',
    productising: 'Production', deployed: 'Deployed', realised: 'Realised',
    parked: 'Parked', rejected: 'Rejected'
  };
  /* Who holds it and what moves it on, per stage. From the roles matrix the team agreed,
     not invented here. */
  var STAGE_OWNER = {
    idea:         { who: 'Submitter', next: 'Scoring in Foundry Evaluation' },
    /* The proposal is written before Gate 2, not after it: Gate 2 decides whether the
       experiment is worth admitting, and there is nothing to admit until the hypothesis,
       the minimum experiment, the baseline and the target exist. Readings come after
       admission and before Gate 3. The previous version had these two rows one stage
       late, which made the stage bar tell people to write a proposal they had already
       written. */
    prioritised:  { who: 'Idea owner, with the six pages requested',
                    next: 'Write the proposal: hypothesis, minimum experiment, baseline, target, period. Then Gate 2 approves it (BLM)' },
    sandbox:      { who: 'Idea owner', next: 'Record readings during the experiment, then submit Gate 3' },
    validated:    { who: 'Digital team', next: 'Productisation: business case, architecture and security review' },
    productising: { who: 'Digital team', next: 'Release review: rollback plan, named operations owner' },
    deployed:     { who: 'Digital team and business', next: 'Track the realised benefit' },
    realised:     { who: 'Closed', next: 'No further action' }
  };

  function daysIn(iso) {
    if (!iso) return null;
    var t = new Date(iso).getTime();
    if (isNaN(t)) return null;
    return Math.floor((Date.now() - t) / 86400000);
  }

  /* --------------------------------------------------------------- six pages ---
     The six-page document is written in Ace and pasted here. It is not generated from the
     record, because three of its six sections ask questions only the author can answer:
     what was already tried, what a panel will challenge, and which number counts as success.

     Stored on the record so it survives the tab, and shown on the page so printing gives the
     document somebody wrote rather than a form the system filled in. */

  /* The six sections, in the order the document is read. Names fixed here so the pasted
     JSON and the printed page cannot drift apart. */
  var SIX_SECTIONS = [
    { key: 'what_and_why', label: 'What and why' },
    { key: 'evidence',     label: 'What we know' },
    { key: 'design',       label: 'How it would work' },
    { key: 'results',      label: 'What we measured' },
    { key: 'worth',        label: 'What it is worth' },
    { key: 'next',         label: 'What happens next' }
  ];

  function sixPagesHtml(text) {
    var raw = String(text || '').trim();
    if (raw.charAt(0) === '{') {
      var payload = null;
      try { payload = JSON.parse(raw); } catch (e) { payload = null; }
      if (payload && typeof payload === 'object') {
        var known = SIX_SECTIONS.filter(function (sec) {
          return payload[sec.key] != null && String(payload[sec.key]).trim();
        });
        if (known.length) {
          return known.map(function (sec) {
            return '<h4 class="ib-sixpages-h">' + ui.esc(sec.label) + '</h4>' +
              '<p>' + ui.esc(String(payload[sec.key]).trim()).replace(/\n/g, '<br />') + '</p>';
          }).join('');
        }
      }
    }
    /* Not JSON, or JSON without the six keys: treat it as the document itself. */
    return raw.split(/\n\s*\n/).map(function (para) {
      return '<p>' + ui.esc(para).replace(/\n/g, '<br />') + '</p>';
    }).join('');
  }


  /* ------------------------------------------------------------ experiment ---
     The sandbox is where an idea stops being a proposal. An experiment is started with a
     hypothesis, runs are recorded as they happen, readings are the numbers, and closing it is
     not a verdict - Gate 3 decides that, and this says so on the panel.

     Everything here posts to an append-only endpoint. There is no edit and no delete, because a
     run that can be changed afterwards is not a record of anything. */
  function renderExperiment(rec) {
    var host = document.getElementById('ib-experiment');
    if (!host) return;
    if (!rec) { host.innerHTML = ''; return; }

    var inSandbox = rec.stage === 'sandbox';
    /* Who may write here: the person running the experiment. Everyone else reads it. Until
       sign-in is switched on there is no identity, and an unidentified page has to assume the
       person in front of it is the owner - the server refuses the write either way. */
    var me = (window.SPARKLAB && window.SPARKLAB.identity && window.SPARKLAB.identity.actor) || null;
    var owners = [rec.owner_id, (rec.decision && rec.decision.sandbox_engineer),
                  rec.next_step_by, rec.created_by].filter(Boolean);
    var canEdit = !me || owners.indexOf(me) >= 0;
    var exps = rec.experiments || [];
    var readings = rec.readings || [];
    var kpis = rec.kpis || [];

    if (!inSandbox && !exps.length) { host.innerHTML = ''; return; }

    var parts = [];

    /* The bar a person needs at the top of a running experiment: how long it has been going,
       against how long it was admitted for, and what the next action is. */
    var entered = rec.stage_entered_at || rec.updated_at || rec.created_at;
    /* The window is the one the BLM admitted to, dated by the server at the Gate 2 transition
       (experiment_started_at / experiment_ends_at). Records written before that change only carry
       a period in words, which is read as a fallback - and where neither exists the bar says the
       end was never set rather than inventing a finish line. */
    var startedAt = Date.parse(rec.experiment_started_at || entered || '') || null;
    var endsAt = rec.experiment_ends_at ? Date.parse(rec.experiment_ends_at) : null;

    var WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
                  ten: 10, eleven: 11, twelve: 12 };
    var weeks = Number((rec.derived || {}).duration_weeks);
    if (!isFinite(weeks) || weeks <= 0) {
      var durText = String((rec.derived || {}).duration || '').toLowerCase();
      weeks = Number((durText.match(/[0-9]+(\.[0-9]+)?/) || [])[0]);
      if (!isFinite(weeks)) {
        Object.keys(WORDS).forEach(function (w) {
          if (!isFinite(weeks) && durText.indexOf(w) >= 0) weeks = WORDS[w];
        });
      }
    }
    var total = endsAt && startedAt ? Math.round((endsAt - startedAt) / 86400000)
      : (isFinite(weeks) && weeks > 0 ? Math.round(weeks * 7) : null);
    /* A countdown, not a position in a range: it is the one number a person checks, and it moves
       by itself because it is computed from the end date rather than stored. */
    var endPoint = endsAt || (startedAt && total ? startedAt + total * 86400000 : null);
    var remaining = endPoint ? Math.ceil((endPoint - Date.now()) / 86400000) : null;

    var owner = rec.owner_id || (rec.decision && rec.decision.sandbox_engineer) || null;

    parts.push('<section class="ib-exp-bar">' +
      '<span class="ib-exp-bar-stage">Sandbox</span>' +
      '<span class="ib-exp-bar-count">' + (
        remaining == null ? 'no end date set'
          : remaining > 1 ? remaining + ' days left'
          : remaining === 1 ? '1 day left'
          : remaining === 0 ? 'last day'
          : Math.abs(remaining) + ' day' + (Math.abs(remaining) === 1 ? '' : 's') + ' over') +
      '</span>' +
      '</section>');

    parts.push('<section class="wb-panel"><p class="wb-h">Experiment ' +
      '<span class="gate2-opt">' + (inSandbox ? 'this is what Gate 3 will judge' : 'closed') + '</span></p>');
    var smallest = (rec.derived || {}).smallest_experiment;

    /* What was admitted, read back from Gate 2. Read-only, because the question cannot change
       once the experiment has started - a moved target is how a test passes itself. */
    var admittedHyp = (exps[0] && exps[0].hypothesis) || rec.hypothesis;
    if (admittedHyp) {
      parts.push('<div class="ib-exp-spec">');
      parts.push('<p class="wb-sub">What we are testing</p>');
      parts.push('<p class="ib-exp-hyp">' + ui.esc(admittedHyp) + '</p>');
      if (kpis.length) {
        parts.push('<table class="ib-exp-kpis"><thead><tr>' +
          '<th>Indicator</th><th>Baseline</th><th>Target</th><th>Unit</th><th>Direction</th></tr></thead><tbody>' +
          kpis.map(function (k) {
            return '<tr><td>' + ui.esc(k.name) + '</td><td>' + ui.esc(String(k.baseline)) + '</td>' +
              '<td>' + ui.esc(String(k.target)) + '</td><td>' + ui.esc(k.unit) + '</td>' +
              '<td>' + (k.direction === 'up' ? '↑ higher is better' : '↓ lower is better') + '</td></tr>';
          }).join('') + '</tbody></table>');
      }
      /* "Smallest proving experiment" is the proposal's own note about method; it was one more
         sentence in the middle of the numbers. It lives behind the panel heading's title now. */

      parts.push('</div>');

    /* Where the owner says what happens next. Without it the bar had to guess from the state,
       which is how a page ends up telling an audience a plan nobody made. */
    if (!closed && canEdit) {
      parts.push('<div class="ib-next-step">' +
        '<label for="ib-next-step">What happens next</label>' +
        '<input class="wb-metric-input" id="ib-next-step" maxlength="160" ' +
          'placeholder="One line, e.g. run the same job on a second well"' +
          ' value="' + ui.esc(rec.next_step || '') + '" />' +
        '<button class="btn btn-ghost btn-sm" type="button" data-action="ib-next-save">Save</button>' +
        (rec.next_step
          ? '<span class="ib-next-by">set by ' + ui.esc(rec.next_step_by || 'not recorded') +
            (rec.next_step_at ? ' on ' + ui.esc(new Date(rec.next_step_at).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })) : '') + '</span>'
          : '<span class="ib-next-by">not stated yet</span>') +
      '</div>');
    }
    }

    if (!exps.length) {
      parts.push('<p class="sbx-note">No experiment yet. State what would prove this wrong; Gate 3 ' +
        'judges the result, so the person who runs it does not also grade it.</p>');
      parts.push('<div class="ib-field" style="margin-top:10px"><label for="ib-exp-hyp">Expectations</label>' +
        '<input class="wb-metric-input" id="ib-exp-hyp" maxlength="300" ' +
        'placeholder="If we do X, then Y should move from its baseline towards its target" /></div>');
      parts.push('<div class="wb-actions" style="margin-top:10px">' +
        '<button class="btn btn-primary btn-sm" type="button" data-action="ib-exp-start">Start the experiment</button></div>');
    } else {
      exps.forEach(function (x) {
        var open = !x.closed_at;
        /* The hypothesis is already stated once, in "what we are testing". Repeating it as the
           card title left the reader looking for the difference between two identical sentences,
           and "Measuring k1, k2" named internal ids nobody outside this file has ever seen. */
        var measured = (x.kpi_ids || []).map(function (id) {
          var k = kpis.filter(function (y) { return y && y.id === id; })[0];
          return k ? k.name : id;
        });
        parts.push('<div class="ib-exp">' +
          '<div class="ib-exp-head"><strong>Runs</strong>' +
            '<span class="ib-exp-state">' + (open ? 'running' : 'closed') + '</span></div>' +
          (measured.length
            ? '<p class="sbx-note">Measuring ' + ui.esc(measured.join(' · ')) +
              ' · ' + (x.runs || []).length + ' run' + ((x.runs || []).length === 1 ? '' : 's') + '</p>'
            : ''));

        if ((x.runs || []).length) {
          parts.push('<div class="ib-exp-runs">' + x.runs.map(function (r) {
            return '<div class="ib-exp-run"><span>' + ui.esc(String(r.params_hash || '').replace(/^job/, 'Job')) + '</span>' +
              '<span class="ib-run-out" data-out="' + ui.esc(r.outcome) + '">' + ui.esc(r.outcome) + '</span></div>';
          }).join('') + '</div>');
        }

        if (open && canEdit) {
          parts.push('<div class="ib-score-form" style="margin-top:12px">' +
            '<div class="ib-field"><label for="ib-run-params">Parameters</label>' +
              '<input class="wb-metric-input" id="ib-run-params" maxlength="80" placeholder="what was run" /></div>' +
            '<div class="ib-field"><label for="ib-run-outcome">Outcome</label>' +
              '<select class="wb-metric-input" id="ib-run-outcome">' +
                '<option value="passed">passed</option><option value="failed">failed</option>' +
                '<option value="inconclusive">inconclusive</option></select></div>' +
            (kpis.length ? '<div class="ib-field"><label for="ib-read-kpi">Reading</label>' +
              '<select class="wb-metric-input" id="ib-read-kpi">' + kpis.map(function (k) {
                return '<option value="' + ui.esc(k.id) + '">' + ui.esc(k.name) + ' (' + ui.esc(k.unit) + ')</option>';
              }).join('') + '</select></div>' +
              '<div class="ib-field"><label for="ib-read-val">Value</label>' +
              '<input class="wb-metric-input" id="ib-read-val" type="number" step="any" placeholder="number" /></div>' : '') +
            '</div>' +
            '<div class="wb-actions" style="margin-top:10px">' +
              '<button class="btn btn-ghost btn-sm" type="button" data-action="ib-run-add" data-exp="' + ui.esc(x.id) + '">Add a run</button>' +
              (kpis.length ? '<button class="btn btn-ghost btn-sm" type="button" data-action="ib-read-add" data-exp="' + ui.esc(x.id) + '">Record the reading</button>' : '') +
              /* What Gate 3 will ask, answered now from the readings: every indicator against
                 the target Gate 2 admitted, plus who judges it. Not advice - the rule. */
              '<button class="btn btn-primary btn-sm" type="button" data-action="ib-exp-close" ' +
                'data-exp="' + ui.esc(x.id) + '" ' +
                'title="Closing records what happened. Gate 3 decides whether it worked.">Close the experiment</button>' +
              (function () {
                if (!window.SPARKLAB_GATE3 || !window.SPARKLAB_GATE3.targetsMet) return '';
                var t = window.SPARKLAB_GATE3.targetsMet(rec);
                var judge = window.SPARKLAB_GATE3.judgeFor ? window.SPARKLAB_GATE3.judgeFor(rec) : null;
                return '<span class="ib-exp-verdict">' +
                  (t.ok ? 'On the readings, every target is met'
                        : 'On the readings: ' + ui.esc(t.why)) +
                  (judge ? ' \u00b7 judged by ' + ui.esc(judge) : '') + '</span>';
              })() +
            '</div>');
        }
        parts.push('</div>');
      });
    }

    if (readings.length) {
      /* One row per indicator, not per reading. A second reading of the same indicator is the
         same measurement taken again, so what a reader wants is where it started, where it is now,
         and how many times it was taken - not four near-identical lines to compare by eye.
         "Now" is the latest reading; the first is the earliest, and the two are shown because a
         rise followed by a fall is a different finding from a steady climb. */
      var byKpi = {};
      readings.forEach(function (r) {
        var key = r.kpi_id || '—';
        if (!byKpi[key]) byKpi[key] = [];
        byKpi[key].push(r);
      });
      Object.keys(byKpi).forEach(function (key) {
        byKpi[key].sort(function (a, b) { return String(a.at || '').localeCompare(String(b.at || '')); });
      });
      parts.push('<p class="wb-h" style="margin-top:16px">Progress</p>' +
        '<table class="ib-exp-progress"><thead><tr>' +
          '<th>Indicator</th><th>Baseline</th><th>Target</th><th>Latest</th>' +
          '<th>Move since baseline</th><th>Readings</th>' +
        '</tr></thead><tbody>' + Object.keys(byKpi).map(function (key) {
          var list = byKpi[key];
          var k = kpis.filter(function (x) { return x && x.id === key; })[0] || {};
          var latest = list[list.length - 1];
          var first = list[0];
          var moved = (k.baseline != null && latest.value != null)
            ? (Number(latest.value) - Number(k.baseline)) : null;
          var toward = null;
          if (moved != null && k.target != null) {
            var needed = Number(k.target) - Number(k.baseline);
            toward = (needed === 0) ? 'at target'
              : ((moved >= 0) === (needed >= 0) ? 'towards target' : 'away from target');
          }
          /* How far the readings have walked, which is not the same as how far the latest one
             sits from the baseline: three readings that drift down beat one lucky measurement. */
          var walked = (list.length > 1 && first.value != null && latest.value != null)
            ? (Number(latest.value) - Number(first.value)) : null;
          return '<tr><td>' + ui.esc(k.name || key) + '</td>' +
            '<td>' + ui.esc(String(k.baseline != null ? k.baseline : '—')) + '</td>' +
            '<td>' + ui.esc(String(k.target != null ? k.target : '—')) + ' ' + ui.esc(k.unit || latest.unit) + '</td>' +
            '<td><strong>' + ui.esc(String(latest.value)) + ' ' + ui.esc(latest.unit) + '</strong></td>' +
            '<td>' + (moved == null ? '—'
              : (moved > 0 ? '+' : '') + moved + (toward ? ' · ' + toward : '')) +
              (walked == null ? '' : '<span class="ib-exp-walked">' +
                (walked > 0 ? '+' : '') + walked + ' over ' + list.length + ' readings</span>') + '</td>' +
            '<td>' + list.length + '</td></tr>';
        }).join('') + '</tbody></table>');
    }

    parts.push('</section>');
    host.innerHTML = parts.join('');
  }

  /* The same number the server uses, sent with the record. Kept in one place on this page so a
     change of mind about the figure is one edit, not three. */
  var CAPEX_THRESHOLD = 5000;


  /* ---------------------------------------------------------- attachments ---
     What is on the record, with a way to get each one back. The upload path existed and no page
     showed the result, so a document could be attached and then be invisible - which is worse
     than not accepting it. */
  /* The documents panel used to be its own section, labelled "Documents" with an
     "Upload a document" button, while a second section lower down called "Attachments"
     accepted the same things through a second button. Two doors, two sets of limits that
     disagreed (60 MB there, 100 MB here), and one of them said 100 MB while the server
     refuses at 60. Both lists now live in one panel, built by photosPanel(); this function
     stays as the place to put anything that is not a file. */
  function renderAttachments() { /* merged into photosPanel */ }

  function renderSixPages(rec) {
    var host = document.getElementById('ib-sixpages');
    if (!host) return;
    var text = (rec && rec.six_pager) || '';
    var written = String(text).trim().length > 0;
    var capex = rec && rec.capex_usd != null ? Number(rec.capex_usd) : null;
    var required = capex != null && capex >= CAPEX_THRESHOLD;

    /* One card, because the question and the answer are the same question: the capital figure
       decides whether the six pages are needed, so putting them on separate cards made the reader
       hold two things that belong together. Under the threshold the page says so in one line and
       shows nothing else - most ideas never reach $5,000 and should not be shown a document box. */
    host.innerHTML =
      '<section class="wb-panel">' +
        '<p class="wb-h">The six pages ' +
          '<span class="gate2-opt">' + (required
            ? (written ? 'written, stored here' : 'required at this capital')
            : 'not required below $' + CAPEX_THRESHOLD) + '</span></p>' +
        '<div class="ib-capex">' +
          '<label for="ib-capex" class="ib-capex-label">Capital needed, USD</label>' +
          '<input class="wb-metric-input" id="ib-capex" type="number" min="0" step="100" ' +
            'value="' + (capex != null ? ui.esc(String(capex)) : '') + '" placeholder="0" />' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="ib-capex-save">Save</button>' +
          '<span class="ib-capex-note" id="ib-capex-note">' + (required
            ? 'above $' + CAPEX_THRESHOLD + ', so the six pages are required'
            : 'below $' + CAPEX_THRESHOLD + ', so the one-page card is enough') + '</span>' +
        '</div>' +
        (required
          ? '<p class="sbx-note" style="margin-top:12px">The assistant writes all six sections. Paste what ' +
              'it returns, as text or as JSON; where it does not know a number it says so, and a missing ' +
              'number is better than an invented one.</p>' +
            '<div class="ib-prompt">' +
              '<button class="btn btn-ghost btn-sm" type="button" data-action="ib-prompt">Show the prompt</button>' +
              '<span class="ib-prompt-warn">Copy it into an approved AI tool. Do not paste confidential data ' +
                'into one that is not.</span>' +
            '</div>' +
            '<textarea id="ib-prompt-text" class="wb-textarea" rows="10" readonly hidden></textarea>' +
            '<textarea id="ib-sixpages-text" class="wb-textarea" rows="' + (written ? 14 : 6) + '" ' +
              'maxlength="20000" placeholder="Paste the six pages here: the text, or a JSON object with what_and_why, evidence, design, results, worth and next.">' +
              ui.esc(text) + '</textarea>' +
            '<div class="wb-actions" style="margin-top:10px">' +
              '<button class="btn btn-primary btn-sm" type="button" data-action="ib-sixpages-save">Save to the record</button>' +
              (written ? '<span class="wb-sub" style="margin-left:10px">' +
                ui.esc(String(text).length) + ' characters</span>' : '') +
            '</div>' +
            (written ? '<div class="ib-sixpages-body">' + sixPagesHtml(text) + '</div>' : '')
          : '') +
      '</section>';
  }

  function renderStageBar(rec) {
    var el = document.getElementById('ib-stagebar');
    if (!el) return;
    var stage = rec.stage || 'idea';
    var exited = stage === 'parked' || stage === 'rejected';
    var idx = STAGE_LINE.indexOf(stage);
    var days = daysIn(rec.stage_entered_at);
    var owner = STAGE_OWNER[stage] || {};
    var t = rec.transitions || [];
    var last = t.length ? t[t.length - 1] : null;

    var steps = STAGE_LINE.map(function (s, i) {
      var cls = 'sb-step' + (exited ? '' : (i < idx ? ' sb-done' : (i === idx ? ' sb-now' : '')));
      return '<li class="' + cls + '"><span class="sb-dot"></span><span class="sb-name">' +
        ui.esc(STAGE_LABEL[s]) + '</span></li>';
    }).join('');

    var head = exited
      ? '<span class="sb-exit">' + ui.esc(STAGE_LABEL[stage]) + '</span>'
      : (last && last.decided_by
          ? 'Moved here by <strong>' + ui.esc(last.decided_by) + '</strong>' +
            (last.gate ? ' at ' + ui.esc(last.gate) : '') +
            (last.at ? ' on ' + new Date(last.at).toLocaleDateString('en-GB',
              { day: 'numeric', month: 'short', year: 'numeric' }) : '')
          : 'No decision recorded yet');

    el.innerHTML =
      '<ol class="sb-line">' + steps + '</ol>' +
      '<div class="sb-meta">' +
        '<span class="sb-who">' + (exited ? 'Closed' : 'With <strong>' + ui.esc(owner.who || '') + '</strong>') + '</span>' +
        '<span class="sb-next">' + (exited ? 'No further action' : ui.esc(owner.next || '')) + '</span>' +
        (days !== null && !exited ? '<span class="sb-days">' + days + ' day' + (days === 1 ? '' : 's') + ' in this stage</span>' : '') +
      '</div>' +
      '<p class="sb-history">' + head + '</p>';
  }
  function renderLegend() {
    $('#ib-legend').innerHTML = [
      { t: 'Colleagues Submit', d: 'One free-text description, structured automatically' },
      { t: 'Foundry Evaluation Scores It', d: 'The assessment seats score value, feasibility, effort, risk and confidence' },
      { t: 'The DGM Decides', d: 'Advance or park, with a reason — and can override Foundry Evaluation' }
    ].map(function (x) {
      return '<div class="reuse-step">' +
        '<i><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><use href="#i-check"/></svg></i>' +
        '<span>' + ui.esc(x.t) + '<em>' + ui.esc(x.d) + '</em></span></div>';
    }).join('');
  }

  function stageLabel(s) {
    var map = { idea: 'New', prioritised: 'Prioritised', sandbox: 'Sandbox', parked: 'Parked', deployed: 'Deployed', realised: 'Realised' };
    return map[s] || s;
  }

  /* What the queue is about: not a draft its author cancelled. */
  function liveRecords() {
    return (state.records || []).filter(function (r) { return r && r.status !== 'discarded'; });
  }

  function renderKpis() {
    var total = liveRecords().length;
    /* A cancelled draft is not waiting for anybody, so neither the counts nor the list
       include it. Filtered here and used locally: assigning back to state.records from a
       counting function made the list empty whenever the counts ran first. */
    var live = liveRecords();
    var fresh = live.filter(function (r) { return r.stage === 'idea'; }).length;
    var done = live.filter(function (r) { return r.stage === 'prioritised'; }).length;
    var parked = live.filter(function (r) { return r.stage === 'parked'; }).length;
    $('#inbox-kpis').innerHTML =
      kpi(total, 'Submissions', 'collected from colleagues', 'i-bulb', 'all') +
      kpi(fresh, 'Awaiting Approval', 'not yet scored in Foundry Evaluation', 'i-hourglass', 'idea') +
      kpi(done, 'Prioritised', 'advanced at Gate 1', 'i-check', 'prioritised') +
      kpi(parked, 'Parked', 'a recorded no is a healthy signal', 'i-box', 'parked');
  }

  function renderFilters() {
    var groups = [
      { key: 'all', label: 'All' },
      { key: 'idea', label: 'Awaiting approval' },
      { key: 'prioritised', label: 'Prioritised' },
      { key: 'parked', label: 'Parked' }
    ];
    $('#ib-filters').innerHTML = groups.map(function (g) {
      var n = g.key === 'all' ? liveRecords().length
        : liveRecords().filter(function (r) { return r.stage === g.key; }).length;
      return '<button class="sbx-chip" type="button" data-stage="' + g.key + '" aria-pressed="' +
        (state.filter === g.key) + '">' + ui.esc(g.label) + ' <span class="sbx-chip-count">' + n + '</span></button>';
    }).join('');
  }

  function render() {
    renderKpis(); renderFilters();
    var list = liveRecords().slice();
    if (state.filter !== 'all') list = list.filter(function (r) { return r.stage === state.filter; });
    if (state.q) {
      var q = state.q.toLowerCase();
      list = list.filter(function (r) {
        return (String(r.title) + ' ' + String(r.code)).toLowerCase().indexOf(q) >= 0;
      });
    }

    $('#ib-note').innerHTML = liveRecords().length
      ? 'Each row is a real submission from the record store. A record cannot advance until <strong>I2</strong> is satisfied — three scores including the D&amp;A Lead.'
      : '';

    if (!liveRecords().length) {
      $('#ib-grid').innerHTML = '<div class="ib-empty">' +
        '<p class="ib-empty-title">No ideas have been submitted yet</p>' +
        '<p class="ib-empty-note">This is the real inbox, not a fixture. Submit one from the homepage and it will appear here immediately — ' +
        'that is the whole point of the write path.</p>' +
        '<a class="btn btn-primary btn-sm" href="./index.html">Submit an idea</a></div>';
      return;
    }
    if (!list.length) { $('#ib-grid').innerHTML = '<p class="sbx-note">Nothing matches that filter.</p>'; return; }

    var cfg = R.config();
    $('#ib-grid').innerHTML = '<div class="ib-grid">' + list.map(function (r) {
      var full = r; /* the list endpoint returns a projection; scores come with the detail */
      var age = daysAgo(r.created_at);
      var overdue = r.stage === 'idea' && age !== null && age > 10;
      return '<article class="ib-card reveal" data-delay="0" data-code="' + ui.esc(r.code) + '">' +
        '<div class="ib-top"><span class="exp-code">' + ui.esc(r.code) + '</span>' +
          '<span class="ib-stage" data-stage="' + ui.esc(r.stage) + '">' + ui.esc(stageLabel(r.stage)) + '</span></div>' +
        '<h3 class="ib-title">' + ui.esc(r.title) + '</h3>' +
        '<p class="ib-problem">' + ui.esc(r.problem_statement || 'No problem statement recorded.') + '</p>' +
        '<div class="ib-meta">' +
          '<span>' + ui.esc(r.owner_id || r.created_by || 'unattributed') + '</span>' +
          '<span>' + ui.esc(alignmentLabel(r.priority_id)) + '</span>' +
          '<span>' + (age === null ? '—' : age + 'd old') + '</span></div>' +
        '<div class="ib-progress"><span class="ib-sla" data-state="' + (overdue ? 'overdue' : 'ok') + '">' +
          (overdue ? 'Past the 10-day SLA' : 'Within SLA') + '</span></div>' +
        '<div class="exp-foot"><span class="exp-meta">' + ui.esc(typeLabel(r.type)) + '</span>' +
          '<a class="exp-link" href="./inbox.html?code=' + encodeURIComponent(r.code) + '">Open and review ' +
          '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><use href="#i-arrow-r"/></svg></a></div>' +
      '</article>';
    }).join('') + '</div>';
    if (ui.observeReveal) ui.observeReveal();
  }

  /* ------------------------------------------------------------ workbench --- */
  function scoreRow(s) {
    var role = R.roleLabel(s.role);
    return '<div class="ib-scorer">' +
      '<div class="ib-scorer-head"><span class="ib-scorer-name">' + ui.esc(s.scorer) + '</span>' +
        '<span class="ib-scorer-role" data-sme="' + (s.role === 'DA') + '">' + ui.esc(role) + '</span></div>' +
      '<div class="ib-scorer-dims">' + R.DIMENSIONS.map(function (d) {
        return '<div class="ib-dim"><span class="ib-dim-key">' + ui.esc(d.label) + '</span>' +
          '<span class="ib-dim-val">' + ui.esc(String(s[d.key] == null ? '—' : s[d.key])) + '</span></div>';
      }).join('') + '</div>' +
      (s.note ? '<p class="ib-scorer-note">' + ui.esc(s.note) + '</p>' : '') +
    '</div>';
  }
  /* One scoring field: the label, the question mark, and whatever kind of input the
     dimension wants. Kept together so the five fields cannot drift apart. */
  function dimField(id, key, label) {
    var d = R.DIMENSIONS.filter(function (x) { return x.key === key; })[0];
    var input;
    if (d.kind === 'size') {
      input = '<select class="wb-metric-input" id="' + id + '">' +
        d.options.map(function (o) { return '<option value="' + o + '">' + o + '</option>'; }).join('') +
        '</select>';
    } else {
      /* A dropdown of bare numbers, because choosing 4 from a list is one click and reading a
         sentence to find the 4 makes it slower. What each number means lives behind the
         question mark, one hover away. */
      input = '<select class="wb-metric-input" id="' + id + '">' +
        '<option value="">—</option>' +
        [5, 4, 3, 2, 1].map(function (n) {
          return '<option value="' + n + '">' + n + '</option>';
        }).join('') +
        '</select>';
    }
    return '<div class="ib-field"><label for="' + id + '">' + ui.esc(label) + '</label>' +
      dimHelp(d) + input + '</div>';
  }

  /* The question mark and the five levels it opens. Rendered inline so it sits next to the
     thing it explains, which is where somebody scoring actually looks. */
  function dimHelp(d) {
    var id = 'help-' + d.key;
    var rows = (d.levels || []).map(function (lv) {
      return '<li><span class="ib-help-n">' + ui.esc(String(lv[0])) + '</span>' +
        '<span class="ib-help-t">' + ui.esc(lv[1]) + '</span></li>';
    }).join('');
    /* Shown on hover and gone when the pointer leaves, which is what a tooltip does. The
       button stays focusable so the same panel opens from the keyboard. */
    return '<button class="ib-help-q" type="button" aria-describedby="' + ui.esc(id) + '" ' +
      'aria-label="What the five levels mean">?</button>' +
      '<div class="ib-help-pop" id="' + ui.esc(id) + '" role="tooltip">' +
        '<p class="ib-help-ask">' + ui.esc(d.ask || '') + '</p>' +
        '<ul class="ib-help-list">' + rows + '</ul>' +
      '</div>';
  }




  /* Who this session is, and the seat the matrix gives them on this record. Both come from the
     server: the person from the session, the seat from the assignment. Nothing here is typed. */
  var ME = { actor: null, roles: [], demo: false };

  function loadMe() {
    return fetch('./whoami').then(function (r) { return r.ok ? r.json() : null; }).then(function (w) {
      if (!w) return null;
      ME.actor = w.actor || null;
      ME.demo = w.demo_identity === true;
      return fetch('./api/v1/me').then(function (r) { return r.ok ? r.json() : null; }).then(function (m) {
        ME.roles = (m && m.roles) || [];
        return ME;
      }).catch(function () { return ME; });
    }).catch(function () { return null; });
  }

  function scoringAsText(rec) {
    if (!ME.actor) return 'Sign in to score — a score has to belong to somebody.';
    /* "no seat" reads like a demotion. The fact being reported is only whether this person is one
       of the assessing roles for this panel, so that is what it says. */
    if (!(ME.roles || []).length) {
      return 'Scoring as ' + ME.actor + ' — no panel role is assigned to this account';
    }
    return 'Scoring as ' + ME.actor + ' · ' + (ME.roles || []).join(', ');
  }

  function renderScoringAs(rec) {
    var el = document.getElementById('ib-scoring-as');
    if (el) el.textContent = scoringAsText(rec);
  }


  /* Submit For Evaluation. The record exists from the moment it is read; submitting it is a
     separate act, because it needs numbers the paragraph cannot give. Until it happens the idea is
     a draft and no seat is asked to score it. */

  /* Measures people actually name. The list is a starting point rather than a closed vocabulary -
     the field still takes anything typed - but it means nobody has to invent a spelling for
     "First-Time Fix Rate" at the moment they submit an idea. Grouped because a finance
     controller looking for Revenue and a rig supervisor looking for NPT are asking different
     questions of the same box. */
  var MEASURES = [
    ['Finance', ['Revenue', 'Revenue Growth', 'Contribution Margin', 'EBIT', 'Operating Cost',
      'Cost Per Unit', 'Cost Of Poor Quality', 'Inventory Value', 'Days Sales Outstanding (DSO)',
      'Working Capital', 'Capex', 'Opex', 'Billing Cycle Time', 'Invoice Processing Time',
      'Cash Collection', 'Purchase Order Cycle Time']],
    ['Sales and Commercial', ['Win Rate', 'Order Intake', 'Backlog', 'Price Realization',
      'Discount Leakage', 'Quote Turnaround Time', 'Proposal Cost', 'Lead Time',
      'On-Time In-Full (OTIF)', 'Order-To-Cash Cycle', 'Customer Acquisition Cost',
      'Customer Satisfaction (CSAT)', 'Net Promoter Score (NPS)', 'Market Share']],
    ['Maintenance and Operations', ['Failure Rate', 'MTBF', 'MTTR', 'Unplanned Downtime',
      'First-Time Fix Rate', 'Rework Rate', 'NPT (Non-Productive Time)', 'Flat Time',
      'Planned Maintenance Compliance', 'Spare Parts Availability', 'Technician Utilisation',
      'Job Cycle Time', 'Mobilisation Time', 'Calibration Success Rate', 'Equipment Availability']],
    ['HSE and Sustainability', ['TRIR', 'LTIF', 'Recordable Incidents', 'Spill Volume',
      'Flaring Volume', 'CO2e Emissions', 'Energy Consumption', 'HSE Observation Closure Rate']],
    ['Digital and Data', ['Data Quality', 'Model Accuracy', 'Prediction Error',
      'Automation Coverage', 'Manual Touchpoints', 'Cycle Time', 'Adoption', 'User Satisfaction']]
  ];

  var ESTIMATE_UNITS = ['KUSD per year', 'Hours per year', 'Days per year', 'Percent',
    'Count per year', 'tCO2e per year'];
  var ESTIMATE_SOURCES = ['PBI Dashboard', 'Quest', 'Maximo', 'FDP', 'SAP', 'GAP', 'InTouch',
    'WEC Data Portal', 'ACE', 'Mimir', 'Cockpit'];

  /* What has been typed into the Submit For Evaluation panel but not yet saved. A re-render
     (another action on the page) used to wipe the numbers the submitter had just entered. */
  var submitEstDraft = null;

  function submitPanel(rec) {
    if (!rec || rec.stage !== 'idea') return '';
    /* Submitted before the estimate existed: the numbers are still missing and the record cannot
       leave Foundry without them, so the panel stays until they arrive. Once they do, it is gone -
       the estimate is fixed from that moment. */
    var backfill = rec.status === 'active' && !rec.estimate;
    if (rec.status === 'active' && rec.estimate) return '';
    var e = Object.assign({}, rec.estimate || {}, submitEstDraft || {});
    var unit = e.unit || 'KUSD per year';
    var opts = ESTIMATE_UNITS.map(function (u) {
      return '<option' + (unit === u ? ' selected' : '') + '>' + ui.esc(u) + '</option>';
    }).join('');
    var cats = [
      ['workshop', 'Workshop And Continuous Improvement (TLM, CIC)'],
      ['operations', 'Field Operations (Operations Sponsor)'],
      ['digital', 'Digital, Data And Automation (D&A Lead)'],
      ['hse', 'HSE And Service Quality (OIC)'],
      ['other', 'Finance And HR Related (Finance Controller, HR)']
    ];
    var picked = (rec.categories || [])[0] || 'workshop';
    var catOpts = cats.map(function (c) {
      return '<option value="' + c[0] + '"' + (picked === c[0] ? ' selected' : '') + '>' +
        ui.esc(c[1]) + '</option>';
    }).join('');
    var domains = ['WCD', 'WCF', 'WCM', 'WCE'];
    var domainOpts = domains.map(function (d) {
      return '<option' + (rec.domain === d ? ' selected' : '') + '>' + d + '</option>';
    }).join('');
    return '<section class="wb-panel ib-submit-panel" id="ib-submit-panel">' +
      '<p class="wb-h">Submit For Evaluation</p>' +
      '<div class="ib-submit-grid">' +
        '<div class="ib-submit-field"><label class="wb-sub" for="ib-est-unit">Unit</label>' +
          '<select class="wb-select" id="ib-est-unit">' + opts + '</select></div>' +
        '<div class="ib-submit-field" id="ib-est-measure-row"' + (unit === 'Percent' ? '' : ' style="display:none"') + '>' +
          '<label class="wb-sub" for="ib-est-measure">Measure</label>' +
          '<div class="ib-combo">' +
            '<input class="wb-input" id="ib-est-measure" type="text" autocomplete="off" ' +
              'placeholder="Search a measure" value="' + ui.esc(e.measure || '') + '">' +
            '<div class="ib-combo-panel" id="ib-est-measure-list" hidden></div>' +
          '</div></div>' +
        '<div class="ib-submit-field"><label class="wb-sub" for="ib-est-current">Current</label>' +
          '<input class="wb-input" id="ib-est-current" type="number" step="any" value="' +
          ui.esc(e.current == null ? '' : e.current) + '"></div>' +
        '<div class="ib-submit-field"><label class="wb-sub" for="ib-est-expected">Expected</label>' +
          '<input class="wb-input" id="ib-est-expected" type="number" step="any" value="' +
          ui.esc(e.expected == null ? '' : e.expected) + '"></div>' +
        '<div class="ib-submit-field"><label class="wb-sub" for="ib-est-saving" id="ib-est-saving-label">' +
          (unit === 'Percent' ? 'Estimated Improvement' : 'Estimated Saving') + '</label>' +
          '<input class="wb-input" id="ib-est-saving" type="text" readonly value="' +
          (e.saving == null ? '' : ui.esc(e.saving + ' ' + (e.unit === 'Percent' ? 'points' : (e.unit || '')))) +
          '"></div>' +
        '<div class="ib-submit-field"><label class="wb-sub" for="ib-est-domain">Business Line</label>' +
          '<select class="wb-select" id="ib-est-domain">' + domainOpts + '</select></div>' +
        '<div class="ib-submit-field"><label class="wb-sub" for="ib-est-category">Assessed By</label>' +
          '<select class="wb-select" id="ib-est-category">' + catOpts + '</select></div>' +
        '<div class="ib-submit-field ib-submit-wide"><label class="wb-sub" for="ib-est-method">Calculation Method</label>' +
          '<input class="wb-input" id="ib-est-method" type="text" value="' + ui.esc(e.method || '') + '"></div>' +
        '<div class="ib-submit-field ib-submit-wide"><label class="wb-sub" for="ib-est-source">Source</label>' +
          '<input class="wb-input" id="ib-est-source" type="text" list="ib-est-sources" value="' +
          ui.esc(e.source || '') + '">' +
          '<datalist id="ib-est-sources">' + ESTIMATE_SOURCES.map(function (x) {
            return '<option>' + ui.esc(x) + '</option>';
          }).join('') + '</datalist></div>' +
      '</div>' +
      '<div class="ib-actions"><button class="btn btn-primary btn-sm" type="button" ' +
        'data-action="ib-submit-eval">' +
        (backfill ? 'Save The Estimate' : 'Submit For Evaluation') + '</button></div>' +
      '</section>';
  }


  /* The measure box is a search, not a list: typing filters both the names and the groups, and
     anything typed survives. A closed vocabulary would be wrong the first time somebody measures
     something new. */
  /* What the submitter said the idea would save, shown to whoever has to assess or decide it.
     Current, Expected and the calculation method are the basis of the number; without them the
     evaluator was looking at an idea with no arithmetic behind it. */
  function estimateSummary(rec) {
    if (!rec || !rec.estimate) return '';
    var e = rec.estimate;
    var isPct = e.unit === 'Percent';
    var title = isPct ? 'Estimated Improvement' : 'Estimated Saving';
    var saving = e.saving == null ? '—'
      : ui.esc(e.saving) + (isPct ? ' points' : ' ' + ui.esc(e.unit || ''));
    var rows = [];
    rows.push(['Unit', e.unit || '—']);
    if (isPct) rows.push(['Measure', e.measure || '—']);
    rows.push(['Current', e.current == null ? '—' : String(e.current)]);
    rows.push(['Expected', e.expected == null ? '—' : String(e.expected)]);
    rows.push([title, saving]);
    rows.push(['Calculation Method', e.method || '—']);
    rows.push(['Source', e.source || '—']);
    return '<section class="wb-panel" id="ib-estimate-panel">' +
      '<p class="wb-h">Estimated Saving</p>' +
      rows.map(function (r) {
        return '<div class="assessment-row"><span class="assessment-key">' + ui.esc(r[0]) +
          '</span><span class="assessment-value">' + ui.esc(r[1]) + '</span></div>';
      }).join('') +
      '</section>';
  }

  function renderMeasureList(query) {
    var host = document.getElementById('ib-est-measure-list');
    if (!host) return;
    var q = String(query || '').trim().toLowerCase();
    var html = '';
    MEASURES.forEach(function (group) {
      var hits = group[1].filter(function (m) {
        return !q || m.toLowerCase().indexOf(q) >= 0;
      });
      if (!hits.length) return;
      html += '<div class="ib-combo-group">' + ui.esc(group[0]) + '</div>' +
        hits.map(function (m) {
          return '<button type="button" class="ib-combo-item" data-measure="' + ui.esc(m) + '">' +
            ui.esc(m) + '</button>';
        }).join('');
    });
    if (!html) html = '<div class="ib-combo-empty">No match. Type it as you name it - the field takes anything.</div>';
    host.innerHTML = html;
  }

  function closeMeasureList() {
    var host = document.getElementById('ib-est-measure-list');
    if (host) host.hidden = true;
  }

  function renderWorkbench() {
    /* When the server withholds the panel's scores, say so. A page that simply shows none

       reads as broken, and the reason is the interesting part. */

    var blind = (state.current && state.current.scoring) || null;


    var rec = state.current;
    renderScoringAs(rec);
    renderExperiment(rec);
    renderAttachments(rec);
    var a = R.assess(rec, rec.__dup);
    /* A record that has left the Foundry is read, not scored. Once it is in the sandbox the
       score form and the decision form have no business on the page: the seats are filled and the
       decision is history, so showing empty controls invites a second, invisible decision. */
    var experimentView = ['sandbox', 'validated', 'productising', 'deployed', 'realised']
      .indexOf(rec.stage) >= 0;
    var g1Done = (rec.transitions || []).some(function (t) { return t && t.gate === 'G1'; });
    var decided = (rec.decision && rec.decision !== 'none') || g1Done;

    var blindNote = blind && blind.blind

        ? '<div class="ib-blind"><strong>Scores are hidden until Foundry Evaluation is complete.</strong> ' +

          'Waiting on ' + (blind.outstanding || []).join(', ') + '. ' +

          'Each assessor sees only their own until every seat has scored, so nobody is anchored ' +

          'by a number they saw first.</div>'

        : '';


    var scoringPanel =
      (experimentView
        ? '<details class="wb-panel ib-fold"><summary class="ib-fold-sum">Foundry Evaluation ' +
            '<span class="gate2-opt">' + (rec.scores || []).length + ' of 3 votes</span></summary>'
        : '<section class="wb-panel"><p class="wb-h wb-h-row">Foundry Evaluation ' +
            '<span class="gate2-req">' +
              ((rec.scores || []).length ? (rec.scores || []).length + ' of 3 votes' : '0 of 3 votes') +
            '</span>' +
            '<details class="g2-help"><summary aria-label="Why scores are hidden">?</summary>' +
              '<p>Scores stay hidden until every assessing seat has scored, so nobody is anchored by ' +
              'a number they saw first. Each assessor sees only their own until Foundry Evaluation is complete.</p>' +
            '</details></p>') +
      (rec.scores && rec.scores.length
        ? '<div class="ib-scorers">' + rec.scores.map(scoreRow).join('') + '</div>'
        : '') +
      '<div class="ib-i2" data-ok="' + a.i2.satisfied + '">' +
        (a.i2.satisfied
          ? 'Invariant I2 satisfied — ' + a.i2.count + ' scores including the D&amp;A Lead.'
          : 'Invariant I2 not satisfied: ' + ui.esc(a.i2.missing.join('; '))) + '</div>' +
      ((decided || experimentView) ? '' :
        '<p class="wb-h" style="margin-top:18px">Add a score</p>' +
        '<div class="ib-score-form">' +
            /* Who is scoring comes from the session, and the seat from the assignment matrix.
               Asking the person to type both was asking them to certify themselves. */
            '<p class="ib-scoring-as" id="ib-scoring-as">Scoring as —</p>' +
            dimField('ib-value',  'value',       'Value 1-5') +
            dimField('ib-feas',   'feasibility', 'Feasibility 1-5') +
            dimField('ib-effort', 'effort',      'Effort') +
            dimField('ib-risk',   'risk',        'Risk 1-5 (5 is low)') +
            dimField('ib-conf',   'confidence',  'Confidence 1-5') +
        '</div>' +
        '<div class="field" style="margin-top:10px"><label>Justification <span class="req-mark" title="Required" aria-label="required">*</span></label>' +
          '<input class="wb-metric-input" id="ib-snote" maxlength="200" placeholder="One line on why you scored it that way" /></div>' +
        '<div class="wb-actions"><span class="wb-actions-key">Panel Actions</span>' +
          '<button class="btn btn-primary btn-sm" type="button" data-action="ib-add-score">Record Score</button></div>') +
      (experimentView ? '</details>' : '</section>');

    var panel = a.panel;
    /* Whether the position is the panel's or one person's. I2 asks for three seats including
       the D&A Lead; until that is true the average is a preview, and saying "Approve" in the
       same size as a settled verdict invites a decision on two scores. */
    var i2 = a.i2 || {};
    var panelReady = i2.satisfied === true;
    var panelGap = (i2.missing || []).join('; ');
    var g1t = (rec.transitions || []).filter(function (t) { return t.gate === 'G1'; }).pop();
    var g1Decider = rec.decided_by || (g1t && g1t.decided_by) || null;
    var g1At = (g1t && g1t.at) || null;
    var g1Reason = (g1t && g1t.reason) || rec.reason || null;
    var decisionPanel = decided
      ? (experimentView
          ? '<details class="wb-panel ib-fold"><summary class="ib-fold-sum">Gate 1 decision ' +
              '<span class="gate2-opt">' + (rec.decision === 'parked' ? 'parked' : 'advanced') + '</span></summary>'
          : '<section class="wb-panel"><p class="wb-h">Gate 1 decision</p>') +
        '<div class="gate2-verdict" data-outcome="' +
          ((rec.decision === 'advance' || (rec.decision == null && g1Done)) ? 'validated' : 'failed') + '">' +
          ui.esc(rec.decision === 'parked' ? 'Parked'
            : (rec.decision === 'advance' || g1Done) ? 'Advanced' : '—') + '</div>' +
        (a.i2.scores && a.i2.scores.length && rec.__override
          ? '<p class="ib-override" style="margin-top:12px">Overridden by the DGM</p>' : '') +
        '<div class="assessment-rows" style="margin-top:14px">' +
          '<div class="assessment-row"><span class="assessment-key">Evaluation Average</span><span class="assessment-value">' + ui.esc(String(panel.average == null ? '—' : panel.average)) + ' of 5</span></div>' +
          '<div class="assessment-row"><span class="assessment-key">Panel verdict</span><span class="assessment-value">' + ui.esc(panel.verdict ? panel.verdict.label : '—') + '</span></div>' +
          /* The decision was recorded with a name and then never shown, so the page
             looked as though nobody had decided it. */
          '<div class="assessment-row"><span class="assessment-key">Decided by</span><span class="assessment-value" id="ib-decided-by">' + ui.esc(g1Decider || 'not recorded') + '</span></div>' +
          '<div class="assessment-row"><span class="assessment-key">Decided on</span><span class="assessment-value">' + ui.esc(g1At ? (ui.dateLong ? ui.dateLong(g1At) : g1At) : '—') + '</span></div>' +
          (g1Reason ? '<div class="assessment-row"><span class="assessment-key">Reason</span><span class="assessment-value">' + ui.esc(g1Reason) + '</span></div>' : '') +
        '</div>' +
        '<p class="wb-disclaimer">The scores above are the evidence and are never altered by a decision. ' +
          'An override changes the verdict, not the record.</p>' +
        (experimentView ? '</details>' : '</section>')
      : '<section class="wb-panel"><p class="wb-h">DGM decision</p>' +
        '<div class="gate2-readiness" data-rec="' + (panel.verdict && panel.verdict.key === 'advance' ? 'sandbox' : 'clarify') + '">' +
          '<span class="gate2-rec-key">Evaluation Position' + (panelReady ? '' : ' \u00b7 provisional') + '</span>' +
          '<span class="gate2-rec-val">' + (panelReady
            ? ui.esc(panel.verdict ? panel.verdict.label : 'Not yet scored')
            : 'Not yet the panel\u2019s') + '</span>' +
          '<span class="gate2-rec-note">' + (panel.average == null
            ? 'No scores yet.'
            : (panelReady
                ? panel.count + ' scores, average ' + panel.average + ' of 5'
                : panel.average + ' of 5 from ' + panel.count + ' score(s) \u2014 ' + ui.esc(panelGap))) + '</span></div>' +
        /* The Lead asked for a simple rule to decide against, and the rule already exists -
           it was just never stated where he makes the decision. Two numbers, no new tiers:
           the threshold the system uses, and how far apart the scores are. */
        (panel.average == null ? '' :
          '<div class="ib-bands" aria-label="How the panel position is set">' +
            '<span class="ib-band' + (panel.average >= panel.threshold ? ' is-on' : '') + '">' +
              'Advance \u2265 ' + panel.threshold + '.0</span>' +
            '<span class="ib-band' + (panel.average < panel.threshold ? ' is-on' : '') + '">' +
              'Park &lt; ' + panel.threshold + '.0</span>' +
            '<span class="ib-band-marker">' + (panelReady
              ? 'you are here: ' + panel.average
              : 'needs ' + (i2.required || 3) + ' votes first') + '</span>' +
          '</div>' +
          (panel.spread > 1
            ? '<p class="sbx-note" style="margin-top:6px">The scores disagree by ' + panel.spread +
              ' points. Worth reading the comments before deciding.</p>'
            : '')) +
        '<div class="field" style="margin-top:14px"><label>Decided by <span class="req-mark" title="Required" aria-label="required">*</span></label>' +
          '<input class="wb-metric-input" id="ib-by" maxlength="80" placeholder="DGM" /></div>' +
        '<div class="field"><label>Reason <span class="req-mark" title="Required" aria-label="required">*</span></label>' +
          '<textarea class="wb-textarea" id="ib-reason" rows="2" maxlength="400" placeholder="Why this decision — the audit record."></textarea></div>' +
        '<label class="ib-override-switch"><input type="checkbox" id="ib-override" />' +
          '<span class="ib-override-label">Override the panel</span></label>' +
          '<details class="g2-help"><summary aria-label="What an override does">?</summary>' +
            '<p>Use this when the decision departs from the panel result — in either direction. ' +
            'The scores are kept exactly as recorded, and the override is marked in the audit trail ' +
            'so it is never mistaken for a normal pass.</p></details>' +
        '<div class="wb-actions"><span class="wb-actions-key">Foundry Actions</span>' +
          '<button class="btn btn-primary btn-sm" type="button" data-action="ib-advance"' +
            (panelReady ? '' : ' disabled title="I2 needs three votes before a record can advance"') +
            '>Approve</button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="ib-park">Park</button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="ib-reject">Reject</button></div>' +
        '<details class="g2-help" style="margin-top:10px"><summary aria-label="What each action does">?</summary>' +
          '<p><strong>Park</strong> sets it aside and it can come back with evidence; <strong>Reject</strong> ' +
          'means not this. The system will not approve a record while I2 is unsatisfied, and an override ' +
          'cannot bypass that — it overrides the verdict, not the requirement for evidence.</p></details></section>';

    $('#ib-code').textContent = rec.code + ' · submitted ' + (rec.created_at || '').slice(0, 10);
    $('#ib-title-el').textContent = rec.title;
    /* Tenets are stated by the author and judged by the panel, so the panel is
       shown them but cannot edit them here. They sit above the record because
       they constrain how everything below is read. */
    (function () {
      var host = $('#ib-tenets');
      if (!host) return;
      var ten = Array.isArray(rec.tenets) ? rec.tenets : [];
      host.innerHTML = ten.length
        ? '<div class="ib-tenets">' +
            '<p class="ib-tenets-h">What this will not compromise on</p>' +
            '<ul>' + ten.map(function (x) { return '<li>' + ui.esc(x) + '</li>'; }).join('') + '</ul>' +
          '</div>'
        : '<div class="ib-tenets is-none">' +
            '<p class="ib-tenets-h">What this will not compromise on</p>' +
            '<p class="ib-tenets-empty">The author stated none. That is allowed, and it is worth asking why.</p>' +
          '</div>';
    })();
    state.rec = rec;
    $('#ib-body').innerHTML =
      '<div class="wb-grid"><div>' +
        /* The structured record is what the panel decides on, so the structured
           record is what the panel is shown. The author's raw paragraph sits
           underneath, folded away: it is the source of the structured fields, not
           a substitute for them. Showing only the raw text made the structuring
           step look pointless and pushed the actual brief off the screen. */
        /* On the experiment view the submission is reference, not the work: folded, like the
           attachments, so the page opens on the experiment rather than on thirteen fields. */
        (experimentView
          ? '<details class="wb-panel ib-fold"><summary class="ib-fold-sum">The submission ' +
              '<span class="gate2-opt">structured record</span></summary>'
          : '<section class="wb-panel"><p class="wb-h">The submission ' +
              '<span class="gate2-req">structured record</span></p>') +
          (editingProfile
            ? '<div class="ib-element"><p class="wb-sub">Title</p>' +
                '<input class="wb-input" id="ib-edit-title" maxlength="120" value="' +
                ui.esc(rec.title || '') + '"></div>'
            : '') +
          ELEMENTS.map(function (el) {
            var v = el.key === 'problem_statement' ? rec.problem_statement
              : (rec.derived || {})[el.key];
            var corrected = ((rec.derived || {}).field_corrections || {})[el.key];
            var body = editingProfile
              ? '<textarea class="wb-textarea ib-edit" rows="4" data-ib-edit="' + ui.esc(el.key) + '" ' +
                  'maxlength="4000">' + ui.esc(v || '') + '</textarea>'
              : '<p class="ib-element-text">' + ui.esc(v || 'Not recorded.') + '</p>';
            return '<div class="ib-element">' +
              '<p class="wb-sub">' + ui.esc(el.label) +
                (corrected ? ' <span class="ib-corrected">corrected by the submitter</span>' : '') + '</p>' +
              body + '</div>';
          }).join('') +
          (editingProfile
            ? '<div class="ib-element"><p class="wb-sub">Priority</p>' +
                '<select class="wb-select" id="ib-edit-priority">' +
                  [['continuous-improvement', 'Touch Every Well'], ['half-the-cost', 'Half The Cost'],
                   ['double-the-value', 'Double The Value']].map(function (a) {
                    return '<option value="' + a[0] + '"' + (rec.priority_id === a[0] ? ' selected' : '') +
                      '>' + a[1] + '</option>';
                  }).join('') +
                '</select></div>'
            : '') +
          (editingProfile
            ? '<div class="ib-element"><p class="wb-sub">Business Line</p>' +
                '<select class="wb-select" id="ib-edit-domain">' +
                  ['WCD', 'WCF', 'WCM', 'WCE'].map(function (d) {
                    return '<option' + (rec.domain === d ? ' selected' : '') + '>' + d + '</option>';
                  }).join('') +
                '</select></div>' +
              '<div class="ib-element"><p class="wb-sub">Type</p>' +
                '<select class="wb-select" id="ib-edit-type">' +
                  ['process', 'automation', 'analytics', 'digital_product', 'ai_model'].map(function (t) {
                    return '<option value="' + t + '"' + (rec.type === t ? ' selected' : '') + '>' +
                      ui.esc(typeLabel(t)) + '</option>';
                  }).join('') +
                '</select></div>' +
              (function () {
                var e = rec.estimate || {};
                return '<div class="ib-element"><p class="wb-sub">Estimated Saving</p>' +
                  '<div class="ib-submit-grid">' +
                    '<div class="ib-submit-field"><label class="wb-sub" for="ib-edit-est-unit">Unit</label>' +
                      '<select class="wb-select" id="ib-edit-est-unit">' +
                        ESTIMATE_UNITS.map(function (u) {
                          return '<option' + ((e.unit || 'KUSD per year') === u ? ' selected' : '') + '>' +
                            ui.esc(u) + '</option>';
                        }).join('') + '</select></div>' +
                    '<div class="ib-submit-field"><label class="wb-sub" for="ib-edit-est-measure">Measure</label>' +
                      '<input class="wb-input" id="ib-edit-est-measure" value="' + ui.esc(e.measure || '') + '"></div>' +
                    '<div class="ib-submit-field"><label class="wb-sub" for="ib-edit-est-current">Current</label>' +
                      '<input class="wb-input" id="ib-edit-est-current" type="number" step="any" value="' +
                        ui.esc(e.current == null ? '' : e.current) + '"></div>' +
                    '<div class="ib-submit-field"><label class="wb-sub" for="ib-edit-est-expected">Expected</label>' +
                      '<input class="wb-input" id="ib-edit-est-expected" type="number" step="any" value="' +
                        ui.esc(e.expected == null ? '' : e.expected) + '"></div>' +
                    '<div class="ib-submit-field ib-submit-wide"><label class="wb-sub" for="ib-edit-est-method">Calculation Method</label>' +
                      '<input class="wb-input" id="ib-edit-est-method" value="' + ui.esc(e.method || '') + '"></div>' +
                    '<div class="ib-submit-field ib-submit-wide"><label class="wb-sub" for="ib-edit-est-source">Source</label>' +
                      '<input class="wb-input" id="ib-edit-est-source" value="' + ui.esc(e.source || '') + '"></div>' +
                  '</div></div>';
              })()
            : '') +
          (editingProfile || canAttach(rec)
            ? '<div class="ib-actions">' +
                (editingProfile
                  ? '<button class="btn btn-primary btn-sm" type="button" data-action="ib-profile-save">Save changes</button>' +
                    '<button class="btn btn-ghost btn-sm" type="button" data-action="ib-profile-cancel">Cancel</button>'
                  : '<button class="btn btn-ghost btn-sm" type="button" data-action="ib-profile-edit">Edit profile</button>') +
              '</div>'
            : '') +
          (rec.hypothesis ? '<div class="ib-element"><p class="wb-sub">Expectations</p>' +
            '<p class="ib-element-text">' + ui.esc(rec.hypothesis) + '</p></div>' : '') +
          (rec.source_text
            ? '<details class="ib-source"><summary>As submitted, in the author\u2019s words</summary>' +
              '<p class="ib-scorer-note">' + ui.esc(rec.source_text) + '</p></details>'
            : '') +
          '<div class="assessment-rows" style="margin-top:16px">' +
            '<div class="assessment-row"><span class="assessment-key">Submitted by</span><span class="assessment-value">' +
              ui.esc((rec.imported && rec.owner_id) || rec.created_by || 'not recorded') + '</span></div>' +
            ((rec.imported && rec.created_by)
              ? '<div class="assessment-row"><span class="assessment-key">Imported by</span><span class="assessment-value">' +
                ui.esc(rec.created_by) + '</span></div>'
              : '') +
            '<div class="assessment-row"><span class="assessment-key">Priority</span><span class="assessment-value">' + ui.esc(alignmentLabel(rec.priority_id)) + '</span></div>' +
            '<div class="assessment-row"><span class="assessment-key">Type</span><span class="assessment-value">' + ui.esc(typeLabel(rec.type)) + '</span></div>' +
            '<div class="assessment-row"><span class="assessment-key">Business Line</span><span class="assessment-value">' +
              ui.esc(rec.domain || '—') + domainNote(rec) + '</span></div>' +
          '</div>' +
          /* Two different reasons these are read-only, said plainly rather than
             hidden behind an edit button that should never have been there. */
          (rec.created_by ? '' :
            '<p class="ib-provenance">Identity comes from the submitter\u2019s SLB account once sign-in is ' +
            'wired up. Until then it is left unrecorded rather than typed in by hand.</p>') +
          '<details class="g2-help" style="margin-top:10px"><summary aria-label="Why these fields cannot be edited">?</summary>' +
            '<p>Priority, type and domain decide which seats assess the idea. The submitter can correct them ' +
            'while it is in the Foundry; after that they are fixed.</p></details>' +
          (experimentView ? '</details>' : '</section>') +
          photosPanel(rec) +

        '</div><div>' +
        submitPanel(rec) + estimateSummary(rec) + scoringPanel + decisionPanel +
        '</div></div>';
  }

  /* Attachments, visible where the scoring happens. The author attaches
     them when they submit; the panel sees them here and can add what the author
     did not, because a reviewer often has a picture of the same problem. Same
     store, same caption requirement, one more door. */
  /* Attaching is an act of authorship: the person who submitted the record and the people named on
     it. A reader adds nothing, which is also what makes the button meaningful when it is there. */
  function files0(rec) {
    return (Array.isArray(rec && rec.files) && rec.files.length) ||
           (Array.isArray(rec && rec.photos) && rec.photos.length) ? 1 : 0;
  }
  function canAttach(rec) {
    var me = ME.actor || (window.SPARKLAB && window.SPARKLAB.identity && window.SPARKLAB.identity.actor) || null;
    /* No identity at all (a local run, or before sign-in exists): nothing to enforce. On the
       deployed portal every reader has an actor, so the rule bites there. */
    if (!me) return true;
    var mine = [rec && rec.created_by, rec && rec.owner_id]
      .concat((rec && rec.contributors) || [])
      .filter(Boolean)
      .map(function (x) { return String(x).toLowerCase(); });
    return mine.indexOf(String(me).toLowerCase()) >= 0;
  }

  /* Only the fields that actually changed are marked as corrected; the rest keep their provenance. */
  var editingProfile = false;
  function saveProfileEdits() {
    var rec = state.rec || {};
    var mine = {};
    document.querySelectorAll('[data-ib-edit]').forEach(function (el) {
      mine[el.getAttribute('data-ib-edit')] = el.value.trim();
    });
    var before = rec.derived || {};
    var derived = Object.assign({}, before);
    var corrections = Object.assign({}, before.field_corrections || {});
    var changed = [];
    Object.keys(mine).forEach(function (k) {
      if (String(before[k] || '') === mine[k]) return;
      derived[k] = mine[k];
      corrections[k] = true;
      changed.push(k);
    });
    var titleEl = document.getElementById('ib-edit-title');
    var title = titleEl ? String(titleEl.value || '').trim() : '';
    if (title && rec.title !== title) changed.push('title');
    var domEl = document.getElementById('ib-edit-domain');
    var typEl = document.getElementById('ib-edit-type');
    var dom = domEl ? domEl.value : null;
    var typ = typEl ? typEl.value : null;
    if (dom && rec.domain !== dom) changed.push('domain');
    if (typ && rec.type !== typ) changed.push('type');
    var prioEl = document.getElementById('ib-edit-priority');
    var prio = prioEl ? prioEl.value : null;
    if (prio && rec.priority_id !== prio) changed.push('priority_id');

    /* The estimate, while no seat has scored yet. It is the same shape the Submit For Evaluation
       panel writes; the server computes the saving either way. */
    var est = null;
    var estUnitEl = document.getElementById('ib-edit-est-unit');
    if (estUnitEl) {
      est = {
        unit: estUnitEl.value,
        measure: ((document.getElementById('ib-edit-est-measure') || {}).value || '').trim(),
        current: ((document.getElementById('ib-edit-est-current') || {}).value || '').trim(),
        expected: ((document.getElementById('ib-edit-est-expected') || {}).value || '').trim(),
        method: ((document.getElementById('ib-edit-est-method') || {}).value || '').trim(),
        source: ((document.getElementById('ib-edit-est-source') || {}).value || '').trim()
      };
      var prev = rec.estimate || {};
      if (String(prev.unit || '') !== est.unit || String(prev.current == null ? '' : prev.current) !== est.current ||
          String(prev.expected == null ? '' : prev.expected) !== est.expected ||
          String(prev.method || '') !== est.method || String(prev.source || '') !== est.source ||
          String(prev.measure || '') !== est.measure) {
        changed.push('estimate');
      }
    }
    if (!changed.length) { editingProfile = false; renderWorkbench(); return; }
    derived.field_corrections = corrections;
    fetch('./api/v1/records/' + encodeURIComponent(rec.code), {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(Object.assign(
        { derived: derived, problem_statement: mine.problem_statement || rec.problem_statement },
        (document.getElementById('ib-edit-title') || {}).value
          ? { title: String(document.getElementById('ib-edit-title').value).trim() } : {},
        (document.getElementById('ib-edit-domain') || {}).value
          ? { domain: document.getElementById('ib-edit-domain').value } : {},
        (document.getElementById('ib-edit-type') || {}).value
          ? { type: document.getElementById('ib-edit-type').value } : {},
        (document.getElementById('ib-edit-priority') || {}).value
          ? { priority_id: document.getElementById('ib-edit-priority').value } : {},
        changed.indexOf('estimate') >= 0 && est ? { estimate: est } : {}
      ))
    }).then(function (r) { return r.json().then(function (b) { return { ok: r.ok, body: b }; }); }).then(function (res) {
      var out = res.body;
      if (!res.ok) {
        /* A refused save used to fall through to the success toast: not-ok returned null, the
           render happened anyway, and the screen said Saved. The server's own words are what a
           person needs to see. */
        ui.toast('Not saved', (out && (out.detail || out.error)) || 'the server refused it');
        return;
      }
      editingProfile = false;
      /* state.current is what the workbench renders from; save used to replace state.rec only, so
         the screen kept the old values until a reload. Both point at the saved record now. */
      if (out && out.record) {
        state.rec = out.record;
        if (state.current && state.current.code === out.record.code) state.current = out.record;
      }
      if (state.rec && out && out.record) {
        Object.keys(out.record).forEach(function (k) { state.rec[k] = out.record[k]; });
      }
      renderWorkbench();
      ui.toast('Saved', changed.length + ' field(s) corrected by the submitter.');
    }).catch(function () { ui.toast('Not saved', 'The record could not be updated.'); });
  }

  function photosPanel(rec) {
    var ph = Array.isArray(rec.photos) ? rec.photos : [];
    var full = ph.length >= 5;
    var nothing = !ph.length && !files0(rec);
    var items = ph.length
      ? '<ul class="ib-photos">' + ph.map(function (x) {
          return '<li>' +
            '<img src="./api/v1/photos/' + encodeURIComponent(rec.code) + '/' + x.id + '" alt="" />' +
            '<span class="ib-photo-cap">' + ui.esc(x.caption) + '</span>' +
            (canAttach(rec) ? '<button class="ib-photo-x" type="button" data-action="ib-photo-remove" data-id="' + ui.esc(x.id) +
              '" aria-label="Remove this photograph">&times;</button>' : '') +
          '</li>';
        }).join('') + '</ul>'
      : (files0(rec) ? '' : '<p class="ib-empty-note">Nothing attached yet.</p>');

    var files = Array.isArray(rec.files) ? rec.files : [];
    var docRows = files.length
      ? '<div class="ib-files">' + files.map(function (f) {
          return '<div class="ib-file">' +
            '<a class="ib-file-name" href="./api/v1/records/' + encodeURIComponent(rec.code) +
              '/files/' + encodeURIComponent(f.id) + '" download>' + ui.esc(f.name) + '</a>' +
            '<span class="ib-file-size">' + ((Number(f.bytes) || 0) / (1024 * 1024)).toFixed(1) + ' MB</span>' +
            (canAttach(rec) ? '<button class="ib-file-x" type="button" data-action="ib-file-remove" data-id="' +
              ui.esc(f.id) + '" aria-label="Remove ' + ui.esc(f.name) + '">Remove</button>' : '') +
          '</div>';
        }).join('') + '</div>'
      : '';
    var totalMb = files.reduce(function (n, f) { return n + (Number(f.bytes) || 0); }, 0) / (1024 * 1024);

    /* Folded away: a reviewer comes to the record to score it, and the attachments are reference
       rather than the work. The count stays visible so nothing looks hidden. */
    /* Open when something is attached: the count was visible but the content was one click away,
       and a record with a photograph in it should show the photograph. */
    return '<details class="wb-panel ib-photos-panel ib-fold"' + ((ph.length || files.length) ? ' open' : '') + '>' +
      '<summary class="ib-fold-sum">Attachments ' +
        '<span class="gate2-opt">' + ph.length + ' image(s) · ' + files.length + ' file(s)' +
          (totalMb ? ' · ' + totalMb.toFixed(1) + ' MB' : '') + '</span></summary>' +
      items + docRows +
      ((!canAttach(rec) || (full && files.length >= 5)) ? '' :
        '<div class="ib-photo-add">' +
          '<input type="file" id="ib-photo-input" class="ib-photo-input" accept="image/*,.pdf,.docx,.xlsx,.pptx" />' +
          '<label class="ib-photo-pick" for="ib-photo-input">Add file</label>' +
          '<div id="ib-photo-stage"></div>' +
        '</div>') +
      /* No rules paragraph. A file that is too big or the wrong type gets one message at the
         moment it is refused; printing the whole policy above the button makes people read a
         contract to attach a photograph. */
    '</details>';
  }

  /* same downscale-and-re-encode as the intake: caps the size, and drops the EXIF
     block, which on a phone photograph carries the coordinates of the place */
  function inboxNormalise(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var max = 1600;
        var scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        var cw = Math.round(img.naturalWidth * scale), ch = Math.round(img.naturalHeight * scale);
        var c = document.createElement('canvas');
        c.width = cw; c.height = ch;
        c.getContext('2d').drawImage(img, 0, 0, cw, ch);
        URL.revokeObjectURL(url);
        try { resolve(c.toDataURL('image/jpeg', 0.85)); }
        catch (e) { reject(new Error('could not read that image')); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('that file cannot be read as an image - HEIC needs Safari, or convert it to JPEG')); };
      img.src = url;
    });
  }

  function inboxStagePhoto(file) {
    var stage = document.getElementById('ib-photo-stage');
    if (!stage) return;
    stage.innerHTML = '<div class="ib-photo-draft"><img alt="" />' +
      '<input type="text" maxlength="160" placeholder="What does this show?" aria-label="Caption" />' +
      '<button class="btn btn-ghost btn-sm" type="button" data-action="ib-photo-add">Add</button></div>';
    inboxNormalise(file).then(function (dataUrl) {
      stage.dataset.data = dataUrl;
      var im = stage.querySelector('img');
      if (im) im.src = dataUrl;
    }).catch(function () {
      stage.innerHTML = '<p class="ib-photo-err">That file could not be read as an image.</p>';
    });
  }

  function inboxAddPhoto(rec) {
    var stage = document.getElementById('ib-photo-stage');
    if (!stage) return;
    var caption = String((stage.querySelector('input') || {}).value || '').trim();
    var data = stage.dataset.data;
    if (!caption) { ui.toast('Add a line first', 'Say what the photograph shows.'); stage.querySelector('input').focus(); return; }
    if (!data) { ui.toast('Still reading that image', 'Give it a second.'); return; }
    fetch('./api/v1/records/' + encodeURIComponent(rec.code) + '/photos', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ caption: caption, data: data })
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (out) {
        if (!out.ok) throw new Error(out.j.error || 'the server refused it');
        rec.photos = out.j.record.photos;
        var host = document.querySelector('.ib-photos-panel');
        if (host) host.outerHTML = photosPanel(rec);
        ui.toast('Photograph added', 'It appears in the document as well as here.');
      })
      .catch(function (e) { ui.toast('That photograph was not added', e.message); });
  }

  function inboxRemovePhoto(rec, id) {
    fetch('./api/v1/records/' + encodeURIComponent(rec.code) + '/photos/' + encodeURIComponent(id),
      { method: 'DELETE' })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (out) {
        if (!out.ok) throw new Error(out.j.error || 'the server refused it');
        rec.photos = out.j.record.photos || [];
        var host = document.querySelector('.ib-photos-panel');
        if (host) host.outerHTML = photosPanel(rec);
      })
      .catch(function (e) { ui.toast('That photograph was not removed', e.message); });
  }

  function readScore() {
    return {
      
      value: Number(($('#ib-value') || {}).value) || null,
      feasibility: Number(($('#ib-feas') || {}).value) || null,
      effort: ($('#ib-effort') || {}).value || '',
      risk: Number(($('#ib-risk') || {}).value) || null,
      confidence: Number(($('#ib-conf') || {}).value) || null,
      note: ($('#ib-snote') || {}).value || ''
    };
  }


  /* A document attachment: read as a data URL, post, and report what the server said. The type
     is checked here so the message is immediate, and again on the server because a message is
     not a control. */
  var ATTACH_TYPES = {
    'application/pdf': 1,
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 1,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 1,
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': 1
  };

  function inboxUploadAttachment(file) {
    if (!ATTACH_TYPES[file.type]) {
      ui.toast('That file type is not accepted',
        'Word, PowerPoint, Excel or PDF. Pictures can be attached too.');
      return;
    }
    /* Twenty megabytes for one file: a deck with images is routinely ten to twenty, so this
       refuses only what nothing else in the portal would accept either. */
    if (file.size > 20 * 1024 * 1024) {
      ui.toast('That file is too large',
        Math.round(file.size / (1024 * 1024)) + 'MB; the limit is 20MB for one file.');
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      fetch('./api/v1/records/' + encodeURIComponent(state.current.code) + '/files', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: file.name, data: reader.result })
      }).then(function (r) {
        return r.json().then(function (body) { return { ok: r.ok, body: body }; });
      }).then(function (out) {
        if (!out.ok) {
          ui.toast('Could not attach it',
            (out.body && (out.body.detail || out.body.error)) || 'the record refused it');
          return;
        }
        state.current = out.body.record;
        renderWorkbench();
        ui.toast('Attached', file.name + ' \u00b7 ' + Math.round(file.size / 1024) + 'KB');
      }).catch(function (err) { ui.toast('Could not attach it', err.message); });
    };
    reader.readAsDataURL(file);
  }

  function initWorkbench() {
    /* the file picker inside the photos panel */
    document.addEventListener('focusin', function (e) {
      if (e.target && e.target.id === 'ib-est-measure') {
        renderMeasureList(e.target.value);
        var host = document.getElementById('ib-est-measure-list');
        if (host) host.hidden = false;
      }
    });
    document.addEventListener('input', function (e) {
      if (e.target && /^ib-est-(measure|current|expected|method|source)$/.test(e.target.id)) {
        submitEstDraft = submitEstDraft || {};
        submitEstDraft[e.target.id.replace('ib-est-', '')] = e.target.value;
      }
      if (e.target && e.target.id === 'ib-est-measure') {
        renderMeasureList(e.target.value);
        var host = document.getElementById('ib-est-measure-list');
        if (host) host.hidden = false;
      }
    });
    document.addEventListener('click', function (e) {
      var item = e.target.closest ? e.target.closest('.ib-combo-item') : null;
      if (item) {
        var input = document.getElementById('ib-est-measure');
        if (input) input.value = item.getAttribute('data-measure') || '';
        closeMeasureList();
        return;
      }
      if (!e.target.closest || !e.target.closest('.ib-combo')) closeMeasureList();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeMeasureList();
    });
    document.addEventListener('change', function (e) {
      /* Percent is the one unit where the label and the word "points" change, and where the
         question "of what?" has to be asked. Everything else is a quantity already. */
      if (e.target && (e.target.id === 'ib-est-unit' || e.target.id === 'ib-est-current' || e.target.id === 'ib-est-expected')) {
        var unitEl = document.getElementById('ib-est-unit');
        var pct = unitEl && unitEl.value === 'Percent';
        var mWrap = document.getElementById('ib-est-measure-row');
        if (mWrap) mWrap.style.display = pct ? '' : 'none';
        var lbl = document.getElementById('ib-est-saving-label');
        if (lbl) lbl.textContent = pct ? 'Estimated Improvement' : 'Estimated Saving';
        var cur = Number(((document.getElementById('ib-est-current') || {}).value));
        var exp = Number(((document.getElementById('ib-est-expected') || {}).value));
        var out = document.getElementById('ib-est-saving');
        if (out && isFinite(cur) && isFinite(exp) && String(((document.getElementById('ib-est-current') || {}).value || '')).trim() !== '') {
          out.value = (Math.round((cur - exp) * 100) / 100) + (pct ? ' points' : ' ' + (unitEl ? unitEl.value : ''));
        }
        return;
      }
      if (e.target && e.target.id === 'ib-file-input') {
        if (e.target.files && e.target.files[0]) inboxUploadAttachment(e.target.files[0]);
        e.target.value = '';
        return;
      }
      if (!e.target || e.target.id !== 'ib-photo-input') return;
      var picked = e.target.files && e.target.files[0];
      if (picked) {
        /* Pictures go through the photo path, which downsizes them; anything else is a document
           and goes to the attachments endpoint. One button, because whoever is attaching
           something should not have to know which store it lands in. */
        if (/^image\//.test(picked.type)) inboxStagePhoto(picked);
        else inboxUploadAttachment(picked);
      }
      e.target.value = '';
    });

    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-action]');
      if (!b) return;
      var a = b.getAttribute('data-action');
      if (a.indexOf('ib-') !== 0) return;

      if (a === 'ib-photo-add') {
        /* A label pointing at a display:none file input does not open the picker in
           Chrome, which is why this button appeared to do nothing. The input is now
           visually hidden instead, and this calls it directly so the two paths do not
           depend on each other. */
        var pick = document.getElementById('ib-photo-input');
        if (pick) pick.click();
        return;
      }
      /* The author correcting their own profile after submission. The intake page allowed it
         before submitting; there was no way back afterwards, so a wrong business line had to be
         fixed by whoever had database access. */
      if (a === 'ib-profile-edit') { editingProfile = true; renderWorkbench(); return; }
      if (a === 'ib-submit-eval') {
        var recNow = state.rec || state.current;
        var val = function (id) { return ((document.getElementById(id) || {}).value || '').trim(); };
        var unit = val('ib-est-unit');
        var alreadyActive = (recNow.status === 'active');
        var body = {
          domain: val('ib-est-domain'),
          categories: [val('ib-est-category')],
          estimate: {
            unit: unit,
            measure: val('ib-est-measure'),
            current: val('ib-est-current'),
            expected: val('ib-est-expected'),
            method: val('ib-est-method'),
            source: val('ib-est-source')
          }
        };
        if (!alreadyActive) body.status = 'active';
        fetch('./api/v1/records/' + encodeURIComponent(recNow.code), {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body)
        }).then(function (r) { return r.json().then(function (b) { return { ok: r.ok, body: b }; }); })
          .then(function (out) {
            if (!out.ok) {
              ui.toast('Not submitted', (out.body && (out.body.detail || out.body.error)) || 'refused');
              return;
            }
            if (out.body.record) {
              state.rec = out.body.record;
              if (state.current && state.current.code === out.body.record.code) state.current = out.body.record;
            }
            submitEstDraft = null;
            ui.toast(alreadyActive ? 'Saved' : 'Submitted',
              alreadyActive ? 'The estimate is on the record.' : recNow.code + ' is with Foundry Evaluation.');
            renderWorkbench();
          })
          .catch(function () { ui.toast('Not submitted', 'The record could not be reached.'); });
        return;
      }
      if (a === 'ib-profile-cancel') { editingProfile = false; renderWorkbench(); return; }
      if (a === 'ib-profile-save') { saveProfileEdits(); return; }
      if (a === 'ib-photo-remove') { inboxRemovePhoto(state.rec || {}, b.getAttribute('data-id')); return; }
      /* The capital figure decides whether the six pages are needed at all. Saved on its own, so a
         half-typed figure is never sent with a decision. */
      /* Removing an attachment. The file goes with it, and the record keeps the audit line. */
      if (a === 'ib-file-remove') {
        var fid = b.getAttribute('data-id');
        if (!fid) return;
        fetch('./api/v1/records/' + encodeURIComponent(state.current.code) + '/files/' + encodeURIComponent(fid),
          { method: 'DELETE' }).then(function (r) {
          return r.json().then(function (body) { return { ok: r.ok, body: body }; });
        }).then(function (out) {
          if (!out.ok) { ui.toast('Could not remove it', (out.body && out.body.error) || 'the record refused it'); return; }
          state.current = out.body.record || state.current;
          renderAttachments(state.current);
          ui.toast('Removed', 'The document is no longer attached.');
        }).catch(function (err) { ui.toast('Could not remove it', err.message); });
        return;
      }
      
      if (a === 'ib-next-save') {
        var box = document.getElementById('ib-next-step');
        if (!box || !state.current) return;
        var text = String(box.value || '').trim();
        patch(state.current.code, { next_step: text }).then(function (res) {
          if (res && res.error) { ui.toast('The record refused that', res.detail || res.error); return; }
          state.current = (res && res.record) || state.current;
          renderExperiment(state.current);
          ui.toast('Saved', text ? 'What happens next is on the record.' : 'Next step cleared.');
        }).catch(function (err) { ui.toast('Could not save', err.message); });
        return;
      }

      if (a === 'ib-capex-save') {
        var capEl = document.getElementById('ib-capex');
        if (!capEl) return;
        var rawCap = String(capEl.value || '').trim();
        patch(state.current.code, { capex_usd: rawCap === '' ? null : Number(rawCap) }).then(function (res) {
          if (res && res.error) { ui.toast('The record refused that', res.detail || res.error); return; }
          state.current = (res && res.record) || state.current;
          renderSixPages(state.current);
          ui.toast('Saved', rawCap === '' ? 'No capital figure recorded.'
            : 'Capital of $' + Number(rawCap).toLocaleString() + ' recorded.');
        }).catch(function (err) { ui.toast('Could not save', err.message); });
        return;
      }
      
      /* The company AI cannot be called from here, so the page hands over a prompt built from the
         record. Shown rather than copied silently: the clipboard is not available everywhere, and
         the author may want to read it before pasting it anywhere. */
      if (a === 'ib-prompt') {
        var box = document.getElementById('ib-prompt-text');
        if (!box) return;
        var maker = window.SPARKLAB_SIXPAGER_PROMPT;
        if (!maker) { ui.toast('The prompt could not be built', 'The module did not load.'); return; }
        box.value = maker.build(state.current);
        box.hidden = false;
        box.focus();
        box.select();
        return;
      }
      
      if (a === 'ib-sixpages-save') {

        var ta = document.getElementById('ib-sixpages-text');

        if (!ta) return;

        patch(state.current.code, { six_pager: ta.value }).then(function () {

          return api('/' + encodeURIComponent(state.current.code));

        }).then(function (out) {

          state.current = out.record;

          ui.toast('Six pages saved', 'Stored on the record, not in this tab.');

          renderSixPages(state.current);

        }).catch(function (err) { ui.toast('Could not save', err.message); });

        return;

      }

      /* The question mark beside a scoring dimension. Toggling rather than hovering, because


         some people use a trackpad and some use a finger. */
        /* ---------------------------------------------------- experiment actions
           Each one posts and then re-reads the record, so what the panel shows afterwards is
           what the server stored rather than what the page hoped for. */
        if (a === 'ib-exp-start' || a === 'ib-run-add' || a === 'ib-read-add' || a === 'ib-exp-close') {
          var expId = b.getAttribute('data-exp');
          var url = './api/v1/records/' + encodeURIComponent(state.current.code);
          var payload = null;

          if (a === 'ib-exp-start') {
            var hyp = (document.getElementById('ib-exp-hyp') || {}).value || '';
            if (!hyp.trim()) { ui.toast('Say what would prove it wrong', 'An experiment needs a hypothesis.'); return; }
            url += '/experiments';
            payload = { hypothesis: hyp };
          } else if (a === 'ib-run-add') {
            var params = (document.getElementById('ib-run-params') || {}).value || '';
            if (!params.trim()) { ui.toast('Name the parameters', 'A run without them cannot be repeated.'); return; }
            url += '/experiments/' + encodeURIComponent(expId) + '/runs';
            payload = { params_hash: params, outcome: (document.getElementById('ib-run-outcome') || {}).value || 'passed' };
          } else if (a === 'ib-read-add') {
            var kpiId = (document.getElementById('ib-read-kpi') || {}).value || '';
            var raw = (document.getElementById('ib-read-val') || {}).value || '';
            if (raw === '') { ui.toast('Enter the reading', 'A number, in the indicator\'s own unit.'); return; }
            var kpi = (state.current.kpis || []).filter(function (k) { return k && k.id === kpiId; })[0] || {};
            url += '/readings';
            payload = { kpi_id: kpiId, value: Number(raw), unit: kpi.unit };
          } else {
            url += '/experiments/' + encodeURIComponent(expId) + '/close';
            payload = { note: 'closed from the record page' };
          }

          fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify(payload) }).then(function (r) {
            return r.json().then(function (body) { return { ok: r.ok, body: body }; });
          }).then(function (out) {
            if (!out.ok) {
              ui.toast('The record refused that',
                (out.body && (out.body.detail || out.body.error)) || 'nothing was recorded');
              return;
            }
            state.current = out.body.record || state.current;
            renderWorkbench();
            ui.toast('Recorded', a === 'ib-exp-start' ? 'The experiment is running.'
              : a === 'ib-run-add' ? 'Run added.'
              : a === 'ib-read-add' ? 'Reading stored against its indicator.'
              : 'The experiment is closed. Gate 3 decides what it means.');
          }).catch(function (err) { ui.toast('Could not reach the record', err.message); });
          return;
        }
        if (a === 'ib-add-score') {
        var score = readScore();
        var v = R.validateScore(score);
        if (!v.ok) { ui.toast('Cannot record that score', v.problems.join('; ')); return; }
        /* Scores are appended through their own endpoint. The record no longer accepts a
           wholesale `scores` patch, because a score records who gave it and when - both from the
           session - and a replacement would let the client write both.
           Redoing your own score supersedes it rather than adding a second vote. */
        delete score.scorer;
        delete score.role;
        fetch('./api/v1/records/' + encodeURIComponent(state.current.code) + '/scores', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify(score)
        }).then(function (r) {
          return r.json().then(function (body) { return { ok: r.ok, status: r.status, body: body }; });
        }).then(function (out) {
          if (!out.ok) {
            ui.toast('Cannot record that score',
              (out.body && (out.body.detail || out.body.error)) || 'the record refused it');
            return;
          }
          state.current = out.body.record;
          renderWorkbench();
          /* Clear the form. Leaving the numbers in place made a successful save look like one
             that had not happened - the same numbers, the same button, nothing visibly changed. */
          ['ib-value', 'ib-feas', 'ib-effort', 'ib-risk', 'ib-conf'].forEach(function (id) {
            var el = document.getElementById(id);
            if (el) el.selectedIndex = 0;
          });
          var noteEl = document.getElementById('ib-snote');
          if (noteEl) noteEl.value = '';
          var got = out.body.score || {};
          ui.toast('Score recorded', (got.scorer || 'you') + ' (' + (got.seat || 'no seat') + ') · ' +
            [got.value, got.feasibility, got.effort, got.risk, got.confidence].join('/'));
        }).catch(function (err) { ui.toast('Could not save', err.message); });
        return;
      }

      if (a === 'ib-advance' || a === 'ib-park' || a === 'ib-reject') {
        var key = a === 'ib-advance' ? 'advance' : a === 'ib-park' ? 'park' : 'reject';
        var out2 = R.decide(state.current, {
          key: key,
          decided_by: ($('#ib-by') || {}).value || '',
          reason: ($('#ib-reason') || {}).value || '',
          override: ($('#ib-override') || {}).checked === true
        });
        if (out2.error) { ui.toast('Cannot record that decision', out2.error); return; }
        /* No scores in this request: a decision is not the evidence, and a patch that carries
           scores is refused. And the page waits for the answer - it used to set the stage
           locally and then fire the request, so a refusal left the screen claiming a decision
           the record never took. */
        patch(state.current.code, {
          stage: out2.transition.to,
          decision: out2.patch.decision,
          reason: out2.decision.decision_reason,
          /* the decider was being collected and then dropped, which left every
             decision unattributed in the store */
          decided_by: out2.decision.decided_by,
          gate: 'G1'
        }).then(function (res) {
          if (res && res.error) {
            ui.toast('The record refused this decision', res.detail || res.error || 'nothing was changed');
            return;
          }
          state.current = (res && res.record) || state.current;
          renderWorkbench();
          ui.toast(out2.decision.label + (out2.decision.override ? ' (override)' : ''),
            out2.decision.decided_by + ' \u00b7 ' + out2.decision.decision_reason +
            (out2.decision.override ? ' \u00b7 panel said ' + out2.decision.panel_verdict : ''));
        }).catch(function (err) { ui.toast('Could not save the decision', err.message); });
        return;
      }
    });
  }

  function boot() {
    loadMe().then(function () {
    renderScoringAs(state.current);
    /* The first paint happened before /whoami answered, so the permission checks in it ran against
       "nobody signed in" - which is the one case where they allow everything. Now that the person is
       known, paint again. */
    if (state.current) renderWorkbench(); else render();
    var banner = document.getElementById('demo-banner');
    if (banner && ME.demo) {
      banner.hidden = false;
      banner.textContent = 'DEMONSTRATION IDENTITY \u2014 acting as ' + (ME.actor || 'nobody') +
        '. Not a signed-in session. Never enable this in a deployment.';
    }
  });

    var code = new URLSearchParams(window.location.search).get('code');
    renderLegend();

    if (!code) {
      render();
      /* The four cards set the same filter as the chips. */
      var kstrip = $('#inbox-kpis');
      if (kstrip) kstrip.addEventListener('click', function (e) {
        var b = e.target.closest('[data-stage]');
        if (!b) return;
        state.filter = b.getAttribute('data-stage');
        render();
        var grid = document.getElementById('ib-grid');
        if (grid && grid.scrollIntoView) grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      $('#ib-filters').addEventListener('click', function (e) {
        var b = e.target.closest('[data-stage]');
        if (!b) return;
        state.filter = b.getAttribute('data-stage');
        render();
      });
      var s = $('#ib-search');
      if (s) s.addEventListener('input', function () { state.q = s.value; render(); });
      var rf = $('#ib-refresh');
      if (rf) rf.addEventListener('click', function () { load().then(function () { ui.toast('Refreshed', 'Reloaded from the record store.'); }); });
      load();
      return;
    }

    api('/' + encodeURIComponent(code)).then(function (out) {
      state.current = out.record;
      document.body.classList.add('is-workbench');
      /* A record that is in the sandbox is being worked on, not triaged. The page used to keep
         the Foundry hero and the Foundry nav highlight, so opening an experiment looked like
         being thrown back into the inbox. */
      var inSandbox = ['sandbox', 'validated', 'productising', 'deployed', 'realised']
        .indexOf(state.current.stage) >= 0;
      if (inSandbox) {
        var hero = document.querySelector('.mp-hero');
        if (hero) hero.hidden = true;
        var foundry = document.querySelector('.nav > a[aria-current="page"]');
        if (foundry) foundry.removeAttribute('aria-current');
        var sandboxLink = document.querySelector('.nav .nav-group > a[href="./gate2.html"]');
        if (sandboxLink) sandboxLink.setAttribute('aria-current', 'page');
        document.title = 'Sandbox experiment · Spark Lab — ' + (state.current.title || state.current.code);
      }
      var section = $('#list');
      section.setAttribute('aria-labelledby', 'ib-title-el');
      section.innerHTML =
        '<div class="wb-head"><div><p class="eyebrow" id="ib-code"></p>' +
        '<h2 class="mp-title" id="ib-title-el" style="font-size:30px"></h2></div>' +
        '<a class="btn btn-ghost btn-sm" href="' + (inSandbox ? './sandbox.html' : './inbox.html') + '">' +
          (inSandbox ? 'Back to the sandbox' : 'Back to inbox') + '</a></div>' +
        '<div id="ib-stagebar" class="ib-stagebar"></div>' +
          '<div id="ib-tenets"></div><div id="ib-files"></div><div id="ib-experiment"></div><div id="ib-body"></div>';
      renderStageBar(state.current);
        /* No six-pages card here. It is the author's document, written on the Foundry page; on a
           reviewer's record it was an editable box in the middle of somebody else's decision. */
      renderLegend(); renderKpis(); renderWorkbench(); initWorkbench();
        /* The six pages are the document Capital needed decides on, so they sit under it in the
           same column - not above the record as a page of their own. Runs after the workbench has
           built its columns, because #ib-body is empty until then. */
        (function () {
          var left = document.querySelector('#ib-body .wb-grid > div');
          var six = document.getElementById('ib-sixpages');
          if (left && six && left.appendChild) left.appendChild(six);
        })();
    }).catch(function (err) {
      $('#list').innerHTML = '<p class="sbx-note">Could not load ' + ui.esc(code) + ': ' + ui.esc(err.message) + '</p>';
    });
  }

  if (ui.iconsReady && ui.iconsReady.then) ui.iconsReady.then(boot, boot);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
