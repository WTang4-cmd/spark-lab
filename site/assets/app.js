/* ============================================================================
   Spark Lab — shared shell behaviour (used by the approved homepage and by
   every other surface in the platform: Catalog, product detail, …)

   Progressive enhancement rule: every page must render its approved design
   with this file absent. Rendering that depends on data lives in page modules
   (catalog.js, product.js) which call SPARKLAB.ui for chrome behaviour.
   ========================================================================== */
(function () {
  'use strict';

  var DATA = window.SPARKLAB_DATA || {};
  var $  = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------------ utils */
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function icon(id, size, stroke) {
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="' + (stroke || 1.7) + '" stroke-linecap="round" ' +
      'stroke-linejoin="round" aria-hidden="true"><use href="#' + id + '"/></svg>';
  }
  function money(n) {
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(n >= 1e7 ? 1 : 1) + 'M';
    if (n >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + n;
  }
  function hours(n) { return n >= 1000 ? Math.round(n / 1000) + 'K' : String(n); }
  function num(n) { return Number(n).toLocaleString('en-US'); }
  function dateLong(iso) {
    if (!iso) return '';
    /* Callers pass either a date (`2026-10-16`) or a full timestamp
       (`2026-10-16T02:25:40.798Z`). Appending the time to the second form produced
       an unparseable string, so the raw value was returned to the page. */
    var raw = String(iso);
    var d = new Date(raw.length > 10 ? raw : raw + 'T00:00:00');
    if (isNaN(d)) return iso;
    return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function relative(iso) {
    var d = new Date(iso + 'T00:00:00');
    if (isNaN(d)) return '';
    var days = Math.round((Date.now() - d.getTime()) / 86400000);
    if (days <= 0) return 'today';
    if (days === 1) return 'yesterday';
    if (days < 30) return days + ' days ago';
    var months = Math.round(days / 30);
    return months + (months === 1 ? ' month ago' : ' months ago');
  }

  /* ------------------------------------------------------------- icon sprite */
  /* Every page fetches the one canonical icon set so the platform has exactly
     one icon definition file. The promise never rejects: page modules wait on it
     only to guarantee icons are available, never to gate their own rendering. */
  var spriteStatus = 'pending';
  function ensureIcons() {
    if (document.getElementById('sl-icon-sprite')) { spriteStatus = 'present'; return Promise.resolve(); }
    if (!window.fetch || !window.DOMParser) { spriteStatus = 'unsupported'; return Promise.resolve(); }
    return fetch('./assets/icons.svg', { cache: 'force-cache' })
      .then(function (r) { return r.ok ? r.text() : ''; })
      .then(function (markup) {
        if (!markup || !/^\s*<svg/.test(markup)) { spriteStatus = 'empty-response'; return; }
        if (!document.body) { spriteStatus = 'no-body'; return; }
        /* HTML parsing of an inline SVG sprite is the portable path: <defs> and
           <g id> survive in the HTML parser's SVG foreign-content mode. */
        var holder = document.createElement('div');
        holder.id = 'sl-icon-sprite';
        holder.setAttribute('aria-hidden', 'true');
        holder.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
        holder.innerHTML = markup;
        if (!holder.querySelector('svg')) { spriteStatus = 'html-parse-failed'; return; }
        document.body.insertBefore(holder, document.body.firstChild);
        if (!window.SPARKLAB) window.SPARKLAB = {};
        window.SPARKLAB.sprite = holder;
        spriteStatus = 'injected(html,' + holder.querySelectorAll('g[id]').length + ' icons)';
      })
      .catch(function (err) { spriteStatus = 'error:' + (err && err.message); });
  }
  var iconsReady = ensureIcons().then(function () {
    if (!window.SPARKLAB) window.SPARKLAB = {};
    window.SPARKLAB.spriteStatus = spriteStatus;
    return spriteStatus;
  });

  /* ---------------------------------------------------------------- toasts */
  var toastWrap = null;
  function toast(title, body) {
    if (!toastWrap) toastWrap = $('#toast-wrap');
    if (!toastWrap) return;
    var el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = '<span class="toast-dot"></span><span><b>' + esc(title) + '</b>' + esc(body || '') + '</span>';
    toastWrap.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('is-in'); });
    setTimeout(function () {
      el.classList.remove('is-in');
      setTimeout(function () { el.remove(); }, 320);
    }, 4200);
  }

  /* ------------------------------------------------------ reveal on scroll */
  var revealObserver = null;
  function observeReveal(root) {
    var scope = root || document;
    var nodes = $$('.reveal', scope).filter(function (n) { return !n.classList.contains('is-visible'); });
    if (reducedMotion || !('IntersectionObserver' in window)) {
      nodes.forEach(function (n) { n.classList.add('is-visible'); });
      return;
    }
    if (!revealObserver) {
      revealObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          en.target.classList.add('is-visible');
          revealObserver.unobserve(en.target);
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
    }
    nodes.forEach(function (n) { revealObserver.observe(n); });
  }

  /* ---------------------------------------------------- count-up for metrics */
  function countUp(nodes) {
    nodes = nodes || $$('[data-metric]');
    if (!nodes.length || reducedMotion) return;
    function format(n, m) {
      var key = m.getAttribute('data-metric');
      if (key === 'hours_saved')     return Math.round(n / 1000) + 'K';
      if (key === 'cost_reduction')  return '$' + (n / 1e6).toFixed(1) + 'M';
      if (key === 'revenue_enabled') return '$' + (n / 1e6).toFixed(1) + 'M';
      return Math.round(n).toLocaleString('en-US');
    }
    function run(m) {
      var target = parseFloat(m.getAttribute('data-target'));
      if (!isFinite(target)) return;
      var t0 = null, dur = 1100;
      function step(ts) {
        if (t0 === null) t0 = ts;
        var p = Math.min(1, (ts - t0) / dur);
        m.textContent = format(target * (1 - Math.pow(1 - p, 3)), m);
        if (p < 1) requestAnimationFrame(step);
        else m.textContent = m.getAttribute('data-display');
      }
      requestAnimationFrame(step);
    }
    if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { run(en.target); io.unobserve(en.target); } });
    }, { threshold: 0.4 });
    nodes.forEach(function (n) {
      if (reducedMotion) return;
      io.observe(n);
    });
  }

  /* ------------------------------------------------------------- the tray --
     What is waiting on you, in the header. It is built here rather than in each
     page's markup for the same reason the narrow-screen menu is: the header is
     copied into sixteen files and the copies drift. One owner, one behaviour.

     The list itself comes from the record store, so it cannot say something the
     records do not - no notification table to fall out of step with them. */
  var trayPanel = null;
  var trayBtn = null;

  function trayItem(row) {
    var bits = [];
    if (row.overdue) bits.push('<span class="tray-flag">past the ' + row.sla_days + '-day SLA</span>');
    else if (row.days !== null && row.days !== undefined) bits.push(row.days + ' day' + (row.days === 1 ? '' : 's') + ' in this stage');
    return '<a class="tray-item' + (row.overdue ? ' is-overdue' : '') + '" href="' + esc(row.href) + '">' +
      '<span class="tray-item-seat">' + esc(row.seat) + '</span>' +
      '<span class="tray-item-title">' + esc(row.title) + '</span>' +
      '<span class="tray-item-code">' + esc(row.code) + '</span>' +
      '<span class="tray-item-detail">' + esc(row.detail) + '</span>' +
      (bits.length ? '<span class="tray-item-when">' + bits.join(' · ') + '</span>' : '') +
    '</a>';
  }

  function renderTray(payload) {
    if (!trayPanel || !trayBtn) return;
    var items = (payload && payload.items) || [];
    var overdue = (payload && payload.overdue) || 0;

    var badge = trayBtn.querySelector('.tray-count');
    if (badge) {
      badge.textContent = String(items.length);
      badge.hidden = items.length === 0;
      badge.classList.toggle('is-overdue', overdue > 0);
    }
    trayBtn.setAttribute('aria-label', items.length
      ? items.length + ' decision' + (items.length === 1 ? '' : 's') + ' waiting on you'
      : 'Nothing is waiting on you');

    if (!payload || payload.signed_in === false) {
      trayPanel.innerHTML = '<p class="tray-empty">Sign in to see what is waiting on you. ' +
        'The list is derived from the records, and the records need a name.</p>';
      return;
    }
    if (!items.length) {
      trayPanel.innerHTML = '<p class="tray-empty">Nothing is waiting on you. ' +
        'Decisions appear here when a record reaches a gate you sign.</p>';
      return;
    }
    trayPanel.innerHTML =
      '<p class="tray-head">Waiting on you <span>' + items.length + '</span></p>' +
      items.map(function (row) {
        row.sla_days = payload.sla_days;
        return trayItem(row);
      }).join('');
  }

  function loadTray() {
    if (!trayBtn) return;
    fetch('./api/v1/tray', { headers: { accept: 'application/json' } })
      .then(function (res) { return res.json(); })
      .then(renderTray)
      .catch(function () { /* a tray that cannot load is not an error the page should shout about */ });
  }

  function closeTray() {
    if (!trayPanel) return;
    trayPanel.classList.remove('is-open');
    if (trayBtn) trayBtn.setAttribute('aria-expanded', 'false');
  }

  function buildTray() {
    var inner = document.querySelector('.head-inner');
    if (!inner || document.querySelector('[data-action="tray"]')) return;
    var tools = inner.querySelector('.head-tools');
    var header = document.querySelector('.site-header');
    if (!header) return;

    trayBtn = document.createElement('button');
    trayBtn.className = 'icon-btn tray-btn';
    trayBtn.type = 'button';
    trayBtn.setAttribute('data-action', 'tray');
    trayBtn.setAttribute('aria-expanded', 'false');
    trayBtn.setAttribute('aria-label', 'What is waiting on you');
    trayBtn.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><use href="#i-hourglass"/></svg>' +
      '<span class="tray-count" hidden>0</span>';
    if (tools) tools.insertBefore(trayBtn, tools.firstChild);
    else inner.appendChild(trayBtn);

    trayPanel = document.createElement('div');
    trayPanel.className = 'tray-panel';
    trayPanel.id = 'tray-panel';
    header.appendChild(trayPanel);

    trayBtn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var open = trayPanel.classList.toggle('is-open');
      trayBtn.setAttribute('aria-expanded', String(open));
      if (open) loadTray();
    });

    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') closeTray(); });
    document.addEventListener('click', function (ev) {
      if (!trayPanel.classList.contains('is-open')) return;
      if (trayPanel.contains(ev.target) || (trayBtn && trayBtn.contains(ev.target))) return;
      closeTray();
    });

    loadTray();
  }

  /* -------------------------------------------------------- chrome handlers */
  /* ------------------------------------------------------------ narrow menu --
     Below 1160px the header nav is hidden (base.css) and the menu button is the only
     way to reach any page. It used to do nothing but scroll and toast, so on a narrow
     window the site had no navigation at all.

     The panel is built from the nav's own links rather than written into the markup,
     because the header is duplicated across sixteen pages and sixteen copies would
     drift. Cloning keeps one source of truth: the nav itself. */
  var navPanel = null;

  /* The header is copied into every page, and the copies have drifted: only six of the
     sixteen pages carry the menu button. On the other ten, a narrow window hides the
     nav (base.css) and leaves nothing in its place - the page has no navigation at
     all. Adding the button here rather than editing sixteen files keeps one rule:
     if a page has a nav, it gets a menu button. */
  function ensureMenuButton() {
    if (document.querySelector('[data-action="menu"]')) return;
    var nav = document.querySelector('.nav');
    var inner = document.querySelector('.head-inner');
    if (!nav || !inner) return;

    var btn = document.createElement('button');
    btn.className = 'icon-btn menu-btn';
    btn.type = 'button';
    btn.setAttribute('data-action', 'menu');
    btn.setAttribute('aria-label', 'Open navigation');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="1.9" stroke-linecap="round">' +
      '<use href="#i-menu"/></svg>';

    var tools = inner.querySelector('.head-tools');
    if (tools) tools.appendChild(btn);
    else inner.appendChild(btn);
  }

  function buildNavPanel() {
    if (navPanel) return navPanel;
    var nav = document.querySelector('.nav');
    var header = document.querySelector('.site-header');
    if (!nav || !header) return null;

    navPanel = document.createElement('div');
    navPanel.className = 'nav-panel';
    navPanel.id = 'nav-panel';

    /* The nav, then the text links that sit beside the icons ("About"). Without the
       second group, "About" is unreachable on a phone: that link is hidden at 560px
       and it is not part of the nav. */
    [
      nav.querySelectorAll('a'),
      document.querySelectorAll('.head-tools .tool-link')
    ].forEach(function (links) {
      Array.prototype.forEach.call(links, function (link) {
        var href = link.getAttribute('href');
        if (!href) return;
        var item = document.createElement('a');
        item.href = href;
        item.textContent = (link.textContent || '').trim() || href;
        if (link.getAttribute('aria-current')) item.setAttribute('aria-current', link.getAttribute('aria-current'));
        navPanel.appendChild(item);
      });
    });

    /* A menu that stays open after the page under it has changed is a menu that is
       still covering the page you just navigated to. */
    navPanel.addEventListener('click', function (ev) {
      if (ev.target.closest('a')) closeNavPanel();
    });
    header.appendChild(navPanel);
    return navPanel;
  }

  function closeNavPanel() {
    if (!navPanel) return;
    navPanel.classList.remove('is-open');
    var btn = document.querySelector('[data-action="menu"]');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  function toggleNavPanel(btn) {
    var panel = buildNavPanel();
    if (!panel) return;
    var open = panel.classList.toggle('is-open');
    btn.setAttribute('aria-expanded', String(open));
  }

  function initNavPanelDismiss() {
    ensureMenuButton();
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') closeNavPanel();
    });
    document.addEventListener('click', function (ev) {
      if (!navPanel || !navPanel.classList.contains('is-open')) return;
      if (navPanel.contains(ev.target) || ev.target.closest('[data-action="menu"]')) return;
      closeNavPanel();
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 1200) closeNavPanel();
    });
  }

  function initChrome() {
    document.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-action]');
      if (!btn) return;
      var action = btn.getAttribute('data-action');

      if (action === 'help') {
        toast('Guided tour', 'Foundry captures → Sandbox proves → Cognitive Studio builds → Deployment scales. ' +
          'The Solution Catalog is where proven solutions get reused.');
        return;
      }
      if (action === 'submit-idea') { openModal(); return; }
      if (action === 'close-modal') { closeModal(); return; }
      if (action === 'request-access') {
        var slug = btn.getAttribute('data-listing') || btn.getAttribute('data-slug');
        var listing = (window.SPARKLAB_CATALOG && window.SPARKLAB_CATALOG.get(slug)) || null;
        toast('Reuse request created', (listing ? listing.name || listing.title : 'Solution') +
          ' · routed to the Catalog Curator for entitlement approval.');
        return;
      }
      if (action === 'account') {
        toast('Workspace access', 'Sign in with your SLB account to open Foundry, Sandbox, Cognitive Studio, ' +
          'Deployment and Catalog operations (SSO + MFA).');
        return;
      }
      if (action === 'menu') { toggleNavPanel(btn); return; }
      if (action === 'copy-link') {
        var url = btn.getAttribute('data-url') || window.location.href;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(function () {
            toast('Link copied', 'Share this solution with your team.');
          }).catch(function () { toast('Link', url); });
        } else {
          toast('Link', url);
        }
        return;
      }
    });
  }

  /* ------------------------------------------------------------------- modal */
  var modal = null, lastFocused = null;
  function initModal() {
    modal = $('#idea-modal');
    if (!modal) return;
    modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });
  }
  function openModal() {
    if (!modal) return;
    lastFocused = document.activeElement;
    modal.hidden = false;
    requestAnimationFrame(function () { modal.classList.add('is-open'); });
    var first = $('#idea-text', modal);
    if (first) setTimeout(function () { first.focus(); }, 90);
  }
  function closeModal() {
    if (!modal || modal.hidden) return;
    modal.classList.remove('is-open');
    setTimeout(function () { modal.hidden = true; }, 240);
    if (lastFocused && lastFocused.focus) lastFocused.focus();
  }

  /* ------------------------------------------------------ homepage binding */
  /* Only runs on the homepage: these elements do not exist elsewhere and the
     other surfaces must not be touched by page-specific wiring. */
  /* Artwork only. Every word on these cards comes from SPARKLAB_CATALOG.ALIGNMENTS,
     so the homepage and the Foundry priority picker cannot say different things. */
  var PRIORITY_ICONS = {
    'half-the-cost': '<circle cx="11" cy="13" r="8"/><circle cx="11" cy="13" r="3.4"/><path d="M11 5V2.4M19 13h2.6"/><path d="m17.6 6.4 2.6-2.6"/><path d="M6 8 3.4 5.4"/><path d="M17.6 6.4 12.4 11.6"/>',
    'double-the-value': '<path d="M3 20h18"/><path d="M6.5 20v-6.5M11.5 20V9M16.5 20v-4.5"/><path d="m5 11 4.5-5 3.5 3.5L19.5 3"/><path d="M15.6 3h3.9v3.9"/>',
    'continuous-improvement': '<circle cx="12" cy="12" r="3.4"/><path d="M19.6 14.6a1.7 1.7 0 0 0 .35 1.9l.06.06a2 2 0 1 1-2.9 2.9l-.06-.06a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.06.06a2 2 0 1 1-2.9-2.9l.06-.06a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.06-.06a2 2 0 1 1 2.9-2.9l.06.06a1.7 1.7 0 0 0 2.9-1.2V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.06-.06a2 2 0 1 1 2.9 2.9l-.06.06a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.3 1.1z"/>',
  };

  /* ------------------------------------------------------------ engines --- */
  /* Artwork only — every word comes from SPARKLAB_CATALOG.ENGINES. */
  var ENGINE_ICONS = {
    foundry: ['i-bulb', 'i-layers', 'i-target', 'i-users'],
    sandbox: ['i-flask', 'i-rocket', 'i-check'],
    studio:  ['i-gear', 'i-layers', 'i-chart']
  };

  /* The engine artwork, keyed by the engine rather than by the file name: the third engine is
     called "studio" in the data and "cognitive" in the artwork, and a mismatch here would show the
     wrong picture with no error anywhere. */
  var ENGINE_ART = {
    foundry: 'engine-foundry.png',
    sandbox: 'engine-sandbox.png',
    studio:  'engine-cognitive.png'
  };

  function renderEngines() {
    var host = $('#engine-grid');
    if (!host) return;
    var list = (window.SPARKLAB_CATALOG && window.SPARKLAB_CATALOG.ENGINES) || [];
    if (!list.length) return;
    host.innerHTML = list.map(function (e, i) {
      var icons = ENGINE_ICONS[e.key] || [];
      var caps = (e.activities || []).map(function (a, j) {
        return '<span class="cap"><span class="cap-icon">' + icon(icons[j] || 'i-check', 21, 1.6) +
          '</span><span class="cap-label">' + esc(a.name) + '</span></span>';
      }).join('');
      return '<button class="glass engine-card reveal" type="button" data-delay="' + (i % 3) + '"' +
          ' data-dict="engine" data-key="' + esc(e.key) + '"' +
          ' aria-label="' + esc(e.label) + ' — open the definition">' +
        (ENGINE_ART[e.key]
          ? '<span class="engine-art" aria-hidden="true"><img src="./assets/' +
              esc(ENGINE_ART[e.key]) + '" alt="" loading="lazy" /></span>'
          : '') +
        '<span class="engine-key">' + esc(e.label) + '</span>' +
        '<span class="engine-title">' + esc(e.subtitle) + '</span>' +
        '<span class="engine-lede">' +
          '<span class="engine-desc">' + esc(e.summary) + '</span>' +
          '<span class="engine-q"><span class="engine-q-mark">?</span>' + esc(e.question) + '</span>' +
        '</span>' +
        '<span class="engine-caps">' + caps + '</span>' +
      '</button>';
    }).join('');
    observeReveal(host);
  }

  /* ---------------------------------------------------------- priorities --- */
  /* Artwork only. Every word comes from SPARKLAB_CATALOG.ALIGNMENTS, which is the
     same list the Foundry priority picker reads. */
  var PRIORITY_ICONS = {
    'half-the-cost': '<circle cx="11" cy="13" r="8"/><circle cx="11" cy="13" r="3.4"/><path d="M11 5V2.4M19 13h2.6"/><path d="m17.6 6.4 2.6-2.6"/><path d="M6 8 3.4 5.4"/><path d="M17.6 6.4 12.4 11.6"/>',
    'double-the-value': '<path d="M3 20h18"/><path d="M6.5 20v-6.5M11.5 20V9M16.5 20v-4.5"/><path d="m5 11 4.5-5 3.5 3.5L19.5 3"/><path d="M15.6 3h3.9v3.9"/>',
    'continuous-improvement': '<circle cx="12" cy="12" r="3.4"/><path d="M19.6 14.6a1.7 1.7 0 0 0 .35 1.9l.06.06a2 2 0 1 1-2.9 2.9l-.06-.06a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.06.06a2 2 0 1 1-2.9-2.9l.06-.06a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.06-.06a2 2 0 1 1 2.9-2.9l.06.06a1.7 1.7 0 0 0 2.9-1.2V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.06-.06a2 2 0 1 1 2.9 2.9l-.06.06a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.3 1.1z"/>',
  };

  function renderPriorities() {
    var host = $('#priority-grid');
    if (!host) return;
    var list = (window.SPARKLAB_CATALOG && window.SPARKLAB_CATALOG.ALIGNMENTS) || [];
    if (!list.length) return;
    var STAT = {
      'half-the-cost':          { key: 'cost_reduction',  label: 'validated',       fallback: '$4.2M' },
      'double-the-value':       { key: 'revenue_enabled', label: 'revenue enabled', fallback: '$12.7M' },
      'continuous-improvement': { key: 'hours_saved',     label: 'hours saved',     fallback: '18K' }
    };
    host.innerHTML = list.map(function (a, i) {
      var art = PRIORITY_ICONS[a.key] || '';
      var st = STAT[a.key];
      return '<button class="priority-card reveal" type="button" data-delay="' + (i % 3) + '"' +
          ' data-dict="priority" data-key="' + esc(a.key) + '"' +
          ' aria-label="' + esc(a.label) + ' — open the definition">' +
        '<span class="priority-head">' +
          '<span class="priority-icon" aria-hidden="true">' +
            '<svg width="54" height="54" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
            'stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">' + art + '</svg>' +
          '</span>' +
          '<span class="priority-open" aria-hidden="true">' +
            '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
            'stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><use href="#i-arrow-r"/></svg>' +
          '</span>' +
        '</span>' +
        '<span class="priority-title">' + esc(a.label) + '</span>' +
        '<span class="priority-sub">' + esc(a.note) + '</span>' +
        (st ? '<span class="priority-stat"><b data-live="' + st.key + '">' + st.fallback + '</b>' +
             '<span>' + esc(st.label) + '</span></span>' : '') +
      '</button>';
    }).join('');
    observeReveal(host);
  }

  /* --------------------------------------------------- the dictionary ------ */
  /* One dialog for both engines and priorities. It renders whichever fields an
     entry carries, so adding a field to the data does not need a code change. */
  var dictModal = null;

  function dictLookup(kind, key) {
    var src = kind === 'engine'
      ? (window.SPARKLAB_CATALOG && window.SPARKLAB_CATALOG.ENGINES)
      : (window.SPARKLAB_CATALOG && window.SPARKLAB_CATALOG.ALIGNMENTS);
    return (src || []).filter(function (x) { return x.key === key; })[0] || null;
  }

  function dictBlock(title, inner) {
    return '<div class="prio-block"><p class="prio-key">' + esc(title) + '</p>' + inner + '</div>';
  }
  function dictChips(list) {
    return '<div class="prio-chips">' + (list || []).map(function (x) {
      return '<span class="prio-chip">' + esc(x) + '</span>';
    }).join('') + '</div>';
  }

  function openDict(kind, key) {
    if (!dictModal) return;
    var e = dictLookup(kind, key);
    if (!e) return;
    $('#dict-eyebrow').textContent = kind === 'engine' ? 'Core engine' : 'Strategic priority';
    $('#dict-title').textContent = e.label;
    $('#dict-note').textContent = e.subtitle || e.note || '';

    var body = '';
    if (e.question) body += '<p class="prio-ask">' + esc(e.question) + '</p>';
    if (e.description) body += '<p class="prio-desc">' + esc(e.description) + '</p>';
    if (e.definition) body += dictBlock('Definition', '<p class="prio-body">' + esc(e.definition) + '</p>');
    if (e.why) body += dictBlock('Why it exists', '<p class="prio-body">' + esc(e.why) + '</p>');
    if (e.activities && e.activities.length) {
      body += dictBlock('Core activities', '<dl class="prio-activities">' +
        e.activities.map(function (a) {
          return '<dt>' + esc(a.name) + '</dt><dd>' + esc(a.desc) + '</dd>';
        }).join('') + '</dl>');
    }
    if (e.principles) body += dictBlock('Principles', dictChips(e.principles));
    if (e.focus) body += dictBlock('Typical focus areas', dictChips(e.focus));
    if (e.examples) body += dictBlock('Example solutions', dictChips(e.examples));
    if (e.metrics) body += dictBlock('Success metrics', dictChips(e.metrics));
    if (e.output) body += dictBlock('Output', '<p class="prio-output">' + esc(e.output) + '</p>');
    $('#dict-body').innerHTML = body;

    dictModal.hidden = false;
    requestAnimationFrame(function () { dictModal.classList.add('is-open'); });
    var x = dictModal.querySelector('.prio-close');
    if (x) x.focus();
  }

  function closeDict() {
    if (!dictModal || dictModal.hidden) return;
    dictModal.classList.remove('is-open');
    setTimeout(function () { if (dictModal) dictModal.hidden = true; }, 220);
  }

  function initDictionary() {
    dictModal = $('#dict-modal');
    if (!dictModal) return;
    dictModal.addEventListener('click', function (ev) {
      if (ev.target === dictModal || ev.target.closest('[data-action="close-dict"]')) closeDict();
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') closeDict();
    });
    document.addEventListener('click', function (ev) {
      var el = ev.target.closest('[data-dict]');
      if (el) openDict(el.getAttribute('data-dict'), el.getAttribute('data-key'));
    });
  }

  function initHome() {
    renderEngines();
    renderPriorities();

    var stageFlow = $('#stage-flow');
    var stageDetail = $('#stage-detail');

    if (stageFlow && stageDetail && Array.isArray(DATA.stages)) {
      var stages = DATA.stages;

      function renderStages() {
        stageFlow.innerHTML = stages.map(function (s, i) {
          var link = i < stages.length - 1 ? '<span class="stage-link" aria-hidden="true"></span>' : '';
          return '<button class="stage' + (i === 0 ? ' is-active' : '') + '" type="button" role="tab" ' +
            'aria-selected="' + (i === 0) + '" tabindex="' + (i === 0 ? '0' : '-1') + '" data-stage="' + esc(s.key) + '">' +
            '<span class="stage-icon">' + icon(s.icon, 20, 1.6) + '</span>' +
            '<span class="stage-body"><span class="stage-name">' + esc(s.name) + '</span>' +
            '<span class="stage-desc">' + esc(s.desc) + '</span></span></button>' + link;
        }).join('');
      }

      function renderDetail(stage) {
        if (!stage) return;
        stageDetail.innerHTML = '<span class="sd-tag">' + esc(stage.engine) + '</span>' +
          '<span><b>' + esc(stage.name) + ' gate</b> — ' + esc(stage.detail) + '<br />' +
          '<span style="color:var(--ink-500);font-size:11.5px;">Evidence required: ' +
          esc(stage.evidence.join(' · ')) + '</span></span>';
      }

      function select(index, focus) {
        var tabs = $$('.stage', stageFlow);
        tabs.forEach(function (t, i) {
          var on = i === index;
          t.classList.toggle('is-active', on);
          t.setAttribute('aria-selected', String(on));
          t.tabIndex = on ? 0 : -1;
          if (on && focus) t.focus();
        });
        renderDetail(stages[index]);
      }

      renderStages();
      renderDetail(stages[0]);

      stageFlow.addEventListener('click', function (e) {
        var tab = e.target.closest('.stage');
        if (tab) select($$('.stage', stageFlow).indexOf(tab), false);
      });
      stageFlow.addEventListener('keydown', function (e) {
        var tabs = $$('.stage', stageFlow);
        var current = tabs.indexOf(document.activeElement.closest ? document.activeElement.closest('.stage') : null);
        if (current < 0) return;
        var next = null;
        if (e.key === 'ArrowRight') next = (current + 1) % tabs.length;
        if (e.key === 'ArrowLeft')  next = (current - 1 + tabs.length) % tabs.length;
        if (e.key === 'Home')       next = 0;
        if (e.key === 'End')        next = tabs.length - 1;
        if (next === null) return;
        e.preventDefault();
        select(next, true);
      });
    }

    var lane = $('#lane');
    if (lane && Array.isArray(DATA.lanes) && Array.isArray(DATA.stages)) {
      var byStage = {};
      DATA.lanes.forEach(function (l) { byStage[l.stage] = l.projects || []; });
      lane.innerHTML = DATA.stages.map(function (s) {
        var chips = (byStage[s.key] || []).map(function (p) {
          return '<span class="project-chip" title="' + esc(p.code + ' · ' + s.name) + '">' +
            '<i>' + icon(s.icon, 11, 2) + '</i>' + esc(p.code) + '</span>';
        }).join('');
        return '<div class="lane-cell" style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;">' + chips + '</div>';
      }).join('');
    }

    var row = $('#lane-row');
    if (row) {
      row.innerHTML =
        '<span class="project-chip project-chip--dim" title="Recently admitted"><i>' + icon('i-check-sm', 11, 2.4) + '</i>Project 05 · deployment</span>' +
        '<span class="project-chip project-chip--dim" title="Awaiting Gate 1 scoring"><i>' + icon('i-bulb', 11, 2) + '</i>Project 18 · intake</span>' +
        '<span class="project-chip project-chip--dim" title="Parked with reason recorded"><i>' + icon('i-clock', 11, 2) + '</i>Project 11 · parked for FY27</span>';
    }

    /* Homepage catalog preview.
       The four approved cards are resolved against the catalog, so
       stage / maturity / strategic alignment / sponsors always match the
       deployment layer instead of being a second, drifting copy. */
    var grid = $('#market-grid');
    var MP = window.SPARKLAB_CATALOG;
    if (grid && !grid.children.length && MP && Array.isArray(DATA.catalogPreview)) {
      grid.innerHTML = DATA.catalogPreview.map(function (ref, index) {
        var p = MP.get(ref.slug);
        if (!p) return '';
        var title = ref.title || p.name;
        var tagline = ref.tagline || p.tagline;
        var href = './product.html?p=' + encodeURIComponent(p.slug);
        return '<article class="glass solution-card reveal" data-delay="' + (index % 4) + '" data-listing="' + esc(p.slug) + '"' +
            ' data-stage="' + esc(p.stage) + '" data-maturity="' + esc(p.maturity) + '"' +
            ' data-alignment="' + esc(p.alignment) + '" data-lines="' + esc(p.businessLines.join(' ')) + '">' +
          '<a class="solution-media" href="' + href + '" aria-label="Open ' + esc(title) + '">' +
            '<img src="' + window.SPARKLAB_ART.dataUri(p, 720, 320) + '" alt="' + esc(title + ' — ' + tagline) + '" decoding="async" />' +
            '<span class="product-cat">' + esc(title === p.cardTitle ? 'Product' : p.businessLines[0]) + '</span>' +
          '</a>' +
          '<div class="solution-body">' +
            '<div>' +
              '<h3 class="solution-title"><a href="' + href + '">' + esc(title) + '</a></h3>' +
              '<p class="solution-tagline">' + esc(tagline) + '</p>' +
            '</div>' +
            '<div class="identity-grid identity-grid--2">' +
              identityCell('Business Line', p.businessLines.join(' · '), 'i-building') +
              identityCell('Stage', MP.stageLabel(p.stage), MP.stage(p.stage).icon, true) +
              identityCell('Alignment', MP.alignmentLabel(p.alignment), 'i-target') +
              '<div class="identity identity--stats">' +
                '<span class="identity-key">' + icon('i-users', 11, 2) + 'Adoption</span>' +
                '<span class="identity-val">' + p.reuse.users.toLocaleString('en-US') + ' users · ' + p.reuse.locations + ' locations</span>' +
              '</div>' +
            '</div>' +
            '<div class="solution-foot">' +
              '<span class="updated">Updated ' + relative(p.lastUpdated) + '</span>' +
              '<a class="solution-cta" href="' + href + '">Open Product ' + icon('i-arrow-r', 12, 2) + '</a>' +
            '</div>' +
          '</div>' +
        '</article>';
      }).join('');
      observeReveal(grid);
    }

    /* Shared identity cell — also used by the catalog cards. */
    function identityCell(key, value, iconId, primary) {
      return '<div class="identity' + (primary ? ' identity--primary' : '') + '">' +
        '<span class="identity-key">' + icon(iconId, 11, 2) + esc(key) + '</span>' +
        '<span class="identity-val">' + esc(value) + '</span>' +
      '</div>';
    }

    /* The six figures from the homepage contract, on the right, reading down. Three of them are
       counts of records; the other three are the benefits those records are meant to produce,
       and they are the contract's numbers rather than measurements - the record store cannot
       compute an hour saved. */
    var impact = $('#impact-grid');
    if (impact && !impact.getAttribute('data-filled')) {
      impact.setAttribute('data-filled', '1');
      var tiles = (DATA.impact || []).map(function (m) {
        return { display: m.display, label: m.label };
      });
      impact.innerHTML = tiles.map(function (t, i) {
        return '<article class="glass metric-tile" data-delay="' + i + '">' +
          '<span class="metric-value">' + esc(t.display) + '</span>' +
          '<span class="metric-label">' + esc(t.label) + '</span></article>';
      }).join('');
    }

    var byKey = {};
    (DATA.impact || []).forEach(function (m) { byKey[m.key] = m.display; });
    $$('[data-live]').forEach(function (el) {
      var v = byKey[el.getAttribute('data-live')];
      if (v) el.textContent = v;
    });

    /* In production the API is authoritative for the keys it returns; anything
       it omits keeps the embedded contract values, so a partial projection can
       never blank out an approved section. */
    if (window.fetch) {
      fetch('/api/v1/projections/homepage', { headers: { accept: 'application/json' } })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (model) {
          if (!model || !Array.isArray(model.impact) || !model.impact.length) return;
          if (impact) {
            impact.innerHTML = model.impact.map(function (m, index) {
              return '<article class="glass metric-tile reveal" data-delay="' + (index % 3) + '">' +
                '<span class="metric-icon">' + icon(m.icon, 18, 1.6) + '</span>' +
                '<span class="metric-value" data-metric="' + esc(m.key) + '" data-target="' + esc(m.value) + '" ' +
                  'data-display="' + esc(m.display) + '">' + esc(m.display) + '</span>' +
                '<span class="metric-label">' + esc(m.label) + '</span>' +
                '<span class="metric-delta">' + esc(m.delta || '') + '</span></article>';
            }).join('');
            observeReveal(impact);
            countUp($$('[data-metric]', impact));
          }
          var live = {};
          model.impact.forEach(function (m) { live[m.key] = m.display; });
          $$('[data-live]').forEach(function (el) {
            var v = live[el.getAttribute('data-live')];
            if (v) el.textContent = v;
          });
        })
        .catch(function () { return undefined; });
    }
  }

  /* ------------------------------------------------------------ scroll spy */
  function initSpy() {
    var links = $$('.nav a[data-spy]');
    if (!links.length) return;
    var map = {};
    links.forEach(function (a) {
      var el = document.getElementById(a.getAttribute('data-spy'));
      if (el) map[a.getAttribute('data-spy')] = el;
    });
    /* Sorted by where the sections actually are, not by the order they appear in
       the nav. The nav listed Priorities before Catalog while the page had Catalog
       before Priorities, so the spy highlighted whichever came last in the nav and
       was simply wrong at that point. */
    var order = Object.keys(map).sort(function (a, b) { return map[a].offsetTop - map[b].offsetTop; });
    var ticking = false;
    function update() {
      ticking = false;
      /* Derived from --header-h so the spy and the scroll offset cannot drift apart.
         It must stay larger than the section scroll-margin, or the section that was
         just scrolled to would not register as active. */
      var headerH = parseInt(getComputedStyle(document.documentElement)
        .getPropertyValue('--header-h'), 10) || 62;
      var y = window.scrollY + headerH + 58;
      var activeKey = order.length ? order[0] : 'top';
      order.forEach(function (key) { if (map[key].offsetTop <= y) activeKey = key; });
      /* The last section sits at the end of the page and can never reach the top of
         the viewport, so it would never be the one whose top has been passed. */
      var atBottom = window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 4;
      if (atBottom && order.length) activeKey = order[order.length - 1];
      links.forEach(function (a) {
        if (a.getAttribute('data-spy') === activeKey) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
    }
    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    }, { passive: true });
    update();
  }

  /* ------------------------------------------------------------------ boot */
  function boot() {
    initModal();
    initDictionary();
    initChrome();
    initNavPanelDismiss();
    buildTray();
    initHome();
    initSpy();
    observeReveal(document);
    countUp();
  }

  /* Public surface for page modules (catalog.js, product.js, …) */
  window.SPARKLAB = window.SPARKLAB || {};
  window.SPARKLAB.ui = {
    esc: esc, icon: icon, toast: toast, money: money, hours: hours, num: num,
    dateLong: dateLong, relative: relative, observeReveal: observeReveal, countUp: countUp,
    iconsReady: iconsReady
  };
  window.SPARKLAB.data = DATA;

  /* ------------------------------------------------------------------ identity
     With writes requiring sign-in, the interface has two jobs: say so before
     somebody types a paragraph, and not lose it if they do.

     The banner appears on load when the deployment requires sign-in and nobody
     is signed in. The fetch wrapper is the backstop for the case where a session
     expires mid-sitting - it does not redirect, because a redirect while someone
     is typing is a way to lose the thing they were writing. */
  function signInBanner(show) {
    var id = 'signin-banner';
    var el = document.getElementById(id);
    if (!show) { if (el) el.remove(); return; }
    if (el) return;
    el = document.createElement('div');
    el.id = id;
    el.className = 'signin-banner';
    el.innerHTML = '<span class="signin-banner-text">You are not signed in. ' +
      'You can read everything, but anything you add will not be saved.</span>' +
      '<a class="signin-banner-link" href="./welcome">Sign in with SLB SSO</a>';
    /* First child, in normal flow. Appending with position:sticky put it at the
       bottom of the document, where it was invisible - which is worse than no
       banner, because the check that reported it was in the DOM said it worked. */
    document.body.insertBefore(el, document.body.firstChild);
  }

  function checkIdentity() {
    /* The cover is the sign-in page; a banner telling you to sign in on top of it
       would be the page arguing with itself. */
    if (document.body && document.body.dataset.noBanner === '1') return;
    fetch('./whoami', { headers: { accept: 'application/json' } })
      .then(function (r) { return r.json(); })
      .then(function (w) {
        window.SPARKLAB.identity = w;
        signInBanner(!!w.require_auth && !w.actor);
      })
      .catch(function () { /* the portal works without this */ });
  }

  /* One place catches every write. The server's refusal already names the door. */
  (function wrapFetch() {
    if (!window.fetch || window.fetch.__sparklab) return;
    var native = window.fetch;
    var wrapped = function () {
      return native.apply(window, arguments).then(function (res) {
        if (res.status === 401) {
          res.clone().json().then(function (body) {
            if (body && body.sign_in) signInBanner(true);
          }).catch(function () {});
        }
        return res;
      });
    };
    wrapped.__sparklab = true;
    window.fetch = wrapped;
  })();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { checkIdentity(); boot(); });
  } else {
    checkIdentity(); boot();
  }
})();
