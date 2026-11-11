/* ============================================================================
   Spark Lab — Foundry Intake UI
   ----------------------------------------------------------------------------
   Drives the four modal screens: Intake → Structuring → Brief + Foundry Review Pack →
   Detailed Brief (six-pager). Layout is untouched: this reuses .modal, .glass,
   .field, .btn and the existing toast pattern.

   One required human input (a textarea). Everything else is generated, shown
   read-only, and editable behind an "Adjust" affordance.
   ========================================================================== */
(function () {
  'use strict';

  var F = window.SPARKLAB_FOUNDRY_INTAKE;
  var ui = window.SPARKLAB.ui;
  if (!F || !ui) return;

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var state = { brief: null, sixpager: null, timers: [] };

  /* ------------------------------------------------------------------ submit
     POST the structured record. The server is authoritative: it assigns the code,
     the id and the timestamps, and validates on its side too. A failure here must
     NOT lose the user's work or block the UI — it says so and keeps the draft. */
  /* ---------------------------------------------------- commit edits on submit
     Each field is unlocked by clicking Adjust and committed by clicking Done. A
     person who edits three fields and then presses Submit without pressing Done
     on each loses every correction - the DOM has their words and the record has
     the model's, and the submit sends the record.

     That is not a mistake a person should have to avoid. Anything still open when
     the document is saved or submitted is committed here first, so the act of
     finishing is enough. */
  /* Corrections used to stop at the browser. persist() writes sessionStorage, and
     nothing ever sent the corrected fields to the server, so the review pack -
     which reads the server - kept showing what the model wrote. A person spent
     five minutes fixing the fields and the panel never saw any of it.

     pushEdits() is the missing channel. It sends only what changed: derived (which
     carries the corrected fields and the corrections map) and the title when the
     author renamed the idea. */
  function pushEdits(brief) {
    if (!brief || !brief.record) return Promise.resolve();
    var r = brief.record;
    if (!r.code) return Promise.resolve();
    var payload = { derived: r.derived || {} };
    if (r.title) payload.title = r.title;
    return fetch('./api/v1/records/' + encodeURIComponent(r.code), {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (res) {
      if (!res.ok) throw new Error('server said ' + res.status);
      var st = document.getElementById('foundry-save-state');
      if (st) { st.textContent = 'Corrections saved'; st.setAttribute('data-state', 'saved'); }
      return true;
    }).catch(function (e) {
      var st = document.getElementById('foundry-save-state');
      if (st) {
        st.textContent = 'Corrections kept in this browser only — ' + e.message;
        st.setAttribute('data-state', 'failed');
      }
      return false;
    });
  }

  function commitOpenEdits(brief) {
    if (!brief || !brief.record) return 0;
    var committed = 0;
    var d = brief.record.derived || (brief.record.derived = {});

    Array.prototype.forEach.call(document.querySelectorAll('.foundry-field textarea'), function (ta) {
      var wrap = ta.closest('.foundry-field');
      var btn = wrap ? wrap.querySelector('[data-action="adjust"]') : null;
      if (!btn) return;
      if (ta.hasAttribute('readonly')) return;
      var key = btn.getAttribute('data-field');
      if (!key) return;
      if (d[key] !== ta.value) {
        d[key] = ta.value;
        d.field_corrections = d.field_corrections || {};
        d.field_corrections[key] = true;
        committed++;
      }
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-stat-field]'), function (si) {
      if (si.hasAttribute('readonly')) return;
      var key = si.getAttribute('data-stat-field');
      if (!key) return;
      if (d[key] !== si.value) {
        d[key] = si.value;
        d.field_corrections = d.field_corrections || {};
        d.field_corrections[key] = true;
        committed++;
      }
    });

    var titleInput = document.getElementById('foundry-title-input');
    if (titleInput && !titleInput.hasAttribute('readonly')) {
      var next = String(titleInput.value || '').trim();
      if (next && next !== brief.record.title) {
        brief.record.title = next;
        brief.record.title_corrected = true;
        committed++;
      }
    }

    if (committed) {
      persist(brief);
      pushEdits(brief);
    }
    return committed;
  }

  function saveToServer(brief) {
    if (!brief || !brief.record) return;
    /* Whatever is still open belongs in what gets sent. */
    commitOpenEdits(brief);
    var r = brief.record;
    var d = r.derived || {};
    var status = document.getElementById('foundry-save-state');
    var setState = function (text, kind) {
      if (!status) return;
      status.textContent = text;
      status.setAttribute('data-state', kind);
    };
    setState('Saving…', 'pending');

    var payload = {
      title: r.title,
      problem_statement: r.problem_statement,
      hypothesis: r.hypothesis,
      priority_id: r.priority_id,
      domain: d.suggested_business_line || null,
      type: r.type === 'idea' ? 'process' : r.type,
      stage: 'idea',
      status: 'draft',
      sensitivity: 'open',
      source_text: r.source_text || brief.ideaText,
      /* the structured fields as the submitter sees them, corrections included */
      derived: d
    };

    fetch('./api/v1/records', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (res) {
      if (!res.ok) throw new Error('server responded ' + res.status);
      return res.json();
    }).then(function (out) {
      var saved = out && out.record;
      if (!saved) throw new Error('server returned no record');
      /* the server owns the code — adopt it so the UI and the store agree */
      brief.record.code = saved.code;
      brief.record.id = saved.id;
      brief.record.persisted = true;
      var codeEl = document.getElementById('foundry-record-code');
      if (codeEl) codeEl.textContent = saved.code + ' · saved';
      setState('Saved as ' + saved.code, 'saved');
      persist(brief);
    }).catch(function (err) {
      /* Keep the draft and be explicit: the idea is NOT lost, but it is not shared */
      setState('Not saved — kept in this browser only', 'failed');
      ui.toast('Could not reach the server',
        'Your idea is kept in this browser, but it has not been shared. ' +
        (err && err.message ? err.message : 'The server did not respond.'));
    });
  }

  function labelFor(key) {
    var f = FIELDS.filter(function (x) { return x.key === key; })[0];
    return f ? f.label : key;
  }

  /* Re-render the 13 fields from the current record. Called after any correction
     so chips, pickers, badges and the "corrected" marker all reflect the edit. */
  function renderFields(brief) {
    var host = $('#foundry-fields');
    if (!host || !brief) return;
    host.innerHTML = FIELDS.map(function (f) {
      return fieldMarkup(f, displayValue(brief, f.key), brief);
    }).join('');
    persist(brief);
  }

  /* ------------------------------------------------------------------ drafts
     A submitter who corrects a grade must not lose it to a stray refresh. Drafts
     live in sessionStorage, keyed by record code, and are offered back on return.
     Nothing is transmitted: this is the same browser-only storage the Sandbox
     surfaces use. */
  var DRAFT_KEY = 'sparklab.foundry.drafts.v1';

  function readDrafts() {
    try {
      var raw = window.sessionStorage.getItem(DRAFT_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  }

  function persist(brief) {
    if (!brief || !brief.record || !brief.record.code) return;
    try {
      var drafts = readDrafts();
      drafts[brief.record.code] = {
        saved_at: new Date().toISOString(),
        idea_text: brief.ideaText || brief.record.source_text || '',
        title: brief.record.title,
        title_corrected: !!brief.record.title_corrected,
        derived: brief.record.derived,
        priority_id: brief.record.priority_id
      };
      var keys = Object.keys(drafts);
      if (keys.length > 12) delete drafts[keys[0]];
      window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(drafts));
    } catch (e2) {}
  }

  /* The Step-2 field order, with the shape each one renders as. */
  /* Every one of the 13 fields is editable by the submitter. The mock is good but
     not perfect — a person reading their own project knows when a grade is wrong —
     so no field is read-only and the reviewer is the authority on their own record.
     `options` is the closed vocabulary for a field; a field without `options` is
     free text. */
  var FIELDS = [
    { key: 'overview',                  label: 'Overview',                  kind: 'prose', span: 2 },
    { key: 'problem_statement',         label: 'Problem Statement',         kind: 'prose', span: 2 },
    { key: 'current_state',             label: 'Current State',             kind: 'prose', span: 2 },
    { key: 'proposed_solution',         label: 'Proposed Solution',         kind: 'prose', span: 2 },
    { key: 'business_value',            label: 'Expected Business Value',   kind: 'prose', span: 2 },
    { key: 'cost_reduction_potential',  label: 'Cost Reduction Potential',  kind: 'level', icon: 'i-dollar',
      options: ['High', 'Medium', 'Low', 'Unknown'] },
    { key: 'revenue_potential',         label: 'Revenue Potential',         kind: 'level', icon: 'i-chart',
      options: ['High', 'Medium', 'Low', 'Unknown'] },
    { key: 'expected_time_savings',     label: 'Expected Time Savings',     kind: 'stat', icon: 'i-hourglass' },
    { key: 'strategic_alignment',       label: 'Strategic Alignment',       kind: 'tag', icon: 'i-target',
      options: ['Half The Cost', 'Double The Value', 'Continuous Improvement'] },
    { key: 'suggested_business_line',   label: 'Suggested Business Line',   kind: 'line', icon: 'i-building' },
    { key: 'suggested_stage',           label: 'Suggested Innovation Stage', kind: 'tag', icon: 'i-timeline',
      options: ['Foundry', 'Sandbox', 'Cognitive Studio'] },
    { key: 'complexity',                label: 'Complexity',                kind: 'tag', icon: 'i-gear',
      options: ['High', 'Medium', 'Low'] },
    { key: 'risk',                      label: 'Risk',                      kind: 'tag', icon: 'i-shield',
      options: ['High', 'Medium', 'Low'] }
  ];

  /* Which key a display label maps back to, for fields that are stored as keys. */
  var ALIGNMENT_KEYS = {
    'Half The Cost': 'half-the-cost',
    'Double The Value': 'double-the-value',
    'Continuous Improvement': 'continuous-improvement'
  };

  /* The Executive Assessment: what a reader needs to decide what happens next.
     Grades only — no dollars, and no approve/reject language anywhere. */
  function assessmentRows(brief) {
    var a = brief.record.derived.assessment;
    return [
      { key: 'Business Value',              value: a.business_value },
      { key: 'Implementation Complexity',   value: a.implementation_complexity },
      { key: 'Risk',                        value: a.risk },
      { key: 'Strategic Fit',               value: a.strategic_fit }
    ];
  }

  function alignmentLabel(key) {
    var a = F.ALIGNMENTS.filter(function (x) { return x.key === key; })[0];
    return a ? a.label : key;
  }
  function displayValue(brief, key) {
    var d = brief.record.derived;
    if (key === 'strategic_alignment') return alignmentLabel(brief.record.priority_id);
    if (key === 'suggested_business_line') return d.suggested_business_line;
    return d[key];
  }
  function levelChip(level) {
    var lv = String(level || 'Unknown');
    var tier = lv === 'High' ? '1' : lv === 'Medium' ? '2' : lv === 'Low' ? '3' : '0';
    return '<span class="level-chip" data-level="' + ui.esc(lv) + '" data-tier="' + tier + '">' + ui.esc(lv) + '</span>';
  }
  function clearTimers() {
    state.timers.forEach(clearTimeout);
    state.timers = [];
  }
  function step(id) {
    ['#foundry-intake', '#foundry-progress', '#foundry-result', '#foundry-sparkcard-view', '#foundry-sixpager'].forEach(function (sel) {
      var el = $(sel);
      if (el) el.hidden = (sel !== id);
    });
    var modal = $('.modal--foundry');
    if (modal) modal.scrollTop = 0;
  }

  /* ------------------------------------------------------------- field markup */
  function fieldMarkup(f, value, brief) {
    var icon = f.icon ? ui.icon(f.icon, 12, 2) : '';
    var body;
    if (f.kind === 'prose') {
      body = '<textarea class="foundry-prose" rows="3" readonly aria-label="' + ui.esc(f.label) + '">' +
        ui.esc(value) + '</textarea>';
    } else if (f.kind === 'stat') {
      /* free text — a person may know the real figure better than the model */
      body = '<input class="foundry-stat-input" type="text" maxlength="60" readonly ' +
        'data-stat-field="' + ui.esc(f.key) + '" value="' + ui.esc(value) + '" ' +
        'aria-label="' + ui.esc(f.label) + '" />';
    } else if (f.kind === 'level') {
      body = '<span class="foundry-level">' + levelChip(value) + '</span>';
    } else if (f.kind === 'line') {
      /* A recommendation the user can correct. The model's guess is not
         authoritative — radiation calibration is a WCM topic, not a drilling one,
         and the person reading it knows that better than the keyword router does. */
      var rec = brief.record.derived;
      var conf = (rec.business_line_confidence || {});
      var corrected = !!rec.business_line_corrected;
      var opts = (window.SPARKLAB_CATALOG && window.SPARKLAB_CATALOG.BUSINESS_LINES) || [];
      body = '<span class="foundry-line">' +
        '<select class="foundry-select" data-line-select aria-label="Suggested business line">' +
          opts.map(function (o) {
            return '<option value="' + ui.esc(o) + '"' + (o === value ? ' selected' : '') + '>' + ui.esc(o) + '</option>';
          }).join('') +
        '</select>' +
        (corrected
          ? '<span class="foundry-conf"><span class="foundry-conf-key">Corrected</span>' +
            '<span class="level-chip" data-tier="1">By reviewer</span></span>'
          : '<span class="foundry-conf" title="' + ui.esc(conf.reason || '') + '">' +
              '<span class="foundry-conf-key">Confidence</span>' + levelChip(conf.level) +
            '</span>') +
      '</span>';
    } else {
      body = '<span class="foundry-tag">' + icon + ui.esc(value) + '</span>';
    }
    var corrected = brief && brief.record && brief.record.derived &&
      brief.record.derived.field_corrections && brief.record.derived.field_corrections[f.key];
    return '<div class="foundry-field' + (f.span === 2 ? ' foundry-field--wide' : '') +
      (corrected ? ' is-corrected' : '') + '" data-field="' + ui.esc(f.key) + '">' +
      '<span class="foundry-field-head">' +
        '<span class="foundry-field-label">' + (f.icon ? ui.icon(f.icon, 11, 2) : '') + ui.esc(f.label) + '</span>' +
        (f.kind === 'prose'
          ? '<button class="foundry-adjust" type="button" data-action="adjust" data-field="' + ui.esc(f.key) + '">Adjust</button>'
          : (f.options
            ? '<button class="foundry-adjust" type="button" data-action="pick" data-field="' + ui.esc(f.key) + '"' +
              ' aria-haspopup="listbox" aria-expanded="false">Edit</button>'
            : '<button class="foundry-adjust" type="button" data-action="edit-stat" data-field="' + ui.esc(f.key) + '">Edit</button>')) +
      '</span>' +
      (f.options
        ? '<div class="foundry-picker" data-picker="' + ui.esc(f.key) + '" role="listbox" hidden>' +
            f.options.map(function (o) {
              var on = String(o) === String(value);
              return '<button type="button" role="option" aria-selected="' + on + '" ' +
                'class="foundry-pick' + (on ? ' is-current' : '') + '" ' +
                'data-action="choose" data-field="' + ui.esc(f.key) + '" data-value="' + ui.esc(o) + '">' +
                ui.esc(o) + (on ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><use href="#i-check"/></svg>' : '') +
              '</button>';
            }).join('') +
          '</div>'
        : '') +
      body +
    '</div>';
  }

  /* --------------------------------------------- Foundry Review Pack (Step 3) */
  /* One screen at 1440x900, no internal scroll; wraps to a single column at 430px
     with expanded values, which is what keeps it inside a phone viewport. */
  function sparkCard(brief) {
    var r = brief.record, d = r.derived, a = d.assessment;
    var n = a.suggested_next_step;
    $('#spark-code').textContent = r.code + ' · ' + r.type + ' · stage: ' + r.stage;

    var left = [
      { key: 'Overview',        value: d.overview, wide: true },
      { key: 'Problem',         value: r.problem_statement, wide: true },
      { key: 'Business Value',  value: d.business_value },
      { key: 'Alignment',       value: alignmentLabel(r.priority_id) },
      { key: 'Owner',           value: 'Unassigned — the Foundry Lead assigns the owner at Gate 1' },
      { key: 'Suggested Stage', value: d.suggested_stage + ' · ' + d.complexity + ' complexity · ' + d.risk + ' risk' },
      { key: 'Suggested Next Step', value: n.label + ' — ' + n.reason, wide: true, step: n.key }
    ];
    $('#spark-card-h').textContent = r.title;
    var titleInput = $('#spark-card-title-input');
    if (titleInput) titleInput.value = r.title;
    var titleRow = $('.spark-title-row');
    if (titleRow) titleRow.classList.toggle('is-editing', !!r.title_corrected);
    $('#spark-card-body').innerHTML = left.map(function (it) {
      return '<div class="spark-item' + (it.wide ? ' spark-item--wide' : '') + '">' +
        '<span class="spark-item-key">' + ui.esc(it.key) + '</span>' +
        '<span class="spark-item-val' + (it.step ? ' spark-item-val--step' : '') + '">' + ui.esc(it.value) + '</span></div>';
    }).join('');

    /* --- right column: the Executive Assessment --- */
    $('#assessment-sub').textContent = 'Graded from the description. Not a measurement, and not a decision.';
    $('#assessment-rows').innerHTML = assessmentRows(brief).map(function (row) {
      return '<div class="assessment-row">' +
        '<span class="assessment-key">' + ui.esc(row.key) + '</span>' +
        levelChip(row.value) +
      '</div>';
    }).join('');
    /* --- Gate 1 Assessment: five graded dimensions + readiness + rationale --- */
    var g1 = d.gate1;
    $('#gate1-readiness').innerHTML =
      '<span class="readiness-value" data-readiness="' + ui.esc(g1.readiness.key) + '">' +
        ui.esc(g1.readiness.label) + '</span>' +
      '<span class="readiness-note">' + ui.esc(g1.readiness.reason) + '</span>';
    $('#gate1-rows').innerHTML = F.GATE1.dimensions.map(function (dim) {
      var got = g1[dim.key];
      return '<div class="gate1-row" title="' + ui.esc(dim.label + ': ' + got.note + ' — ' + dim.question) + '">' +
        '<span class="gate1-row-key">' + ui.esc(dim.label) + '</span>' +
        levelChip(got.level) +
      '</div>';
    }).join('');
    /* 2-4 sentences, reference value · complexity · evidence · strategic fit */
    $('#gate1-rationale').textContent = g1.rationale;

    $('#assessment-step').innerHTML =
      '<span class="assessment-step-key">Suggested Next Step</span>' +
      '<span class="assessment-step-val" data-step="' + ui.esc(n.key) + '">' + ui.esc(n.label) + '</span>' +
      '<span class="assessment-step-note">' + ui.esc(n.reason) + '</span>';
  }

  /* -------------------------------------------------------------- render steps */
  /* ---------------------------------------------------------------- tenets
     Tenets are the constraints the author will not trade away, so they belong
     where the author is: the moment they see their own idea structured. They are
     written onto the record because they hold at every gate, not only here, and
     the panel reads them rather than writes them. */
  function tenetsHtml() {
    return '<div class="tenets-block" id="tenets-block">' +
      '<p class="tenets-h">What will this work not compromise on?</p>' +
      '<p class="tenets-sub">Two or three constraints you would hold even when holding them costs time. ' +
        'They are recorded against the idea and apply at every gate, not just this one.</p>' +
      '<ul class="tenets-list" id="tenets-list"></ul>' +
      '<div class="tenets-add">' +
        '<input id="tenets-input" type="text" maxlength="160" ' +
          'placeholder="e.g. No outside service before the classification is recorded." />' +
        '<button class="btn btn-ghost btn-sm" type="button" data-action="add-tenet">Add</button>' +
      '</div>' +
      '<p class="tenets-count" id="tenets-count"></p>' +
    '</div>';
  }

  /* ----------------------------------------------------------------- photos
     Evidence photographs for the panel. The browser re-encodes each picture
     through a canvas before sending it: that caps the file at a few hundred KB,
     and it drops the EXIF block, which on a phone photograph carries the
     coordinates of where it was taken. A workshop is a place.

     The caption is required by the server and asked for here, because a photo
     without a caption is an object the panel cannot attribute - it does not say
     what it shows or whose equipment is in it. */
  var MAX_PHOTOS = 5;

  function photosHtml() {
    return '<div class="photos-block" id="photos-block">' +
      '<p class="photos-h">Evidence photographs</p>' +
      '<p class="photos-sub">What the problem looks like today, or what the change looks like now. ' +
        'Location data is removed when the picture is added.</p>' +
      '<ul class="photos-list" id="photos-list"></ul>' +
      '<label class="photos-pick" id="photos-pick">' +
        /* Visually hidden, not `hidden`: a label pointing at a display:none file input

           does not open the picker in Chrome, which is why this button did nothing -

           the same defect the review pack had. */

        '<input type="file" id="photos-input" class="photos-input" accept="image/jpeg,image/png,image/heic,image/heif" multiple />' +
        '<span>Choose photographs</span>' +
      '</label>' +
      '<div class="photos-stage" id="photos-stage"></div>' +
      '<p class="photos-count" id="photos-count"></p>' +
    '</div>';
  }

  function currentPhotos() {
    var b = state.brief;
    return (b && b.record && Array.isArray(b.record.photos)) ? b.record.photos : [];
  }

  function renderPhotos() {
    var list = document.getElementById('photos-list');
    if (!list) return;
    var ph = currentPhotos();
    list.innerHTML = ph.map(function (x) {
      return '<li class="photos-item">' +
        '<img src="./api/v1/photos/' + encodeURIComponent(state.brief.record.code) + '/' + x.id + '" alt="" />' +
        '<span class="photos-cap">' + ui.esc(x.caption) + '</span>' +
        '<button class="photos-remove" type="button" data-action="remove-photo" data-id="' + ui.esc(x.id) +
          '" aria-label="Remove this photograph">&times;</button>' +
      '</li>';
    }).join('');
    var count = document.getElementById('photos-count');
    var pick = document.getElementById('photos-pick');

    /* The label and the input are two paths to the same dialog; neither should

       depend on the other working. */

    if (pick) {

      pick.addEventListener('click', function (e) {

        if (e.target && e.target.id === 'photos-input') return;

        var inp = document.getElementById('photos-input');

        if (inp) inp.click();

      });

    }
    var full = ph.length >= MAX_PHOTOS;
    if (count) {
      count.textContent = ph.length === 0
        ? 'None yet. Two or three that show the problem are more useful to a panel than a gallery.'
        : ph.length + ' of ' + MAX_PHOTOS + '.';
    }
    if (pick) pick.style.display = full ? 'none' : '';
  }

  /* Downscale and re-encode. Anything below 1600px on the long edge is already
     small enough; anything above is drawn down, which also rewrites the file and
     therefore discards its metadata. */
  function normaliseImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var max = 1600;
        var w = img.naturalWidth, h = img.naturalHeight;
        var scale = Math.min(1, max / Math.max(w, h));
        var cw = Math.round(w * scale), ch = Math.round(h * scale);
        var canvas = document.createElement('canvas');
        canvas.width = cw; canvas.height = ch;
        canvas.getContext('2d').drawImage(img, 0, 0, cw, ch);
        URL.revokeObjectURL(url);
        try { resolve(canvas.toDataURL('image/jpeg', 0.85)); }
        catch (e) { reject(new Error('could not read that image')); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('that file cannot be read as an image - HEIC needs Safari, or convert it to JPEG')); };
      img.src = url;
    });
  }

  function stagePhotos(files) {
    var stage = document.getElementById('photos-stage');
    if (!stage) return;
    var room = MAX_PHOTOS - currentPhotos().length;
    var take = Array.prototype.slice.call(files).slice(0, Math.max(0, room));
    stage.innerHTML = take.map(function (f, i) {
      return '<div class="photos-draft" data-draft="' + i + '">' +
        '<img alt="" />' +
        '<input type="text" maxlength="160" placeholder="What does this show?" ' +
          'aria-label="Caption for this photograph" />' +
        '<button class="btn btn-ghost btn-sm" type="button" data-action="add-photo" data-draft="' + i + '">Add</button>' +
      '</div>';
    }).join('');
    state.pendingPhotos = take;
    take.forEach(function (f, i) {
      normaliseImage(f).then(function (dataUrl) {
        var el = stage.querySelector('[data-draft="' + i + '"] img');
        if (el) el.src = dataUrl;
        if (!state.pendingData) state.pendingData = {};
        state.pendingData[i] = dataUrl;
      }).catch(function () {
        var el = stage.querySelector('[data-draft="' + i + '"]');
        if (el) el.innerHTML = '<p class="photos-error">That file could not be read as an image.</p>';
      });
    });
  }

  function addPhoto(btn) {
    var i = parseInt(btn.getAttribute('data-draft'), 10);
    var draft = document.querySelector('[data-draft="' + i + '"]');
    if (!draft) return;
    var caption = String((draft.querySelector('input') || {}).value || '').trim();
    if (!caption) {
      ui.toast('Add a line first', 'Say what the photograph shows — a panel cannot judge a picture that does not say what it is.');
      draft.querySelector('input').focus();
      return;
    }
    var data = state.pendingData && state.pendingData[i];
    if (!data) { ui.toast('Still reading that image', 'Give it a second and try again.'); return; }
    var b = state.brief;
    if (!b || !b.record || !b.record.code) return;

    btn.disabled = true;
    btn.textContent = 'Adding…';
    fetch('./api/v1/records/' + encodeURIComponent(b.record.code) + '/photos', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ caption: caption, data: data })
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (out) {
        if (!out.ok) throw new Error(out.j.error || 'the server refused it');
        /* keep the record in step with the server, so the document includes it */
        b.record.photos = out.j.record.photos;
        draft.remove();
        renderPhotos();
        renderSixPagerCode();     /* header count only; the document is built on demand */
      })
      .catch(function (e) {
        btn.disabled = false;
        btn.textContent = 'Add';
        ui.toast('That photograph was not added', e.message);
      });
  }

  function removePhoto(id) {
    var b = state.brief;
    if (!b || !b.record || !b.record.code) return;
    fetch('./api/v1/records/' + encodeURIComponent(b.record.code) + '/photos/' + encodeURIComponent(id),
      { method: 'DELETE' })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (out) {
        if (!out.ok) throw new Error(out.j.error || 'the server refused it');
        b.record.photos = (out.j.record.photos || []);
        renderPhotos();
      })
      .catch(function (e) { ui.toast('That photograph was not removed', e.message); });
  }

  /* no-op placeholder: the document header is recomputed when it is opened */
  function renderSixPagerCode() {}

  function currentTenets() {
    var b = state.brief;
    return (b && b.record && Array.isArray(b.record.tenets)) ? b.record.tenets : [];
  }

  function renderTenets() {
    var list = document.getElementById('tenets-list');
    var count = document.getElementById('tenets-count');
    if (!list) return;
    var t = currentTenets();
    list.innerHTML = t.map(function (x, i) {
      return '<li>' + ui.esc(x) +
        '<button class="tenets-remove" type="button" data-action="remove-tenet" data-index="' + i +
        '" aria-label="Remove this tenet">&times;</button></li>';
    }).join('');
    if (count) {
      count.textContent = t.length === 0
        ? 'None stated yet. That is allowed — but a panel will ask what you would not trade.'
        : t.length + ' of 6' + (t.length < 2 ? '. Two or three is usually the useful number.' : '.');
    }
    var input = document.getElementById('tenets-input');
    var btn = document.querySelector('[data-action="add-tenet"]');
    var full = t.length >= 6;
    if (input) input.disabled = full;
    if (btn) btn.disabled = full;
  }

  function persistTenets() {
    var b = state.brief;
    if (!b || !b.record || !b.record.code || !b.record.persisted) {
      renderTenets();
      return;
    }
    fetch('./api/v1/records/' + encodeURIComponent(b.record.code), {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tenets: currentTenets() })
    }).catch(function () {
      ui.toast('Tenets not saved', 'They are kept in this browser only until the record saves.');
    });
  }

  function addTenet() {
    var input = document.getElementById('tenets-input');
    if (!input) return;
    var v = String(input.value || '').trim();
    if (!v) return;
    var t = currentTenets();
    if (t.length >= 6) return;
    if (t.indexOf(v) >= 0) { input.value = ''; return; }
    state.brief.record.tenets = t.concat([v]);
    input.value = '';
    renderTenets();
    persistTenets();
    input.focus();
  }

  function removeTenet(i) {
    var t = currentTenets();
    if (!(i >= 0 && i < t.length)) return;
    state.brief.record.tenets = t.slice(0, i).concat(t.slice(i + 1));
    renderTenets();
    persistTenets();
  }

  function renderResult(brief, progressive) {
    state.brief = brief;
    $('#foundry-record-code').textContent = brief.record.code + ' · draft';
    $('#foundry-record-title').textContent = brief.record.title;

    var host = $('#foundry-fields');
    host.className = 'foundry-body' + (progressive ? ' is-revealing' : '');
    host.innerHTML = FIELDS.map(function (f) {
      return fieldMarkup(f, displayValue(brief, f.key), brief);
    }).join('');
    host.innerHTML += tenetsHtml();
    renderTenets();
    host.innerHTML += photosHtml();
    renderPhotos();
    /* The block sits below thirteen fields and the tenets, which is 612 pixels
       below the visible area - so a person looking for it concludes it is not
       there. The affordance goes where the eye already is, and the block stays
       where it belongs. */
    var head = document.querySelector('#foundry-result .foundry-result-head');
    if (head && !document.getElementById('photos-jump')) {
      var jump = document.createElement('button');
      jump.type = 'button';
      jump.id = 'photos-jump';
      jump.className = 'btn btn-ghost btn-sm photos-jump';
      jump.setAttribute('data-action', 'jump-photos');
      jump.textContent = 'Attach photographs';
      head.appendChild(jump);
    }

    $$('.foundry-actions', $('#foundry-result')).forEach(function (a) { a.hidden = progressive; });
    $$('.foundry-field', host).forEach(function (el) {
      el.classList.add(progressive ? 'is-pending' : 'is-shown');
    });

    if (progressive) {
      var nodes = $$('.foundry-field', host);
      var stagger = Math.round(1500 / Math.max(nodes.length, 1));
      nodes.forEach(function (el, i) {
        state.timers.push(setTimeout(function () {
          el.classList.remove('is-pending');
          el.classList.add('is-shown');
          var bar = $('#foundry-progress-bar');
          if (bar) bar.style.width = Math.round(((i + 1) / nodes.length) * 100) + '%';
        }, 110 + i * stagger));
      });
      state.timers.push(setTimeout(function () {
        step('#foundry-result');
        $$('.foundry-actions', $('#foundry-result')).forEach(function (a) { a.hidden = false; });
      }, 110 + nodes.length * stagger + 220));
    }
    step(progressive ? '#foundry-progress' : '#foundry-result');
  }

  /* Six factors, each a question. A factor the engine could not finish is shown
     with its state and a line saying what the author must add - an empty section
     reads as an omission, and a filled-in guess reads as a finding. */
  var FACTOR_STATE = {
    answered:     { label: 'Answered',      cls: 'is-answered' },
    needs_author: { label: 'Needs author',  cls: 'is-needs' },
    not_answered: { label: 'Not answered',  cls: 'is-empty' }
  };

  function renderSixPager(sp) {
    state.sixpager = sp;
    var list = sp.factors || sp.sections || [];
    var outstanding = typeof sp.outstanding === 'number'
      ? sp.outstanding
      : list.filter(function (f) { return f.state === 'needs_author' || f.state === 'not_answered'; }).length;

    $('#sixpager-code').textContent = sp.code + ' · ' +
      (outstanding ? 'draft, ' + outstanding + ' of ' + list.length + ' need the author' : 'complete');
    $('#sixpager-title').textContent = sp.title;
    var pcode = document.getElementById('sixpager-print-code');
    if (pcode) pcode.textContent = sp.code;
    var photo = (sp.photos || []);
    var evidenceHtml = function () {
      /* Fixed slot, always present, whether or not there is anything in it. A
         document that silently omits its evidence looks like a document that has
         none; the empty state says when the photographs are expected instead. */
      var body = photo.length
        ? '<div class="sixpager-photos">' + photo.map(function (ph) {
            return '<figure class="sixpager-photo">' +
              '<img src="' + ph.url + '" alt="' + ui.esc(ph.caption) + '" />' +
              '<figcaption>' + ui.esc(ph.caption) + '</figcaption>' +
            '</figure>';
          }).join('') + '</div>'
        : '<p class="sixpager-photos-empty">No evidence photographs attached. ' +
          'Photographs of the change belong here, taken during the sandbox experiment.</p>';
      return '<section class="sixpager-section sixpager-evidence" data-evidence="1">' +
        '<h3 class="sixpager-h"><span class="sixpager-num">&#9670;</span>Evidence photographs</h3>' +
        '<p class="sixpager-q">What does the change look like where it happens?</p>' +
        body +
      '</section>';
    };

    $('#sixpager-body').innerHTML = list.map(function (sec, i) {
      var st = FACTOR_STATE[sec.state] || null;
      return '<section class="sixpager-section' + (st ? ' ' + st.cls : '') + '">' +
        '<h3 class="sixpager-h"><span class="sixpager-num">' + (i + 1) + '</span>' + ui.esc(sec.title) +
          (st ? '<span class="sixpager-state ' + st.cls + '">' + ui.esc(st.label) + '</span>' : '') +
        '</h3>' +
        (sec.question ? '<p class="sixpager-q">' + ui.esc(sec.question) + '</p>' : '') +
        (sec.body || []).map(function (para) { return '<p class="sixpager-p">' + ui.esc(para) + '</p>'; }).join('') +
        (sec.list ? '<ul class="sixpager-list">' + sec.list.map(function (li) {
          return '<li>' + ui.esc(li) + '</li>';
        }).join('') + '</ul>' : '') +
        (sec.needs ? '<p class="sixpager-needs"><b>Still to write.</b> ' + ui.esc(sec.needs) + '</p>' : '') +
      '</section>' +
      (i === 0 ? evidenceHtml() : '');
    }).join('');
    step('#foundry-sixpager');
  }

  /* ------------------------------------------------------- persist the brief
     The detailed brief used to live only in `state.sixpager`. Closing the dialog
     destroyed it, which meant the one document a build decision is supposed to rest
     on could not be reopened by anyone — including the person who generated it. It
     is written onto the record now, under derived.sixpager, so it travels with the
     record and survives the browser. */
  function saveSixPager(brief, sp) {
    var code = brief && brief.record && brief.record.code;
    if (!code || !brief.record.persisted) {
      ui.toast('Detailed brief generated',
        'This record has not reached the server, so the brief stays in this browser only.');
      return;
    }
    /* PATCH replaces the whole object, so merge rather than send sixpager alone. */
    var derived = Object.assign({}, brief.record.derived || {}, { sixpager: sp });
    fetch('./api/v1/records/' + encodeURIComponent(code), {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ derived: derived })
    }).then(function (res) {
      if (!res.ok) throw new Error('server responded ' + res.status);
      return res.json();
    }).then(function (out) {
      if (out && out.record) brief.record.derived = out.record.derived;
      brief.record.sixpager = sp;
      ui.toast('Detailed brief saved', 'Stored on ' + code + ' and can be reopened from there.');
    }).catch(function (err) {
      ui.toast('Could not save the detailed brief',
        (err && err.message ? err.message : 'The server did not respond.') +
        ' The brief is still on screen but is not stored.');
    });
  }

  /* -------------------------------------------------------------------- events */
  function init() {
    var modal = $('#idea-modal');
    if (!modal) return;

    /* Submit closes the dialog; app.js owns that action. Anything still open in an
       edit field has to be committed before it closes, and in the capture phase so
       this runs before the handler that closes it. Without this, a person can fix
       every field, press Submit, and lose all of it - which is what happened. */
    document.addEventListener('click', function (e) {
      var closer = e.target.closest('[data-action="close-modal"], [data-action="close-idea"], .modal-close');
      if (!closer) return;
      if (!document.getElementById('idea-modal')) return;
      if (state.brief) commitOpenEdits(state.brief);
    }, true);

    /* Choosing files stages them: each needs a caption before it can be added, and
       the server will refuse one without. Staging also means a mis-picked file is
       dropped by simply not pressing Add. */
    document.addEventListener('change', function (e) {
      if (!e.target || e.target.id !== 'photos-input') return;
      if (e.target.files && e.target.files.length) stagePhotos(e.target.files);
      e.target.value = '';
    }, true);

    /* Escape closes it too, and so does clicking the backdrop. */
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (!document.getElementById('idea-modal')) return;
      if (state.brief) commitOpenEdits(state.brief);
    }, true);
    var form = $('#idea-form', modal);
    var textarea = $('#idea-text', modal);

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var idea = (textarea.value || '').trim();
      if (idea.length < 12) {
        ui.toast('Tell the Foundry a little more', 'A sentence or two is enough — what happens today, and what you think should happen instead.');
        textarea.focus();
        return;
      }
      clearTimers();
      $('#foundry-progress-note').textContent = 'Reading the idea and extracting signals.';
      $('#foundry-progress-bar').style.width = '6%';
      $('#foundry-progress-bar').style.height = '';
      $('#foundry-skeleton').innerHTML = FIELDS.map(function (f) {
        return '<span class="skeleton-line' + (f.kind === 'prose' ? ' skeleton-line--wide' : '') + '"></span>';
      }).join('');
      step('#foundry-progress');

      F.generateBrief(idea).then(function (brief) {
        state.timers.push(setTimeout(function () { renderResult(brief, true); }, 260));
        /* Persist it. Until now a submission lived only in this browser's memory,
           so nobody else could see it and a refresh lost it. This is the write
           path: the record lands on the server and gets a real code. */
        saveToServer(brief);
      }).catch(function (err) {
        ui.toast('Foundry could not structure that', err && err.message ? err.message : 'Please try again.');
        step('#foundry-intake');
      });
    });

    /* Correcting the recommended business line. The model's guess is not
       authoritative: radiation calibration is a WCM topic even though the
       keyword router reads "sensors" as drilling. The reviewer decides. */
    modal.addEventListener('change', function (e) {
      var sel = e.target && e.target.hasAttribute && e.target.hasAttribute('data-line-select') ? e.target : null;
      if (!sel) return;
      var brief = state.brief;
      if (!brief) return;
      var wasLine = brief.record.derived.suggested_business_line;
      brief.record.derived.suggested_business_line = sel.value;
      /* change fires only on a real change, but assert it rather than assume */
      if (String(wasLine == null ? '' : wasLine) !== String(sel.value)) {
        brief.record.derived.business_line_corrected = true;
      }
      /* the rationale and the Gate 1 assessment both quote the business line, so
         they must be regenerated or they keep asserting the wrong one */
      if (window.SPARKLAB_FOUNDRY_INTAKE && window.SPARKLAB_FOUNDRY_INTAKE.rebuildDerivedForLine) {
        window.SPARKLAB_FOUNDRY_INTAKE.rebuildDerivedForLine(brief);
      }
      /* re-render the field list so the Confidence badge becomes Corrected */
      renderFields(brief);
      ui.toast('Business line corrected',
        'Set to ' + sel.value + ' by the reviewer. The model\u2019s suggestion is kept as a correction, not treated as authoritative.');
    });

    modal.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-action]');
      if (!btn) return;
      var action = btn.getAttribute('data-action');
      var brief = state.brief;

      if (action === 'use-example') {
        textarea.value = 'Every morning engineers spend nearly two hours compiling reports for the ' +
          'morning meeting. I believe AI could automatically consolidate overnight data and prepare a ' +
          'draft summary.';
        textarea.focus();
        return;
      }

      if (action === 'resume-draft') {
        var drafts = readDrafts();
        var codes = Object.keys(drafts);
        var newest = codes.map(function (c) { return drafts[c]; })
          .sort(function (a, b) { return new Date(b.saved_at) - new Date(a.saved_at); })[0];
        if (!newest) return;
        var rebuilt = F._buildBrief(newest.idea_text || '');
        rebuilt.record.code = Object.keys(drafts).sort(function (a, b) {
          return new Date(drafts[b].saved_at) - new Date(drafts[a].saved_at);
        })[0];
        rebuilt.record.title = newest.title;
        rebuilt.record.title_corrected = !!newest.title_corrected;
        rebuilt.record.priority_id = newest.priority_id;
        rebuilt.record.derived = newest.derived;
        renderResult(rebuilt, false);
        step('#foundry-result');
        ui.toast('Draft resumed', 'Your corrections are back. They have not been submitted anywhere.');
        return;
      }

      if (action === 'discard-drafts') {
        try { window.sessionStorage.removeItem(DRAFT_KEY); } catch (e) {}
        var b = document.getElementById('foundry-draft-banner');
        if (b) b.hidden = true;
        ui.toast('Drafts discarded', 'The saved corrections in this browser were removed.');
        return;
      }

      if (action === 'edit-title') {
        var row = $('.spark-title-row');
        if (!row) return;
        var input = $('#spark-card-title-input');
        var openNow = row.classList.toggle('is-editing');
        btn.textContent = openNow ? 'Done' : 'Edit';
        if (input) {
          if (openNow) { input.removeAttribute('readonly'); input.focus(); input.select(); }
          else {
            input.setAttribute('readonly', 'readonly');
            var next = String(input.value || '').trim();
            if (next && brief) {
              brief.record.title = next;
              brief.record.title_corrected = true;
              pushEdits(brief);
              $('#spark-card-h').textContent = next;
            }
          }
        }
        return;
      }

      if (action === 'pick') {
        /* toggle the closed-vocabulary picker for this field */
        var key = btn.getAttribute('data-field');
        var picker = document.querySelector('.foundry-picker[data-picker="' + key + '"]');
        var open = picker && picker.hidden;
        /* only one picker at a time */
        Array.prototype.forEach.call(document.querySelectorAll('.foundry-picker'), function (el) { el.hidden = true; });
        Array.prototype.forEach.call(document.querySelectorAll('[data-action="pick"]'), function (el) { el.setAttribute('aria-expanded', 'false'); });
        if (picker) {
          picker.hidden = !open;
          btn.setAttribute('aria-expanded', String(open));
        }
        return;
      }

      if (action === 'choose') {
        var ckey = btn.getAttribute('data-field');
        var cval = btn.getAttribute('data-value');
        var current = state.brief;
        if (!current) return;

        /* What the field held before this click. Needed because selecting the
           value a field already has is not a correction: marking it as one tells
           the next reader a human disagreed with the engine when nobody changed
           anything. Opening a dropdown is not an edit. */
        var before;
        if (ckey === 'strategic_alignment') {
          before = current.record.priority_id;
          /* stored as a key, displayed as a label */
          var mapped = ALIGNMENT_KEYS[cval] || cval;
          current.record.priority_id = mapped;
          current.record.derived.strategic_alignment = mapped;
        } else if (ckey === 'suggested_business_line') {
          before = current.record.derived.suggested_business_line;
          current.record.derived.suggested_business_line = cval;
        } else if (ckey === 'suggested_stage') {
          before = current.record.derived.suggested_stage;
          current.record.derived.suggested_stage = cval;
        } else {
          before = current.record.derived[ckey];
          current.record.derived[ckey] = cval;
        }

        var after = ckey === 'strategic_alignment' ? current.record.priority_id
          : current.record.derived[ckey];
        /* The picker already marks the option the field currently holds with
           `is-current`, and that marker is authoritative: comparing key against
           label is exactly the ambiguity that produced a false correction. */
        var isChange = !btn.classList.contains('is-current') &&
          String(before == null ? '' : before) !== String(after == null ? '' : after);

        if (!isChange) {
          renderFields(current);
          persist(current);
          ui.toast('No change', labelFor(ckey) + ' was already "' + cval + '".');
          return;
        }

        current.record.derived.field_corrections = current.record.derived.field_corrections || {};
        current.record.derived.field_corrections[ckey] = true;
        if (ckey === 'suggested_business_line') current.record.derived.business_line_corrected = true;
        renderFields(current);
        persist(current);
        ui.toast('Field corrected', labelFor(ckey) + ' set to "' + cval + '" by the submitter.');
        return;
      }

      /* The title is generated from the description, and the generator sometimes
         misses the point of the idea. The submitter must be able to rename it. */
      /* Deliberately a different action from the Review Pack's `edit-title`, which
         is handled above and would otherwise intercept this click and return. */
      if (action === 'edit-record-title') {
        var row = document.getElementById('foundry-title-row');
        if (!row || !brief) return;
        var finish = row.querySelector('[data-editing="1"]');
        if (finish) {
          var input = document.getElementById('foundry-title-input');
          var next = (input && input.value || '').trim();
          if (!next) { ui.toast('Title not saved', 'A title cannot be empty.'); return; }
          var changed = next !== brief.record.title;
          brief.record.title = next;
          if (changed) brief.record.title_corrected = true;
          /* the Review Pack shows the same title, so keep the two in step */
          var cardH = document.getElementById('spark-card-h');
          if (cardH) cardH.textContent = next;
          var cardInput = document.getElementById('spark-card-title-input');
          if (cardInput) cardInput.value = next;
          /* The editor replaced the heading, so restore the row before
             renderResult tries to write into #foundry-record-title. */
          var titleRow = document.getElementById('foundry-title-row');
          if (titleRow) {
            titleRow.innerHTML = '<h2 class="modal-title" id="foundry-record-title"></h2>' +
              '<button class="foundry-adjust" type="button" data-action="edit-record-title">Edit title</button>';
          }
          persist(brief);
          renderResult(brief, false);
          ui.toast(changed ? 'Title corrected' : 'No change',
            changed ? 'Saved as \u201c' + next + '\u201d.' : 'The title was already \u201c' + next + '\u201d.');
        } else {
          row.innerHTML = '<input class="foundry-title-input" id="foundry-title-input" maxlength="120" ' +
            'aria-label="Innovation Record title" value="' + ui.esc(brief.record.title) + '" />' +
            '<button class="foundry-adjust" type="button" data-action="edit-record-title" data-editing="1">Done</button>';
          var el = document.getElementById('foundry-title-input');
          if (el) { el.focus(); el.select(); }
        }
        return;
      }

      if (action === 'edit-stat') {
        var si = document.querySelector('[data-stat-field="' + btn.getAttribute('data-field') + '"]');
        if (!si) return;
        var wasReadonly = si.hasAttribute('readonly');
        if (wasReadonly) { si.removeAttribute('readonly'); si.focus(); si.select(); btn.textContent = 'Done'; }
        else {
          si.setAttribute('readonly', 'readonly');
          btn.textContent = 'Edit';
          if (state.brief) {
            state.brief.record.derived[btn.getAttribute('data-field')] = si.value;
            state.brief.record.derived.field_corrections = state.brief.record.derived.field_corrections || {};
            state.brief.record.derived.field_corrections[btn.getAttribute('data-field')] = true;
            persist(state.brief);
            pushEdits(state.brief);
          }
        }
        return;
      }

      if (action === 'adjust') {
        var wrap = btn.closest('.foundry-field');
        var ta = $('textarea', wrap);
        if (!ta) return;
        var editing = !ta.hasAttribute('readonly');
        if (editing) {
          ta.setAttribute('readonly', 'readonly');
          btn.textContent = 'Adjust';
          wrap.classList.remove('is-adjusting');
          /* keep the edited wording on the record, mark it, and persist it */
          if (brief) {
            var fkey = btn.getAttribute('data-field');
            brief.record.derived[fkey] = ta.value;
            brief.record.derived.field_corrections = brief.record.derived.field_corrections || {};
            brief.record.derived.field_corrections[fkey] = true;
            wrap.classList.add('is-corrected');
            persist(brief);
            pushEdits(brief);
          }
        } else {
          ta.removeAttribute('readonly');
          btn.textContent = 'Done';
          wrap.classList.add('is-adjusting');
          ta.focus();
        }
        return;
      }

      if (action === 'move-to-sandbox') {
        if (!brief) return;
        /* hands over to the Sandbox Admission workflow; Foundry and Gate 1 are
           left untouched, and no approval is implied by the hand-off. */
        if (window.SPARKLAB_SANDBOX_UI) {
          ui.toast('Moving to Sandbox', brief.record.code + ' · define the pilot before resources are committed.');
          window.SPARKLAB_SANDBOX_UI.open(brief.record);
        }
        return;
      }
      if (action === 'request-clarification') {
        if (!brief) return;
        ui.toast('Clarification requested',
          'A focused question is being sent back on ' + brief.record.code +
          '. The idea stays in Foundry until it is answered.');
        return;
      }
      if (action === 'keep-in-foundry') {
        if (!brief) return;
        ui.toast('Kept in Foundry',
          brief.record.code + ' remains in Foundry for further validation. No experiment is committed.');
        return;
      }
      if (action === 'detailed-brief') {
        if (brief) commitOpenEdits(brief);
        if (!brief) return;
        btn.disabled = true;
        F.generateDetailedBrief(brief).then(function (sp) {
          renderSixPager(sp);
          saveSixPager(brief, sp);
        }).catch(function () {
          ui.toast('Detailed brief unavailable', 'The provider did not return a six-pager.');
        }).then(function () { btn.disabled = false; });
        return;
      }

      if (action === 'back-to-intake') {
        /* The textarea was never cleared, so returning to the step gives them their own
           words back. That was the gap: once the brief was generated there was no way to
           revise the paragraph that produced it. */
        step('#foundry-intake');
        var ta = $('#idea-text');
        if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
        return;
      }

      /* Submit is the step that puts the record in the queue. It used to be a button


         labelled Submit that closed the window and left the record a draft - the one thing


         a reviewer would never notice until nothing appeared in the queue. */


      if (action === 'submit-to-foundry') {


        var rec = state.brief && state.brief.record;


        if (!rec || !rec.code) return;


        fetch('./api/v1/records/' + encodeURIComponent(rec.code), {


          method: 'PATCH',


          headers: { 'content-type': 'application/json' },


          body: JSON.stringify({ status: 'active' })


        }).then(function (r) { return r.json().then(function (b) { return { ok: r.ok, body: b }; }); })


          .then(function (res) {


            if (!res.ok) {


              ui.toast('Could not submit', (res.body && (res.body.detail || res.body.error)) || 'the record refused it');


              return;


            }


            state.brief.record = res.body.record || state.brief.record;


            ui.toast('Submitted', rec.code + ' is in the Foundry queue for scoring.');


            var closer = document.querySelector('[data-action="close-modal"]');


            if (closer) closer.click();


          });


        return;


      }



      /* Cancel is not Close. Closing keeps a draft that nobody is going to submit; cancelling




         says so, and takes it out of the queue without deleting the fact that it existed. */




      if (action === 'cancel-idea') {




        var draft = state.brief && state.brief.record;




        var close = function () {




          var closer = document.querySelector('.modal [data-action="close-modal"]');




          if (closer) closer.click();




        };




        if (!draft || !draft.code) { close(); return; }




        fetch('./api/v1/records/' + encodeURIComponent(draft.code), {




          method: 'PATCH',




          headers: { 'content-type': 'application/json' },




          body: JSON.stringify({ status: 'discarded' })




        }).then(function (r) { return r.json().then(function (b) { return { ok: r.ok, body: b }; }); })




          .then(function (res) {




            if (!res.ok) {




              ui.toast('Could not cancel', (res.body && (res.body.detail || res.body.error)) || 'the record refused it');




              return;




            }




            ui.toast('Cancelled', draft.code + ' was discarded. It is not waiting for anyone.');




            close();




          });




        return;




      }





      if (action === 'view-spark-card') {
        if (!brief) return;
        sparkCard(brief);
        step('#foundry-sparkcard-view');
        return;
      }
      if (action === 'back-to-brief') { step('#foundry-result'); return; }
      if (action === 'jump-photos') {
        var pb = document.getElementById('photos-block');
        if (pb) {
          pb.scrollIntoView({ behavior: 'smooth', block: 'center' });
          var inp = document.getElementById('photos-input');
          if (inp) setTimeout(function () { inp.click(); }, 350);
        }
        return;
      }
      if (action === 'add-photo') { addPhoto(e.target.closest('[data-action="add-photo"]')); return; }
      if (action === 'remove-photo') { removePhoto(e.target.getAttribute('data-id')); return; }
      if (action === 'add-tenet') { addTenet(); return; }
      if (action === 'remove-tenet') { removeTenet(parseInt(e.target.getAttribute('data-index'), 10)); return; }
      if (action === 'print-brief') { window.print(); return; }



      /* close-modal is handled globally by app.js */
    });
  }

  /* Offer back any draft the submitter did not finish. Silent data loss is the one
     thing that makes an edit affordance worthless. */
  function offerDrafts() {
    var drafts = readDrafts();
    var codes = Object.keys(drafts);
    if (!codes.length) return;
    var latest = codes.map(function (c) { return drafts[c]; })
      .filter(function (d) { return d && d.saved_at; })
      .sort(function (a, b) { return new Date(b.saved_at) - new Date(a.saved_at); })[0];
    if (!latest) return;
    var banner = document.getElementById('foundry-draft-banner');
    if (!banner) return;
    banner.hidden = false;
    banner.innerHTML =
      '<span class="draft-text"><strong>' + ui.esc(latest.title || 'An earlier submission') + '</strong> — ' +
      'you have unsaved corrections from ' +
      ui.esc(new Date(latest.saved_at).toLocaleString('en-US', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) +
      '. They are kept in this browser only.</span>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-action="resume-draft">Resume</button>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-action="discard-drafts">Discard</button>';
  }

  function boot() { init(); offerDrafts(); }
  if (ui.iconsReady && ui.iconsReady.then) ui.iconsReady.then(boot, boot);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* exposed for the verification suite */
  window.SPARKLAB_FOUNDRY_UI = { state: state, FIELDS: FIELDS };
})();
