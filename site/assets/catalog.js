/* ============================================================================
   Spark Lab — Catalog page (deployment layer, Plane 4)
   ----------------------------------------------------------------------------
   Browsing experience: KPI header → featured → categories → search + filters →
   product cards. Every card carries the deployment evidence (adoption, value,
   stage, owner) so the page reads as a catalogue of *solutions*, not projects.
   ========================================================================== */
(function () {
  'use strict';

  var MP = window.SPARKLAB_CATALOG;
  if (!MP) return;
  var ui = window.SPARKLAB.ui;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ------------------------------------------------------------------ state */
  var state = {
    q: '',
    lines: [],
    stages: [],
    alignments: [],
    category: null,
    sort: 'reuse'
  };

  /* ----------------------------------------------------------------- helpers */
  /* Adoption ranking is derived once per render from measured adoption. */
  var RANK = null;
  function rankFor(p) {
    if (!RANK) RANK = MP.rankings();
    return RANK.forProduct(p);
  }
  function money(n) { return ui.money(n); }

  function catName(key) {
    var c = MP.CATEGORIES.filter(function (x) { return x.key === key; })[0];
    return c ? c.name : key;
  }
  function catIcon(key) {
    var c = MP.CATEGORIES.filter(function (x) { return x.key === key; })[0];
    return c ? c.icon : 'i-grid';
  }
  /* Cards are narrow, so badges use the short label; the filter panel and detail
     page keep the full category name. */
  function catShort(key) {
    var c = MP.CATEGORIES.filter(function (x) { return x.key === key; })[0];
    return c ? (c.short || c.name) : key;
  }
  /* Labels always resolve through the data module, never hard-coded here. */
  function stageLabel(key)    { return MP.stageLabel(key); }
  function maturityLabel(key) { return MP.maturityLabel(key); }
  function alignLabel(key)    { return MP.alignmentLabel(key); }
  function personDot(person) {
    return '<span class="owner-dot tone-' + ui.esc(person.tone || 'a') + '" title="' +
      ui.esc(person.name + ' · ' + person.role) + '">' + ui.esc(person.initials) + '</span>';
  }
  /* The enterprise accountability pair, business first. */
  function sponsorLine(p) {
    var sp = MP.sponsors(p);
    return sp.map(function (x) {
      return '<span class="sponsor">' + personDot(x) + '<span class="sponsor-name">' + ui.esc(x.name) + '</span>' +
        '<span class="sponsor-kind">' + (x.kind === 'business' ? 'Business' : 'Technical') + '</span></span>';
    }).join('');
  }
  function impactIcon(direction) {
    return direction === 'down' ? ui.icon('i-trend-down', 13, 2.2) : ui.icon('i-trend-up', 13, 2.2);
  }

  /* ------------------------------------------------------------- KPI header */
  function renderKpis() {
    var host = $('#kpi-strip');
    if (!host) return;
    host.innerHTML = MP.kpis().map(function (k, i) {
      return '<article class="glass kpi-card reveal" data-delay="' + (i % 3) + '">' +
        '<span class="kpi-icon">' + ui.icon(k.icon, 18, 1.6) + '</span>' +
        '<span class="kpi-figure">' +
          '<span class="kpi-value" data-metric="' + ui.esc(k.key) + '" data-target="' + k.value + '" ' +
            'data-display="' + ui.esc(k.display) + '">' + ui.esc(k.display) + '</span>' +
          '<span class="kpi-unit">' + ui.esc(k.unit) + '</span>' +
        '</span>' +
        '<span class="kpi-label">' + ui.esc(k.label) + '</span>' +
        '<span class="kpi-note">' + ui.esc(k.note) + '</span>' +
      '</article>';
    }).join('');
    ui.observeReveal(host);
    ui.countUp($$('[data-metric]', host));

    /* intro counters */
    var set = function (sel, val) { var el = $(sel); if (el) el.textContent = val; };
    set('#note-products', String(MP.listed().length));
    set('#note-users', MP.totalUsers() >= 1000 ? (MP.totalUsers() / 1000).toFixed(1) + 'K' : String(MP.totalUsers()));
    set('#note-locations', String(MP.totalLocations()));
  }

  /* -------------------------------------------------------- featured products */
  /* The four facts that answer "can I use this, and where?" */
  function identityCell(key, value, icon, primary) {
    return '<div class="identity' + (primary ? ' identity--primary' : '') + '">' +
      '<span class="identity-key">' + ui.icon(icon, 11, 2) + ui.esc(key) + '</span>' +
      '<span class="identity-val">' + ui.esc(value) + '</span>' +
    '</div>';
  }

  function featureCard(p, i) {
    var reuse = p.reuse;
    var rank = rankFor(p);
    var why = MP.whyFeatured(p);
    return '<article class="glass feature-card' + (i === 0 ? ' feature-card--wide' : '') + ' reveal" data-delay="' + (i % 3) + '">' +
      '<a class="feature-media" href="./product.html?p=' + encodeURIComponent(p.slug) + '" aria-label="Open ' + ui.esc(p.name) + '">' +
        '<img src="' + window.SPARKLAB_ART.dataUri(p, 960, 480) + '" alt="' + ui.esc(p.name + ' — ' + p.tagline) + '" decoding="async" />' +
        '<span class="feature-badge">' + ui.icon('i-layers', 11, 2) + ui.esc(catName(p.category)) + '</span>' +
        '<span class="feature-rank" title="Why featured: ' + ui.esc(why.reasons.map(function (r) { return r.label + ' (' + r.detail + ')'; }).join('; ')) + '">' +
          ui.icon('i-spark', 11, 2.2) + ui.esc(why.primary.label) + '</span>' +
        '<span class="feature-stage">' + ui.esc(stageLabel(p.stage)) + '</span>' +
      '</a>' +
      '<div class="feature-body">' +
        '<div>' +
          '<h3 class="feature-name"><a href="./product.html?p=' + encodeURIComponent(p.slug) + '">' + ui.esc(p.name) + '</a></h3>' +
          '<p class="feature-tagline">' + ui.esc(p.tagline) + '</p>' +
        '</div>' +
        '<p class="feature-why"><span class="feature-why-key">Why Featured</span>' +
          why.reasons.slice(0, 3).map(function (r) {
            return '<span class="feature-why-tag">' + ui.esc(r.label) + '<span class="feature-why-detail">' + ui.esc(r.detail) + '</span></span>';
          }).join('') + '</p>' +
        '<div class="feature-value">' +
          '<span class="feature-value-hero">' + money(reuse.value) + '</span>' +
          '<span class="feature-value-label">Value Generated</span>' +

        '</div>' +
        '<div class="feature-reuse">' +
          '<span class="adopt">' + ui.icon('i-users', 14, 1.9) + '<b>' + ui.num(reuse.users) + '</b><span>users</span></span>' +
          (rank.deployedRank <= 3
            ? '<span class="adopt adopt--rank">' + ui.icon('i-trend-up', 14, 1.9) + '<b>#' + rank.deployedRank + '</b><span>most deployed</span></span>'
            : '<span class="adopt">' + ui.icon('i-tag', 14, 1.9) + '<span>#' + rank.deployedRank + ' most deployed</span></span>') +
          '<span class="adopt">' + ui.icon('i-pin', 14, 1.9) + '<b>' + ui.num(reuse.locations) + '</b><span>locations</span></span>' +
          '<span class="adopt">' + ui.icon('i-hourglass', 14, 1.9) + '<b>' + ui.hours(reuse.hoursSaved) + '</b><span>hours saved · #' + rank.hoursRank + '</span></span>' +
        '</div>' +
        '<p class="impact-line">' + ui.icon('i-spark', 13, 2) + '<span>' + ui.esc(p.impact) + '</span></p>' +
        '<div class="feature-identity">' +
          identityCell('Business Line', p.businessLines.join(' · '), 'i-building') +
          identityCell('Stage', stageLabel(p.stage), 'i-timeline', true) +
          identityCell('Status', maturityLabel(p.maturity), 'i-check') +
          identityCell('Alignment', alignLabel(p.alignment), 'i-target') +
        '</div>' +
        '<div class="feature-foot">' +
          '<span class="adopt">' + ui.icon('i-tag', 13, 1.9) + '<span>Product Type · ' + ui.esc(catName(p.category)) + '</span></span>' +
          '<a class="btn-open" href="./product.html?p=' + encodeURIComponent(p.slug) + '">Open Product ' + ui.icon('i-arrow-r', 13, 2.2) + '</a>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function renderFeatured() {
    var host = $('#featured-grid');
    if (!host) return;
    host.innerHTML = MP.featured().map(featureCard).join('');
    ui.observeReveal(host);
  }

  /* ------------------------------------------------------- adoption ranking */
  /* Most Used / Most Valuable / Recently Launched, derived from measured usage
     (architecture §6.4 R-MKT-4). A listing can only appear here by being adopted. */
  function renderRanking() {
    var host = $('#ranking-grid');
    if (!host) return;
    var R = MP.rankings();

    var groups = [
      {
        key: 'used', title: 'Most Used', icon: 'i-users',
        note: 'by people using it today',
        items: R.mostUsed(4),
        value: function (it) { return ui.num(it.product.reuse.users); },
        meta: function (it) { return it.product.businessLines.join(' · ') + ' · ' + stageLabel(it.product.stage); }
      },
      {
        key: 'value', title: 'Most Valuable', icon: 'i-dollar',
        note: 'by attributed business value',
        items: R.mostValuable(4),
        value: function (it) { return ui.money(it.product.reuse.value); },
        meta: function (it) { return it.product.businessLines.join(' · ') + ' · ' + alignLabel(it.product.alignment); }
      },
      {
        key: 'new', title: 'Recently Launched', icon: 'i-rocket',
        note: 'newest deployments first',
        items: R.recentlyLaunched(4),
        value: function (it) { return ui.dateLong(it.product.deployment.since).replace(/, \d{4}$/, ''); },
        meta: function (it) { return it.product.businessLines.join(' · ') + ' · ' + maturityLabel(it.product.maturity); }
      }
    ];

    host.innerHTML = groups.map(function (g) {
      return '<section class="glass rank-card reveal" aria-label="' + ui.esc(g.title) + '">' +
        '<header class="rank-head">' +
          '<span class="rank-icon">' + ui.icon(g.icon, 16, 1.8) + '</span>' +
          '<span><span class="rank-title">' + ui.esc(g.title) + '</span>' +
          '<span class="rank-note">' + ui.esc(g.note) + '</span></span>' +
        '</header>' +
        '<div class="rank-list">' +
          g.items.map(function (it) {
            var p = it.product, href = './product.html?p=' + encodeURIComponent(p.slug);
            return '<a class="rank-row" href="' + href + '">' +
              '<span class="rank-pos' + (it.rank <= 3 ? ' rank-pos--top' : '') + '">' + it.rank + '</span>' +
              '<span class="rank-body">' +
                '<span class="rank-name">' + ui.esc(p.shortName || p.name) + '</span>' +
                '<span class="rank-meta">' + ui.esc(g.meta(it)) + '</span>' +
              '</span>' +
              '<span class="rank-value">' + ui.esc(g.value(it)) + '</span>' +
            '</a>';
          }).join('') +
        '</div>' +
      '</section>';
    }).join('');
    ui.observeReveal(host);
  }

  /* --------------------------------------------------------------- categories */
  function renderCategories() {
    var host = $('#cat-grid');
    if (!host) return;
    host.innerHTML = MP.CATEGORIES.map(function (c) {
      var count = MP.listed().filter(function (p) { return p.category === c.key; }).length;
      return '<button class="glass cat-card reveal" type="button" data-category="' + ui.esc(c.key) + '" aria-pressed="false">' +
        '<span class="cat-icon">' + ui.icon(c.icon, 20, 1.6) + '</span>' +
        '<span class="cat-name">' + ui.esc(c.name) + '</span>' +
        '<span class="cat-desc">' + ui.esc(c.desc) + '</span>' +
        '<span class="cat-count">' + count + (count === 1 ? ' solution' : ' solutions') + '</span>' +
      '</button>';
    }).join('');
    ui.observeReveal(host);
  }

  /* ------------------------------------------------------------------ filters */
  function optionCount(kind, value) {
    return MP.listed().filter(function (p) {
      if (kind === 'line') return p.businessLines.indexOf(value) >= 0;
      if (kind === 'stage') return p.stage === value;
      if (kind === 'alignment') return p.alignment === value;
      if (kind === 'category') return p.category === value;
      return false;
    }).length;
  }

  function checkRow(kind, value, label, hint, count, extra) {
    var disabled = count === 0 ? ' is-disabled' : '';
    return '<label class="check' + disabled + '"' + (hint ? ' title="' + ui.esc(hint) + '"' : '') + '>' +
      '<input type="checkbox" data-filter="' + kind + '" value="' + ui.esc(value) + '"' + (count === 0 ? ' disabled' : '') + ' />' +
      '<span class="box"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" ' +
        'stroke-linecap="round" stroke-linejoin="round"><use href="#i-check-sm"/></svg></span>' +
      (extra || '') +
      '<span>' + ui.esc(label) + '</span>' +
      '<span class="count">' + count + '</span>' +
    '</label>';
  }

  function renderFilters() {
    var lines = $('#filter-lines');
    var stages = $('#filter-stages');
    var aligns = $('#filter-alignments');
    var cats = $('#filter-categories');

    if (lines) {
      lines.innerHTML = MP.BUSINESS_LINES.map(function (l) {
        return checkRow('lines', l, l, 'CHG Well Construction business line', optionCount('line', l));
      }).join('');
    }
    if (stages) {
      stages.innerHTML = MP.STAGES.map(function (st) {
        return checkRow('stages', st.key, st.label, st.hint, optionCount('stage', st.key),
          '<span class="stage-mark stage-mark--' + ui.esc(st.key) + '"></span>');
      }).join('');
    }
    if (aligns) {
      aligns.innerHTML = MP.ALIGNMENTS.map(function (a) {
        return checkRow('alignments', a.key, a.label, a.note, optionCount('alignment', a.key));
      }).join('');
    }
    if (cats) {
      cats.innerHTML = MP.CATEGORIES.map(function (c) {
        return checkRow('category', c.key, c.name, c.desc, optionCount('category', c.key));
      }).join('');
    }

    syncFilterInputs();
  }

  function syncFilterInputs() {
    $$('input[data-filter]').forEach(function (input) {
      var kind = input.getAttribute('data-filter');
      var v = input.value;
      input.checked = (kind === 'category')
        ? state.category === v
        : (state[kind] || []).indexOf(v) >= 0;
    });
    $$('#cat-grid .cat-card').forEach(function (card) {
      var on = state.category === card.getAttribute('data-category');
      card.classList.toggle('is-on', on);
      card.setAttribute('aria-pressed', String(on));
    });
  }

  /* --------------------------------------------------------------- filtering */
  function matches(p) {
    if (state.category && p.category !== state.category) return false;
    if (state.stages.length && state.stages.indexOf(p.stage) < 0) return false;
    if (state.alignments.length && state.alignments.indexOf(p.alignment) < 0) return false;
    if (state.lines.length && !state.lines.some(function (l) { return p.businessLines.indexOf(l) >= 0; })) return false;
    if (state.q) {
      var sp = MP.sponsors(p);
      var hay = [p.name, p.cardTitle, p.shortName, p.tagline, p.description,
        sp.map(function (x) { return x.name + ' ' + x.role; }).join(' '),
        stageLabel(p.stage), maturityLabel(p.maturity), alignLabel(p.alignment),
        p.businessLines.join(' '), catName(p.category), p.impact].join(' ').toLowerCase();
      if (hay.indexOf(state.q.toLowerCase()) < 0) return false;
    }
    return true;
  }

  function sortList(list) {
    var out = list.slice();
    if (state.sort === 'name') out.sort(function (a, b) { return a.name.localeCompare(b.name); });
    else if (state.sort === 'updated') out.sort(function (a, b) { return b.lastUpdated.localeCompare(a.lastUpdated); });
    else if (state.sort === 'impact') out.sort(function (a, b) { return b.reuse.value - a.reuse.value; });
    else out.sort(function (a, b) { return b.reuse.users - a.reuse.users; });
    return out;
  }

  /* ------------------------------------------------------------- product card */
  /* Catalogue card: deliberately minimal — Title, Short Description,
     Business Line, Stage, Strategic Alignment, Users, Locations, Open Product.
     Everything else (sponsor pair, impact, status) lives on the product page. */
  function productCard(p, i) {
    var reuse = p.reuse;
    var href = './product.html?p=' + encodeURIComponent(p.slug);
    return '<article class="glass product-card reveal" data-delay="' + (i % 3) + '" data-slug="' + ui.esc(p.slug) + '"' +
        ' data-stage="' + ui.esc(p.stage) + '" data-maturity="' + ui.esc(p.maturity) + '"' +
        ' data-alignment="' + ui.esc(p.alignment) + '" data-lines="' + ui.esc(p.businessLines.join(' ')) + '">' +
      '<a class="product-media" href="' + href + '" aria-label="Open ' + ui.esc(p.name) + '">' +
        '<img src="' + window.SPARKLAB_ART.dataUri(p, 720, 300) + '" alt="' + ui.esc(p.name + ' — ' + p.tagline) + '" decoding="async" />' +
        '<span class="product-cat">' + ui.esc(catShort(p.category)) + '</span>' +
      '</a>' +
      '<div class="product-body">' +
        '<div>' +
          '<h3 class="product-name"><a href="' + href + '">' + ui.esc(p.name) + '</a></h3>' +
          '<p class="product-desc">' + ui.esc(p.tagline) + '</p>' +
        '</div>' +
        '<div class="identity-grid identity-grid--2">' +
          identityCell('Business Line', p.businessLines.join(' · '), 'i-building') +
          identityCell('Stage', stageLabel(p.stage), MP.stage(p.stage).icon, true) +
          identityCell('Alignment', alignLabel(p.alignment), 'i-target') +
          '<div class="identity identity--stats">' +
            '<span class="identity-key">' + ui.icon('i-users', 11, 2) + 'Adoption</span>' +
            '<span class="identity-val">' + ui.num(reuse.users) + ' users · ' + ui.num(reuse.locations) + ' locations</span>' +
          '</div>' +
        '</div>' +
        '<div class="product-foot">' +
          '<span class="updated">Updated ' + ui.esc(ui.relative(p.lastUpdated)) + '</span>' +
          '<a class="btn-open" href="' + href + '">Open Product ' + ui.icon('i-arrow-r', 13, 2.2) + '</a>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function renderActiveFilters() {
    var host = $('#active-filters');
    if (!host) return;
    var chips = [];
    if (state.category) chips.push(['category', catName(state.category)]);
    state.lines.forEach(function (l) { chips.push(['line:' + l, l]); });
    state.stages.forEach(function (k) { chips.push(['stage:' + k, stageLabel(k)]); });
    state.alignments.forEach(function (k) { chips.push(['alignment:' + k, alignLabel(k)]); });
    if (state.q) chips.push(['q', '“' + state.q + '”']);

    host.innerHTML = chips.map(function (c) {
      return '<span class="chip-filter">' + ui.esc(c[1]) +
        '<button type="button" data-remove="' + ui.esc(c[0]) + '" aria-label="Remove filter ' + ui.esc(c[1]) + '">' +
        ui.icon('i-close', 11, 2.6) + '</button></span>';
    }).join('');
  }

  function renderResults() {
    var grid = $('#product-grid');
    var countEl = $('#result-count');
    if (!grid) return;
    var matched = sortList(MP.listed().filter(matches));
    var total = MP.listed().length;

    if (countEl) {
      countEl.innerHTML = matched.length === total
        ? 'Showing <b>' + total + '</b> published solutions ready for adoption and reuse'
        : 'Showing <b>' + matched.length + '</b> of ' + total + ' published solutions';
    }

    if (!matched.length) {
      grid.innerHTML = '<div class="glass empty-state product-grid-empty" style="grid-column:1/-1">' +
        '<span class="empty-icon">' + ui.icon('i-search', 22, 1.6) + '</span>' +
        '<h3>No solutions match those filters</h3>' +
        '<p>Try a different business line or stage — or submit the gap to the Foundry so it can be built and published here.</p>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-action="clear-filters">Clear all filters</button>' +
      '</div>';
    } else {
      grid.innerHTML = matched.map(productCard).join('');
    }
    ui.observeReveal(grid);
    renderActiveFilters();
  }

  /* ------------------------------------------------------------------ events */
  function initEvents() {
    /* search */
    var search = $('#mp-search');
    if (search) {
      search.addEventListener('input', function () {
        state.q = search.value.trim();
        renderResults();
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && document.activeElement !== search && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) {
        e.preventDefault();
        if (search) search.focus();
      }
    });

    /* sort */
    var sort = $('#mp-sort');
    if (sort) sort.addEventListener('change', function () { state.sort = sort.value; renderResults(); });

    /* checkboxes (business lines, status, category) */
    document.addEventListener('change', function (e) {
      var input = e.target.closest && e.target.closest('input[data-filter]');
      if (!input) return;
      var kind = input.getAttribute('data-filter');
      var value = input.value;
      if (kind === 'category') {
        state.category = input.checked ? value : null;
      } else {
        var arr = state[kind];
        if (!arr) return;
        var i = arr.indexOf(value);
        if (input.checked && i < 0) arr.push(value);
        if (!input.checked && i >= 0) arr.splice(i, 1);
      }
      syncFilterInputs();
      renderResults();
    });

    /* category tiles behave as a single-select shortcut */
    var catHost = $('#cat-grid');
    if (catHost) {
      catHost.addEventListener('click', function (e) {
        var card = e.target.closest('.cat-card');
        if (!card) return;
        var key = card.getAttribute('data-category');
        state.category = (state.category === key) ? null : key;
        syncFilterInputs();
        renderResults();
        var target = $('#catalogue');
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }

    /* active filter chips + clear all */
    document.addEventListener('click', function (e) {
      var rm = e.target.closest('[data-remove]');
      if (rm) {
        var token = rm.getAttribute('data-remove');
        if (token === 'q') { state.q = ''; if (search) search.value = ''; }
        else if (token === 'category') state.category = null;
        else if (token.indexOf('line:') === 0) {
          var li = state.lines.indexOf(token.slice(5)); if (li >= 0) state.lines.splice(li, 1);
        } else if (token.indexOf('stage:') === 0) {
          var ti = state.stages.indexOf(token.slice(6)); if (ti >= 0) state.stages.splice(ti, 1);
        } else if (token.indexOf('alignment:') === 0) {
          var ai = state.alignments.indexOf(token.slice(10)); if (ai >= 0) state.alignments.splice(ai, 1);
        }
        syncFilterInputs();
        renderResults();
        return;
      }
      var clear = e.target.closest('[data-action="clear-filters"]');
      if (clear) {
        state.q = ''; state.lines = []; state.stages = []; state.alignments = []; state.category = null;
        if (search) search.value = '';
        syncFilterInputs();
        renderResults();
        ui.toast('Filters cleared', 'Showing all published solutions.');
      }
    });
  }

  /* -------------------------------------------------------------------- boot */
  function boot() {
    renderKpis();
    renderFeatured();
    renderRanking();
    renderCategories();
    renderFilters();
    renderResults();
    initEvents();
  }

  /* Icons must exist before any <use> renders; the shell resolves this promise. */
  if (ui && ui.iconsReady && ui.iconsReady.then) ui.iconsReady.then(boot, boot);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
