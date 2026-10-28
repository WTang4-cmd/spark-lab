/* ============================================================================
   Spark Lab — Product detail experience
   ----------------------------------------------------------------------------
   Opened from a Catalog card ("Open Product"). Delivers the full evidence
   pack a decision maker needs before adopting: Overview, Problem Statement,
   Business Value, Screenshots, Owner, Deployment Status, Related Products —
   plus reuse and adoption proof (users, locations, business value, time saved).
   Route: product.html?p=<slug>
   ========================================================================== */
(function () {
  'use strict';

  var MP = window.SPARKLAB_CATALOG;
  var ART = window.SPARKLAB_ART;
  var ui = window.SPARKLAB.ui;
  if (!MP || !ui) return;

  var $ = function (s, r) { return (r || document).querySelector(s); };

  function param(name) {
    var match = new RegExp('[?&]' + name + '=([^&#]*)').exec(window.location.search);
    return match ? decodeURIComponent(match[1].replace(/\+/g, ' ')) : null;
  }

  /* Two supported routes for the same page:
       product.html?p=<slug>        flat route
       /catalog/<slug>          clean route served by the preview server */
  function routeSlug() {
    var q = param('p');
    if (q) return q;
    var m = /\/catalog\/([a-z0-9-]+)\/?$/i.exec(window.location.pathname);
    return m ? m[1].toLowerCase() : null;
  }

  var slug = routeSlug();
  var product = MP.get(slug);

  function catName(key) {
    var c = MP.CATEGORIES.filter(function (x) { return x.key === key; })[0];
    return c ? c.name : key;
  }
  function catIcon(key) {
    var c = MP.CATEGORIES.filter(function (x) { return x.key === key; })[0];
    return c ? c.icon : 'i-grid';
  }
  function stageLabel(key)    { return MP.stageLabel(key); }
  function stageHint(key)     { return MP.stageHint(key); }
  function maturityLabel(key) { return MP.maturityLabel(key); }
  function maturityHint(key)  { return MP.maturityHint(key); }
  function alignLabel(key)    { return MP.alignmentLabel(key); }
  function person(px)         { return '<span class="owner-dot tone-' + ui.esc(px.tone || 'a') + '">' + ui.esc(px.initials) + '</span>'; }

  /* Lifecycle position — the deployment plane still reports how far the
     solution travelled: Foundry → Sandbox → Cognitive Studio → Deployment. */
  var LIFECYCLE = [
    { key: 'foundry', name: 'Foundry', note: 'Idea validated and prioritised', icon: 'i-shield' },
    { key: 'sandbox', name: 'Sandbox', note: 'Prototyped, piloted and validated', icon: 'i-box' },
    { key: 'studio',  name: 'Cognitive Studio', note: 'Built with AI, automation and digital product', icon: 'i-brain' },
    { key: 'deployment', name: 'Deployment', note: 'Live, adopted and measured', icon: 'i-rocket' }
  ];

  function renderNotFound() {
    var root = $('#product-root');
    if (!root) return;
    root.innerHTML =
      '<nav class="crumbs" aria-label="Breadcrumb">' +
        '<a href="./index.html">Spark Lab</a>' +
        '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><use href="#i-chev-r"/></svg>' +
        '<a href="./catalog.html">Catalog</a>' +
      '</nav>' +
      '<div class="glass notfound" style="margin-top:20px">' +
        '<span class="empty-icon" style="margin:0 auto 12px">' + ui.icon('i-search', 22, 1.6) + '</span>' +
        '<h1 class="h2">That solution is not in the catalog</h1>' +
        '<p class="sub" style="margin:10px auto 18px">It may have been retired, or the link may be incomplete. Browse the catalogue to find a published solution.</p>' +
        '<a class="btn btn-primary" href="./catalog.html">Back to Catalog ' + ui.icon('i-arrow-r', 14, 2.2) + '</a>' +
      '</div>';
  }

  /* ------------------------------------------------------------------ print */
  /* Shown only on paper. The masthead is what a reader sees when the page is
     separated from the rest of the stack, and the footer is what identifies it
     once it has been. Neither is visible on screen. */
  function printMasthead(p) {
    var lines = (p.businessLines && p.businessLines.length) ? p.businessLines.join(' \u00b7 ') : '\u2014';
    return '<div class="print-only print-masthead">' +
        '<div class="pm-top">' +
          '<div class="pm-logo">' +
            /* The supplied file already carries the brand's clear space - the ink
               occupies 74% by 63% of a padded canvas - so no crop is applied. */
            '<img src="./assets/slb-logo-positive.png" alt="SLB" />' +
          '</div>' +
          '<div class="pm-brand-right">' +
            /* Cropped from the Spark Lab one-pager at 300 dpi. The lockup already
               carries the SPARK LAB wording, so it is not set again in text. */
            '<img src="./assets/spark-lab-logo.png" alt="Spark Lab" />' +
            '<span class="pm-doctype">Solution record</span>' +
          '</div>' +
        '</div>' +
        '<p class="pm-code">SOLUTION RECORD' +
          (p.version ? ' \u00b7 v' + ui.esc(p.version) : '') +
          ' \u00b7 ' + ui.esc(p.slug) + '</p>' +
        '<h1 class="pm-title">' + ui.esc(p.name) + '</h1>' +
        '<div class="pm-meta">' +
          '<div><span>Business line</span><b>' + ui.esc(lines) + '</b></div>' +
          '<div><span>Strategic alignment</span><b>' + ui.esc(alignLabel(p.alignment)) + '</b></div>' +
          '<div><span>Stage</span><b>' + ui.esc(stageLabel(p.stage)) + '</b></div>' +
          '<div><span>Last updated</span><b>' + ui.esc(p.lastUpdated || '\u2014') + '</b></div>' +
        '</div>' +
      '</div>';
  }

  function printFoot(p) {
    return '<div class="print-only print-foot">' +
        '<span><b>Spark Lab</b> \u00b7 CHG Well Construction \u00b7 Solution Catalog</span>' +
        '<span class="pf-right">' + ui.esc(p.slug) + '</span>' +
      '</div>';
  }

  /* ------------------------------------------------------------------- hero */
  function heroHtml(p) {
    return '<nav class="crumbs" aria-label="Breadcrumb">' +
        '<a href="./index.html">Spark Lab</a>' +
        '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><use href="#i-chev-r"/></svg>' +
        '<a href="./catalog.html">Catalog</a>' +
        '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><use href="#i-chev-r"/></svg>' +
        '<a href="./catalog.html#catalogue">Solutions</a>' +
        '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><use href="#i-chev-r"/></svg>' +
        '<span class="current">' + ui.esc(p.shortName || p.name) + '</span>' +
      '</nav>' +

      '<header class="glass detail-hero reveal">' +
        '<div class="detail-cover">' +
          '<img src="' + ART.dataUri(p, 1440, 340) + '" alt="' + ui.esc(p.name) + ' deployment artwork" />' +
        '</div>' +
        '<div class="detail-head">' +
          '<div>' +
            (p.showInMarketplace === true
              ? '<div class="detail-availability is-listed">' +
                  ui.icon('i-check', 13, 2.2) +
                  '<span>Available in the <b>Solution Catalog</b> — request access to adopt it on your asset.</span>' +
                  '<a href="./catalog.html">Open the catalog</a>' +
                '</div>'
              : '<div class="detail-availability is-proving">' +
                  ui.icon('i-hourglass', 13, 2.2) +
                  '<span>Still proving in the <b>' + ui.esc(stageLabel(p.stage)) + '</b> — not available for adoption yet. It enters the Solution Catalog once it is built.</span>' +
                  '<a href="./pipeline.html">See the pipeline</a>' +
                '</div>') +
            '<div class="detail-tags">' +
              '<span class="phase-chip phase-chip--' + ui.esc(p.stage) + '">' + ui.icon(MP.stage(p.stage).icon, 12, 2.1) + ui.esc(stageLabel(p.stage)) + '</span>' +
              '<span class="pill pill--solid">' + ui.esc(maturityLabel(p.maturity)) + '</span>' +
              '<span class="pill">' + ui.esc(alignLabel(p.alignment)) + '</span>' +
              '<span class="pill">' + ui.esc(p.businessLines.join(' · ')) + '</span>' +
              '<span class="pill">' + ui.esc(catName(p.category)) + '</span>' +
              '<span class="pill">v' + ui.esc(p.version) + '</span>' +
            '</div>' +
            '<h1 class="detail-name">' + ui.esc(p.name) + '</h1>' +
            '<p class="detail-tagline">' + ui.esc(p.tagline) + '</p>' +
            '<p class="detail-readiness">' + ui.icon('i-info', 13, 2) + '<span>' + ui.esc(stageHint(p.stage)) + '</span></p>' +
            '<p class="detail-owner">' +
              MP.sponsors(p).map(function (sp) {
                return '<span class="sponsor">' + person(sp) + '<b>' + ui.esc(sp.name) + '</b>' +
                  '<span class="sponsor-kind">' + (sp.kind === 'business' ? 'Business Owner' : 'Technical Owner') + '</span></span>';
              }).join('') +
              '<span class="updated-note">Updated ' + ui.esc(ui.relative(p.lastUpdated)) + '</span>' +
            '</p>' +
          '</div>' +
          '<div class="detail-actions">' +
            (p.showInMarketplace === true
              ? '<button class="btn btn-primary btn-block" type="button" data-action="request-access" data-slug="' + ui.esc(p.slug) + '">' +
                  ui.icon('i-workspace', 15, 2) + ' Request access</button>'
              : '<button class="btn btn-primary btn-block" type="button" data-action="join-pilot" data-slug="' + ui.esc(p.slug) + '">' +
                  ui.icon('i-flask', 15, 2) + ' Join the pilot</button>') +
            '<button class="btn-quiet" type="button" data-action="notify-owner" data-slug="' + ui.esc(p.slug) + '">' +
              ui.icon('i-users', 15, 1.9) + ' Contact solution owner</button>' +
            '<button class="btn-quiet" type="button" data-action="copy-link" data-url="' + ui.esc(window.location.href) + '">' +
              ui.icon('i-link', 15, 1.9) + ' Copy shareable link</button>' +
            '<button class="btn-quiet" type="button" data-action="download-pdf" data-slug="' + ui.esc(p.slug) + '">' +
              ui.icon('i-download', 15, 1.9) + ' Download PDF</button>' +
          '</div>' +
        '</div>' +
      '</header>';
  }

  /* ------------------------------------- reuse & adoption band (requirement 6) */
  function adoptionHtml(p) {
    var r = p.reuse;
    var pilotMode = p.showInMarketplace !== true;
    return '<section class="adoption-band" aria-label="' + (pilotMode ? 'Pilot progress' : 'Reuse and adoption') + '">' +
      '<p class="adoption-band-title">' + (pilotMode ? 'Pilot progress so far' : 'Reuse and adoption') + '</p>' +
      adoptCard('i-users', pilotMode ? 'Pilot Users' : 'Number of Users', ui.num(r.users), 'across ' + p.businessLines.join(', ')) +
      adoptCard('i-pin', pilotMode ? 'Pilot Locations' : 'Locations Using', ui.num(r.locations), pilotMode ? 'sites trialling it now' : 'rigs, offices or BUs live today') +
      adoptCard('i-dollar', pilotMode ? 'Projected Value' : 'Business Value', ui.money(r.value), pilotMode ? 'if the pilot graduates' : 'attributed to this solution') +
      adoptCard('i-hourglass', 'Time Saved', ui.hours(r.hoursSaved) + ' hrs', pilotMode ? 'saved during the pilot' : 'measured across adopters') +
    '</section>';
  }
  function adoptCard(icon, key, value, note) {
    return '<article class="glass adoption-card reveal">' +
      '<span class="adoption-head">' + ui.icon(icon, 14, 1.9) + '<span class="k">' + ui.esc(key) + '</span></span>' +
      '<span class="v">' + ui.esc(value) + '</span>' +
      '<span class="n">' + ui.esc(note) + '</span>' +
    '</article>';
  }

  /* ---------------------------------------------------------------- main body */
  function overviewHtml(p) {
    return '<section class="glass panel reveal" id="overview">' +
        '<h2 class="panel-title">' + ui.icon('i-book', 14, 1.9) + 'Overview</h2>' +
        '<p class="panel-body">' + ui.esc(p.description) + '</p>' +
        '<p class="panel-body" style="color:var(--ink-500)">' +
          'Classified as <b style="color:var(--brand-700)">' + ui.esc(catName(p.category)) + '</b> and published by the ' +
          '<b style="color:var(--brand-700)">' + ui.esc(p.businessLines[0]) + '</b> business line' +
          (p.businessLines.length > 1 ? ' with reuse across ' + ui.esc(p.businessLines.slice(1).join(', ')) : '') +
          '. Source InnovationRecord reached the deployment stage on ' + ui.esc(ui.dateLong(p.deployment.since)) + '.</p>' +
      '</section>' +

      '<section class="glass panel reveal" id="problem">' +
        '<h2 class="panel-title">' + ui.icon('i-info', 14, 1.9) + 'Problem Statement</h2>' +
        '<p class="panel-body">' + ui.esc(p.problem) + '</p>' +
      '</section>';
  }

  function valueHtml(p) {
    var rows = p.businessImpact.map(function (b) {
      return '<div class="value-row">' +
        '<span class="dir ' + (b.direction === 'down' ? 'down' : '') + '">' +
          ui.icon(b.direction === 'down' ? 'i-trend-down' : 'i-trend-up', 14, 2.2) + '</span>' +
        '<span class="lbl">' + ui.esc(b.label) + '</span>' +
        '<span class="val">' + ui.esc(b.value) + '</span>' +
      '</div>';
    }).join('');
    return '<section class="glass panel reveal" id="value">' +
        '<h2 class="panel-title">' + ui.icon('i-chart', 14, 1.9) + 'Business Value</h2>' +
        '<p class="panel-body" style="margin-bottom:16px">' + ui.esc(p.value) + '</p>' +
        '<div class="value-list">' + rows + '</div>' +
        '<p class="panel-body" style="margin-top:16px;font-size:12.5px;color:var(--ink-400)">' +
          'Headline impact: ' + ui.esc(p.impact) + '. Figures are validated by the Solution Owner with the Finance Partner at Gate 6 (benefit realisation).</p>' +
      '</section>';
  }

  function screenshotsHtml(p) {
    var shots = [
      { key: 'overview',  label: 'Operations view' },
      { key: 'analytics', label: 'Insights & trends' },
      { key: 'evidence',  label: 'Evidence & audit' }
    ];
    return '<section class="glass panel reveal" id="screenshots">' +
        '<h2 class="panel-title">' + ui.icon('i-eye', 14, 1.9) + 'Screenshots</h2>' +
        '<div class="shot-tabs" id="shot-tabs" role="tablist" aria-label="Product screenshots">' +
          shots.map(function (s, i) {
            return '<button class="shot-tab' + (i === 0 ? ' is-on' : '') + '" type="button" role="tab" ' +
              'aria-selected="' + (i === 0) + '" data-shot="' + s.key + '">' + ui.esc(s.label) + '</button>';
          }).join('') +
        '</div>' +
        '<div class="shots" style="margin-top:16px" id="shot-stack">' +
          shots.map(function (s, i) {
            return '<figure class="shot" data-shot-panel="' + s.key + '"' + (i ? ' hidden' : '') + '>' +
              '<img src="' + ART.screenshotUri(p, s.key) + '" alt="' + ui.esc(p.name + ' — ' + s.label) + '" />' +
              '<figcaption class="shot-cap"><b>' + ui.esc(s.label) + '</b><span>' + ui.esc(p.shortName || p.name) + ' · ' + ui.esc(catName(p.category)) + '</span></figcaption>' +
            '</figure>';
          }).join('') +
        '</div>' +
        '<p class="panel-body" style="margin-top:14px;font-size:12.5px;color:var(--ink-400)">' +
          'Representative interface views. Request access to work with the live product in your own environment.</p>' +
      '</section>';
  }

  function deploymentHtml(p) {
    var d = p.deployment;
    function row(key, val, warn) {
      return '<div class="deploy-row"><span class="deploy-key">' + ui.esc(key) + '</span>' +
        '<span class="deploy-val' + (warn ? ' warn' : '') + '">' + ui.esc(val) + '</span></div>';
    }
    /* The engine that owns the solution determines the position on the lifecycle;
       maturity (pilot/active/scaled) is reported separately. */
    var engineIndex = { foundry: 1, sandbox: 2, studio: 3 }[p.stage] || 3;
    var currentIndex = p.maturity === 'pilot' ? engineIndex : 4;

    var track = LIFECYCLE.map(function (s, i) {
      var state = i < currentIndex - 1 ? 'done' : (i === currentIndex - 1 ? 'now' : 'todo');
      var note = i === currentIndex - 1
        ? (p.maturity === 'pilot'
            ? 'Current position — pilot with the ' + stageLabel(p.stage) + ' engine'
            : 'Live in production · ' + maturityLabel(p.maturity))
        : s.note;
      return '<div class="track-step ' + state + '">' +
        '<span class="track-dot">' + ui.icon(state === 'done' ? 'i-check-sm' : s.icon, state === 'done' ? 11 : 12, state === 'done' ? 3 : 1.9) + '</span>' +
        '<span class="track-body"><span class="track-name">' + ui.esc(s.name) + '</span>' +
        '<span class="track-note">' + ui.esc(note) + '</span></span>' +
      '</div>';
    }).join('');

    return '<section class="glass panel reveal" id="deployment">' +
        '<h2 class="panel-title">' + ui.icon('i-rocket', 14, 1.9) + 'Deployment Status</h2>' +
        '<div class="deploy-table">' +
          row('Development stage', stageLabel(p.stage) + ' — ' + stageHint(p.stage)) +
          row('Status', maturityLabel(p.maturity) + ' — ' + maturityHint(p.maturity)) +
          row('Strategic alignment', alignLabel(p.alignment)) +
          row('Solution Catalog', p.showInMarketplace === true
            ? 'Listed — available for adoption and reuse'
            : 'Not listed — still proving in the ' + stageLabel(p.stage)) +
          row('Environment', d.environment) +
          row('Scope', d.scope) +
          row('In production since', ui.dateLong(d.since)) +
          row('Last updated', ui.dateLong(p.lastUpdated) + ' (' + ui.relative(p.lastUpdated) + ')') +
          row('Release', 'v' + p.version) +
          row('Operations owner', d.operationsOwner) +
          row('Support route', d.supportRoute) +
          row('Telemetry', d.telemetry) +
          row('Data classification', d.dataClassification, /confidential/i.test(d.dataClassification)) +
          row('Rollback', d.rollback) +
        '</div>' +
      '</section>' +

      '<section class="glass panel reveal" id="lifecycle">' +
        '<h2 class="panel-title">' + ui.icon('i-timeline', 14, 1.9) + 'How it reached the catalog</h2>' +
        '<div class="track">' + track + '</div>' +
      '</section>';
  }

  function relatedHtml(p) {
    var related = MP.related(p, 3);
    if (!related.length) return '';
    return '<section class="section" id="related" style="margin-top:26px" aria-label="Related products">' +
      '<div class="sec-head" style="margin-bottom:18px">' +
        '<p class="eyebrow">Related Products</p>' +
        '<h2 class="h2" style="font-size:22px">Often adopted together.</h2>' +
      '</div>' +
      '<div class="related-grid">' +
        related.map(function (r) {
          return '<a class="glass related-card" href="./product.html?p=' + encodeURIComponent(r.slug) + '">' +
            '<span class="related-thumb"><img src="' + ART.dataUri(r, 384, 272) + '" alt="' + ui.esc(r.name) + ' artwork" /></span>' +
            '<span style="min-width:0">' +
              '<span class="related-name">' + ui.esc(r.name) + '</span>' +
              '<span class="related-tag">' + ui.esc(r.tagline) + '</span>' +
              '<span class="related-meta">' + ui.esc(stageLabel(r.stage)) + ' · ' + ui.esc(maturityLabel(r.maturity)) + ' · ' + ui.num(r.reuse.users) + ' users · ' + ui.money(r.reuse.value) + '</span>' +
            '</span>' +
            '<span class="related-arrow">' + ui.icon('i-arrow-r', 16, 2) + '</span>' +
          '</a>';
        }).join('') +
      '</div>' +
    '</section>';
  }

  /* --------------------------------------------------------------- side rail */
  function sideHtml(p) {
    var d = p.deployment;
    var lines = p.businessLines.map(function (l) {
      return '<span class="pill">' + ui.esc(l) + '</span>';
    }).join('');
    return '<aside class="detail-side">' +
      '<section class="glass panel reveal" id="sponsors">' +
        '<h2 class="panel-title">' + ui.icon('i-user', 14, 1.9) + 'Product Sponsor</h2>' +
        '<div class="sponsor-panel">' +
          MP.sponsors(p).map(function (sp) {
            return '<div class="sponsor-card">' +
              '<span class="owner-dot tone-' + ui.esc(sp.tone) + '" style="width:38px;height:38px;font-size:12px">' + ui.esc(sp.initials) + '</span>' +
              '<div><div class="sponsor-kind-tag">' + (sp.kind === 'business' ? 'Business Owner' : 'Technical Owner') + '</div>' +
              '<div class="sponsor-card-name">' + ui.esc(sp.name) + '</div>' +
              '<div class="sponsor-card-role">' + ui.esc(sp.role) + '</div></div>' +
            '</div>';
          }).join('') +
        '</div>' +
        '<p class="panel-body" style="margin-top:14px;font-size:12.5px;color:var(--ink-500)">' +
          'The business owner is accountable for adoption and the benefit case; the technical owner for releases, ' +
          'model governance and support. Contact both before building something similar.</p>' +
      '</section>' +

      '<section class="glass panel reveal">' +
        '<h2 class="panel-title">' + ui.icon('i-grid', 14, 1.9) + 'At a glance</h2>' +
        '<div class="deploy-table">' +
          '<div class="deploy-row"><span class="deploy-key">Product Type</span><span class="deploy-val">' + ui.esc(catName(p.category)) + '</span></div>' +
          '<div class="deploy-row"><span class="deploy-key">Development Stage</span><span class="deploy-val">' + ui.esc(stageLabel(p.stage)) + '</span></div>' +
          '<div class="deploy-row"><span class="deploy-key">Status</span><span class="deploy-val">' + ui.esc(maturityLabel(p.maturity)) + '</span></div>' +
          '<div class="deploy-row"><span class="deploy-key">Strategic Alignment</span><span class="deploy-val">' + ui.esc(alignLabel(p.alignment)) + '</span></div>' +
          '<div class="deploy-row"><span class="deploy-key">Business line</span><span class="deploy-val">' + ui.esc(p.businessLines.join(' · ')) + '</span></div>' +
          '<div class="deploy-row"><span class="deploy-key">Version</span><span class="deploy-val">v' + ui.esc(p.version) + '</span></div>' +
          '<div class="deploy-row"><span class="deploy-key">Data class</span><span class="deploy-val">' + ui.esc(d.dataClassification.split('·')[0].trim()) + '</span></div>' +
        '</div>' +
        '<div class="pill-row" style="margin-top:14px">' + lines + '</div>' +
      '</section>' +

      '<section class="glass panel reveal">' +
        '<h2 class="panel-title">' + ui.icon('i-shield', 14, 1.9) + 'Governance</h2>' +
        '<p class="panel-body" style="font-size:12.5px">' +
          'Published from a deployed InnovationRecord with a named operations owner, a documented rollback plan and ' +
          'adoption telemetry. Entitlement is granted by the Solution Curator under least-privilege rules.' +
        '</p>' +
      '</section>' +
    '</aside>';
  }

  /* ------------------------------------------------------------------ render */
  function render() {
    if (!product) { renderNotFound(); return; }
    var p = product;

    document.title = p.name + ' — Spark Lab ' + (p.showInMarketplace === true ? 'Solution Catalog' : 'Pipeline');
    var meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute('content', p.tagline + '. ' + p.description.slice(0, 120));

    var root = $('#product-root');
    root.innerHTML = printMasthead(p) + heroHtml(p) + adoptionHtml(p) +
      '<div class="detail-body section" style="margin-top:26px">' +
        '<div class="detail-main">' +
          overviewHtml(p) + valueHtml(p) + screenshotsHtml(p) + deploymentHtml(p) +
        '</div>' +
        sideHtml(p) +
      '</div>' +
      relatedHtml(p) +
      printFoot(p);

    ui.observeReveal(root);
  }

  /* ------------------------------------------------------------------ events */
  function initEvents() {
    document.addEventListener('click', function (e) {
      var tab = e.target.closest('.shot-tab');
      if (tab) {
        var key = tab.getAttribute('data-shot');
        Array.prototype.forEach.call(document.querySelectorAll('.shot-tab'), function (t) {
          var on = t === tab;
          t.classList.toggle('is-on', on);
          t.setAttribute('aria-selected', String(on));
        });
        Array.prototype.forEach.call(document.querySelectorAll('[data-shot-panel]'), function (panel) {
          panel.hidden = panel.getAttribute('data-shot-panel') !== key;
        });
        return;
      }

      var action = e.target.closest('[data-action]');
      if (!action) return;
      var kind = action.getAttribute('data-action');

      if (kind === 'request-access') {
        ui.toast('Reuse request created', (product ? product.name : 'Solution') +
          ' · routed to the Solution Curator. Entitlement follows least privilege; production access to AI listings requires a human-in-the-loop declaration.');
        return;
      }
      if (kind === 'join-pilot') {
        ui.toast('Pilot interest registered', (product ? product.name : 'This solution') + ' is in the ' +
          (product ? stageLabel(product.stage) : 'Sandbox') + '. ' +
          (product ? MP.sponsors(product)[0].name : 'The business owner') + ' will be in touch about joining the pilot.');
        return;
      }
      if (kind === 'download-pdf') {
        /* Print stylesheet does the work; the dialog's "Save as PDF" is the
           download. No server round trip, no generated file to keep in step. */
        window.print();
        return;
      }
      if (kind === 'notify-owner') {
        ui.toast('Owner contacted', (product ? product.owner.name : 'The solution owner') +
          ' has been sent your details and the asset you want to adopt on.');
        return;
      }
    });
  }

  /* Guarantee no broken imagery, whatever the artwork generator produced. */
  document.addEventListener('error', function (e) {
    var img = e.target;
    if (!img || img.tagName !== 'IMG' || img.dataset.fallback) return;
    img.dataset.fallback = '1';
    img.src = './assets/img/surface.svg';
  }, true);

  function boot() { render(); initEvents(); }
  if (ui.iconsReady && ui.iconsReady.then) ui.iconsReady.then(boot, boot);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
