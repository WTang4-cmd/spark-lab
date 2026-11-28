/* ============================================================================
   Spark Lab — Administration: governance configuration
   ----------------------------------------------------------------------------
   Architecture §2.2: /app/admin/gates — "Gate definitions & scoring weights",
   and /app/admin/taxonomy — "Domains, categories, tags, priorities".

   WHY THIS EXISTS
     The governance knobs that the architecture says must be configurable were
     hardcoded in the engines: Gate 1 dimension weights, the Gate 2 admission
     window and SLA, and the display names of the portfolio axes. An admin
     surface that does not actually feed the engines would be theatre, so this
     module is the single source for those values and the engines read from it.

   AN IMPORTANT DISTINCTION, STATED PLAINLY
     Gate 1 grades each dimension High/Medium/Low by explicit RULE, not by
     computing a weighted score. So the weights do NOT change the grades.
     What they change is stated priority — which dimension carries most weight
     in a reviewer's reading — and they are retained for the internal reasoning
     model. The admin UI says this rather than implying the weights re-grade
     anything. (Architecture §Gate-1 also forbids ever displaying a numeric score.)

   Every write is appended to an audit trail: §5.2 and §7.4 both require that a
   change to how the system judges things is attributable to a person.
   ========================================================================== */
(function () {
  'use strict';

  var CONFIG_KEY = 'sparklab.admin.config.v1';
  var AUDIT_KEY = 'sparklab.admin.audit.v1';

  /* ------------------------------------------------------- defaults -------- */
  /* Derived from the engines' own current constants, so the admin surface can
     never drift from what the code actually does at first run. */
  /* The five Gate 1 dimensions and their weights. This is the authoritative
     definition: the Foundry engine reads its weights from here, so the admin
     surface cannot drift from what the engine actually does. */
  var GATE1_DIMENSIONS = [
    { key: 'strategic_alignment', label: 'Strategic Alignment', weight: 0.30, question: 'How strongly does this support Spark Lab strategy?' },
    { key: 'business_value',      label: 'Business Value',      weight: 0.25, question: 'If successful, how valuable would this be?' },
    { key: 'feasibility',         label: 'Feasibility',         weight: 0.20, question: 'Can this realistically be executed within 6 months?' },
    { key: 'scalability',         label: 'Scalability',         weight: 0.15, question: 'How broadly could this solution be reused?' },
    { key: 'evidence_quality',    label: 'Evidence Quality',    weight: 0.10, question: 'How strong is the evidence supporting the idea?' }
  ];

  function defaults() {
    return {
      gate1_weights: GATE1_DIMENSIONS.map(function (d) {
        return { key: d.key, label: d.label, weight: d.weight, question: d.question };
      }),
      /* Gate 1 review (I2). The panel is TDM + BLM + D&A Lead, one of whom must be
         the D&A Lead. Configurable so the quorum can change without a code change. */
      /* The assignment matrix decides who scores, so no seat is mandatory. This matches
         gate1-review.js's DEFAULTS; when the two disagreed the admin page claimed a setting
         the scoring code did not have. */
      gate1_review: { required_scores: 3, require_sme: false },
      gate2: {
        /* §7.2: the prioritised stage carries a 10-day decision SLA */
        sla_days: 10,
        /* §7.3: "Can we test this in 6 weeks?" */
        admission_window_weeks: 6,
        /* beyond the window by this much is a marginal overrun the owner judges */
        marginal_overrun_weeks: 8
      },
      axes: {
        business_lines: (window.SPARKLAB_CATALOG && window.SPARKLAB_CATALOG.BUSINESS_LINES)
          ? window.SPARKLAB_CATALOG.BUSINESS_LINES.slice() : [],
        alignments: (window.SPARKLAB_CATALOG && window.SPARKLAB_CATALOG.ALIGNMENTS)
          ? window.SPARKLAB_CATALOG.ALIGNMENTS.map(function (a) { return { key: a.key, label: a.label, note: a.note }; })
          : []
      }
    };
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* The server is the source. Every page is served `window.__SPARKLAB_SETTINGS__`
     by the same code that enforces the rule, so a weight shown here is a weight in
     force - not a browser copy that may be a version behind. Session storage is
     kept only as a fallback for opening the files off disk, where nothing served
     them. */
  function serverSettings() {
    var injected = window.__SPARKLAB_SETTINGS__;
    return injected && injected.gate ? injected.gate : null;
  }

  function readConfig() {
    var base = defaults();

    /* A change made in this tab wins until the server confirms or refuses it: the
       engines on this page read synchronously, and making them wait for a network
       round trip would mean either a flash of the old rule or a second render.
       `discardLocal()` is what happens when the server refuses. */
    var local = null;
    try {
      var rawLocal = window.sessionStorage.getItem(CONFIG_KEY);
      local = rawLocal ? JSON.parse(rawLocal) : null;
    } catch (e) { local = null; }
    if (local) return merge(base, local);

    var fromServer = serverSettings();
    if (fromServer) {
      var merged = clone(base);
      if (fromServer.gate1_weights && fromServer.gate1_weights.length) {
        merged.gate1_weights = base.gate1_weights.map(function (d) {
          var s = fromServer.gate1_weights.filter(function (x) { return x && x.key === d.key; })[0];
          return s && isFinite(Number(s.weight))
            ? { key: d.key, label: d.label, question: d.question, weight: Number(s.weight) }
            : d;
        });
      }
      if (fromServer.gate1_review) {
        var rsS = Number(fromServer.gate1_review.required_scores);
        if (isFinite(rsS) && rsS >= 1) merged.gate1_review.required_scores = rsS;
        if (fromServer.gate1_review.require_sme !== undefined) {
          merged.gate1_review.require_sme = !!fromServer.gate1_review.require_sme;
        }
      }
      if (fromServer.gate2) {
        ['sla_days', 'admission_window_weeks', 'marginal_overrun_weeks'].forEach(function (k) {
          var v = Number(fromServer.gate2[k]);
          if (isFinite(v) && v > 0) merged.gate2[k] = v;
        });
      }
      return merged;
    }

    return base;

  }

  /* merge, so a config written by an older version still loads */
  function merge(base, stored) {
    var out = clone(base);
    if (stored.gate1_weights && stored.gate1_weights.length) {
      out.gate1_weights = base.gate1_weights.map(function (d) {
        var s = stored.gate1_weights.filter(function (x) { return x.key === d.key; })[0];
        return s ? { key: d.key, label: d.label, question: d.question, weight: s.weight } : d;
      });
    }
    if (stored.gate1_review) {
      var rs = Number(stored.gate1_review.required_scores);
      if (isFinite(rs) && rs >= 1) out.gate1_review.required_scores = rs;
      if (stored.gate1_review.require_sme !== undefined) out.gate1_review.require_sme = !!stored.gate1_review.require_sme;
    }
    if (stored.gate2) {
      ['sla_days', 'admission_window_weeks', 'marginal_overrun_weeks'].forEach(function (k) {
        var v = Number(stored.gate2[k]);
        if (isFinite(v) && v > 0) out.gate2[k] = v;
      });
    }
    if (stored.axes) {
      if (stored.axes.business_lines && stored.axes.business_lines.length) {
        out.axes.business_lines = stored.axes.business_lines.slice();
      }
      if (stored.axes.alignments && stored.axes.alignments.length) {
        out.axes.alignments = out.axes.alignments.map(function (a) {
          var s = stored.axes.alignments.filter(function (x) { return x.key === a.key; })[0];
          return s ? { key: a.key, label: String(s.label || a.label), note: a.note } : a;
        });
      }
    }
    return out;
  }

  /* The tab's overlay is removed when the server refuses: leaving it would show a
     rule that is not in force, which is the bug this whole change is about. */
  function discardLocal() {
    try { window.sessionStorage.removeItem(CONFIG_KEY); } catch (e) {}
  }

  function writeConfig(cfg) {
    try { window.sessionStorage.setItem(CONFIG_KEY, JSON.stringify(cfg)); } catch (e) {}
  }

  /* Writing to the server, and the one place that knows how. Called by apply()
     and reset() after they have computed what the new configuration is. The
     injected object is updated on success, so the same tab renders the new rule
     without a reload - and any other page it navigates to is served fresh anyway. */
  var pendingSave = null;
  function persist(config) {
    var body = {
      settings: {
        gate: {
          gate1_weights: config.gate1_weights,
          gate1_review: config.gate1_review,
          gate2: config.gate2
        }
      }
    };
    pendingSave = fetch('./api/v1/settings', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (json) {
        if (!res.ok) {
          var err = new Error((json && (json.detail || (json.problems || []).join(' · '))) || ('HTTP ' + res.status));
          err.status = res.status;
          throw err;
        }
        window.__SPARKLAB_SETTINGS__ = { gate: json.settings.gate, six_pager: json.settings.six_pager };
        writeConfig(config);
        return json;
      });
    });
    return pendingSave;
  }

  /* ------------------------------------------------------------- audit ----- */
  function readAudit() {
    try {
      var raw = window.sessionStorage.getItem(AUDIT_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) { return []; }
  }
  function appendAudit(entries) {
    if (!entries || !entries.length) return;
    var log = readAudit();
    var at = new Date().toISOString();
    entries.forEach(function (e) {
      log.push({
        at: at,
        area: e.area,
        field: e.field,
        from: e.from,
        to: e.to,
        changed_by: e.changed_by || null
      });
    });
    try { window.sessionStorage.setItem(AUDIT_KEY, JSON.stringify(log)); } catch (e2) {}
  }

  /* --------------------------------------------------------- validation ---- */
  function validateGate1(weights) {
    var problems = [];
    if (!weights || !weights.length) return { ok: false, problems: ['no dimensions configured'] };
    var sum = weights.reduce(function (s, w) { return s + Number(w.weight || 0); }, 0);
    weights.forEach(function (w) {
      var v = Number(w.weight);
      if (!isFinite(v) || v < 0) problems.push(w.label + ' must be a non-negative number');
    });
    /* allow a tiny float tolerance, reject anything a person would call wrong */
    if (Math.abs(sum - 1) > 0.0001) {
      problems.push('weights must total 100% — they currently total ' + Math.round(sum * 1000) / 10 + '%');
    }
    return { ok: problems.length === 0, sum: sum, problems: problems };
  }

  function validateGate1Review(g) {
    var problems = [];
    var n = Number(g.required_scores);
    if (!isFinite(n) || n < 1) problems.push('the required number of scores must be at least 1');
    /* I2 says ">=3 scores"; lowering it below 3 changes the invariant, so it is
       flagged rather than silently accepted. */
    if (isFinite(n) && n < 3) problems.push('I2 requires at least 3 scores — changing this changes the invariant, not just a setting');
    return { ok: problems.length === 0, problems: problems };
  }

  function validateGate2(g) {
    var problems = [];
    ['sla_days', 'admission_window_weeks', 'marginal_overrun_weeks'].forEach(function (k) {
      var v = Number(g[k]);
      if (!isFinite(v) || v <= 0) problems.push(k.replace(/_/g, ' ') + ' must be a positive number');
    });
    if (Number(g.marginal_overrun_weeks) < Number(g.admission_window_weeks)) {
      problems.push('the marginal overrun must be at or beyond the admission window');
    }
    return { ok: problems.length === 0, problems: problems };
  }

  /* ----------------------------------------------------------- apply ------- */
  /* Apply a change. Every field that moved is written to the audit trail.
     Returns { ok, problems, applied } — the caller decides how to report it. */
  function apply(patch, changedBy) {
    var before = readConfig();
    var next = clone(before);
    var entries = [];

    if (patch.gate1_weights) {
      var byKey = {};
      patch.gate1_weights.forEach(function (w) { byKey[w.key] = w.weight; });
      next.gate1_weights = next.gate1_weights.map(function (d) {
        if (!(d.key in byKey)) return d;
        var v = Number(byKey[d.key]);
        if (v !== d.weight) {
          entries.push({ area: 'gate1', field: d.label + ' weight', from: d.weight, to: v, changed_by: changedBy });
        }
        return { key: d.key, label: d.label, question: d.question, weight: v };
      });
    }

    if (patch.gate1_review) {
      if ('required_scores' in patch.gate1_review) {
        var rs = Number(patch.gate1_review.required_scores);
        if (rs !== next.gate1_review.required_scores) {
          entries.push({ area: 'gate1', field: 'required panel scores', from: next.gate1_review.required_scores, to: rs, changed_by: changedBy });
        }
        next.gate1_review.required_scores = rs;
      }
      if ('require_sme' in patch.gate1_review) {
        var sme = !!patch.gate1_review.require_sme;
        if (sme !== next.gate1_review.require_sme) {
          entries.push({ area: 'gate1', field: 'domain SME required', from: next.gate1_review.require_sme, to: sme, changed_by: changedBy });
        }
        next.gate1_review.require_sme = sme;
      }
    }

    if (patch.gate2) {
      ['sla_days', 'admission_window_weeks', 'marginal_overrun_weeks'].forEach(function (k) {
        if (!(k in patch.gate2)) return;
        var v = Number(patch.gate2[k]);
        if (v !== next.gate2[k]) {
          entries.push({ area: 'gate2', field: k.replace(/_/g, ' '), from: next.gate2[k], to: v, changed_by: changedBy });
        }
        next.gate2[k] = v;
      });
    }

    if (patch.axes && patch.axes.alignments) {
      var byAlign = {};
      patch.axes.alignments.forEach(function (a) { byAlign[a.key] = a.label; });
      next.axes.alignments = next.axes.alignments.map(function (a) {
        var label = byAlign[a.key];
        if (label && label !== a.label) {
          entries.push({ area: 'taxonomy', field: a.label + ' display name', from: a.label, to: label, changed_by: changedBy });
          return { key: a.key, label: label, note: a.note };
        }
        return a;
      });
    }

    var v1 = validateGate1(next.gate1_weights);
    var vR = validateGate1Review(next.gate1_review);
    var v2 = validateGate2(next.gate2);
    if (!v1.ok || !vR.ok || !v2.ok) {
      return { ok: false, problems: v1.problems.concat(vR.problems).concat(v2.problems), applied: [] };
    }

    /* Local first, server second. The local write is what the caller reads back
       from inside this call; the server write is what makes the rule real. If the
       server refuses, the caller is told through the returned promise. */
    writeConfig(next);
    appendAudit(entries);
    return { ok: true, problems: [], applied: entries, save: persist(next) };
  }

  function reset(changedBy) {
    try { window.sessionStorage.removeItem(CONFIG_KEY); } catch (e) {}
    appendAudit([{ area: 'all', field: 'configuration', from: 'custom', to: 'defaults', changed_by: changedBy }]);
    var restored = defaults();
    return {
      config: restored,
      applied: [{ area: 'all', field: 'configuration', from: 'custom', to: 'defaults', changed_by: changedBy }],
      save: persist(restored)
    };
  }

  /* ----------------------------------------------------- engine readers ---- */
  /* The engines call these instead of using their own constants. */
  function gate1Weights() { return readConfig().gate1_weights; }
  function gate2Config() { return readConfig().gate2; }
  function gate1ReviewConfig() { return readConfig().gate1_review; }
  function alignmentLabelFor(key) {
    var a = readConfig().axes.alignments.filter(function (x) { return x.key === key; })[0];
    return a ? a.label : key;
  }
  function businessLines() { return readConfig().axes.business_lines.slice(); }

  window.SPARKLAB_ADMIN = {
    CONFIG_KEY: CONFIG_KEY, AUDIT_KEY: AUDIT_KEY, GATE1_DIMENSIONS: GATE1_DIMENSIONS,
    defaults: defaults, readConfig: readConfig, apply: apply, reset: reset,
    validateGate1: validateGate1, validateGate2: validateGate2,
    readAudit: readAudit,
    gate1Weights: gate1Weights, gate2Config: gate2Config, gate1ReviewConfig: gate1ReviewConfig,
    persist: persist, serverSettings: serverSettings, discardLocal: discardLocal,
    validateGate1Review: validateGate1Review,
    alignmentLabelFor: alignmentLabelFor, businessLines: businessLines
  };
})();
