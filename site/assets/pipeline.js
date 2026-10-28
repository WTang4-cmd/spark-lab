/* ============================================================================
   Spark Lab — Pipeline page
   ----------------------------------------------------------------------------
   The whole journey across the four operating layers, including the work that is
   deliberately NOT in the Solution Catalog (Foundry / Sandbox). A solution is
   only listed once it has been built (§ catalog gate).
   ========================================================================== */
(function () {
  'use strict';

  var MP = window.SPARKLAB_CATALOG;
  var ui = window.SPARKLAB.ui;
  if (!MP || !ui) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  /* The layer strip: one tile per layer with its live count. */
  function renderStrip() {
    var host = $('#stage-strip');
    if (!host) return;
    var stats = MP.pipelineStats();
    var layers = MP.pipeline();
    var built = (layers.filter(function (l) { return l.key === 'studio'; })[0] || {}).count || 0;
    var deployed = (layers.filter(function (l) { return l.key === 'deployment'; })[0] || {}).count || 0;

    function tileNote(layer) {
      if (layer.listed) return layer.listed + ' in the catalog';
      if (layer.key === 'studio' && built === 0 && deployed > 0) return 'nothing waiting — all ' + deployed + ' graduated to Deployment';
      if (layer.key === 'foundry') return 'no ideas in validation right now';
      return 'not yet in the catalog';
    }

    host.innerHTML = layers.map(function (layer, i) {
      var pct = stats.total ? Math.round((layer.count / stats.total) * 100) : 0;
      return '<article class="glass stage-tile reveal" data-delay="' + (i % 4) + '" data-layer="' + ui.esc(layer.key) + '">' +
        '<span class="stage-tile-icon">' + ui.icon(layer.icon, 18, 1.7) + '</span>' +
        '<span class="stage-tile-count">' + layer.count + '</span>' +
        '<span class="stage-tile-label">' + ui.esc(layer.label) + '</span>' +
        '<span class="stage-tile-bar"><i style="width:' + pct + '%"></i></span>' +
        '<span class="stage-tile-note">' + ui.esc(tileNote(layer)) + '</span>' +
      '</article>';
    }).join('');

    var set = function (sel, v) { var el = $(sel); if (el) el.textContent = v; };
    set('#pl-note-total', String(stats.total));
    set('#pl-note-notyet', String(stats.notYet));
    ui.observeReveal(host);
  }

  /* One project row inside a layer. */
  function itemCard(p, i) {
    var listed = p.showInMarketplace === true;
    var sp = MP.sponsors(p);
    var href = './product.html?p=' + encodeURIComponent(p.slug);
    return '<article class="glass pl-item reveal" data-delay="' + (i % 3) + '" data-slug="' + ui.esc(p.slug) + '"' +
        ' data-stage="' + ui.esc(p.stage) + '" data-listed="' + listed + '">' +
      '<div class="pl-item-main">' +
        '<div class="pl-item-head">' +
          '<h4 class="pl-item-name"><a href="' + href + '">' + ui.esc(p.name) + '</a></h4>' +
          '<span class="pl-item-state ' + (listed ? 'is-listed' : 'is-proving') + '">' +
            ui.icon(listed ? 'i-check-sm' : 'i-hourglass', 11, 2.6) +
            (listed ? 'In the Solution Catalog' : 'Not in the catalog yet') + '</span>' +
        '</div>' +
        '<p class="pl-item-desc">' + ui.esc(p.tagline) + '</p>' +
        '<div class="pl-item-facts">' +
          fact('Business Line', p.businessLines.join(' · '), 'i-building') +
          fact('Stage', MP.stageLabel(p.stage), MP.stage(p.stage).icon, true) +
          fact('Alignment', MP.alignmentLabel(p.alignment), 'i-target') +
          fact('Status', MP.maturityLabel(p.maturity), 'i-check') +
        '</div>' +
      '</div>' +

      '<div class="pl-item-side">' +
        '<div class="pl-item-sponsors">' +
          '<span class="spec-key">Product Sponsor</span>' +
          sp.map(function (x) {
            return '<span class="sponsor"><span class="owner-dot tone-' + ui.esc(x.tone) + '">' + ui.esc(x.initials) + '</span>' +
              '<span class="sponsor-name">' + ui.esc(x.name) + '</span>' +
              '<span class="sponsor-kind">' + (x.kind === 'business' ? 'Business' : 'Technical') + '</span></span>';
          }).join('') +
        '</div>' +
        (p.maturity === 'pilot'
          ? '<div class="pl-item-pilot">' +
              '<span class="adopt">' + ui.icon('i-users', 13, 1.9) + '<b>' + ui.num(p.reuse.users) + '</b><span>pilot users</span></span>' +
              '<span class="adopt">' + ui.icon('i-pin', 13, 1.9) + '<b>' + ui.num(p.reuse.locations) + '</b><span>locations</span></span>' +
              '<span class="adopt">' + ui.icon('i-hourglass', 13, 1.9) + '<b>' + ui.hours(p.reuse.hoursSaved) + '</b><span>hours saved</span></span>' +
            '</div>'
          : '') +
        '<div class="pl-item-actions">' +
          '<a class="btn-open" href="' + href + '">View details ' + ui.icon('i-arrow-r', 13, 2.2) + '</a>' +
          (listed
            ? '<button class="btn-quiet btn-sm" type="button" data-action="request-access" data-slug="' + ui.esc(p.slug) + '">Request access</button>'
            : '<button class="btn-quiet btn-sm" type="button" data-action="join-pilot" data-slug="' + ui.esc(p.slug) + '">Join the pilot</button>') +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function fact(key, value, icon, primary) {
    return '<div class="pl-fact' + (primary ? ' pl-fact--primary' : '') + '">' +
      '<span class="pl-fact-key">' + ui.icon(icon, 11, 2) + ui.esc(key) + '</span>' +
      '<span class="pl-fact-val">' + ui.esc(value) + '</span>' +
    '</div>';
  }

  /* The three engines have designed marks from the programme slides; Deployment
     does not, and keeps its glyph rather than borrowing one of theirs. */
  var LAYER_MARK = {
    foundry: 'engine-foundry.png',
    sandbox: 'engine-sandbox.png',
    studio:  'engine-cognitive.png'
  };

  function layerBadge(layer, size, stroke) {
    var file = LAYER_MARK[layer.key];
    if (!file) return ui.icon(layer.icon, size, stroke);
    return '<img class="pl-layer-mark" src="./assets/' + file + '" alt="" width="' + (size + 8) +
           '" height="' + (size + 8) + '" />';
  }

  function renderLayers() {
    var host = $('#layer-sections');
    if (!host) return;
    host.innerHTML = MP.pipeline().map(function (layer, li) {
      var body;
      if (!layer.count) {
        body = '<div class="pl-empty">' +
          '<span class="pl-empty-icon">' + ui.icon(layer.icon, 20, 1.6) + '</span>' +
          '<p><b>Nothing in ' + ui.esc(layer.label) + ' right now.</b><br />' +
          (layer.key === 'foundry'
            ? 'Ideas enter here from the Foundry intake. This layer is deliberately not listed in the catalog.'
            : 'This layer is currently empty.') + '</p>' +
          '<a class="btn btn-ghost btn-sm" href="./index.html#engines">Submit an idea</a>' +
        '</div>';
      } else {
        body = '<div class="pl-items">' + layer.items.map(itemCard).join('') + '</div>';
      }

      return '<section class="glass pl-layer reveal" data-delay="' + (li % 4) + '" data-layer="' + ui.esc(layer.key) + '">' +
        '<header class="pl-layer-head">' +
          '<span class="pl-layer-icon">' + layerBadge(layer, 20, 1.7) + '</span>' +
          '<span class="pl-layer-titles">' +
            '<span class="pl-layer-name">' + ui.esc(layer.label) + '</span>' +
            '<span class="pl-layer-hint">' + ui.esc(layer.hint) + '</span>' +
          '</span>' +
          '<span class="pl-layer-count">' + layer.count + (layer.count === 1 ? ' project' : ' projects') + '</span>' +
        '</header>' +
        body +
      '</section>';
    }).join('');
    ui.observeReveal(host);
  }

  function initActions() {
    document.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-action]');
      if (!btn) return;
      var kind = btn.getAttribute('data-action');
      var slug = btn.getAttribute('data-slug');
      var p = slug ? MP.get(slug) : null;
      if (!p) return;

      if (kind === 'join-pilot') {
        ui.toast('Pilot interest registered', p.shortName + ' is in the ' + MP.stageLabel(p.stage) +
          '. ' + MP.sponsors(p)[0].name + ' (Business Owner) will be in touch about joining the pilot.');
        return;
      }
    });
  }

  function boot() {
    renderStrip();
    renderLayers();
    initActions();
  }

  if (ui.iconsReady && ui.iconsReady.then) ui.iconsReady.then(boot, boot);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
