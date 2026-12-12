/* ============================================================================
   Spark Lab — Gate 2: Admit to Sandbox
   ----------------------------------------------------------------------------
   Architecture §7.3:
     G2 Admit to Sandbox — "Can we test this in 6 weeks?"
       evidence required: hypothesis, data access, environment, effort estimate
       decision rights:   BLM
     Responsible: Sandbox Engineer · Consulted: Platform Ops, Data Steward

   IMPORTANT DISTINCTION
     Gate 1 asks the system to PRIORITISE and RECOMMEND.
     Gate 2 is a DECISION, and that decision belongs to a named human — the
     BLM. This module therefore does two separate things and never
     blurs them:
       1. prepare()  — assembles the evidence and states readiness. Advisory.
       2. record()   — writes down the BLM's decision, who made it,
                       when, and why. That record is the audit trail (§7.4).

   The outcome state is `admitted` or `parked`. "Parked" is deliberate: §7.5
   treats a recorded no as a healthy signal, and parked records can re-enter
   prioritisation with new evidence, so nothing is lost.
   ========================================================================== */
(function () {
  'use strict';

  var LEVELS = { HIGH: 'High', MEDIUM: 'Medium', LOW: 'Low' };

  /* 10 days per §7.2: stage `prioritised` — "Admitted with owner + experiment
     plan, or parked with reason | 10 d". Configurable via /app/admin/gates, so
     this is read at call time rather than frozen into a constant. */
  var SLA_DAYS_DEFAULT = 10;
  function slaDays() {
    var A = window.SPARKLAB_ADMIN;
    if (A && A.gate2Config) {
      var v = Number(A.gate2Config().sla_days);
      if (isFinite(v) && v > 0) return v;
    }
    return SLA_DAYS_DEFAULT;
  }

  var OUTCOME = {
    waiting:   { key: 'waiting',   label: 'Awaiting Decision' },
    admitted:  { key: 'admitted',  label: 'Admitted To Sandbox' },
    parked:    { key: 'parked',    label: 'Parked' }
  };

  /* The three things a BLM can do. Kept to plain language on purpose. */
  var DECISIONS = [
    { key: 'admit',  label: 'Admit To Sandbox',   outcome: 'admitted',
      help: 'The evidence is sufficient — admit the pilot and name the Sandbox Engineer.' },
    { key: 'defer',  label: 'Defer For More Evidence', outcome: 'waiting',
      help: 'Promising, but something is missing. State what would make it decidable.' },
    { key: 'decline', label: 'Decline And Park', outcome: 'parked',
      help: 'Not now. The reason is recorded so the same idea can return with new evidence.' }
  ];

  /* Gate 2 evidence, straight from §7.3. Each is graded and explained. */
  var EVIDENCE = [
    { key: 'hypothesis', label: 'What we expect to change', question: 'Does it say what will be different, and what would prove it wrong?' },
    { key: 'data_access', label: 'Data Access',    question: 'Is the data reachable inside the pilot window?' },
    { key: 'environment', label: 'Environment',    question: 'Is there somewhere reversible to run it?' },
    { key: 'effort',      label: 'Effort Estimate', question: 'Could this be tested within six weeks?' }
  ];

  var RECORD_CODE = /^SLB-[A-Za-z0-9]+-[A-Za-z0-9]+-[0-9]{4}$/;

  var RECOMMENDATION = {
    admit:  { key: 'admit',  label: 'Ready To Admit' },
    defer:  { key: 'defer',  label: 'Evidence Incomplete' },
    /* Not 'Needs Domain Review': at WEC the word domain already names the LWD interpretation
       and technical sales role, so the label read as 'those three people must review this' -
       an action nobody had asked for. It is a finding, not a task. */
    review: { key: 'review', label: 'One item below the bar' }
  };

  function esc(s) { return String(s == null ? '' : s); }

  /* ------------------------------------------------------------ SLA ---------- */
  function sla(admittedAt, decidedAt) {
    if (!admittedAt) return { known: false };
    var start = new Date(admittedAt).getTime();
    if (isNaN(start)) return { known: false };
    var end = decidedAt ? new Date(decidedAt).getTime() : Date.now();
    var target = slaDays();
    var days = Math.floor((end - start) / 86400000);
    var remaining = target - days;
    return {
      known: true,
      days: days,
      remaining: remaining,
      target: target,
      status: decidedAt ? 'closed' : remaining < 0 ? 'overdue' : remaining <= 3 ? 'due-soon' : 'on-track',
      label: decidedAt ? 'Decided in ' + days + 'd'
        : remaining < 0 ? Math.abs(remaining) + 'd overdue'
        : remaining === 0 ? 'Due today'
        : remaining + 'd remaining'
    };
  }

  /* ------------------------------------------------------ evidence grading --- */
  /* Grades the four required items from the admission record alone — no new
     questions, because Gate 2 reviews what Gate 1 and admission already produced. */
  function prepare(admission) {
    var a = admission || {};
    /* §7.3 "can we test this in 6 weeks" — configurable via /app/admin/gates */
    var gate2Cfg = (window.SPARKLAB_ADMIN && window.SPARKLAB_ADMIN.gate2Config)
      ? window.SPARKLAB_ADMIN.gate2Config() : { admission_window_weeks: 6, marginal_overrun_weeks: 8, sla_days: SLA_DAYS_DEFAULT };
    var windowWeeks = Number(gate2Cfg.admission_window_weeks) || 6;
    var marginalWeeks = Number(gate2Cfg.marginal_overrun_weeks) || 8;
    /* "comfortably inside the window" is derived from the window itself, so
       changing the window in /app/admin/gates does not leave a stale magic
       number behind. 75% of a six-week window is 4.5 weeks. */
    var comfortableWeeks = windowWeeks * 0.75;
    var metrics = a.metrics || [];
    var measurable = metrics.filter(function (m) {
      return esc(m.name).trim() && esc(m.target).trim();
    });
    var resourceOf = function (key) {
      var found = (a.resources || []).filter(function (r) { return r.key === key; })[0];
      return found ? found.level : null;
    };

    var hypText = esc(a.hypothesis).trim();
    /* A hypothesis is falsifiable when it names a direction of change. Keep this
       list wide: "cut report writing from four hours to one" is falsifiable even
       though it contains none of reduce/eliminate/increase. */
    var falsifiable = /(reduce|cut|lower|eliminate|remove|increase|raise|boost|decrease|drop|faster|speed|shorten|accelerat|automat|replace|improve|draft|generat|detect|predict|surface|consolidat)/i.test(hypText);
    var hypothesis = !hypText
      ? { level: LEVELS.LOW, note: 'no hypothesis was recorded at admission' }
      : (hypText.length >= 50 && falsifiable)
        ? { level: LEVELS.HIGH, note: 'stated as a specific, falsifiable change' }
        : falsifiable
          ? { level: LEVELS.MEDIUM, note: 'testable, but framed loosely' }
          : { level: LEVELS.LOW, note: 'does not state what would change, so it cannot be disproved' };

    var dataLevel = resourceOf('data_availability');
    var data_access = !dataLevel
      ? { level: LEVELS.LOW, note: 'data availability was not assessed at admission' }
      : dataLevel === 'High'
        ? { level: LEVELS.HIGH, note: 'the data is available without escalation' }
        : dataLevel === 'Medium'
          ? { level: LEVELS.MEDIUM, note: 'the data is reachable, with a dependency to clear first' }
          : { level: LEVELS.LOW, note: 'the data is not available, which blocks the experiment' };

    var sysLevel = resourceOf('systems_access');
    var environment = !a.smallest_experiment
      ? { level: LEVELS.LOW, note: 'no bounded experiment was defined, so there is nowhere to run it' }
      : sysLevel === 'Low'
        ? { level: LEVELS.LOW, note: 'systems access is not available for a reversible test' }
        : sysLevel === 'Medium'
          ? { level: LEVELS.MEDIUM, note: 'systems access is available with an approval in the path' }
          : { level: LEVELS.HIGH, note: 'a bounded, reversible test area is defined and reachable' };

    /* These patterns must be anchored: without \\b, "12 Weeks" matches /2 Weeks/
       and a three-month pilot is graded as if it were a fortnight. */
    var weeks = null;
    var dur = esc(a.duration_label);
    if (/Longer/.test(dur)) weeks = 16;
    else if (/\b12\s*Weeks\b/.test(dur)) weeks = 12;
    else if (/\b8\s*Weeks\b/.test(dur)) weeks = 8;
    else if (/\b4\s*Weeks\b/.test(dur)) weeks = 4;
    else if (/\b2\s*Weeks\b/.test(dur)) weeks = 2;
    var scopeBreadth = /CHG Wide/.test(esc(a.business_scope_label)) ? 4
      : /Multi Location/.test(esc(a.business_scope_label)) ? 3
      : /Single Location/.test(esc(a.business_scope_label)) ? 2
      : /Single Team/.test(esc(a.business_scope_label)) ? 1 : 0;

    var effort;
    if (weeks === null) {
      effort = { level: LEVELS.LOW, note: 'no duration was estimated at admission' };
    } else if (weeks > marginalWeeks) {
      effort = { level: LEVELS.LOW, note: 'the stated duration is ' + dur + ', well beyond the ' + windowWeeks + '-week admission window' };
    } else if (weeks > windowWeeks) {
      /* a marginal overrun is the BLM's call, not an automatic failure */
      effort = { level: LEVELS.MEDIUM, note: 'the stated duration is ' + dur + ', which overruns the ' + windowWeeks + '-week window slightly' };
    } else if (weeks <= comfortableWeeks && scopeBreadth <= 2) {
      effort = { level: LEVELS.HIGH, note: 'a ' + dur + ' pilot at ' + esc(a.business_scope_label).toLowerCase() + ' fits inside ' + windowWeeks + ' weeks' };
    } else {
      effort = { level: LEVELS.MEDIUM, note: 'deliverable within ' + windowWeeks + ' weeks, but with little slack' };
    }

    var evidence = {
      hypothesis: hypothesis,
      data_access: data_access,
      environment: environment,
      effort: effort
    };

    /* Recommendation is ADVISORY. Gate 2 is not the system's decision. */
    var levels = EVIDENCE.map(function (e) { return evidence[e.key].level; });
    var low = levels.filter(function (l) { return l === LEVELS.LOW; }).length;
    var recommendation;
    if (low === 0 && !measurable.length) {
      recommendation = {
        key: 'defer', label: RECOMMENDATION.defer.label,
        reason: 'the evidence items are in place but no measurable success metric was defined'
      };
    } else if (low >= 2) {
      recommendation = {
        key: 'defer', label: RECOMMENDATION.defer.label,
        reason: low + ' of the four required evidence items are not in place'
      };
    } else if (low === 1) {
      var which = EVIDENCE.filter(function (e) { return evidence[e.key].level === LEVELS.LOW; })[0];
      recommendation = {
        key: 'review', label: RECOMMENDATION.review.label,
        reason: which.label + ' is the gap — the BLM decides whether it can be cleared inside the window'
      };
    } else {
      recommendation = {
        key: 'admit', label: RECOMMENDATION.admit.label,
        reason: 'all four required evidence items are in place, with ' + measurable.length +
          ' measurable metric' + (measurable.length === 1 ? '' : 's')
      };
    }

    var conf = (a.readiness && a.readiness.problem_clarity) ? null : null;
    return {
      evidence: evidence,
      window_weeks: windowWeeks,
      evidence_low: low,
      measurable_metrics: measurable.length,
      recommendation: recommendation,
      /* carried forward from admission, shown for context not re-litigated */
      admission_recommendation: a.recommendation || null,
      admission_readiness: a.readiness || null,
      sla: sla(a.created_at || a.admitted_at, null)
    };
  }

  /* ------------------------------------------------------------- decisions --- */
  var DECISION_KEY = 'sparklab.gate2.decisions.v1';

  function readDecisions() {
    try {
      var raw = window.sessionStorage.getItem(DECISION_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  }
  function writeDecisions(map) {
    try { window.sessionStorage.setItem(DECISION_KEY, JSON.stringify(map)); } catch (e) {}
  }

  /* Record the BLM's decision. `decided_by` is required — a decision
     with no accountable name is not a decision. */
  /* The identifier is the record code. It was called an admission code, which made it
     look like a second numbering scheme alongside the record; there is only one, and
     the record is the spine.

     The decision writes to the record as well as to the browser. It used to stop at
     sessionStorage, so it ceased to exist when the tab closed - the same defect Gates
     4, 5 and 6 carried. A record has a place for a transition and this is one:
     admitted moves it to sandbox, anything else parks it. */
  function persistToRecord(recordCode, entry) {
    if (!recordCode || !entry || !entry.transition) return null;
    if (!RECORD_CODE.test(String(recordCode))) return null;
    return fetch('./api/v1/records/' + encodeURIComponent(recordCode), {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        gate: entry.transition.gate,
        reason: entry.transition.reason,
        decision: entry,
        stage: entry.transition.to
      })
    }).then(function (r) {
      return r.json().then(function (body) {
        return { saved: r.ok, status: r.status, body: body };
      });
    }).catch(function (e) {
      return { saved: false, status: 0, body: { error: e && e.message ? e.message : 'network' } };
    });
  }

  function record(recordCode, decision) {
    var d = decision || {};
    if (!recordCode) return null;
    if (!d.decided_by || !String(d.decided_by).trim()) {
      return { error: 'A decision must name who made it.' };
    }
    if (DECISIONS.filter(function (x) { return x.key === d.key; }).length === 0) {
      return { error: 'Unknown decision.' };
    }
    if (!String(d.reason || '').trim()) {
      return { error: 'A decision must record a reason.' };
    }
    var def = DECISIONS.filter(function (x) { return x.key === d.key; })[0];
    var map = readDecisions();
    var prior = map[recordCode];
    var entry = {
      record_code: recordCode,
      decision: def.key,
      decision_label: def.label,
      outcome: def.outcome,
      decided_by: String(d.decided_by).trim(),
      reason: String(d.reason).trim(),
      /* §7.4: every transition writes from / to / gate / decided_by / reason / at */
      transition: {
        from: 'prioritised',
        to: def.outcome === 'admitted' ? 'sandbox' : 'parked',
        gate: 'G2',
        decided_by: String(d.decided_by).trim(),
        reason: String(d.reason).trim(),
        at: new Date().toISOString()
      },
      sandbox_engineer: String(d.sandbox_engineer || '').trim() || null,
      decided_at: new Date().toISOString(),
      prior: prior || null
    };
    map[recordCode] = entry;
    writeDecisions(map);
    /* The local draft is written immediately so the screen can show it, but the answer
       from the record is attached rather than discarded: a refusal must not leave the
       page saying the pilot was admitted when the record never moved. */
    entry._send = persistToRecord(recordCode, entry);
    return entry;
  }

  function decisionFor(code) { return readDecisions()[code] || null; }

  function clear(code) {
    var map = readDecisions();
    delete map[code];
    writeDecisions(map);
  }

  window.SPARKLAB_GATE2 = {
    LEVELS: LEVELS, OUTCOME: OUTCOME, DECISIONS: DECISIONS, EVIDENCE: EVIDENCE,
    RECOMMENDATION: RECOMMENDATION, DECISION_KEY: DECISION_KEY,
    SLA_DAYS: SLA_DAYS_DEFAULT, slaDays: slaDays,
    sla: sla, prepare: prepare, record: record, decisionFor: decisionFor,
    clear: clear, readDecisions: readDecisions
  };
})();
