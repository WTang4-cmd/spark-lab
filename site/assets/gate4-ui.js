/* ============================================================================
   Spark Lab — Cognitive Studio (Gate 4) rendering.
   Grading and the I6/I7 gates live in gate4.js.
   ========================================================================== */
(function () {
  'use strict';

  var G = window.SPARKLAB_GATE4;
  var P = window.SPARKLAB_SANDBOX_PILOT;
  var G3 = window.SPARKLAB_GATE3;
  var C = window.SPARKLAB_CATALOG;
  var ui = window.SPARKLAB.ui;
  if (!G || !ui) return;

  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var state = { filter: 'all', code: null, exp: null, item: null };

  function alignmentLabel(k) {
    if (!k) return '—';
    return (C && C.alignmentLabel) ? C.alignmentLabel(k) : k;
  }
  function kpi(v, label, note, icon) {
    return '<article class="glass kpi-card reveal" data-delay="0">' +
      '<span class="kpi-icon">' + ui.icon(icon || 'i-cube', 18, 1.6) + '</span>' +
      '<span class="kpi-figure"><span class="kpi-value">' + ui.esc(String(v)) + '</span></span>' +
      '<span class="kpi-label">' + ui.esc(label) + '</span>' +
      (note ? '<span class="kpi-note">' + ui.esc(note) + '</span>' : '') + '</article>';
  }

  /* Gate 4 reviews what Gate 3 validated — and that is a record's stage, not a draft that lives
     in this browser. The queue is the records at `validated` (and `productising`, so a decision
     that has already been taken stays visible). */
  var RECORDS = [];

  function loadRecords() {
    if (!window.fetch) return Promise.resolve();
    return fetch('./api/v1/records', { headers: { accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (payload) {
        if (!payload || !Array.isArray(payload.records)) return;
        var wanted = payload.records.filter(function (r) {
          return r.stage === 'validated' || r.stage === 'productising';
        });
        return Promise.all(wanted.map(function (r) {
          return fetch('./api/v1/records/' + encodeURIComponent(r.code), { headers: { accept: 'application/json' } })
            .then(function (x) { return x.ok ? x.json() : null; })
            .then(function (b) { return b && b.record; })
            .catch(function () { return null; });
        })).then(function (list) { RECORDS = list.filter(Boolean); });
      })
      .catch(function () { RECORDS = []; });
  }

  function queueItems() {
    return RECORDS.filter(function (rec) {
      return rec.stage === 'validated' || rec.stage === 'productising';
    }).map(function (rec) {
      var draft = Object.assign({ type: rec.type || 'digital_product' }, rec.productisation || {});
      var a = G.assess(draft, {});
      var rejected = !!(rec.decision && rec.decision.G4_rejected);
      return {
        code: rec.code, name: rec.title, isExample: false,
        business_line: rec.domain, alignment: rec.priority_id,
        hypothesis: rec.hypothesis || '',
        scope: (rec.derived && (rec.derived.business_scope || rec.derived.scope)) || '',
        duration: (rec.derived && rec.derived.duration) || '',
        draft: draft, assessment: a,
        state: rec.stage === 'productising' ? 'productising'
          : rejected ? 'rejected'
          : a.can_productise ? 'ready' : 'incomplete'
      };
    });
  }

  function renderLegend() {
    $('#g4-legend').innerHTML = G.EVIDENCE_FOR('digital_product').map(function (e) {
      return '<div class="reuse-step">' +
        '<i><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><use href="#i-check"/></svg></i>' +
        '<span>' + ui.esc(e.label) + '<em>' + ui.esc(e.question) + '</em></span></div>';
    }).join('');
  }

  function renderKpis() {
    var list = queueItems();
    $('#gate4-kpis').innerHTML =
      kpi(list.length, 'Awaiting A Build Decision', 'validated results', 'i-flask') +
      kpi(list.filter(function (x) { return x.state === 'ready'; }).length, 'Ready To Productise', 'all artefacts in place', 'i-check') +
      kpi(list.filter(function (x) { return x.state === 'productising'; }).length, 'In Productisation', 'approved for build', 'i-cube') +
      kpi(list.filter(function (x) { return x.assessment.model_card_required; }).length, 'Need A Model Card', 'AI models, each with a current card', 'i-brain');
  }

  function renderFilters() {
    var list = queueItems();
    var count = function (k) { return list.filter(function (x) { return k === 'all' || x.state === k; }).length; };
    $('#g4-filters').innerHTML = [
      { key: 'all', label: 'All' },
      { key: 'ready', label: 'Ready To Productise' },
      { key: 'incomplete', label: 'Artefacts Incomplete' },
      { key: 'productising', label: 'In Productisation' }
    ].map(function (g) {
      return '<button class="sbx-chip" type="button" data-state="' + g.key + '" aria-pressed="' +
        (state.filter === g.key) + '">' + ui.esc(g.label) + ' <span class="sbx-chip-count">' + count(g.key) + '</span></button>';
    }).join('');
  }

  function renderQueue() {
    var list = queueItems();
    var shown = state.filter === 'all' ? list : list.filter(function (x) { return x.state === state.filter; });
    var allCount = queueItems().length;
    $('#g4-note').innerHTML = allCount
      ? '<strong>' + allCount + (allCount === 1 ? ' record' : ' records') + '</strong> came out of the Sandbox; ' +
        (allCount === 1 ? 'it is' : 'they are') + ' waiting at Gate 4. Gate 4 enforces two things: ' +
        '<strong>an AI model carries a current model card</strong> ' +
        'and (no productisation without DPM registration) — they are gates, not reminders.'
      : 'No record has reached Gate 4 yet. A record appears here when its stage is <strong>validated</strong> — ' +
        'that is what Gate 3 produces.';

    if (!shown.length) { $('#gate4-grid').innerHTML = '<p class="sbx-note">Nothing with that state.</p>'; return; }

    $('#gate4-grid').innerHTML = shown.map(function (it, i) {
      var badge = it.state === 'ready' ? { t: 'validated', l: 'Ready To Productise' }
        : it.state === 'productising' ? { t: 'validated', l: 'Production' }
        : it.state === 'rejected' ? { t: 'failed', l: 'Not For Build' }
        : { t: 'running', l: 'Artefacts Incomplete' };
      return '<article class="gate3-card reveal" data-delay="' + (i % 4) + '">' +
        '<div class="gate2-card-top"><span class="exp-code">' + ui.esc(it.code) + '</span>' +
          (it.isExample ? '<span class="exp-flag">Example</span>' : '<span class="exp-flag">Live</span>') + '</div>' +
        '<h3 class="exp-name">' + ui.esc(it.name) + '</h3>' +
        '<div class="gate2-meta">' + ui.esc(it.business_line || '—') + ' · ' + ui.esc(alignmentLabel(it.alignment)) +
          ' · ' + ui.esc(it.draft.type || 'type not set') + '</div>' +
        '<div class="gate2-status"><span class="exp-outcome" data-outcome="' + badge.t + '">' + ui.esc(badge.l) + '</span>' +
          (it.assessment.model_card_required ? '<span class="gate2-sla" data-sla="due-soon">Model card required</span>' : '') + '</div>' +
        '<div class="gate2-evidence">' + G.EVIDENCE_FOR(it.type || 'digital_product').map(function (e) {
          var got = it.assessment.evidence[e.key];
          var tier = got.level === 'High' ? '1' : got.level === 'Medium' ? '2' : '3';
          return '<div class="gate2-ev" title="' + ui.esc(e.label + ': ' + got.note) + '">' +
            '<span class="gate2-ev-key">' + ui.esc(e.label) + '</span>' +
            '<span class="level-chip" data-tier="' + tier + '">' + ui.esc(got.level) + '</span></div>';
        }).join('') + '</div>' +
        '<div class="gate2-rec" data-rec="' + ui.esc(it.assessment.recommendation.key) + '">' +
          '<span class="gate2-rec-key">Spark Lab readiness</span>' +
          '<span class="gate2-rec-val">' + ui.esc(it.assessment.recommendation.label) + '</span>' +
          '<span class="gate2-rec-note">' + ui.esc(it.assessment.recommendation.reason) + '</span></div>' +
        '<div class="exp-foot"><span class="exp-meta">' + ui.esc(it.scope || '—') + '</span>' +
          '<a class="exp-link" href="./gate4.html?e=' + encodeURIComponent(it.code) + '">Open Studio ' +
          '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><use href="#i-arrow-r"/></svg></a></div>' +
      '</article>';
    }).join('');
    if (ui.observeReveal) ui.observeReveal();
  }

  /* ------------------------------------------------------------ workbench -- */
  function field(label, attrs, value, note, hint) {
    /* A hint belongs in a tooltip, not in the box: placeholder text inside an input
       looks like an answer and disappears the moment someone types. */
    /* A native title tooltip needs a hover and a wait; people click instead. The hint
       travels in data-hint and is opened as a bubble by the click handler below. */
    var help = hint
      ? '<button type="button" class="field-help" data-hint="' + ui.esc(hint) + '" aria-label="' + ui.esc(hint) + '">?</button>'
      : '';
    /* The ? sits beside the label, not on top of the box: inside the input it read as part of the
       answer, and it covered the text somebody was typing. */
    return '<div class="field' + (hint ? ' field-has-help' : '') + '">' +
      '<div class="field-head"><label>' + label + '</label>' + help + '</div>' +
      '<input class="wb-metric-input" ' + attrs + ' value="' + ui.esc(value || '') + '" />' +
      (note ? '<p class="ad-field-note">' + ui.esc(note) + '</p>' : '') + '</div>';
  }
  function chipList(list, kind) {
    if (!list.length) return '<p class="g4-required-note">None yet.</p>';
    return '<div class="g4-chips">' + list.map(function (v, i) {
      return '<span class="g4-chip">' + ui.esc(v) +
        '<button type="button" data-action="g4-del" data-kind="' + kind + '" data-idx="' + i + '" aria-label="Remove">×</button></span>';
    }).join('') + '</div>';
  }

  /* Every section names who writes it. The TDM signs the decision, and a decision signed by the
     only person who wrote the case is not a decision - so each block belongs to a different role,
     and the page says which. */
  /* Who signs a section. These panels used to say "Written by the CIC" as if it
     were a fact, while anyone could type in them. The author is a choice now, and
     it defaults to whoever validated at Gate 3 — that is the person the record
     already says touched this idea last. */
  var G3_KEY_FOR_AUTHOR = 'sparklab.gate3.validations.v1';

  function gate3Author(code) {
    try {
      var raw = window.sessionStorage.getItem(G3_KEY_FOR_AUTHOR);
      var rec = raw ? (JSON.parse(raw) || {})[code] : null;
      var who = rec && rec.reviewed_by ? String(rec.reviewed_by) : '';
      if (!who) return null;
      return /\bcic\b/i.test(who) ? 'cic' : 'me';
    } catch (e) { return null; }
  }

  function authorOf(part) {
    var draft = (state.item && state.item.draft) || {};
    var chosen = (draft.written_by || {})[part];
    if (chosen === 'me' || chosen === 'cic') return chosen;
    // The case belongs to the owner; the architecture, controls and model card are CIC work.
    var fallback = part === 'case' ? 'me' : 'cic';
    return gate3Author(state.item && state.item.code) || fallback;
  }

  function partHead(title, part) {
    var cur = authorOf(part);
    function opt(val, label) {
      return '<button type="button" class="g4-who-opt' + (cur === val ? ' is-on' : '') +
        '" data-action="g4-who" data-part="' + part + '" data-who="' + val + '">' + label + '</button>';
    }
    return '<div class="wb-h wb-h-row"><span>' + title + '</span>' +
      '<span class="g4-who">Written by ' + opt('me', 'you') + opt('cic', 'the CIC') + '</span></div>';
  }

  /* Who may edit what. The page said "written by the idea owner" and then let anybody type in it,
     which is a label pretending to be a rule. Each section is tied to a role, and the server still
     refuses what it does not like - this only stops people filling a form they cannot sign.
     An anonymous session is left alone so the portal still works before sign-in exists. */
  var PART_ROLES = { case: ['CIC'], design: ['CIC'], guardrails: ['CIC'], model: ['CIC'],
                     tcc: ['CIC', 'ADMIN'], decision: ['TDM'] };

  function identityNow() {
    var id = (window.SPARKLAB && window.SPARKLAB.identity) || {};
    return { actor: id.actor || null, roles: id.roles || [] };
  }
  function isOwnerOf(item) {
    var me = identityNow();
    return !!(me.actor && item && item.created_by &&
      String(item.created_by).toLowerCase() === String(me.actor).toLowerCase());
  }
  function canEditPart(key, item) {
    var me = identityNow();
    if (!me.actor && !me.roles.length) return true;      /* no identity: nothing to enforce yet */
    if (key === 'case' && isOwnerOf(item)) return true;  /* the idea owner writes the numbers */
    var allowed = PART_ROLES[key] || [];
    return (me.roles || []).some(function (r) { return allowed.indexOf(r) >= 0; });
  }
  /* The identity arrives from /whoami after the first paint, so a single check at render time
     always ran against "nobody" and locked nothing. Ask for it ourselves, then paint once more. */
  var identAsked = false;
  function askIdentity(item, again) {
    if (again) return;
    var me = identityNow();
    if (me.actor || me.roles.length) return;
    if (identAsked) return;
    identAsked = true;
    fetch('./whoami', { headers: { accept: 'application/json' } })
      .then(function (r) { return r.json(); })
      .then(function (w) {
        window.SPARKLAB = window.SPARKLAB || {};
        window.SPARKLAB.identity = w;
        applyPermissions(item, true);
      })
      .catch(function () { });
  }

  function applyPermissions(item, again) {
    askIdentity(item, again);
    var panels = $$('[data-g4part]');
    panels.forEach(function (p) {
      var key = p.getAttribute('data-g4part');
      if (canEditPart(key, item)) return;
      p.classList.add('g4-locked');
      p.querySelectorAll('input,select,textarea,button').forEach(function (el) { el.disabled = true; });
      var who = p.querySelector('.g4-who');
      if (who) who.textContent = who.textContent + ' · you can read this, not edit it';
    });
  }

  function renderWorkbench() {
    var it = state.item;
    var d = it.draft || {};
    var a = it.assessment;
    var mc = d.model_card || {};
    var tcc = d.tcc || {};
    var decided = !!d.decision;

    var modelCardPanel = a.model_card_required
      ? '<section class="wb-panel" data-g4part="model">' + partHead('Model card <span class="gate2-req">required for an AI model</span>', 'model') +
        '<p class="g4-required-note">An AI model must carry a card stating what it is for, what it is <em>not</em> for, and who is accountable. The card must be current within ' + G.MODEL_CARD_MAX_AGE_DAYS + ' days. ' +
          '<a href="./models.html">Every model and its card</a> shows all of them and which are ageing.</p>' +
        '<div class="g4-card"><span class="g4-card-key">Purpose</span>' +
          '<input class="wb-metric-input" data-mc="purpose" value="' + ui.esc(mc.purpose || '') + '" /></div>' +
        '<div class="g4-card"><span class="g4-card-key">Intended use</span>' +
          '<input class="wb-metric-input" data-mc="intended_use" value="' + ui.esc(mc.intended_use || '') + '" /></div>' +
        '<div class="g4-card"><span class="g4-card-key">Out-of-scope use</span>' +
          '<input class="wb-metric-input" data-mc="out_of_scope_use" value="' + ui.esc(mc.out_of_scope_use || '') + '" />' +
          '<p class="ad-field-note">What this model must never be used for. Reviewers ask for this first.</p></div>' +
        '<div class="g4-card"><span class="g4-card-key">Accountable approver</span>' +
          '<input class="wb-metric-input" data-mc="approved_by" value="' + ui.esc((mc.approved_by || []).join(', ')) + '" />' +
          '<p class="ad-field-note">Comma-separated names.</p></div>' +
        '<div class="g4-card"><span class="g4-card-key">Last reviewed (YYYY-MM-DD)</span>' +
          '<input class="wb-metric-input" data-mc="last_reviewed_at" placeholder="' + new Date().toISOString().slice(0, 10) + '" value="' + ui.esc((mc.last_reviewed_at || '').slice(0, 10)) + '" /></div>' +
        '<div class="g4-card"><span class="g4-card-key">Human in the loop</span>' +
          '<label class="g4-toggle"><input type="checkbox" data-mc="human_in_the_loop"' + (mc.human_in_the_loop ? ' checked' : '') + ' /> A person reviews the output before it is used</label></div>' +
        '<div class="g4-card"><span class="g4-card-key">Runs outside the SLB estate?</span>' +
          '<label class="g4-toggle"><input type="checkbox" data-mc="runs_outside_estate"' + (mc.runs_outside_estate ? ' checked' : '') + ' /> Content reaches an external service</label>' +
          '<input class="wb-metric-input" style="margin-top:8px" data-mc="egress_assessment" placeholder="Egress assessment (invariant I8)" value="' + ui.esc(mc.egress_assessment || '') + '" /></div>' +
        (a.model_card_missing.length ? '<p class="g4-missing">Missing required fields: ' + ui.esc(a.model_card_missing.join(', ')) + '</p>' : '') +
        '</section>'
      : '';

    var decisionPanel = decided
      ? '<section class="wb-panel"><p class="wb-h">Decision recorded</p>' +
        '<div class="gate2-verdict" data-outcome="' + (d.approved ? 'validated' : 'running') + '">' + ui.esc(d.decision_label) + '</div>' +
        '<div class="assessment-rows" style="margin-top:14px">' +
          '<div class="assessment-row"><span class="assessment-key">Product Owner</span><span class="assessment-value">' + ui.esc(d.product_owner) + '</span></div>' +
          (d.product ? '<div class="assessment-row"><span class="assessment-key">Product status</span><span class="assessment-value">' + ui.esc(d.product.status) + '</span></div>' : '') +
          (d.product ? '<div class="assessment-row"><span class="assessment-key">TCC classification</span><span class="assessment-value">' + ui.esc(d.product.tcc_classification) + '</span></div>' : '') +
        '</div>' +
        '<p class="wb-sub" style="margin-top:14px">Reason</p>' +
        '<p class="gate2-reason">' + ui.esc(d.reason) + '</p>' +
        '<p class="wb-h" style="margin-top:18px">Stage transition</p>' +
        '<div class="gate2-transition"><code>' + ui.esc(d.transition.from) + '</code>' +
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><use href="#i-arrow-r"/></svg>' +
          '<code>' + ui.esc(d.transition.to) + '</code><span class="gate2-transition-gate">' + ui.esc(d.transition.gate) + '</span></div>' +
        '<div class="wb-actions"><span class="wb-actions-key">Studio Actions</span>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="g4-reopen">Reopen Decision</button></div></section>'
      : '<section class="wb-panel" data-g4part="decision"><p class="wb-h">Gate 4 decision</p>' +
        '<div class="gate2-readiness" data-rec="' + ui.esc(a.recommendation.key) + '">' +
          '<span class="gate2-rec-key">Spark Lab readiness</span>' +
          '<span class="gate2-rec-val">' + ui.esc(a.recommendation.label) + '</span>' +
          '<span class="gate2-rec-note">' + ui.esc(a.recommendation.reason) + '</span></div>' +
        field('TDM <span class="gate2-req">required</span>', 'id="g4-owner" maxlength="80" placeholder="Who decides, and signs"', '') +
        '<div class="field"><label>Reason <span class="gate2-req">required</span></label>' +
          '<textarea class="wb-textarea" id="g4-reason" rows="2" maxlength="400" placeholder="Why this decision — the audit record."></textarea></div>' +
        '<div class="wb-actions"><span class="wb-actions-key">Studio Actions</span>' +
          '<button class="btn btn-primary btn-sm" type="button" data-action="g4-approve">Approve Productisation</button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="g4-reject">Not For Build</button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="g4-save">Save Artefacts</button></div>' +
        '<p class="wb-disclaimer">Approving creates a <code>DigitalProduct</code> in status <code>build</code>. It does not deploy anything — that is Gate 5.</p></section>';

    applyPermissions(it);
    /* Changing the record type changes which questions are asked, so the page redraws at once
       instead of waiting for a save nobody was going to press. */
    var typeSel = $('#g4-type');
    if (typeSel) {
      typeSel.addEventListener('change', function () {
        state.item.draft = Object.assign({}, state.item.draft || {}, { type: typeSel.value });
        renderWorkbench();
      });
    }
    $('#g4-name').textContent = it.name;
    $('#g4-code').textContent = it.code + (it.isExample ? ' · example entry' : ' · live result');
    /* Gate 4 is the TDM's decision, so it does not look like the four screens before it. The case
       is a one-page sheet: the number being decided on is the headline, the argument is a numbered
       dossier, and the decision sits in a dark docket of its own. */
    var isProcess = (d.type === 'process');
    var bc = d.business_case || {};
    var caseFrom = bc.baseline_value || '';
    var caseTo = bc.target_value || '';
    var caseUnit = bc.unit || '';
    var hasCase = !!(caseFrom && caseTo);
    $('#g4-body').innerHTML =
      '<div class="g4-sheet">' +
        '<header class="g4-case">' +
          '<div class="g4-case-main">' +
            '<p class="g4-case-kicker">Product decision · Gate 4</p>' +
            /* Only a written case has a number to lead with. An empty one used to render as
               "— -> —", which reads as undecided rather than as unfinished. */
            (hasCase
              ? '<p class="g4-case-num">' + ui.esc(caseFrom) + '<span class="g4-case-arrow">→</span>' +
                  '<b>' + ui.esc(caseTo) + '</b>' + (caseUnit ? '<em>' + ui.esc(caseUnit) + '</em>' : '') + '</p>'
              : '<p class="g4-case-pending"><span class="g4-pill">Awaiting a business case</span>' +
                  '<a class="g4-case-jump" href="#g4-thesis">Add the baseline and target in 02</a></p>') +
            /* Nothing to say twice: when the case is empty the pill and its link already say what
               is missing, so the line under them is only drawn when there is a thesis. */
            (bc.value_thesis
              ? '<p class="g4-case-thesis">' + ui.esc(bc.value_thesis) + '</p>'
              : (hasCase ? '<p class="g4-case-thesis">No value thesis yet.</p>' : '')) +
          '</div>' +
          '<div class="g4-case-side">' +
            '<span class="g4-chip">' + ui.esc(G.typeLabel(d.type || 'digital_product')) + '</span>' +
            '<span class="g4-chip' + ((d.tcc || {}).classification && (d.tcc || {}).classification !== 'unregistered' ? '' : ' g4-chip-warn') + '">TCC ' +
              ui.esc(((d.tcc || {}).classification || 'unregistered')) + '</span>' +
            '<span class="g4-chip' + (a.can_approve ? '' : ' g4-chip-warn') + '">' +
              (a.can_approve ? 'Ready to decide' : 'Not ready') + '</span>' +
          '</div>' +
        '</header>' +
        '<div class="g4-body"><div class="g4-dossier">' +
        '<section class="wb-panel" data-g4part="case">' + partHead('What was validated', 'case') +
          '<p class="wb-hyp">' + ui.esc(it.hypothesis || '—') + '</p>' +
          '<div class="assessment-rows">' +
            '<div class="assessment-row"><span class="assessment-key">Business Line</span><span class="assessment-value">' + ui.esc(it.business_line || '—') + '</span></div>' +
            '<div class="assessment-row"><span class="assessment-key">Scope</span><span class="assessment-value">' + ui.esc(it.scope || '—') + '</span></div>' +
            '<div class="assessment-row"><span class="assessment-key">Record type</span><span class="assessment-value">' + ui.esc(d.type || 'not set') + '</span></div>' +
          '</div>' +
          '<div class="field" style="margin-top:14px"><label>Record type <span class="gate2-req">governs whether a model card is required</span></label>' +
            '<select class="wb-metric-input" id="g4-type">' + G.TYPES.map(function (t) {
              return '<option value="' + t + '"' + ((d.type || 'digital_product') === t ? ' selected' : '') + '>' +
                ui.esc(G.typeLabel(t)) + '</option>';
            }).join('') + '</select></div></section>' +

        '<section class="wb-panel" data-g4part="case">' + partHead('Business case', 'case') +
          field('Value thesis', 'id="g4-thesis" maxlength="200" placeholder="What value does this create?"', (d.business_case || {}).value_thesis) +
          field('Baseline', 'id="g4-baseline" maxlength="40" placeholder="e.g. 4"', (d.business_case || {}).baseline_value) +
          field('Target', 'id="g4-target" maxlength="40" placeholder="e.g. 1"', (d.business_case || {}).target_value) +
          field('Unit', 'id="g4-unit" maxlength="20" placeholder="hours · USD · %"', (d.business_case || {}).unit, 'Gate 6 will compare actual against this, so the unit matters.') +
        '</section>' +

        (isProcess
          ? /* A process change is written by somebody who has run the job for twenty years, not by
               somebody who draws components. Same three inputs, asked in their terms. */
            '<section class="wb-panel" data-g4part="design">' + partHead('The change, in the workshop', 'design') +
              field('How it runs today, and what changes', 'id="g4-arch" maxlength="300" placeholder="What happens now, step by step, and what will be different"', d.architecture_note) +
              '<p class="wb-h" style="margin-top:14px">What it needs to work</p>' + chipList(d.components || [], 'components') +
              '<div class="g4-add"><input class="wb-metric-input" id="g4-comp" placeholder="a tool · a checklist · training · a spare part" />' +
                '<button class="btn btn-ghost btn-sm" type="button" data-action="g4-add" data-kind="components">Add</button></div>' +
              '<p class="wb-h" style="margin-top:16px">Hand-offs — who gives what to whom</p>' + chipList(d.interfaces || [], 'interfaces') +
              '<div class="g4-add"><input class="wb-metric-input" id="g4-iface" placeholder="shift handover · planner to crew · store to bay" />' +
                '<button class="btn btn-ghost btn-sm" type="button" data-action="g4-add" data-kind="interfaces">Add</button></div>' +
            '</section>'
          : '<section class="wb-panel" data-g4part="design">' + partHead('How it works', 'design') +
              field('Architecture note', 'id="g4-arch" maxlength="300" placeholder="How the pieces fit together"', d.architecture_note) +
              '<p class="wb-h" style="margin-top:14px">Components</p>' + chipList(d.components || [], 'components') +
              '<div class="g4-add"><input class="wb-metric-input" id="g4-comp" placeholder="model · automation · ui · connector" />' +
                '<button class="btn btn-ghost btn-sm" type="button" data-action="g4-add" data-kind="components">Add</button></div>' +
              '<p class="wb-h" style="margin-top:16px">Hand-offs and interfaces</p>' + chipList(d.interfaces || [], 'interfaces') +
              '<div class="g4-add"><input class="wb-metric-input" id="g4-iface" placeholder="api · event · ui" />' +
                '<button class="btn btn-ghost btn-sm" type="button" data-action="g4-add" data-kind="interfaces">Add</button></div>' +
            '</section>') +

        '<section class="wb-panel" data-g4part="guardrails">' + partHead('Controls', 'guardrails') +
          '<p class="g4-controls-lede">What catches it when the change goes wrong — a check before ' +
            'sign-off, a hold point, an alert, or somebody who has to approve.</p>' +
          chipList(d.guardrails || [], 'guardrails') +
          /* A blank box asks the CIC to invent a control from nothing. The list is what controls
             actually look like on this site, so the first one is a click rather than a paragraph. */
          '<div class="g4-sugs">' + (isProcess
              ? ['A second person checks it before the job is signed off',
                 'A hold point — the job stops until it is checked',
                 'Written into the shift handover',
                 'Stop-work authority if a limit is reached',
                 'A sample audit once a month']
              : ['A person reviews every output before it is used',
                 'Access limited to named users',
                 'An alert when a threshold is crossed',
                 'A rollback if the error rate rises']
            ).map(function (t) {
              return '<button class="g4-sug" type="button" data-action="g4-suggest" data-value="' + ui.esc(t) + '">+ ' + ui.esc(t) + '</button>';
            }).join('') + '</div>' +
          '<div class="g4-add"><input class="wb-metric-input" id="g4-guard" placeholder="or write your own" />' +
            '<button class="btn btn-ghost btn-sm" type="button" data-action="g4-add" data-kind="guardrails">Add</button></div>' +
        '</section>' +

        modelCardPanel +
        '</div><aside class="g4-docket">' +
        '<p class="g4-docket-k">What the TDM is signing against</p>' +
        '<section class="wb-panel g4-docket-panel"><p class="wb-h">Evidence required at Gate 4</p>' +
          '<div class="gate2-ev-list">' + G.EVIDENCE_FOR(d.type || 'digital_product').map(function (e) {
            var got = a.evidence[e.key];
            var tier = got.level === 'High' ? '1' : got.level === 'Medium' ? '2' : '3';
            return '<div class="assessment-row" title="' + ui.esc(e.question) + '">' +
              '<span class="assessment-key">' + ui.esc(e.label) + '</span>' +
              '<span class="level-chip" data-tier="' + tier + '">' + ui.esc(got.level) + '</span></div>' +
              '<p class="gate2-ev-note">' + ui.esc(got.note) + '</p>';
          }).join('') + '</div></section>' +

        '<section class="wb-panel" data-g4part="tcc"><p class="wb-h">Trade compliance (TCC)</p>' +
          '<p class="g4-required-note">No export activity — including a beta — before the classification ' +
          'is registered. A TCC review takes 3–4 weeks, so this is usually the long pole. ' +
          '<a href="./admin.html">Where classification is registered</a></p>' +
          '<div class="field"><label>Classification state</label>' +
            '<select class="wb-metric-input" id="g4-tcc">' + Object.keys(G.TCC_STATES).map(function (k) {
              return '<option value="' + k + '"' + ((tcc.classification || 'unregistered') === k ? ' selected' : '') + '>' + ui.esc(G.TCC_STATES[k].label) + '</option>';
            }).join('') + '</select></div>' +
          field('DPM id', 'id="g4-dpm" maxlength="60"', tcc.dpm_id, null, 'Digital Portfolio Management id') +
          field('TCC reference', 'id="g4-tccref" maxlength="60"', tcc.ref, null, 'classification reference') +
          field('Restrictions', 'id="g4-tccres" maxlength="200"', (tcc.restrictions || []).join(', '), null, 'comma-separated movement / use / support limits') +
        '</section>' +
        decisionPanel +
        '</aside></div></div>';
  }

  function readArtefacts() {
    var mc = {};
    $$('[data-mc]').forEach(function (el) {
      var k = el.getAttribute('data-mc');
      if (el.type === 'checkbox') mc[k] = el.checked;
      else if (k === 'approved_by') mc[k] = String(el.value || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
      else mc[k] = el.value;
    });
    var prev = state.item.draft || {};
    return {
      type: ($('#g4-type') || {}).value || 'digital_product',
      name: state.item.name,
      business_case: {
        value_thesis: ($('#g4-thesis') || {}).value || '',
        baseline_value: ($('#g4-baseline') || {}).value || '',
        target_value: ($('#g4-target') || {}).value || '',
        unit: ($('#g4-unit') || {}).value || ''
      },
      architecture_note: ($('#g4-arch') || {}).value || '',
      components: prev.components || [], interfaces: prev.interfaces || [], guardrails: prev.guardrails || [],
      model_card: mc,
      tcc: {
        classification: ($('#g4-tcc') || {}).value || 'unregistered',
        dpm_id: ($('#g4-dpm') || {}).value || '',
        ref: ($('#g4-tccref') || {}).value || '',
        restrictions: String(($('#g4-tccres') || {}).value || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean)
      }
    };
  }

  function refresh() {
    state.item.draft = G.save(state.item.code, readArtefacts());
    state.item.assessment = G.assess(state.item.draft, {});
  }

  function addChip(kind, value) {
    var d = state.item.draft || {};
    var list = (d[kind] || []).slice();
    if (!String(value).trim()) return false;
    list.push(String(value).trim());
    var patch = {}; patch[kind] = list;
    state.item.draft = G.save(state.item.code, Object.assign(readArtefacts(), patch));
    state.item.assessment = G.assess(state.item.draft, {});
    return true;
  }

  function initWorkbench() {
    document.addEventListener('input', function (e) {
      var t = e.target;
      if (!t || !t.hasAttribute) return;
      if (t.hasAttribute('data-mc') || t.id === 'g4-type' || t.id === 'g4-tcc' ||
          t.id === 'g4-thesis' || t.id === 'g4-baseline' || t.id === 'g4-target' || t.id === 'g4-unit') {
        refresh();
        /* re-render only the panels that depend on grading, not the inputs */
        renderWorkbench();
      }
    });

    /* The "?" opens its own bubble: click, read, click anywhere to dismiss. */
    document.addEventListener('click', function (e) {
      var btn = e.target.closest('.field-help');
      var open = document.querySelector('.field-tip');
      if (open) open.parentNode.removeChild(open);
      if (!btn) return;
      var tip = document.createElement('div');
      tip.className = 'field-tip';
      tip.textContent = btn.getAttribute('data-hint') || '';
      var wrap = btn.closest('.field') || btn.parentNode;
      wrap.appendChild(tip);
      e.stopPropagation();
    }, true);

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var open = document.querySelector('.field-tip');
      if (open) open.parentNode.removeChild(open);
    });

    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-action]');
      if (!b) return;
      var a = b.getAttribute('data-action');
      if (a.indexOf('g4-') !== 0) return;

      if (a === 'g4-who') {
        var part = b.getAttribute('data-part');
        var who = b.getAttribute('data-who');
        var draft = state.item.draft || {};
        var map = Object.assign({}, draft.written_by || {});
        map[part] = who;
        state.item.draft = G.save(state.item.code, Object.assign(readArtefacts(), { written_by: map }));
        renderWorkbench();
        return;
      }
      if (a === 'g4-suggest') {
        var sug = target.getAttribute('data-value') || '';
        var box = $('#g4-guard');
        if (sug && box) {
          box.value = sug;
          var addBtn = document.querySelector('[data-action="g4-add"][data-kind="guardrails"]');
          if (addBtn) addBtn.click();
        }
        return;
      }
      if (a === 'g4-add') {
        var kind = b.getAttribute('data-kind');
        var inputId = kind === 'components' ? 'g4-comp' : kind === 'interfaces' ? 'g4-iface' : 'g4-guard';
        var el = document.getElementById(inputId);
        if (!el || !String(el.value).trim()) { ui.toast('Nothing to add', 'Type a value first.'); return; }
        addChip(kind, el.value);
        renderWorkbench();
        return;
      }
      if (a === 'g4-del') {
        var k = b.getAttribute('data-kind');
        var idx = parseInt(b.getAttribute('data-idx'), 10);
        var list = ((state.item.draft || {})[k] || []).slice();
        list.splice(idx, 1);
        var patch = {}; patch[k] = list;
        state.item.draft = G.save(state.item.code, Object.assign(readArtefacts(), patch));
        state.item.assessment = G.assess(state.item.draft, {});
        renderWorkbench();
        return;
      }
      if (a === 'g4-save') {
        refresh();
        renderWorkbench();
        ui.toast('Artefacts saved', 'Gate 4 evidence recorded for ' + state.item.code + '.');
        return;
      }
      if (a === 'g4-approve' || a === 'g4-reject') {
        refresh();
        var res = G.decide(state.item.code, state.item.draft, {
          key: a === 'g4-approve' ? 'productise' : 'reject',
          product_owner: ($('#g4-owner') || {}).value || '',
          reason: ($('#g4-reason') || {}).value || ''
        });
        if (res && res.error) { ui.toast('Cannot record that', res.error); return; }
        state.item.draft = res;
          state.item.assessment = G.assess(res, {});
          renderWorkbench();
          /* Gate 4 needs two signatures. The record only moves on the second, and the first
             answers 202, so the page waits for the answer instead of declaring a state the
             record does not have. */
          var send = res._send || Promise.resolve({ saved: true });
          send.then(function (out) {
            var body = (out && out.body) || {};
            if (out && out.status === 202) {
              ui.toast('Waiting for the second signature',
                'Recorded ' + res.product_owner + '. Still needed: ' +
                (body.awaiting || []).join(' and ') + '. The record has not moved yet.');
              return;
            }
            if (!out || !out.saved) {
              ui.toast('The record refused this decision',
                body.detail || body.error || 'the record did not move');
              return;
            }
            state.item.state = res.approved ? 'productising' : 'rejected';
            ui.toast(res.decision_label,
              res.product_owner + ' · ' + res.reason.slice(0, 60));
            renderWorkbench();
          });
        return;
      }
      if (a === 'g4-reopen') {
        state.item.draft = G.reopen(state.item.code) || {};
        state.item.assessment = G.assess(state.item.draft, {});
        state.item.state = 'incomplete';
        ui.toast('Decision reopened', 'The previous record is cleared for this session so it can be revised.');
        renderWorkbench();
        return;
      }
    });
  }

  function boot() {
    loadRecords().then(bootNow, bootNow);
  }

  function bootNow() {
    var code = new URLSearchParams(window.location.search).get('e');
    if (!code) {
      renderLegend(); renderKpis(); renderFilters(); renderQueue();
      $('#g4-filters').addEventListener('click', function (e) {
        var b = e.target.closest('[data-state]');
        if (!b) return;
        state.filter = b.getAttribute('data-state');
        renderFilters(); renderQueue();
      });
      return;
    }
    var found = queueItems().filter(function (x) { return x.code === code; })[0];
    var section = $('#queue');
    if (!found) {
      section.innerHTML = '<p class="sbx-note">No validated result with that code.</p>';
      renderLegend(); renderKpis(); return;
    }
    state.item = found;
    document.body.classList.add('is-workbench');
    section.setAttribute('aria-labelledby', 'g4-name');
    section.innerHTML =
      '<div class="wb-head"><div><p class="eyebrow" id="g4-code"></p>' +
      '<h2 class="mp-title" id="g4-name" style="font-size:30px"></h2></div>' +
      '<a class="btn btn-ghost btn-sm" href="./gate4.html">Back to queue</a></div><div id="g4-body"></div>';
    renderLegend(); renderKpis(); renderWorkbench(); initWorkbench();
  }

  if (ui.iconsReady && ui.iconsReady.then) ui.iconsReady.then(boot, boot);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
