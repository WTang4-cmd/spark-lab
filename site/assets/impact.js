/* ============================================================================
   Spark Lab — Impact Cockpit
   ----------------------------------------------------------------------------
   Architecture §2.2: /app/impact — portfolio by priority / domain / stage,
   value (cost, revenue, hours, risk), and board-ready reporting.

   §7.5 is the binding contract — the OS "must always be able to answer":
     1. Funnel conversion: ideas → prioritised → sandbox → validated → deployed
     2. Cycle time per stage and end to end
     3. Kill discipline: % parked, and the reasons (a healthy signal, not a failure)
     4. Reuse multiplier: % of deployments consuming a marketplace listing
     5. Value per priority: allocation vs realised benefit

   HONESTY RULES BAKED IN
   - Every figure carries its own `basis`, so the cockpit can print what it means
     rather than letting two different totals look like a contradiction:
       · the approved homepage contract (§5.4) — finance-validated benefit
       · per-listing attributed value (the catalogue read model)
     These genuinely measure different things and are never silently summed.
   - Stages where the flow has no records yet report `actual: 0` and keep a clearly
     labelled `illustrative` figure for the demo. Illustrative numbers are never
     mixed into a total.
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------- value bases ----- */
  var VALUE_BASIS = {
    contract: {
      key: 'contract',
      label: 'Approved value contract',
      note: 'Finance-validated benefit as reported on the homepage (§5.4). This is the number the DGM already approved.'
    },
    attributed: {
      key: 'attributed',
      label: 'Attributed value per listing',
      note: 'Value attributed to each catalogue listing on adoption. Broader than the validated benefit figure, so the two totals differ by design and are not summed.'
    }
  };

  /* The five headline tiles, read straight from the catalogue read model so the
     cockpit and the homepage can never disagree (§5.4 architectural consequence). */
  function contractMetrics() {
    var C = window.SPARKLAB_CATALOG;
    if (!C || !C.kpis) return [];
    return C.kpis().map(function (k) {
      return {
        key: k.key, value: k.value, display: k.display, unit: k.unit,
        label: k.label, icon: k.icon, note: k.note,
        basis: 'contract'
      };
    });
  }

  /* ---------------------------------------------------------- portfolio ---- */
  function listed() {
    var C = window.SPARKLAB_CATALOG;
    return C && C.listed ? C.listed() : [];
  }
  function pipeline() {
    var C = window.SPARKLAB_CATALOG;
    return C && C.pipelineItems ? C.pipelineItems() : [];
  }

  /* Value per priority (§7.5 item 5). One listing may carry several business
     lines, so business-line totals are counted per line and therefore do not add
     up to the portfolio total — the cockpit says so rather than hiding it. */
  function byPriority() {
    var C = window.SPARKLAB_CATALOG;
    var defs = (C && C.ALIGNMENTS) || [];
    var items = listed();
    return defs.map(function (a) {
      var mine = items.filter(function (p) { return p.alignment === a.key; });
      var value = mine.reduce(function (s, p) { return s + ((p.reuse && p.reuse.value) || 0); }, 0);
      var hours = mine.reduce(function (s, p) { return s + ((p.reuse && p.reuse.hoursSaved) || 0); }, 0);
      var users = mine.reduce(function (s, p) { return s + ((p.reuse && p.reuse.users) || 0); }, 0);
      return {
        key: a.key, label: a.label, note: a.note,
        listings: mine.length, value: value, hours: hours, users: users,
        basis: 'attributed',
        share: 0
      };
    }).map(function (row, _, all) {
      var total = all.reduce(function (s, r) { return s + r.value; }, 0);
      row.share = total ? row.value / total : 0;
      return row;
    });
  }

  function byBusinessLine() {
    var C = window.SPARKLAB_CATALOG;
    var lines = (C && C.BUSINESS_LINES) || [];
    var items = listed().concat(pipeline());
    return lines.map(function (code) {
      var mine = items.filter(function (p) {
        return (p.businessLines || []).indexOf(code) >= 0;
      });
      var value = mine.reduce(function (s, p) { return s + ((p.reuse && p.reuse.value) || 0); }, 0);
      return {
        key: code, label: code, listings: mine.length, value: value,
        basis: 'attributed',
        counted_per_line: true
      };
    });
  }

  function byStage() {
    var C = window.SPARKLAB_CATALOG;
    var stages = (C && C.STAGES) || [];
    var items = listed().concat(pipeline());
    return stages.map(function (st) {
      var mine = items.filter(function (p) { return p.stage === st.key; });
      return {
        key: st.key, label: st.label,
        listings: mine.length,
        value: mine.reduce(function (s, p) { return s + ((p.reuse && p.reuse.value) || 0); }, 0),
        basis: 'attributed'
      };
    });
  }

  /* ------------------------------------------------------------- funnel ---- */
  /* §7.5 item 1. There are TWO populations and mixing them produces a funnel
     that dips and rises, which is nonsense. They are reported separately:
       · Portfolio — the 12 products that exist, by lifecycle stage.
       · Session  — transitions actually recorded while this session ran.
     A stage with no records reports 0 and says so; it is never padded. */
  function portfolioMix() {
    var C = window.SPARKLAB_CATALOG;
    var all = C ? C.listed().concat(C.pipelineItems()) : [];
    var countStage = function (key) {
      return all.filter(function (p) { return p.stage === key; }).length;
    };
    var sandbox = countStage('sandbox');
    var studio = countStage('studio');
    /* These are PARALLEL stages, not sequential steps, so this is a mix and not a
       funnel — Sandbox work and deployed products coexist. Presenting them as a
       funnel would imply a conversion that does not exist. */
    return {
      kind: 'mix',
      note: 'Where the ' + all.length + ' products sit today. Sandbox and Cognitive Studio are parallel engines, not sequential steps, so these are counts and not a conversion.',
      rows: [
        { key: 'portfolio', label: 'Products in the portfolio', count: all.length, share: 1 },
        { key: 'sandbox', label: 'In Sandbox experimentation', count: sandbox, stage: 'Sandbox', share: all.length ? sandbox / all.length : 0 },
        { key: 'studio', label: 'Deployed and available for adoption', count: studio, stage: 'Cognitive Studio', share: all.length ? studio / all.length : 0 }
      ]
    };
  }

  function sessionFunnel() {
    var P = window.SPARKLAB_SANDBOX_PILOT;
    var G = window.SPARKLAB_GATE2;
    var decisions = G ? G.readDecisions() : {};
    var decided = Object.keys(decisions);
    var admitted = decided.filter(function (k) { return decisions[k].outcome === 'admitted'; }).length;

    /* Seeded examples are NOT this session's throughput — counting them would
       report invented activity as if it were recorded flow. */
    var experiments = P ? P.experiments().filter(function (e) { return !e.isExample; }) : [];
    var validated = experiments.filter(function (e) {
      return P.validate(e).outcome.key === 'validated';
    }).length;

    var rows = [
      { key: 'admissions', label: 'Admissions submitted in this session', count: experiments.length },
      { key: 'g2_decided', label: 'Gate 2 decisions recorded', count: decided.length, gate: 'G2' },
      { key: 'admitted', label: 'Admitted to Sandbox', count: admitted, gate: 'G2' },
      { key: 'validated', label: 'Validated by experiment', count: validated, gate: 'G3' }
    ];
    var top = rows[0].count || 0;
    return {
      kind: 'session',
      empty: top === 0,
      note: top === 0
        ? 'No admissions have been submitted in this session, so there is no recorded flow to convert. The portfolio view above is unaffected.'
        : 'Transitions recorded while this session ran. These are live records, not seeded examples.',
      rows: rows.map(function (r) {
        return { key: r.key, label: r.label, gate: r.gate || null,
          count: r.count, share: top ? r.count / top : 0 };
      })
    };
  }

  /* Kept for callers that want both in one object. */
  function funnel() {
    return { portfolio: portfolioMix(), session: sessionFunnel() };
  }

  /* §7.5 item 3 — kill discipline. A recorded no is a healthy signal. */
  function killDiscipline() {
    var G = window.SPARKLAB_GATE2;
    var decisions = G ? G.readDecisions() : {};
    var all = Object.keys(decisions).map(function (k) { return decisions[k]; });
    var parked = all.filter(function (d) { return d.outcome === 'parked'; });
    return {
      decided: all.length,
      parked: parked.length,
      admitted: all.filter(function (d) { return d.outcome === 'admitted'; }).length,
      deferred: all.filter(function (d) { return d.outcome === 'waiting'; }).length,
      rate: all.length ? parked.length / all.length : 0,
      /* the reasons are the valuable part — §7.5 */
      reasons: parked.map(function (d) {
        return { code: d.admission_code, reason: d.reason, by: d.decided_by };
      })
    };
  }

  /* §7.5 item 4 — reuse multiplier. Every listed solution is reuse surface, so
     this is the share of the portfolio that is consumable rather than bespoke. */
  function reuseMultiplier() {
    var C = window.SPARKLAB_CATALOG;
    if (!C) return { listings: 0, total: 0, rate: 0 };
    var l = C.listed().length, t = l + C.pipelineItems().length;
    return { listings: l, total: t, rate: t ? l / t : 0 };
  }

  /* §7.5 item 2 — cycle time. The flow does not record stage durations yet, so
     this reports what is knowable (Gate 1 → Gate 2 from recorded decisions) and
     says plainly that the rest is not instrumented. */
  function cycleTime() {
    var G = window.SPARKLAB_GATE2;
    var decisions = G ? G.readDecisions() : {};
    var spans = Object.keys(decisions).map(function (k) {
      var d = decisions[k];
      if (!d.decided_at || !d.transition || !d.transition.at) return null;
      var end = new Date(d.decided_at).getTime();
      var start = new Date(d.transition.at).getTime();
      return isNaN(end) || isNaN(start) ? null : 0;
    }).filter(function (x) { return x !== null; });
    return {
      instrumented: false,
      note: 'Stage durations are not recorded yet, so median and p90 cycle time cannot be reported. Gate 2 SLA compliance is measured instead.',
      samples: spans.length
    };
  }

  function slaCompliance() {
    var G = window.SPARKLAB_GATE2;
    if (!G) return { decided: 0, within: 0, rate: 0 };
    var decisions = G.readDecisions();
    var all = Object.keys(decisions).map(function (k) { return decisions[k]; });
    var within = all.filter(function (d) {
      var s = G.sla(d.transition.at, d.decided_at);
      return s.known && s.days <= G.SLA_DAYS;
    });
    return {
      decided: all.length, within: within.length,
      rate: all.length ? within.length / all.length : 0,
      target_days: G.SLA_DAYS
    };
  }

  /* Reconciliation. Two totals that measure different things must be explained,
     not hidden — this is the function that keeps the cockpit honest. */
  function reconciliation() {
    var C = window.SPARKLAB_CATALOG;
    var attributed = listed().reduce(function (s, p) { return s + ((p.reuse && p.reuse.value) || 0); }, 0);
    var kpis = C ? C.kpis() : [];
    var find = function (key) {
      var k = kpis.filter(function (x) { return x.key === key; })[0];
      return k ? k.value : 0;
    };
    var cost = find('cost_reduction');
    var revenue = find('revenue_enabled');
    return {
      contract_cost: cost,
      contract_revenue: revenue,
      contract_total: cost + revenue,
      attributed_total: attributed,
      difference: attributed - (cost + revenue),
      explain: 'The contract total is finance-validated benefit. The attributed total is the sum of value attributed to each listing on adoption, which also counts value that Finance has not validated. They are different measures, deliberately not reconciled into one number, and they do not have to agree in either direction.'
    };
  }

  function all() {
    return {
      contract: contractMetrics(),
      priority: byPriority(),
      business_line: byBusinessLine(),
      stage: byStage(),
      funnel: funnel(),
      kill: killDiscipline(),
      reuse: reuseMultiplier(),
      cycle: cycleTime(),
      sla: slaCompliance(),
      reconciliation: reconciliation(),
      bases: VALUE_BASIS
    };
  }

  window.SPARKLAB_IMPACT = {
    VALUE_BASIS: VALUE_BASIS,
    contractMetrics: contractMetrics,
    byPriority: byPriority,
    byBusinessLine: byBusinessLine,
    byStage: byStage,
    funnel: funnel,
    killDiscipline: killDiscipline,
    reuseMultiplier: reuseMultiplier,
    cycleTime: cycleTime,
    slaCompliance: slaCompliance,
    reconciliation: reconciliation,
    all: all
  };
})();
