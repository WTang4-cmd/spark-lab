/* ============================================================================
   Spark Lab — Delivery (Gate 5 deployment, Gate 6 benefit realisation).
   Grading, I4/I5/I7 and the direction-aware target comparison live in the engines.
   ========================================================================== */
(function () {
  'use strict';

  var G5 = window.SPARKLAB_GATE5;
  var G6 = window.SPARKLAB_GATE6;
  var G4 = window.SPARKLAB_GATE4;
  var P = window.SPARKLAB_SANDBOX_PILOT;
  var C = window.SPARKLAB_CATALOG;
  var ui = window.SPARKLAB.ui;
  if (!G5 || !G6 || !ui) return;

  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  function alignmentLabel(k) {
    if (!k) return '—';
    return (C && C.alignmentLabel) ? C.alignmentLabel(k) : k;
  }
  function kpi(v, label, note, icon) {
    return '<article class="glass kpi-card reveal" data-delay="0">' +
      '<span class="kpi-icon">' + ui.icon(icon || 'i-rocket', 18, 1.6) + '</span>' +
      '<span class="kpi-figure"><span class="kpi-value">' + ui.esc(String(v)) + '</span></span>' +
      '<span class="kpi-label">' + ui.esc(label) + '</span>' +
      (note ? '<span class="kpi-note">' + ui.esc(note) + '</span>' : '') + '</article>';
  }

  /* Products in delivery are records that Gate 4 approved: stage productising, then deployed or
     realised as Gates 5 and 6 move them. Nothing is seeded and nothing comes from sessionStorage. */
  var RECORDS = [];

  function loadRecords() {
    if (!window.fetch) return Promise.resolve();
    return fetch('./api/v1/records', { headers: { accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (payload) {
        if (!payload || !Array.isArray(payload.records)) return;
        var wanted = payload.records.filter(function (r) {
          return r.stage === 'productising' || r.stage === 'deployed' || r.stage === 'realised';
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

  function byCode(code) {
    return RECORDS.filter(function (r) { return r.code === code; })[0] || null;
  }

  /* Gate 5 reviews products in production; a deployed one stays in the list with its badge. */
  function products() {
    return RECORDS.filter(function (r) {
      return r.stage === 'productising' || r.stage === 'deployed';
    }).map(function (r) {
      var p = r.productisation || {};
      return {
        code: r.code, name: r.title, live: true, rec: r, draft: p,
        product: { name: r.title, tcc_classification: (p.tcc && p.tcc.classification) || null }
      };
    });
  }

  /* Gate 6 reviews what Gate 5 released. */
  function released() {
    return RECORDS.filter(function (r) {
      return r.stage === 'deployed';
    }).map(function (r) {
      var v = (r.release && r.release.version) ? ' v' + r.release.version : '';
      return { code: r.code, name: r.title + v, live: true, rec: r };
    });
  }

  /* The draft on screen: session edits win while the page is open, otherwise the record. */
  function draft5(code) {
    var local = G5.forCode(code);
    if (local) return local;
    var r = byCode(code);
    return (r && r.deployment) || {};
  }
  function draft6(code) {
    var local = G6.forCode(code);
    if (local) return local;
    var r = byCode(code);
    return (r && r.benefit_case) || {};
  }

  function renderLegend() {
    $('#dl-legend').innerHTML = [
      { t: 'Gate 5 · Deploy', d: 'Platform Ops with HSE — checklist, rollback, named owner, telemetry' },
      { t: 'Gate 6 · Realise', d: 'Finance Partner — baseline, actual, adoption, validated' }
    ].map(function (x) {
      return '<div class="reuse-step">' +
        '<i><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><use href="#i-check"/></svg></i>' +
        '<span>' + ui.esc(x.t) + '<em>' + ui.esc(x.d) + '</em></span></div>';
    }).join('');
  }

  function renderKpis() {
    var inDelivery = RECORDS.filter(function (r) { return r.stage === 'productising'; }).length;
    var deployed = RECORDS.filter(function (r) { return r.stage === 'deployed' || r.stage === 'realised'; }).length;
    var withCase = RECORDS.filter(function (r) { return r.stage === 'realised' && r.benefit_case && r.benefit_case.validated_by; });
    $('#delivery-kpis').innerHTML =
      kpi(inDelivery, 'Products In Delivery', 'approved for build', 'i-cube') +
      kpi(deployed, 'Deployed', 'released and running', 'i-rocket') +
      kpi(withCase.length, 'Benefits Realised', 'finance-validated', 'i-dollar') +
      kpi(withCase.length, 'Real Observations', 'feeding the homepage contract', 'i-trend-up');
  }

  function evidenceStrip(assess) {
    return '<div class="gate2-evidence">' + assess.map(function (e) {
      var tier = e.grade.level === 'High' ? '1' : e.grade.level === 'Medium' ? '2' : '3';
      return '<div class="gate2-ev" title="' + ui.esc(e.label + ': ' + e.grade.note) + '">' +
        '<span class="gate2-ev-key">' + ui.esc(e.label) + '</span>' +
        '<span class="level-chip" data-tier="' + tier + '">' + ui.esc(e.grade.level) + '</span></div>';
    }).join('') + '</div>';
  }

  /* --------------------------------------------------------------- queue ---- */
  function renderG5Queue() {
    var list = products();
    $('#dl-g5-note').innerHTML = (list.length
        ? '<strong>' + list.length + (list.length === 1 ? ' product' : ' products') + '</strong> in production. '
        : 'No product has been approved for build yet. A product appears here when Gate 4 has moved its record to <strong>productising</strong>. ') +
      'A product can only be approved for deployment when somebody is named as accountable for running it, ' +
      'there is a way to take it back out, and the trade classification is registered.';

    $('#dl-g5-grid').innerHTML = list.map(function (it, i) {
      var d = draft5(it.code);
      var a = G5.assess(d, {});
      var badge = d.approved ? { t: 'validated', l: 'Deployed' }
        : a.can_deploy ? { t: 'validated', l: 'Ready To Deploy' }
        : { t: 'running', l: 'Not Ready' };
      return '<article class="gate3-card reveal" data-delay="' + (i % 4) + '">' +
        '<div class="gate2-card-top"><span class="exp-code">' + ui.esc(it.code) + '</span>' +
          '<span class="exp-flag">Live</span></div>' +
        '<h3 class="exp-name">' + ui.esc(it.name) + '</h3>' +
        '<div class="gate2-meta">' + ui.esc((it.product && it.product.tcc_classification) || 'tcc not set') +
          ' · ' + ui.esc(a.ops_facing ? 'ops-facing' : 'not ops-facing') + '</div>' +
        '<div class="gate2-status"><span class="exp-outcome" data-outcome="' + badge.t + '">' + ui.esc(badge.l) + '</span>' +
          '<span class="gate2-sla" data-sla="' + (a.i4_satisfied ? 'closed' : 'overdue') + '">' +
            (a.i4_satisfied ? 'Ready to hand to operations' : 'Not ready to hand over') + '</span></div>' +
        evidenceStrip(G5.EVIDENCE.map(function (e) { return { label: e.label, grade: a.evidence[e.key] }; })) +
        '<div class="gate2-rec" data-rec="' + ui.esc(a.recommendation.key) + '">' +
          '<span class="gate2-rec-key">Spark Lab readiness</span>' +
          '<span class="gate2-rec-val">' + ui.esc(a.recommendation.label) + '</span>' +
          '<span class="gate2-rec-note">' + ui.esc(a.recommendation.reason) + '</span></div>' +
        '<div class="exp-foot"><span class="exp-meta">' + ui.esc(a.checklist_done + '/' + a.checklist_total + ' checklist') + '</span>' +
          '<a class="exp-link" href="./delivery.html?g5=' + encodeURIComponent(it.code) + '">Open readiness ' +
          '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><use href="#i-arrow-r"/></svg></a></div>' +
      '</article>';
    }).join('');
    if (ui.observeReveal) ui.observeReveal();
  }

  function renderG6Queue() {
    var list = released();

    $('#dl-g6-note').innerHTML = list.length
      ? 'A benefit case can only be raised against a released product. <strong>I5</strong> requires Finance validation before the value is ' +
        'reported — and a validated case becomes a real observation behind the homepage numbers.'
      : '<strong>No product has been released yet</strong>, so there is nothing to realise. A record appears here when Gate 5 has moved it to <strong>deployed</strong>.';

    $('#dl-g6-grid').innerHTML = list.map(function (it, i) {
      var c = draft6(it.code);
      var a = G6.assess(c, {});
      var badge = c.realised ? { t: 'validated', l: 'Benefit Realised' }
        : a.can_realise ? { t: 'validated', l: 'Ready To Realise' }
        : { t: 'running', l: 'Not Yet Realised' };
      return '<article class="gate3-card reveal" data-delay="' + (i % 4) + '">' +
        '<div class="gate2-card-top"><span class="exp-code">' + ui.esc(it.code) + '</span>' +
          '<span class="exp-flag">Live</span></div>' +
        '<h3 class="exp-name">' + ui.esc(it.name) + '</h3>' +
        '<div class="gate2-status"><span class="exp-outcome" data-outcome="' + badge.t + '">' + ui.esc(badge.l) + '</span>' +
          (a.i5_satisfied ? '<span class="gate2-sla" data-sla="closed">I5 satisfied</span>'
                          : '<span class="gate2-sla" data-sla="overdue">I5 not satisfied</span>') + '</div>' +
        evidenceStrip(G6.EVIDENCE.map(function (e) { return { label: e.label, grade: a.evidence[e.key] }; })) +
        '<div class="gate2-rec" data-rec="' + ui.esc(a.recommendation.key) + '">' +
          '<span class="gate2-rec-key">Spark Lab readiness</span>' +
          '<span class="gate2-rec-val">' + ui.esc(a.recommendation.label) + '</span>' +
          '<span class="gate2-rec-note">' + ui.esc(a.recommendation.reason) + '</span></div>' +
        '<div class="exp-foot"><span class="exp-meta">' + ui.esc(a.direction === 'decrease' ? 'reduction target' : a.direction === 'increase' ? 'growth target' : 'no target set') + '</span>' +
          '<a class="exp-link" href="./delivery.html?g6=' + encodeURIComponent(it.code) + '">Open benefit case ' +
          '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><use href="#i-arrow-r"/></svg></a></div>' +
      '</article>';
    }).join('');
    if (ui.observeReveal) ui.observeReveal();
  }

  function field(label, attrs, value, note) {
    return '<div class="field"><label>' + label + '</label>' +
      '<input class="wb-metric-input" ' + attrs + ' value="' + ui.esc(value || '') + '" />' +
      (note ? '<p class="ad-field-note">' + ui.esc(note) + '</p>' : '') + '</div>';
  }

  /* ---------------------------------------------------------- G5 workbench -- */
  function renderG5Workbench(code) {
    var it = products().filter(function (p) { return p.code === code; })[0] || { code: code, name: code, product: null };
    var d = draft5(code);
    var a = G5.assess(d, {});
    var decided = !!d.decision;

    var decisionPanel = decided
      ? '<section class="wb-panel"><p class="wb-h">Release recorded</p>' +
        '<div class="gate2-verdict" data-outcome="' + (d.approved ? 'validated' : 'running') + '">' + ui.esc(d.decision_label) + '</div>' +
        '<div class="assessment-rows" style="margin-top:14px">' +
          '<div class="assessment-row"><span class="assessment-key">Platform Ops</span><span class="assessment-value">' + ui.esc(d.platform_ops) + '</span></div>' +
          (d.hse_approver ? '<div class="assessment-row"><span class="assessment-key">HSE / Risk</span><span class="assessment-value">' + ui.esc(d.hse_approver) + '</span></div>' : '') +
          '<div class="assessment-row"><span class="assessment-key">Operations owner</span><span class="assessment-value">' + ui.esc((d.release || {}).operations_owner_id || '—') + '</span></div>' +
          '<div class="assessment-row"><span class="assessment-key">Version</span><span class="assessment-value">' + ui.esc((d.release || {}).version || '—') + '</span></div>' +
          '<div class="assessment-row"><span class="assessment-key">Scope</span><span class="assessment-value">' + ui.esc((d.release || {}).scope || '—') + '</span></div>' +
        '</div>' +
        '<div class="wb-actions"><span class="wb-actions-key">Delivery Actions</span>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="dl-g5-reopen">Reopen Release</button></div></section>'
      : '<section class="wb-panel"><p class="wb-h">Gate 5 decision</p>' +
        '<div class="gate2-readiness" data-rec="' + ui.esc(a.recommendation.key) + '">' +
          '<span class="gate2-rec-key">Spark Lab readiness</span>' +
          '<span class="gate2-rec-val">' + ui.esc(a.recommendation.label) + '</span>' +
          '<span class="gate2-rec-note">' + ui.esc(a.recommendation.reason) + '</span></div>' +
        field('Platform Ops approver <span class="gate2-req">required</span>', 'id="dl-ops" maxlength="80" placeholder="Name"', '') +
        (a.ops_facing ? field('HSE / Risk approver <span class="gate2-req">required — ops-facing</span>', 'id="dl-hse" maxlength="80" placeholder="Name"', d.hse_approver) : '') +
        field('Release version', 'id="dl-version" maxlength="20" placeholder="1.0.0"', (d.version || '1.0.0')) +
        '<div class="field"><label>Reason <span class="gate2-req">required</span></label>' +
          '<textarea class="wb-textarea" id="dl-reason" rows="2" maxlength="400" placeholder="Why this decision — the audit record."></textarea></div>' +
        '<div class="wb-actions"><span class="wb-actions-key">Delivery Actions</span>' +
          '<button class="btn btn-primary btn-sm" type="button" data-action="dl-g5-deploy">Approve Deployment</button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="dl-g5-save">Save Readiness</button></div>' +
        /* Finance is not at this gate, and people look for it here. Say where it is, and show the
           numbers it will be held against, so the link is visible rather than remembered. */
        (function () {
          var bc = (it.draft && it.draft.business_case) || {};
          if (!bc.baseline_value && !bc.target_value) return '';
          return '<div class="dl-finance"><span class="dl-finance-k">What Finance will check at Gate 6</span>' +
            '<span class="dl-finance-num">' + ui.esc(bc.baseline_value || '—') + ' → ' +
              ui.esc(bc.target_value || '—') + (bc.unit ? ' ' + ui.esc(bc.unit) : '') + '</span>' +
            '<span class="dl-finance-note">The FC signs the benefit realised, not the deployment. ' +
              'This gate only asks whether operations can take it.</span></div>';
        })() +
        '<p class="wb-disclaimer">Approving writes a §5.2.8 Release with the checklist result, a named operations owner and a rollback reference. ' +
          'It marks the product deployed — it does not change what runs on any rig.</p></section>';

    $('#dl-title-el').textContent = it.name;
    $('#dl-code').textContent = code + ' · Gate 5 deployment readiness';
    $('#dl-body').innerHTML =
      '<div class="wb-grid"><div>' +
        '<section class="wb-panel"><p class="wb-h">Readiness checklist <span class="gate2-req">all items required</span></p>' +
          '<div class="dl-checklist">' + G5.CHECKLIST.map(function (c) {
            var on = (d.checklist || {})[c.key] === true;
            return '<label class="dl-check"><input type="checkbox" data-check="' + ui.esc(c.key) + '"' + (on ? ' checked' : '') + ' />' +
              '<span>' + ui.esc(c.label) + '</span></label>';
          }).join('') + '</div>' +
          '<p class="dl-check-done">' + a.checklist_done + ' of ' + a.checklist_total + ' complete</p>' +
        '</section>' +
        '<section class="wb-panel"><p class="wb-h">Rollback and operations</p>' +
          field('Rollback plan <span class="gate2-req">required</span>', 'id="dl-rollback" maxlength="300" placeholder="How it is reverted if it goes wrong"', d.rollback_plan) +
          field('Rollback reference', 'id="dl-rollbackref" maxlength="80" placeholder="release or commit to revert to"', d.rollback_ref) +
          field('Operational owner <span class="gate2-req">required — a name, not a team</span>', 'id="dl-owner" maxlength="80" placeholder="Who is accountable in operation"', d.ops_owner) +
          field('Supporting team', 'id="dl-ownerteam" maxlength="80" placeholder="Optional"', d.ops_owner_team) +
        '</section>' +
        '<section class="wb-panel"><p class="wb-h">Telemetry and compliance</p>' +
          field('Telemetry connector', 'id="dl-telemetry" maxlength="120" placeholder="Where the signals land"', d.telemetry_connector) +
          field('Adoption metric', 'id="dl-adoption" maxlength="120" placeholder="e.g. weekly active users"', d.adoption_metric) +
          '<div class="field"><label>HSE / Risk review</label>' +
            '<select class="wb-metric-input" id="dl-hsestate">' +
              ['not_required', 'pending', 'cleared', 'blocked'].map(function (k) {
                return '<option value="' + k + '"' + ((d.hse_review_state || (a.ops_facing ? 'pending' : 'not_required')) === k ? ' selected' : '') + '>' + k.replace('_', ' ') + '</option>';
              }).join('') + '</select></div>' +
          '<div class="field"><label>Trade compliance <span class="gate2-req">required before any release</span></label>' +
            '<select class="wb-metric-input" id="dl-tcc">' +
              Object.keys((window.SPARKLAB_GATE4 || {}).TCC_STATES || { unregistered: 1 }).map(function (k) {
                var label = (window.SPARKLAB_GATE4 && window.SPARKLAB_GATE4.TCC_STATES[k] || {}).label || k;
                return '<option value="' + k + '"' + (((d.tcc || {}).classification || 'unregistered') === k ? ' selected' : '') + '>' + ui.esc(label) + '</option>';
              }).join('') + '</select></div>' +
        '</section>' +
        '</div><div>' +
        '<section class="wb-panel"><p class="wb-h">Evidence required at Gate 5</p>' +
          '<div class="gate2-ev-list">' + G5.EVIDENCE.map(function (e) {
            var g = a.evidence[e.key];
            var tier = g.level === 'High' ? '1' : g.level === 'Medium' ? '2' : '3';
            return '<div class="assessment-row" title="' + ui.esc(e.question) + '">' +
              '<span class="assessment-key">' + ui.esc(e.label) + '</span>' +
              '<span class="level-chip" data-tier="' + tier + '">' + ui.esc(g.level) + '</span></div>' +
              '<p class="gate2-ev-note">' + ui.esc(g.note) + '</p>';
          }).join('') + '</div>' +
          /* An invariant number on its own tells nobody anything. Each carries the rule in a
             phrase, and the ? says what it is for. */
          '<div class="assessment-rows" style="margin-top:14px">' +
            '<div class="assessment-row"><span class="assessment-key">Somebody owns it, and it can be taken back out</span>' +
              '<span class="assessment-value">' + (a.i4_satisfied ? 'Yes' : 'No') + '</span></div>' +
            '<div class="assessment-row"><span class="assessment-key">Trade classification registered</span>' +
              '<span class="assessment-value">' + (a.i7_satisfied ? 'Yes' : 'No') + '</span></div>' +
          '</div>' +
          '<p class="gate2-ev-note" style="margin-top:8px">Nothing goes live without somebody ' +
            'accountable for it and a way to take it back out, and nothing is released — not even a ' +
            'beta — before the trade classification is registered.</p>' +
          '</section>' +
        decisionPanel + '</div></div>';
  }

  /* ---------------------------------------------------------- G6 workbench -- */
  function renderG6Workbench(code) {
    var c = draft6(code);
    var a = G6.assess(c, {});
    var decided = !!c.realised;
    var adoption = c.adoption || {};

    var decisionPanel = decided
      ? '<section class="wb-panel"><p class="wb-h">Benefit realised</p>' +
        '<div class="gate2-verdict" data-outcome="validated">' + ui.esc(c.decision_label) + '</div>' +
        '<div class="assessment-rows" style="margin-top:14px">' +
          '<div class="assessment-row"><span class="assessment-key">Validated by</span><span class="assessment-value">' + ui.esc(c.finance_partner) + '</span></div>' +
          '<div class="assessment-row"><span class="assessment-key">Met the target</span><span class="assessment-value">' + (a.met_target ? 'Yes' : 'No') + '</span></div>' +
          '<div class="assessment-row"><span class="assessment-key">Variance</span><span class="assessment-value">' + ui.esc(String(a.variance == null ? '—' : a.variance)) + '</span></div>' +
        '</div>' +
        '<p class="wb-disclaimer">This case is now a real observation. Where one exists, the homepage contract reads it instead of the seeded figure.</p>' +
        '<div class="wb-actions"><span class="wb-actions-key">Delivery Actions</span>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="dl-g6-reopen">Reopen Case</button></div></section>'
      : '<section class="wb-panel"><p class="wb-h">Gate 6 decision</p>' +
        '<div class="gate2-readiness" data-rec="' + ui.esc(a.recommendation.key) + '">' +
          '<span class="gate2-rec-key">Spark Lab readiness</span>' +
          '<span class="gate2-rec-val">' + ui.esc(a.recommendation.label) + '</span>' +
          '<span class="gate2-rec-note">' + ui.esc(a.recommendation.reason) + '</span></div>' +
        (a.direction !== 'unknown'
          ? '<p class="gate2-ev-note" style="margin-top:10px">This is a <strong>' + ui.esc(a.direction === 'decrease' ? 'reduction' : 'growth') +
            '</strong> target — a ' + ui.esc(a.direction === 'decrease' ? 'lower' : 'higher') + ' actual is better. The direction is taken from baseline versus target, not assumed.</p>'
          : '') +
        field('Finance Partner <span class="gate2-req">required — I5</span>', 'id="dl-finance" maxlength="80" placeholder="Who validated it"', c.validated_by) +
        field('Validation date', 'id="dl-valdate" maxlength="20" placeholder="YYYY-MM-DD"', (c.validated_at || '').slice(0, 10)) +
        '<div class="field"><label>Reason <span class="gate2-req">required</span></label>' +
          '<textarea class="wb-textarea" id="dl-bereason" rows="2" maxlength="400" placeholder="Why this decision — the audit record."></textarea></div>' +
        '<div class="wb-actions"><span class="wb-actions-key">Delivery Actions</span>' +
          '<button class="btn btn-primary btn-sm" type="button" data-action="dl-g6-realise">Record Realised Benefit</button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="dl-g6-save">Save Case</button></div>' +
        '<p class="wb-disclaimer">Recording a realised benefit does not change any system. It turns a claim into a validated observation.</p></section>';

    $('#dl-title-el').textContent = code + ' — benefit case';
    $('#dl-code').textContent = code + ' · Gate 6 benefit realisation';
    $('#dl-body').innerHTML =
      '<div class="wb-grid"><div>' +
        '<section class="wb-panel"><p class="wb-h">The benefit case</p>' +
          '<div class="field"><label>Value type</label><select class="wb-metric-input" id="dl-vtype">' +
            G6.VALUE_TYPES.map(function (v) {
              return '<option value="' + v.key + '"' + ((c.value_type || 'cost_reduction') === v.key ? ' selected' : '') + '>' + ui.esc(v.label) + '</option>';
            }).join('') + '</select></div>' +
          field('Baseline', 'id="dl-baseline" maxlength="20" placeholder="e.g. 4"', c.baseline_value) +
          field('Baseline source', 'id="dl-bsource" maxlength="120" placeholder="Where the baseline came from"', c.baseline_source) +
          field('Target', 'id="dl-target" maxlength="20" placeholder="e.g. 1"', c.target_value) +
          field('Actual', 'id="dl-actual" maxlength="20" placeholder="What was measured"', c.actual_value) +
          '<div class="field"><label>Unit</label><select class="wb-metric-input" id="dl-unit">' +
            G6.UNITS.map(function (u) { return '<option value="' + u + '"' + ((c.unit || 'USD') === u ? ' selected' : '') + '>' + u + '</option>'; }).join('') +
          '</select></div>' +
          field('Measurement method', 'id="dl-method" maxlength="200" placeholder="How the figure was arrived at"', c.measurement_method) +
          field('Period', 'id="dl-period" maxlength="40" placeholder="e.g. Q3 2026"', c.period) +
        '</section>' +
        '<section class="wb-panel"><p class="wb-h">Adoption</p>' +
          field('Active users', 'id="dl-users" type="number" min="0" placeholder="how many people actually use it"', adoption.users) +
          field('Locations', 'id="dl-locations" type="number" min="0" placeholder="optional"', adoption.locations) +
          '<p class="ad-field-note">A saving nobody uses is not a saving — adoption is why this gate asks.</p>' +
        '</section>' +
        '</div><div>' +
        '<section class="wb-panel"><p class="wb-h">Evidence required at Gate 6</p>' +
          '<div class="gate2-ev-list">' + G6.EVIDENCE.map(function (e) {
            var g = a.evidence[e.key];
            var tier = g.level === 'High' ? '1' : g.level === 'Medium' ? '2' : '3';
            return '<div class="assessment-row" title="' + ui.esc(e.question) + '">' +
              '<span class="assessment-key">' + ui.esc(e.label) + '</span>' +
              '<span class="level-chip" data-tier="' + tier + '">' + ui.esc(g.level) + '</span></div>' +
              '<p class="gate2-ev-note">' + ui.esc(g.note) + '</p>';
          }).join('') + '</div></section>' +
        decisionPanel + '</div></div>';
  }

  /* ---------------------------------------------------------- read/write ---- */
  function readG5() {
    var checks = {};
    $$('[data-check]').forEach(function (el) { checks[el.getAttribute('data-check')] = el.checked; });
    return {
      scope: ($('#dl-scope') || {}).value || 'rig',
      checklist: checks,
      rollback_plan: ($('#dl-rollback') || {}).value || '',
      rollback_ref: ($('#dl-rollbackref') || {}).value || '',
      ops_owner: ($('#dl-owner') || {}).value || '',
      ops_owner_team: ($('#dl-ownerteam') || {}).value || '',
      telemetry_connector: ($('#dl-telemetry') || {}).value || '',
      adoption_metric: ($('#dl-adoption') || {}).value || '',
      hse_review_state: ($('#dl-hsestate') || {}).value || undefined,
      tcc: { classification: ($('#dl-tcc') || {}).value || 'unregistered' }
    };
  }
  function readG6() {
    return {
      value_type: ($('#dl-vtype') || {}).value || 'cost_reduction',
      baseline_value: ($('#dl-baseline') || {}).value || '',
      baseline_source: ($('#dl-bsource') || {}).value || '',
      target_value: ($('#dl-target') || {}).value || '',
      actual_value: ($('#dl-actual') || {}).value || '',
      unit: ($('#dl-unit') || {}).value || 'USD',
      measurement_method: ($('#dl-method') || {}).value || '',
      period: ($('#dl-period') || {}).value || '',
      adoption: { users: ($('#dl-users') || {}).value || '', locations: ($('#dl-locations') || {}).value || '' },
      validated_by: ($('#dl-finance') || {}).value || '',
      validated_at: ($('#dl-valdate') || {}).value || ''
    };
  }

  /* The record is the spine (§5.2.1) and the homepage contract is a read model
     over it (§5.4). A gate decision that stays in sessionStorage can never make
     the homepage numbers real, so the outcome is written back to the record. */
  function patchRecord(code, body) {
    if (!window.fetch) return Promise.resolve(null);
    return fetch('./api/v1/records/' + encodeURIComponent(code), {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
    }).then(function (r) {
      return r.json().then(function (body) { return { ok: r.ok, status: r.status, body: body }; });
    }).catch(function (e) { return { ok: false, status: 0, body: { error: (e && e.message) || 'network' } }; });
  }

  function initWorkbench(mode, code) {
    document.addEventListener('change', function (e) {
      if (!e.target || !e.target.hasAttribute || mode !== 'g5') return;
      if (e.target.hasAttribute('data-check') || e.target.id === 'dl-hsestate' || e.target.id === 'dl-tcc') {
        G5.save(code, readG5());
        renderG5Workbench(code);
      }
    });

    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-action]');
      if (!b) return;
      var act = b.getAttribute('data-action');
      if (act.indexOf('dl-') !== 0) return;

      if (act === 'dl-g5-save') {
        var d5 = G5.save(code, readG5()); renderG5Workbench(code);
        patchRecord(code, { deployment: d5 }).then(function (out) {
          if (out && out.ok) ui.toast('Readiness saved', 'Gate 5 evidence recorded for ' + code + '.');
          else ui.toast('Saved here only', 'The record refused the readiness evidence (' + ((out && out.status) || 'no answer') + ').');
        });
        return;
      }
      if (act === 'dl-g5-deploy') {
        var draft = G5.save(code, readG5());
        /* The server refuses a Gate 5 move without rollback, a named owner and a completed
           readiness checklist, and it reads them from the record - not from this tab. So the
           evidence is written first and the move second; a failure to write stops the move
           rather than producing a record that moved without its evidence. */
        patchRecord(code, { deployment: draft }).then(function (saved) {
          if (!saved || !saved.ok) {
            ui.toast('Could not save the readiness evidence', (saved && (saved.body && (saved.body.detail || saved.body.error))) || 'nothing was moved');
            return;
          }
          decideG5(code, draft);
        });
        return;
      }
      if (act === 'dl-g5-reopen') {
        G5.reopen(code); renderG5Workbench(code); renderKpis();
        ui.toast('Release reopened', 'The previous record is cleared for this session.');
        return;
      }
      if (act === 'dl-g6-save') {
        var c6 = G6.save(code, readG6()); renderG6Workbench(code);
        patchRecord(code, { benefit_case: c6 }).then(function (out) {
          if (out && out.ok) ui.toast('Case saved', 'Gate 6 evidence recorded for ' + code + '.');
          else ui.toast('Saved here only', 'The record refused the benefit case (' + ((out && out.status) || 'no answer') + ').');
        });
        return;
      }
      if (act === 'dl-g6-realise') {
        var cd = G6.save(code, readG6());
        /* Same order as Gate 5: the case goes onto the record first, because the server
           refuses a Gate 6 move without a baseline, an actual, a method, adoption and the
           Finance validation, and it reads the record rather than this tab. */
        decideG6(code, cd);
        return;
      }
      if (act === 'dl-g6-reopen') {
        G6.reopen(code); renderG6Workbench(code); renderKpis();
        ui.toast('Case reopened', 'The previous record is cleared for this session.');
        return;
      }
    });
  }


  /* Gate 5's move, after its evidence has been written. Kept separate so the decision
     cannot run before the record carries what the server checks. */
  function decideG5(code, draft) {
        var res = G5.decide(code, draft, {
          key: 'deploy', platform_ops: ($('#dl-ops') || {}).value || '',
          hse_approver: ($('#dl-hse') || {}).value || '',
          version: ($('#dl-version') || {}).value || '', reason: ($('#dl-reason') || {}).value || ''
        });
        if (res && res.error) { ui.toast('Cannot record that', res.error); return; }
        /* write the §5.2.8 Release onto the record so the store can count deployments */
        patchRecord(code, { stage: 'deployed', release: res.release, reason: res.reason, gate: 'G5' })
            .then(function (out) {
              var body = (out && out.body) || {};
              if (out && out.status === 202) {
                ui.toast('Waiting for the second signature',
                  'Recorded. Still needed: ' + (body.awaiting || []).join(' and ') +
                  '. The record has not moved yet.');
                return;
              }
              if (!out || !out.ok) {
                ui.toast('The record refused this', body.detail || body.error || 'it did not move');
                return;
              }
              renderG5Workbench(code); renderKpis(); renderG6Queue();
              ui.toast('Deployed', res.platform_ops + ' · version ' + res.release.version +
                ' · operations owner ' + (res.release.operations_owner_id || '—') +
                ' · written to the record store');
            });

  }


  /* Gate 6's move, after the case is on the record. */
  function decideG6(code, cd) {
    var r6 = G6.decide(code, cd, {
      key: 'realise', finance_partner: ($('#dl-finance') || {}).value || '',
      reason: ($('#dl-bereason') || {}).value || ''
    });
    if (r6 && r6.error) { ui.toast('Cannot record that', r6.error); return; }
    patchRecord(code, { benefit_case: r6.benefit_case }).then(function (stored) {
      if (!stored || !stored.ok) {
        ui.toast('Could not save the benefit case', 'nothing was moved');
        return;
      }
      patchRecord(code, { stage: 'realised', benefit_case: r6.benefit_case, reason: r6.reason, gate: 'G6' })
        .then(function (out) {
          var body6 = (out && out.body) || {};
          if (out && out.status === 202) {
            ui.toast('Waiting for the second signature',
              'Recorded. Still needed: ' + (body6.awaiting || []).join(' and ') +
              '. The record has not moved yet - finance verifies the number, the DGM signs it.');
            return;
          }
          if (!out || !out.ok) {
            ui.toast('The record refused this', body6.detail || body6.error || 'it did not move');
            return;
          }
          renderG6Workbench(code); renderKpis();
          ui.toast('Benefit realised', r6.finance_partner + ' validated it \u00b7 ' +
            (r6.benefit_case.met_target ? 'target met' : 'below target') +
            ' \u00b7 stored as a real observation');
        });
    });
  }

  function boot() {
    loadRecords().then(bootNow, bootNow);
  }

  function bootNow() {
    var q = new URLSearchParams(window.location.search);
    renderLegend(); renderKpis();

    var g5 = q.get('g5'), g6 = q.get('g6');
    if (!g5 && !g6) { renderG5Queue(); renderG6Queue(); return; }

    document.body.classList.add('is-workbench');
    var g5sec = $('#g5'), g6sec = $('#g6');
    if (g5) {
      g6sec.hidden = true;
      g5sec.setAttribute('aria-labelledby', 'dl-title-el');
      g5sec.innerHTML = '<div class="wb-head"><div><p class="eyebrow" id="dl-code"></p>' +
        '<h2 class="mp-title" id="dl-title-el" style="font-size:30px"></h2></div>' +
        '<a class="btn btn-ghost btn-sm" href="./delivery.html">Back to delivery</a></div><div id="dl-body"></div>';
      renderG5Workbench(g5);
      initWorkbench('g5', g5);
    }
    if (g6) {
      g5sec.hidden = true;
      g6sec.setAttribute('aria-labelledby', 'dl-title-el');
      g6sec.innerHTML = '<div class="wb-head"><div><p class="eyebrow" id="dl-code"></p>' +
        '<h2 class="mp-title" id="dl-title-el" style="font-size:30px"></h2></div>' +
        '<a class="btn btn-ghost btn-sm" href="./delivery.html">Back to delivery</a></div><div id="dl-body"></div>';
      renderG6Workbench(g6);
      initWorkbench('g6', g6);
    }
  }

  if (ui.iconsReady && ui.iconsReady.then) ui.iconsReady.then(boot, boot);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
