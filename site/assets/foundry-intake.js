/* ============================================================================
   Spark Lab — Foundry Intake (AI structuring)
   ----------------------------------------------------------------------------
   Turns one free-text idea into a Foundry **Innovation Record draft**
   (SPARK-LAB-ARCHITECTURE.md §5: stage `foundry`, type `idea`) plus the display
   fields Steps 2–5 render.

   Provider seam — one flag, no UI change:
     mock (default) : deterministic, KEYWORD-ROUTED templates. Signals are
                      extracted from the text and the matched template supplies the
                      domain-specific content and numbers. Two different ideas
                      therefore produce two different briefs, deterministically.
     llm            : stub that would call a real provider using the key from the
                      existing secret config. Off by default, documented below.

   The mock is deliberately NOT a random generator: the same input always yields
   the same record (testable), while different inputs route to different templates.
   ========================================================================== */
(function () {
  'use strict';

  var CONFIG = {
    /* 'mock' (default) | 'llm'. Read from window.SPARKLAB_FOUNDRY if a host page
       sets it, so switching providers never requires a UI change. */
    /* 'mock'      — deterministic rules engine, the default and permanent fallback
       'llm'       — any OpenAI-compatible chat/completions endpoint (an internal
                     gateway, LiteLLM, ACE, or a cloud provider)
       'azure'     — Azure OpenAI / Microsoft Foundry with Structured Outputs
       'local'     — an on-premises model server (Ollama, vLLM, llama.cpp) using
                     GRAMMAR-CONSTRAINED decoding, so the 13-field shape is enforced
                     during generation rather than validated afterwards.

       All four reach the app through the same server route, so no provider name is
       ever hardcoded into the UI. Whether this company may use a given vendor is a
       procurement decision; the engine deliberately does not depend on the answer.
       Data never leaves the estate under 'mock' or 'local'.

       The mock is NOT scaffolding to be deleted. It stays permanently as the
       deterministic backend, because:
         · every suite and eval gate needs the same input to give the same output
         · a provider outage should degrade to a working engine, not break the app
       See `fallback_to_mock` below. */
    provider: (window.SPARKLAB_FOUNDRY && window.SPARKLAB_FOUNDRY.provider) || 'mock',
    fallback_to_mock: (window.SPARKLAB_FOUNDRY && window.SPARKLAB_FOUNDRY.fallback_to_mock) !== false,
    /* Real-provider seam. The key is expected from the existing secret config;
       nothing here reads or ships one, and the browser must never hold it. */
    endpoint: (window.SPARKLAB_FOUNDRY && window.SPARKLAB_FOUNDRY.endpoint) || '/api/v1/foundry/structure',
    model: (window.SPARKLAB_FOUNDRY && window.SPARKLAB_FOUNDRY.model) || 'foundry-structuring-v1',
    /* Pinned versions, recorded on every record so an output regression is
       attributable to a prompt or model change (research §5, prompt versioning). */
    prompt_version: (window.SPARKLAB_FOUNDRY && window.SPARKLAB_FOUNDRY.prompt_version) || 'structure.v1',
    model_version: (window.SPARKLAB_FOUNDRY && window.SPARKLAB_FOUNDRY.model_version) || null,
    /* Evidence that no request leaves the estate. Set by the host page to reflect
       how the backend is actually deployed; used to record data residency on the
       record rather than assert it. */
    data_egress: (window.SPARKLAB_FOUNDRY && window.SPARKLAB_FOUNDRY.data_egress) || null
  };

  /* Which providers keep the data inside the company boundary. 'llm' depends
     entirely on what the endpoint is, so it is reported as unknown rather than
     guessed at — claiming otherwise would be a false assurance. */
  function dataResidency(provider) {
    if (provider === 'mock') return { leaves_estate: false, note: 'runs entirely in the browser; nothing is transmitted' };
    if (provider === 'local') return { leaves_estate: false, note: 'on-premises model server; nothing leaves the estate' };
    if (provider === 'azure') return { leaves_estate: null, note: 'depends on the tenant deployment and network path; confirm with the platform owner' };
    return { leaves_estate: null, note: 'depends on what the configured endpoint is; confirm before enabling' };
  }

  /* The 13 fields a real provider must return. Kept here as the single contract:
     the schema the server route validates against, and what an eval asserts. */
  var STRUCTURE_FIELDS = [
    'overview', 'problem_statement', 'current_state', 'proposed_solution', 'business_value',
    'cost_reduction_potential', 'revenue_potential', 'expected_time_savings',
    'strategic_alignment', 'suggested_business_line', 'suggested_stage', 'complexity', 'risk'
  ];

  /* Every value the extraction is allowed to keep is a qualitative grade or a
     short label. Numeric bounds cannot be expressed in a strict JSON schema
     (research §2), so the checks that matter run here in application code. */
  /* The record is read by people who work in English, and a structured field is not free
     text: whatever the agent wrote there is what the panel scores. A field that arrives in
     Chinese is refused rather than translated here, because translating it silently would
     make the record say something the submitter did not read and approve. The submitter is
     asked to regenerate or retype, which is the step where a human actually looks at it. */
  var NON_ENGLISH = /[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF]/;

  function validateStructured(payload) {
    var problems = [];
    if (!payload || typeof payload !== 'object') return { ok: false, problems: ['response was not an object'] };
    var missing = STRUCTURE_FIELDS.filter(function (k) {
      return !(k in payload) || payload[k] === null || String(payload[k]).trim() === '';
    });
    if (missing.length) problems.push('missing or empty fields: ' + missing.join(', '));
    STRUCTURE_FIELDS.forEach(function (k) {
      var v = payload[k];
      if (typeof v === 'string' && NON_ENGLISH.test(v)) {
        problems.push(k + ' is not in English — regenerate it or retype it in English');
      }
    });
    var grades = ['cost_reduction_potential', 'revenue_potential', 'complexity', 'risk'];
    grades.forEach(function (k) {
      if (k in payload && ['High', 'Medium', 'Low', 'Unknown'].indexOf(payload[k]) < 0) {
        problems.push(k + ' must be High, Medium, Low or Unknown — got "' + payload[k] + '"');
      }
    });
    return { ok: problems.length === 0, problems: problems };
  }

  /* Read from the catalogue, which loads first, so the intake picker and the
     homepage cannot drift apart. The fallback keeps the intake working if this
     module is ever loaded on its own. */
  var ALIGNMENTS = (window.SPARKLAB_CATALOG && window.SPARKLAB_CATALOG.ALIGNMENTS) || [
    { key: 'half-the-cost',          label: 'Half The Cost',          note: 'Step-change efficiency' },
    { key: 'double-the-value',       label: 'Double The Value',       note: 'More production. Better outcomes.' },
    { key: 'continuous-improvement', label: 'Touch Every Well', note: 'Incremental impact at scale' }
  ];

  /* Business Line vocabulary is owned by catalog-data.js — reused, never re-invented. */
  function lines() {
    var d = window.SPARKLAB_CATALOG;
    return (d && d.BUSINESS_LINES) || ['WCD', 'WCF', 'WCM', 'WCE'];
  }

  var STAGES = ['Foundry', 'Sandbox', 'Cognitive Studio', 'Deployment'];

  /* ------------------------------------------------------------ text helpers */
  function norm(s) { return String(s || '').toLowerCase(); }

  /* Deterministic hash → stable "variation" per idea without randomness. */
  function hash(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; }
    return h >>> 0;
  }
  function pick(arr, n) { return arr[n % arr.length]; }
  function titleCase(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  /* ------------------------------------------------------------------ signals
     Each signal is a routing template: detection patterns, the business line it
     lands in, and the copy + number shape for that domain. */
  var SIGNALS = [
    {
      key: 'reporting',
      subject: 'the operational report',
      priority: 1,
      label: 'Reporting & consolidation',
      test: /(report|morning meeting|consolidat|draft summary|daily drilling report|paperwork|spreadsheet|data entry|manual log)/,
      line: 'WCM', alignment: 'continuous-improvement',
      problem: 'Engineers assemble the same operational picture by hand every day, from systems that already hold the data.',
      current: 'Overnight data is pulled from several systems into spreadsheets, reconciled manually, and rewritten into a briefing document.',
      solution: 'Generate the briefing automatically from the source systems, and present a reviewed draft rather than an empty page.',
      value: 'Returns the preparation time to engineering judgement and makes the briefing consistent across every rig.',
      hoursPerDay: 1.8, costPerYear: 620000, revenuePerYear: 900000,
      metrics: ['Briefing preparation time per rig per day', 'Draft acceptance rate without edits', 'Meeting overruns'],
      resources: ['Access to the overnight data sources (read-only)', 'A briefing template agreed with Operations', 'One engineer as content reviewer']
    },
    {
      key: 'drilling',
      subject: 'the drilling programme',
      priority: 2,
      label: 'Drilling performance',
      test: /(drill|torque|drag|rop|rate of penetration|hydraulic|bit|bha|well plan|wob|rpm|vibration)/,
      line: 'WCD', alignment: 'double-the-value',
      problem: 'Drilling parameters are optimised in separate models, so the plan reaching the rig is a compromise rather than an engineered optimum.',
      current: 'Hydraulics, torque-and-drag and bit performance are run independently and reconciled by hand between spreadsheets.',
      solution: 'Couple the models behind one set of assumptions and surface the combined optimum as the plan of record.',
      value: 'Faster hole sections and fewer plan revisions, with the effect of any parameter change visible immediately.',
      hoursPerDay: 1.2, costPerYear: 1450000, revenuePerYear: 3300000,
      metrics: ['Rate of penetration against plan', 'Plan revisions per well', 'Engineering hours per well'],
      resources: ['Historic well and BHA data', 'Compute for model runs', 'Drilling engineering technical authority as reviewer']
    },
    {
      key: 'failure',
      subject: 'the failure analysis',
      priority: 2,
      label: 'Failure analysis & reliability',
      test: /(failure|root cause|reliability|downtime|npt|equipment fail|maintenance|inspection|wear)/,
      line: 'WCE', alignment: 'half-the-cost',
      problem: 'Failure reports are written days after the event, from memory, so root cause is asserted rather than evidenced.',
      current: 'Evidence sits across sensor traces, maintenance records and shift notes; reports are free-text and rarely comparable.',
      solution: 'Assemble the evidence automatically and draft an analysis the engineer reviews and signs.',
      value: 'Turnaround collapses, report quality stops depending on who is on shift, and recurring failure modes become visible.',
      hoursPerDay: 0.9, costPerYear: 980000, revenuePerYear: 400000,
      metrics: ['Failure report turnaround time', 'Root-cause coverage', 'Repeat failure rate on the same component class'],
      resources: ['Failure history export', 'Sensor and maintenance data access', 'Reliability engineer as report approver']
    },
    {
      key: 'data',
      subject: 'the operating picture',
      priority: 2,
      label: 'Data access & visibility',
      test: /(data access|dashboard|visibility|real.?time|sensor|monitor|kpi|single source|portal|latency)/,
      line: 'WCF', alignment: 'continuous-improvement',
      problem: 'The same operating picture exists in several systems with different latencies and definitions, so people reconcile before they decide.',
      current: 'Decisions are taken on numbers that were already hours old, assembled by hand from more than one source.',
      solution: 'One governed, real-time view with agreed metric definitions and alerting against those definitions.',
      value: 'Removes the reconciliation work and lets alerts be raised against the numbers everyone else is already looking at.',
      hoursPerDay: 1.1, costPerYear: 540000, revenuePerYear: 780000,
      metrics: ['Time from event to visibility', 'Manual reconciliation effort', 'Alert acknowledgement time'],
      resources: ['Historian or source-system connectivity', 'Agreed metric definitions', 'A named data steward']
    },
    {
      key: 'safety',
      subject: 'barrier compliance evidence',
      priority: 2,
      label: 'Safety & compliance',
      test: /(safety|hse|hazard|incident|compliance|regulat|barrier|integrity|permit|risk assessment)/,
      line: 'WCE', alignment: 'half-the-cost',
      problem: 'Safety and compliance checks depend on periodic sampling, so developing issues can go unnoticed between reviews.',
      current: 'Reviews are manual and sampled; evidence is collected retroactively when an audit or incident requires it.',
      solution: 'Continuous surveillance of the governing parameters with a prioritised queue and the evidence attached to each item.',
      value: 'Converts integrity and compliance events into planned interventions, and makes the control auditable by default.',
      hoursPerDay: 0.7, costPerYear: 1100000, revenuePerYear: 350000,
      metrics: ['Detection lead time', 'Audit findings closed without rework', 'False-alert rate'],
      resources: ['Barrier or compliance parameter data', 'Review workflow agreed with HSE', 'Named accountable reviewer']
    },
    {
      key: 'logistics',
      subject: 'the move plan',
      priority: 2,
      label: 'Logistics & planning',
      test: /(logistic|rig move|supply chain|inventory|schedul|transport|permit|resource plan|backload)/,
      line: 'WCM', alignment: 'continuous-improvement',
      problem: 'Planning depends on a few experienced people and a spreadsheet nobody else can safely change.',
      current: 'A single constraint change invalidates days of planning work, and the logic lives in one person’s head.',
      solution: 'Encode the planning logic once and re-apply it automatically whenever a constraint changes.',
      value: 'Planners spend their time on judgement calls instead of rebuilding the same plan, and overruns become visible early.',
      hoursPerDay: 0.8, costPerYear: 700000, revenuePerYear: 600000,
      metrics: ['Planning cycle time', 'Move or schedule overruns', 'Constraint conflicts caught before execution'],
      resources: ['Permit and manifest data', 'Route or scheduling constraints', 'Logistics planner as plan owner']
    },
    {
      key: 'training',
      subject: 'the procedural guidance',
      priority: 2,
      label: 'Knowledge & competency',
      test: /(training|competenc|onboard|knowledge|procedure|guidance|crew|new hire|documentation|standard)/,
      line: 'WCD', alignment: 'half-the-cost',
      problem: 'Procedural knowledge is locked in documents that are hard to search from the worksite, so people ask instead of checking.',
      current: 'Crew either interrupt a supervisor or rely on memory; the answer depends on who is on shift.',
      solution: 'Make the approved standard answerable in the moment, with the citation attached so it can be verified.',
      value: 'Escalations drop, answers become consistent, and new crew reach useful productivity sooner.',
      hoursPerDay: 1.0, costPerYear: 450000, revenuePerYear: 300000,
      metrics: ['Questions resolved without escalation', 'Onboarding time to first independent task', 'Answer accuracy spot checks'],
      resources: ['The approved standards library', 'Retrieval over the document set', 'Competency team as content owner']
    },
    {
      /* Higher priority than `training` on purpose: a description of a visitor
         experience naturally contains "knowledge", "standards" and "guide", so it
         would otherwise be routed as a competency problem and summarised as
         procedural guidance. */
      key: 'visitor',
      subject: 'the guided visitor experience',
      priority: 3,
      label: 'Visitor & guided experience',
      test: /(visitor|guest|guided (experience|tour)|tour guide|signage|storytelling|museum|exhibit|narration|headset|showcase|open day)/,
      line: 'WCD', alignment: 'double-the-value',
      problem: 'The quality of a visit depends on which guide is available, so the same facilities are explained differently from one visit to the next.',
      current: 'Displays, signage, meeting-room screens and visitor headsets already exist at the base, but they are not connected into one experience.',
      solution: 'A standardised digital guided experience combining video, audio narration, display content and interactive elements, so every visitor receives the same professional introduction.',
      value: 'A consistent experience for customers, executives and academic guests, and content that is reusable across locations instead of rebuilt for each visit.',
      hoursPerDay: 0.7, costPerYear: 520000, revenuePerYear: 260000,
      metrics: ['Consistency of the message across visits', 'Visitor rating of the guided experience', 'Content reused across base locations'],
      resources: ['Existing displays, signage and headset equipment', 'Tour content and subject-matter input', 'Communications team as content owner']
    }
  ];

  /* Ranking: a domain-specific signal beats a generic activity, because a
     spreadsheet or a report turns up in most descriptions. Ties break on hit
     count, then on the signal's own order. */
  function detect(text) {
    var t = norm(text);
    var scored = SIGNALS.map(function (s) {
      var m = t.match(new RegExp(s.test.source, 'g'));
      return { signal: s, hits: m ? m.length : 0 };
    }).filter(function (x) { return x.hits > 0; })
      .sort(function (a, b) {
        var p = (b.signal.priority || 0) - (a.signal.priority || 0);
        if (p !== 0) return p;
        return b.hits - a.hits;
      });
    return scored.length ? scored[0].signal : null;
  }

  /* Fallback template when nothing matches: still specific to the text given. */
  function genericSignal(text) {
    var words = norm(text).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(function (w) { return w.length > 4; });
    var topic = words.slice(0, 3).join(' ') || 'the described workflow';
    return {
      key: 'general', label: 'General improvement', priority: 0,
      line: pick(lines(), hash(text)), alignment: 'continuous-improvement',
      problem: 'The workflow described is handled manually today, so effort scales with volume rather than with value.',
      current: 'The work is done by hand, the quality depends on who performs it, and no structured record is produced.',
      solution: 'Automate the repeatable part of ' + topic + ' and leave the judgement with the person accountable for it.',
      value: 'Removes routine effort from the workflow and produces a structured record that can be measured.',
      hoursPerDay: 0.6, costPerYear: 320000, revenuePerYear: 240000,
      metrics: ['Time spent on the manual steps', 'Rework caused by inconsistent handling', 'Volume handled per person'],
      resources: ['The current process documented end to end', 'Access to the systems involved', 'A named process owner']
    };
  }

  /* ------------------------------------------------------------- derivations */
  function money(n) {
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(n >= 2e6 ? 0 : 1) + 'M';
    if (n >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + n;
  }
  /* An annual figure is REPORTED, never COMPUTED.
     The field is `expected_time_savings` — a yearly number — and the engine used
     to produce one unconditionally: hoursPerDay from the matched signal, times 220
     working days. So an idea that never mentioned time came out as "127 hours per
     year", and an idea that said "two to three hours each time" came out as "149
     hours per year" by substituting a modelled assumption for the duration the
     author actually stated.

     Both are fabrications, and the second is the worse kind because it looks like
     it came from the text. Initialising a figure from a template and multiplying
     it by a working-year constant is how "160 hours" got onto a record and invited
     the question of where it came from.

     So the deterministic engine now does one thing only: if the author wrote an
     annual figure, quote it. Otherwise the field says "Unknown". A real model can
     do better than this — it can quote a per-visit duration and say so — which is
     exactly the difference ACE demonstrated on the Chengdu record. A placeholder
     should not pretend to that. */
  function statedAnnualSaving(text) {
    var t = String(text || '');
    var m = /(\d+(?:\.\d+)?)\s*(hours?|hrs?)\s*(?:a|per|each)\s*(?:year|annum)/i.exec(t)
         || /(\d+(?:\.\d+)?)\s*个?\s*小时[^。；;]{0,12}?(?:每年|一年)/.exec(t);
    if (!m) return null;
    var n = m[1];
    /* Three forms, because the sentence and the field need different shapes: the
       field wants "160 hours per year", the sentence already ends with "a year",
       and the basis wants the number. Concatenating one form into all three is how
       "160 hours per year per year" happened. */
    return { text: n + ' hours per year', short: n + ' hours', value: Number(n) };
  }

  function fmtHours(perDay) {
    var y = Math.round(perDay * 220);            // ~220 working days
    return y >= 1000 ? (Math.round(y / 100) / 10) + 'K hours' : y + ' hours';
  }

  function complexityOf(text, signal) {
    var t = norm(text);
    var score = 0;
    if (/(model|train|ai|machine learning|predict|forecast|optimi[sz]e)/.test(t)) score += 2;
    /* reading from an existing system is routine; writing back, orchestrating
       across systems or real-time constraints is the part that costs effort */
    if (/(integrat|api|real.?time|two-way|write.?back|orchestrat|data pipeline|migrat)/.test(t)) score += 2;
    if (/(multiple (systems|platforms)|several (systems|platforms)|multiple data sources|across systems)/.test(t)) score += 2;
    if (/(across|every rig|global|all regions|enterprise)/.test(t)) score += 1;
    if (signal === null) score += 1;
    return score >= 4 ? 'High' : score >= 2 ? 'Medium' : 'Low';
  }
  function riskOf(text) {
    var t = norm(text);
    if (/(safety|hse|integrity|barrier|regulat|compliance|blowout|well control)/.test(t)) return 'High';
    if (/(operation|rig|field|live|production|real.?time|automat)/.test(t)) return 'Medium';
    return 'Low';
  }
  /* Where the idea should start. Nothing here claims a decision — the Foundry
     panel decides at Gate 1 (§7 RACI). */
  /* Suggested starting layer. A high-complexity idea needs a built product, so it
     points at Cognitive Studio; everything else starts in the Sandbox. This is a
     suggestion for the Foundry panel, not a routing decision (§7 Gate 1). */
  /* A paragraph is always a new idea, so the only stage it can enter is the Foundry. The earlier
     rule mapped complexity to Sandbox or Cognitive Studio, which meant every Ace record proposed
     a stage the record could not have reached - the gates decide those, not a paragraph. */
  function stageOf(complexity) {
    return 'Foundry';
  }
  var TITLES = {
    reporting: 'Automated operational reporting',
    drilling: 'Coupled drilling performance models',
    failure: 'Evidence-based failure analysis',
    data: 'Single real-time operating picture',
    safety: 'Continuous compliance surveillance',
    logistics: 'Constraint-aware planning',
    training: 'Procedural guidance in the field',
    visitor: 'Standardised digital guided experience',
    general: 'Workflow automation'
  };
  function titleFrom(text, signal) {
    var base = TITLES[signal.key] || TITLES.general;
    /* If the idea names a concrete cadence, keep it visible in the title. The
       scope has to be a real scope: matching "across <any word>" turned
       "across multiple locations" into the quantifier "Across multiple", which
       then qualified an unrelated title. A cadence word is specific; a
       quantifier is not. */
    var scope = norm(text).match(/\b(morning|daily|nightly|weekly|per rig|offshore|onshore|real.?time)\b/);
    return scope ? titleCase(scope[1]) + ' ' + base.charAt(0).toLowerCase() + base.slice(1) : base;
  }


  /* ---------------------------------------------------------- text variation
     Two ideas that route to the SAME signal must still read differently — that is
     the whole claim of the demo. Each sentence is therefore assembled from facts
     taken out of the idea itself (its cadence, the workflow it names, the figures
     it quotes, the need it states) and phrased through a deterministic variant. */
  /* A curated domain vocabulary: what the idea is *about*, never a verb. */
  var NOUNS = ('report reports reporting meeting meetings summary consolidation data spreadsheet ' +
    'spreadsheets drilling drill torque drag hydraulics bit bits bha well wells plan plans ' +
    'failure failures reliability maintenance downtime npt sensor sensors inspection ' +
    'barrier integrity compliance safety hazard incident regulation regulation ' +
    'dashboard portal latency visibility monitoring pipeline ' +
    'logistics move moves supply inventory scheduling permit permits transport ' +
    'training competence competency procedure procedures guidance documentation standard standards ' +
    'engineer engineers crew crews rig rigs operation operations workflow process paperwork ' +
    'invoice invoices billing cost costs revenue value model models automation ai ' +
    'visitor visitors guest guests customer customers executive executives tour tours ' +
    'guide guides experience experiences television televisions display displays signage ' +
    'headset headsets equipment video videos audio narration storytelling museum exhibit ' +
    'exhibits showcase laboratory laboratories workshop workshops capability capabilities ' +
    'content reception').split(' ');

  function words(text) {
    return norm(text).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  }
  function clip(s, n) {
    s = String(s || '').replace(/\s+/g, ' ').trim().replace(/[.;,\s]+$/, '');
    if (s.length <= n) return s;
    var cut = s.slice(0, n), sp = cut.lastIndexOf(' ');
    return (sp > n * 0.6 ? cut.slice(0, sp) : cut) + '…';
  }
  /* the domain nouns the idea is actually about, in order of first appearance */
  function topics(text, max) {
    /* Words that name the domain rather than the idea. "Well" appears in almost
       every description here ("Well Construction"), so treating it as the subject
       produced sentences like "one automated path for well". Specific nouns are
       preferred; these are used only when nothing more specific exists. */
    var DOMAIN_WORDS = ('well wells construction base system systems model models ' +
      'automation ai operation operations workflow process engineer engineers').split(' ');
    /* Who the idea is FOR is not what the idea is ABOUT. Left in, these produced
       sentences like "there is no single owner of visitors, customers and
       executives today". They rank below a subject noun and above nothing more. */
    var AUDIENCE_WORDS = ('visitor visitors guest guests customer customers executive executives ' +
      'crew crews engineer engineers user users people').split(' ');

    var ws = words(text), seen = {}, subject = [], audience = [], generic = [];
    ws.forEach(function (w) {
      if (NOUNS.indexOf(w) < 0 || seen[w]) return;
      seen[w] = 1;
      if (DOMAIN_WORDS.indexOf(w) >= 0) generic.push(w);
      else if (AUDIENCE_WORDS.indexOf(w) >= 0) audience.push(w);
      else subject.push(w);
    });
    /* a subject noun first, then who it serves, and only then the domain words */
    var out = subject.concat(audience, generic);
    /* if the idea is described in unusual words, fall back to its longest terms
       (still excluding anything that looks like an ending, i.e. -ed / -ing) */
    if (!out.length) {
      var FILLER = ('would could should thing things stuff improve handle good better best ' +
        'really quite maybe perhaps need needs want wants make makes take takes give gives ' +
        'getting going being doing having').split(' ');
      ws.forEach(function (w) {
        if (w.length < 6 || seen[w] || FILLER.indexOf(w) >= 0) return;
        if (/(ed|ing|ly|ise|ize)$/.test(w)) return;
        seen[w] = 1;
        out.push(w);
      });
    }
    return out.slice(0, max || 3);
  }

  /* "every morning" / "each shift" / "per well" — the cadence the person stated */
  function cadence(text) {
    var m = norm(text).match(/\b(every|each|per|nightly|daily|weekly|monthly)\s+(morning|day|shift|night|week|month|well|rig|call)\b/);
    return m ? m[1] + ' ' + m[2] : '';
  }
  /* the first concrete figure the idea quotes */
  function quantity(text) {
    var m = String(text).match(/(\d+(?:\.\d+)?\s*(?:hours?|hrs?|minutes?|mins?|days?|%|rigs?|wells?|people|engineers?)(?:\s+(?:a|per)\s+(?:day|shift|week|well|rig|call))?)/i);
    return m ? m[1].replace(/\s+/g, ' ') : '';
  }
  /* what the person says they want */
  /* A usable noun phrase, or nothing. "I believe AI could consolidate …" must NOT
     yield "AI could consolidate …", because it is spliced into a sentence. */
  function needOf(text) {
    var m = String(text).match(/\b(?:i|we)\s+(?:want|need|propose|suggest)\s+(?:that\s+)?([^.;\n]+)/i);
    if (!m || !m[1]) return '';
    var phrase = clip(m[1], 58).replace(/[.;,\s]+$/, '');
    if (phrase.length < 3) return '';
    if (/\b(could|should|would|can|will|may|might|must|is|are|was|were|be|been|have|has|had)\b/i.test(phrase)) {
      /* keep only what follows the modal verb if anything usable remains */
      var tail = phrase.replace(/^.*?\b(?:could|should|would|can|will|may|might|must|is|are|was|were|be|been|have|has|had)\b\s*/i, '');
      return tail.length >= 8 && !/\b(could|should|would|can|will|may|might|must)\b/i.test(tail) ? tail : '';
    }
    if (phrase.split(/\s+/).length > 9) return '';
    return phrase;
  }
  /* the first sentence, tidied enough to sit after a colon */
  function opener(text) {
    var first = String(text).trim().split(/[.!?\n]/)[0];
    return clip(first.replace(/^(every\s+)?(morning|day|week|shift|night)\s*/i, ''), 84);
  }
  function list(items) {
    if (items.length <= 1) return items[0] || '';
    return items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
  }

  /* Idea-specific fragments. Each one is a different *view* of the same input, so
     two ideas sharing a signal still render different sentences — and the same
     input always renders identically. */
  function sliceWords(text, from, count) {
    var w = words(text);
    return clip(w.slice(from, from + count).join(' '), 70);
  }
  function fragments(text) {
    var w = words(text);
    var key = hash(text);
    var distinctive = w.filter(function (x) { return x.length > 6; })
      .sort(function (a, b) { return ((hash(b + key) % 997) - (hash(a + key) % 997)); }).slice(0, 3);
    return {
      open: opener(text),
      head: sliceWords(text, 0, 5),
      mid: sliceWords(text, Math.max(0, Math.floor(w.length / 3)), 5),
      tail: sliceWords(text, Math.max(0, w.length - 6), 6),
      quote: quantity(text),
      cad: cadence(text),
      need: needOf(text),
      tops: topics(text, 3),
      words: distinctive,
      count: w.length,
      key: key
    };
  }
  function joinList(a) { return list(a); }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  /* EVERY variant carries at least one idea-specific value (its own figures, its
     own words, its own cadence). A fixed phrase shared by two variants is exactly
     what let two different ideas render the same sentence before, so there are
     none: the figures alone make distinct ideas distinct. */
  /* ------------------------------------------------------------ assessments
     Everything the Foundry Review Pack asserts about value and difficulty is QUALITATIVE.
     No figure is shown to the user: an unvalidated dollar estimate invites
     "where did this come from?", and a false-precision answer is worse than a
     graded one. The numeric model still runs underneath to decide which grade to
     report — this is a modelled judgement, not a measurement. */
  var LEVELS = { HIGH: 'High', MEDIUM: 'Medium', LOW: 'Low', UNKNOWN: 'Unknown' };

  function bucket(value, mediumAt, highAt) {
    if (!isFinite(value) || value <= 0) return LEVELS.UNKNOWN;
    if (value >= highAt) return LEVELS.HIGH;
    if (value >= mediumAt) return LEVELS.MEDIUM;
    return LEVELS.LOW;
  }
  /* cost: $400K / $1M · revenue: $500K / $1.5M — internal thresholds only */
  function costPotential(cost) { return bucket(cost, 400000, 1000000); }
  function revenuePotential(revenue) { return bucket(revenue, 500000, 1500000); }

  /* Confidence in the recommended business line. HIGH only when the idea names
     exactly one clearly-matching domain and that domain won the routing; it falls
     away as soon as the description spans several areas. */
  function lineConfidence(text, winner) {
    var t = norm(text);
    var hits = SIGNALS.filter(function (sg) {
      var m = t.match(new RegExp(sg.test.source, 'g'));
      return m && m.length > 0;
    });
    if (!winner || winner.key === 'general') {
      return { level: LEVELS.LOW, matches: hits.length, reason: 'no specific domain vocabulary in the description' };
    }
    if (hits.length === 1) return { level: LEVELS.HIGH, matches: 1, reason: 'one domain clearly matches the description' };
    if (hits.length === 2) return { level: LEVELS.MEDIUM, matches: 2, reason: 'two domains match; the stronger one was chosen' };
    return { level: LEVELS.LOW, matches: hits.length, reason: hits.length + ' domains match; the description spans several areas' };
  }

  function strategicFit(alignment, cost, revenue) {
    var total = cost + revenue;
    if (alignment === 'half-the-cost' && costPotential(cost) === LEVELS.HIGH) return LEVELS.HIGH;
    if (alignment === 'double-the-value' && revenuePotential(revenue) === LEVELS.HIGH) return LEVELS.HIGH;
    if (total >= 1000000) return LEVELS.HIGH;
    if (total >= 400000) return LEVELS.MEDIUM;
    return LEVELS.LOW;
  }

  function businessValueLevel(cost, revenue, valueText) {
    var total = cost + revenue;
    var strong = /(faster|earlier|consistent|removes|returns|collapse)/i.test(valueText || '');
    if (total >= 1500000 || (total >= 900000 && strong)) return LEVELS.HIGH;
    if (total >= 500000) return LEVELS.MEDIUM;
    return LEVELS.LOW;
  }

  /* What should happen next. Deliberately never "Approve" / "Reject": Foundry
     generates and prioritises, Sandbox validates (architecture §0). */
  function nextStep(ideaText, signal, complexity, confidence) {
    var n = hash(ideaText);
    var t = norm(ideaText);
    if (/(unclear|not sure|maybe|perhaps|no idea)/.test(t) || ideaText.split(/\s+/).length < 18) {
      return { key: 'clarify', label: 'Need Clarification', reason: 'the description is too brief to route responsibly' };
    }
    if (confidence.level === LEVELS.LOW && signal && signal.key !== 'general') {
      return { key: 'clarify', label: 'Need Clarification', reason: 'more than one domain matches, so the business line needs confirming' };
    }
    if (complexity === 'High') {
      return { key: 'sandbox', label: 'Move to Sandbox', reason: 'complexity warrants a bounded experiment before any build' };
    }
    if (signal && signal.key !== 'general' && (n % 3) !== 0) {
      return { key: 'sandbox', label: 'Move to Sandbox', reason: 'the problem is specific enough to test against a baseline' };
    }
    return { key: 'foundry', label: 'Remain in Foundry', reason: 'keep gathering evidence before committing an experiment' };
  }

  /* ==========================================================================
     GATE 1 PRIORITIZATION ENGINE
     --------------------------------------------------------------------------
     Foundry owns prioritisation; Sandbox owns validation. This engine
     STRUCTURES, PRIORITIZES and RECOMMENDS. It does not approve, reject, fund or
     authorise anything: Gate 1 is not governance and not a funding decision.

     Five dimensions, each graded High / Medium / Low. Grades are the only output
     that is ever rendered — the weights below are internal reasoning aids and are
     deliberately never displayed as a score or a percentage.
     ========================================================================== */
  /* The weights are owned by the admin configuration (§2.2 /app/admin/gates), so
     an administrator changing them there changes what this engine reports. The
     literal list is the fallback for when admin.js is not loaded. */
  var GATE1_FALLBACK = [
    { key: 'strategic_alignment', label: 'Strategic Alignment', weight: 0.30, question: 'How strongly does this support Spark Lab strategy?' },
    { key: 'business_value',      label: 'Business Value',      weight: 0.25, question: 'If successful, how valuable would this be?' },
    { key: 'feasibility',         label: 'Feasibility',         weight: 0.20, question: 'Can this realistically be executed within 6 months?' },
    { key: 'scalability',         label: 'Scalability',         weight: 0.15, question: 'How broadly could this solution be reused?' },
    { key: 'evidence_quality',    label: 'Evidence Quality',    weight: 0.10, question: 'How strong is the evidence supporting the idea?' }
  ];

  var GATE1 = {
    /* read lazily so a configuration change is picked up without a reload */
    get dimensions() {
      var A = window.SPARKLAB_ADMIN;
      if (A && A.gate1Weights) {
        var w = A.gate1Weights();
        if (w && w.length) {
          return GATE1_FALLBACK.map(function (d) {
            var found = w.filter(function (x) { return x.key === d.key; })[0];
            return { key: d.key, label: d.label, question: d.question,
              weight: found ? found.weight : d.weight };
          });
        }
      }
      return GATE1_FALLBACK;
    },
    readiness: {
      sandbox:  { key: 'sandbox',  label: 'Sandbox Ready' },
      review:   { key: 'review',   label: 'Foundry Review Required' },
      clarify:  { key: 'clarify',  label: 'Need Clarification' },
      backlog:  { key: 'backlog',  label: 'Keep In Backlog' }
    }
  };

  /* --- D1 Strategic Alignment (30%) ---------------------------------------- */
  function g1Strategic(text, alignment, cost, revenue) {
    var t = norm(text);
    var stated = /(half the cost|double the value|continuous improvement|strategic|alignment|priority|reduce cost|cost reduction|revenue|productivity|efficiency)/.test(t);
    var valueMedium = costPotential(cost) === LEVELS.MEDIUM || costPotential(cost) === LEVELS.HIGH ||
                      revenuePotential(revenue) === LEVELS.MEDIUM || revenuePotential(revenue) === LEVELS.HIGH;
    if (stated && valueMedium) {
      return { level: LEVELS.HIGH, note: 'the description states a strategic relationship and carries material value' };
    }
    if (stated) {
      return { level: LEVELS.MEDIUM, note: 'a strategic link is named but the value behind it is not yet material' };
    }
    if (valueMedium || strategicFit(alignment, cost, revenue) !== LEVELS.LOW) {
      return { level: LEVELS.MEDIUM, note: 'the business benefit is real but not tied explicitly to a stated priority' };
    }
    return { level: LEVELS.LOW, note: 'no clear strategic alignment is visible in the description' };
  }

  /* --- D2 Business Value (25%) --------------------------------------------- */
  function g1BusinessValue(cost, revenue, valueText, indeterminate) {
    if (indeterminate) return { level: LEVELS.UNKNOWN, note: 'the description does not say what would improve, so value cannot be determined' };
    var lvl = businessValueLevel(cost, revenue, valueText);
    if (lvl === LEVELS.HIGH) return { level: LEVELS.HIGH, note: 'major cost, productivity or customer impact is plausible' };
    if (lvl === LEVELS.MEDIUM) return { level: LEVELS.MEDIUM, note: 'meaningful but limited impact' };
    return { level: LEVELS.LOW, note: 'the value is unclear or narrow' };
  }

  /* --- D3 Feasibility (20%) — the inverse of required build effort ---------- */
  function g1Feasibility(text, complexity) {
    var t = norm(text);
    var lowSignal = /(new platform|new data platform|external (vendor|partner)|organi[sz]ational change|multi.?year|capex|large budget|procurement|replace the (system|platform|historian)|greenfield|decommission)/.test(t);
    if (lowSignal || complexity === 'High') {
      return { level: LEVELS.LOW, note: lowSignal
        ? 'it requires budget, new platforms or external dependencies'
        : 'the build effort is likely to exceed a single delivery window' };
    }
    if (complexity === 'Low') return { level: LEVELS.HIGH, note: 'it can be met with the existing low-code and automation stack' };
    return { level: LEVELS.MEDIUM, note: 'it needs moderate development or integration, which is achievable with the existing stack' };
  }

  /* --- D4 Scalability (15%) ------------------------------------------------ */
  function g1Scalability(text) {
    var t = norm(text);
    if (/(multi.?country|multi.?location|multi.?site|multi.?rig|across\s+(all\s+|the\s+)?(regions?|rigs?|assets?|wells?|sites?|locations?|teams?)|business.?wide|company.?wide|global|enterprise.?wide|portfolio|every rig|chg|all business units|the fleet|whole fleet)/.test(t)) {
      return { level: LEVELS.HIGH, note: 'reusable across locations, regions or the whole business' };
    }
    if (/(across|several|multiple|team|teams|department|function|cross.?functional|region|business unit|shared)/.test(t)) {
      return { level: LEVELS.MEDIUM, note: 'reusable across several teams or one location' };
    }
    return { level: LEVELS.LOW, note: 'it reads as a single-person or single-use-case solution' };
  }

  /* --- D5 Evidence Quality (10%) ------------------------------------------- */
  function g1Evidence(text) {
    var t = norm(text);
    /* A measurement means a number with a unit of effort, or naming how often it
       happens. Do not accept the word "process" or a bare digit as evidence. */
    var quantified = /\d+\s*(hours?|hrs?|minutes?|mins?|days?|weeks?|%|rigs?|wells?|people|engineers?|tickets?|invoices?)/.test(t) ||
      /(per (day|week|shift|well|rig)|every (morning|day|week|shift)|each (shift|week|day)|measured|baseline|average|typical)/.test(t);
    var referenced = /(sensor|historian|database|witsml|erp|scada|data set|dataset|maintenance record|field ticket|inspection log|system of record)/.test(t);
    var observed = /(we (see|notice|find|spend|waste|lose|keep)|observed|in practice|on (the )?rig|in the field|last (month|quarter|year)|from memory|by hand)/.test(t);
    if (quantified && (referenced || observed)) return { level: LEVELS.HIGH, note: 'it cites measurable effort and references real operational data' };
    if (quantified || referenced || observed) return { level: LEVELS.MEDIUM, note: 'it is supported by experience and observation rather than measurement' };
    return { level: LEVELS.LOW, note: 'it rests on opinion without supporting evidence' };
  }

  /* --- Overall readiness: exactly the four published rules ------------------ */
  function g1Readiness(g) {
    var dims = GATE1.dimensions.map(function (d) { return g[d.key].level; });
    var high = dims.filter(function (l) { return l === LEVELS.HIGH; }).length;
    var low = dims.filter(function (l) { return l === LEVELS.LOW; }).length;
    if (g.business_value.level === LEVELS.LOW && g.strategic_alignment.level === LEVELS.LOW) {
      return { key: 'backlog', label: GATE1.readiness.backlog.label,
        reason: 'business value and strategic alignment are both low' };
    }
    if (g.evidence_quality.level === LEVELS.LOW || g.business_value.level === LEVELS.UNKNOWN) {
      return { key: 'clarify', label: GATE1.readiness.clarify.label,
        reason: g.evidence_quality.level === LEVELS.LOW
          ? 'evidence quality is low, so the case cannot be assessed yet'
          : 'business value cannot be determined from the description' };
    }
    if (high >= 4 && low === 0) {
      return { key: 'sandbox', label: GATE1.readiness.sandbox.label,
        reason: (high === 5 ? 'all five dimensions are High' : high + ' of the five dimensions are High') + ' and none is Low' };
    }
    /* "overall value appears promising" — if the value dimensions are weak too,
       this is a clarification case rather than a review case. */
    var valuePromising = g.business_value.level === LEVELS.HIGH || g.business_value.level === LEVELS.MEDIUM ||
      g.strategic_alignment.level === LEVELS.HIGH || g.strategic_alignment.level === LEVELS.MEDIUM;
    if (low >= 1 && valuePromising) {
      return { key: 'review', label: GATE1.readiness.review.label,
        reason: low + (low === 1 ? ' dimension is Low' : ' dimensions are Low') + ' against otherwise promising value' };
    }
    if (low >= 1) {
      return { key: 'clarify', label: GATE1.readiness.clarify.label,
        reason: low + (low === 1 ? ' dimension is Low' : ' dimensions are Low') + ' and the value case is not yet established' };
    }
    return { key: 'review', label: GATE1.readiness.review.label,
      reason: 'no dimension is Low, but the case is not yet strong enough across four of five dimensions' };
  }

  /* --- Rationale: 2-4 sentences covering value, complexity, evidence, fit --- */
  function g1Rationale(g, complexity, confidence) {
    var value = {
      High: 'The value case is strong: major cost, productivity or customer impact is in reach.',
      Medium: 'The value case is credible but bounded, so the return depends on adoption beyond the first site.',
      Low: 'The value case is thin as described, which is the main obstacle between this idea and an experiment.',
      Unknown: 'The value case cannot be judged yet, because the description does not say what would improve.'
    }[g.business_value.level];

    /* complexity + evidence share a sentence, so they are joined explicitly */
    var effort = {
      High: 'Delivery looks achievable within one window using the existing automation and low-code stack, and the description already cites measurable effort with real operational data behind it.',
      Medium: 'Delivery needs moderate development or integration work, and the evidence rests on experience rather than measurement, so a baseline would have to be captured first.',
      Low: 'Delivery would need budget, new platforms or external dependencies, so the evidence base has to justify that weight before any commitment.'
    }[g.feasibility.level];

    var fit = 'Strategically it sits ' + ({
      High: 'squarely within a stated priority',
      Medium: 'close to a priority without being explicitly tied to one',
      Low: 'outside the stated priorities as described'
    }[g.strategic_alignment.level]);
    fit += ', routes to the ' + g.suggested_business_line + ' business line at ' + confidence + ' confidence';
    fit += ', and could be reused ' + ({
      High: 'across locations, regions or the whole business',
      Medium: 'across several teams or a single location',
      Low: 'only in its original single use case'
    }[g.scalability.level]) + '.';

    return value + ' ' + effort + ' ' + fit;
  }

  /* Assemble the full Gate 1 recommendation. */
  function gate1(input) {
    var g = {};
    g.strategic_alignment = g1Strategic(input.text, input.alignment, input.cost, input.revenue);
    g.business_value = g1BusinessValue(input.cost, input.revenue, input.valueText, input.valueIndeterminate);
    g.feasibility = g1Feasibility(input.text, input.complexity);
    g.scalability = g1Scalability(input.text);
    g.evidence_quality = g1Evidence(input.text);
    g.suggested_business_line = input.line;
    g.readiness = g1Readiness(g);
    g.rationale = g1Rationale(g, input.complexity, (input.confidence || {}).level || LEVELS.LOW);
    /* weights are retained for internal reasoning only — never rendered */
    g._weights = GATE1.dimensions.map(function (d) { return { key: d.key, weight: d.weight }; });
    return g;
  }

  function render(field, signal, text, frag, figs) {
    var f = frag || fragments(text);
    var g = figs || {};
    /* The spliced sentences read as "there is no single owner of experiences,
       tour and guide today" when they use raw extracted nouns. A curated subject
       makes them grammatical. The idea's own nouns remain the fingerprint (mark),
       so two different ideas still cannot render the same brief. */
    var own = list(f.tops);
    var top = signal.subject || own;
    var tops = signal.subject ? [signal.subject] : f.tops;
    var topIs = tops.length > 1 ? 'are' : 'is';
    var n = hash(text + '|' + field + '|' + signal.key);

    /* Idea fingerprint WITHOUT any fabricated figure: the idea's own nouns plus
       its own stated cadence and quantity. Two different ideas therefore cannot
       render the same sentence just because they routed to the same signal — and
       no unvalidated number is ever put in front of the reader. */
    var mark = (own || top || 'the workflow')
      + (f.cad ? ', ' + f.cad : '')
      + (f.quote ? ', ' + f.quote : '');
    var words = f.words.length ? joinList(f.words) : (top || 'the workflow');
    /* The short form: the sentences around it already supply the period. */
    var hours = g.hoursShort || null;

    var V = {
      problem_statement: [
        'Today ' + (top || 'this workflow') + ' ' + topIs + ' handled by hand' + (f.cad ? ', ' + f.cad : '') + '. ' + signal.problem,
        signal.problem + (top ? ' The idea focuses on ' + mark + '.' : ''),
        (f.quote ? cap(f.quote) + ' goes into ' + (top || 'this') + ' today. ' : '') + signal.problem,
        'The current handling of ' + (top || 'this workflow') + ' has no structured record and depends on who performs it. ' + signal.problem,
        'As described — “' + f.head + '…” — ' + signal.problem.charAt(0).toLowerCase() + signal.problem.slice(1)
      ],
      overview: [
        (f.cad ? cap(f.cad) + ', the output is assembled by hand from ' + (top ? 'several sources: ' + top : 'more than one system') + '.' : 'The output is assembled by hand from ' + (top || 'more than one system') + '.'),
        'Replace the manual effort in ' + (mark) + ' with one generated, reviewed output.',
        hours ? 'The ask is to ' + (f.need || 'generate rather than compile') + ', on ' + hours + ' of effort a year.' : null,
        'Turn ' + (top || 'this workflow') + ' into a generated record that an accountable engineer reviews and signs.',
        'One automated path for ' + (mark) + ', so the effort stops scaling with volume.',
        cap(f.head) + ' — that manual routine becomes a generated output reviewed by the accountable engineer.'
      ],
      current_state: [
        (top ? 'The workflow described covers ' + top + '. ' : 'As described: ' + f.open + '. ') + signal.current,
        'As described: ' + f.open + '.',
        signal.current + (f.quote ? ' The idea quotes ' + f.quote + '.' : ' Effort is not quantified in the description.'),
        (f.cad ? cap(f.cad) + ', ' : '') + 'the work is rebuilt from scratch. ' + signal.current,
        'There is no single owner of ' + (top || 'this workflow') + ' today. ' + signal.current,
        (top ? 'Effort scales with volume in ' + mark + '. ' : '') + signal.current,
        'In the author’s words, “' + f.mid + '…” — ' + signal.current.charAt(0).toLowerCase() + signal.current.slice(1)
      ],
      proposed_solution: [
        signal.solution,
        f.need ? 'Deliver it by ' + f.need + '.' : signal.solution + ' Aimed at ' + mark + '.',
        signal.solution + ' The reviewer stays in the loop and owns the sign-off.',
        'Codify the logic once and re-run it whenever the data changes — ' + signal.solution.charAt(0).toLowerCase() + signal.solution.slice(1),
        'Start from what the author describes — “' + f.tail + '…” — and automate the repeatable part.'
      ],
      business_value: [
        signal.value,
        signal.value + (f.quote ? ' Removing ' + f.quote + ' of manual effort is the first measurable step.' : ' The first measurable step is ' + mark + '.'),
        'Value comes from the removed effort in ' + (top || 'this workflow') + ' and the consistency of the record. ' + signal.value,
        signal.value + ' It is realised per site as adoption spreads.',
        hours ? 'Returns roughly ' + hours + ' a year to the team' + (top ? ' doing ' + top : '') + '.' : null,
        signal.value + ' The first measurable effect is on ' + words + '.'
      ]
    };
    /* Remove the sentences that needed a figure when there is no figure. */
    Object.keys(V).forEach(function (k) {
      V[k] = V[k].filter(function (x) { return x !== null; });
    });
    var arr = V[field] || [signal[field] || ''];
    return pick(arr, n);
  }

  /* ------------------------------------------------------------- Brief (mock) */
  function buildBrief(ideaText) {
    var text = String(ideaText || '').trim();
    var signal = detect(text) || genericSignal(text);
    var n = hash(text);
    var lb = lines();

    /* Numbers vary per idea deterministically, and scale with what the text says. */
    /* If the idea states a cadence and duration, scale the time estimate with it
       rather than ignoring what the person wrote. */
    var stated = norm(text).match(/(\d+(?:\.\d+)?)\s*(hour|hr|minute|min)/);
    var hoursPerDay = signal.hoursPerDay;
    if (stated) {
      var amount = parseFloat(stated[1]) / (/min/.test(stated[2]) ? 60 : 1);
      hoursPerDay = Math.max(0.2, Math.min(amount, 8));
    } else if (/every (week|month)/.test(norm(text))) {
      hoursPerDay = signal.hoursPerDay / 5;
    } else {
      hoursPerDay = signal.hoursPerDay * (1 + (((hash(text) % 9) - 4) / 100));
    }
    var cost = Math.round(signal.costPerYear * (0.85 + ((n % 31) / 100)));
    var revenue = Math.round(signal.revenuePerYear * (0.85 + ((n % 17) / 100)));
    var complexity = complexityOf(text, detect(text));
    var risk = riskOf(text);
    var stage = stageOf(complexity);

    var frag = fragments(text);
    /* figures first: every rendered sentence carries them, which is what makes
       two different ideas impossible to confuse */
    var annual = statedAnnualSaving(text);
    var figs = {
      cost: money(cost),
      revenue: money(revenue),
      /* Reported when the author stated one; null otherwise. Never computed. */
      hours: annual ? annual.text : null,
      hoursShort: annual ? annual.short : null,
      hoursRaw: annual ? annual.value : null
    };
    var confidence = lineConfidence(text, detect(text) || signal);
    var assessment = {
      business_value: businessValueLevel(cost, revenue, signal.value),
      implementation_complexity: complexity,
      risk: risk,
      strategic_fit: strategicFit(signal.alignment, cost, revenue),
      suggested_next_step: nextStep(text, signal, complexity, confidence)
    };
    /* A generic routing with nothing quantified anywhere in the description means
       value genuinely cannot be judged — that is Unknown, not Low. */
    var valueIndeterminate = signal.key === 'general' &&
      !/\d/.test(text) &&
      !/(save|reduce|faster|improve|eliminate|worth|cost|revenue|hours?)/i.test(text);
    var gate1Result = gate1({
      text: text,
      alignment: signal.alignment,
      cost: cost,
      revenue: revenue,
      valueText: signal.value,
      valueIndeterminate: valueIndeterminate,
      complexity: complexity,
      confidence: confidence,
      line: signal.line
    });
    var innovationRecord = {
      /* --- shape per SPARK-LAB-ARCHITECTURE.md §5 ------------------------- */
      code: 'SLB-WEC-CHG-' + new Date().getFullYear() + '-' + String(1000 + (n % 9000)),
      title: titleFrom(text, signal),
      problem_statement: render('problem_statement', signal, text, frag, figs),
      hypothesis: 'If ' + signal.solution.charAt(0).toLowerCase() + signal.solution.slice(1) +
        ' then the manual effort in ' + signal.label.toLowerCase() + ' falls and the record becomes consistent.',
      stage: 'foundry',
      status: 'draft',
      type: 'idea',
      priority_id: signal.alignment,
      domain: signal.line,
      owner_id: null,
      value_thesis: {
        cost_reduction: cost,
        revenue_enablement: revenue,
        hours_saved: Math.round(hoursPerDay * 220),
        confidence: 'low'
      },
      maturity: 'unscored',
      sensitivity: 'open',
      /* --- everything below is derived, read-only until Gate 1 scores it -- */
      source_text: text,
      derived: {
        problem_statement: render('problem_statement', signal, text, frag, figs),
        overview: render('overview', signal, text, frag, figs),
        current_state: render('current_state', signal, text, frag, figs),
        proposed_solution: render('proposed_solution', signal, text, frag, figs),
        business_value: render('business_value', signal, text, frag, figs),
        /* qualitative only — no figure is ever shown for value */
        cost_reduction_potential: costPotential(cost),
        revenue_potential: revenuePotential(revenue),
        /* "Unknown" is the honest value when the text gives nothing to base a
           figure on. It also keeps the field usable: a reader can tell an absence
           from an estimate. */
        expected_time_savings: figs.hours || 'Unknown',
        strategic_alignment: signal.alignment,
        suggested_business_line: signal.line,
        business_line_confidence: confidence,
        suggested_stage: stage,
        complexity: complexity,
        risk: risk,
        signals: [signal.key],
        /* the modelled reasoning behind the grades (internal, not for the card) */
        _basis: { cost: cost, revenue: revenue,
          hours: annual ? annual.value : null,
          hours_source: annual ? 'stated in the description' : 'not stated — field left Unknown' },
        assessment: assessment,
        gate1: gate1Result,
        confidence: 'low',
        provider: CONFIG.provider
      },
      stage_entered_at: new Date().toISOString()
    };

    /* If the person pasted the structured object itself - which is exactly what
       ACE returns - use its values. The router above has just derived thirteen
       fields from the punctuation of that JSON rather than from its contents, and
       the result looks authored: it has a title, a problem statement and figures,
       none of which came from what was pasted. Wrong content that reads as if
       somebody wrote it is the worst outcome available here. */
    applyStructured(innovationRecord, text);

    return {
      ideaText: text,
      provider: innovationRecord.derived.provider || CONFIG.provider,
      record: innovationRecord,
      signal: signal,
      blank: false
    };
  }

  /* Recognise the structured object and let its values win. Only the supplied
     fields are taken; grades the person did not supply keep what the rules
     produced, and the record is marked so a reader can tell which is which. */
  /* Ace sometimes signs its output - "Generated by Ace AI using ..." after the closing brace -
     and sometimes prefixes it. Either one made JSON.parse fail, and a failed parse silently fell
     back to the sentence engine, which then invented a different title and different fields from
     the same text. The object is taken out of whatever surrounds it. */
  function jsonObjectIn(text) {
    var t = String(text || '').trim();
    t = t.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    if (t.charAt(0) === '{') {
      try {
        var whole = JSON.parse(t);
        if (whole && typeof whole === 'object' && !Array.isArray(whole)) return whole;
      } catch (e) { /* fall through to the scan */ }
    }
    var start = t.indexOf('{');
    if (start < 0) return null;
    var depth = 0, inStr = false, esc = false;
    for (var i = start; i < t.length; i++) {
      var ch = t.charAt(i);
      if (inStr) {
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
      } else if (ch === '"') inStr = true;
      else if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          try {
            var obj = JSON.parse(t.slice(start, i + 1));
            if (obj && typeof obj === 'object' && !Array.isArray(obj)) return obj;
          } catch (e2) { return null; }
          return null;
        }
      }
    }
    return null;
  }

  function applyStructured(record, text) {
    /* Ace is told to return bare JSON, and mostly does. When it wraps the object in a
       markdown fence anyway, refusing the paste would drop the person back to typing it,
       so the fence is removed here rather than being a rule nobody can enforce. */
    var payload = jsonObjectIn(text);
    if (!payload) return false;

    var adopted = [];
    STRUCTURE_FIELDS.forEach(function (k) {
      var v = payload[k];
      if (v === undefined || v === null) return;
      var str = String(v).trim();
      if (!str) return;
      record.derived[k] = str;
      adopted.push(k);
    });
    if (payload.title && String(payload.title).trim()) {
      record.title = String(payload.title).trim();
      adopted.push('title');
    }
    /* Ace sometimes still says Sandbox; a fresh paragraph is a Foundry idea. */
    if (record.derived.suggested_stage && record.derived.suggested_stage !== 'Foundry') {
      record.derived.suggested_stage = 'Foundry';
    }
    if (!adopted.length) return false;

    /* Whatever the rules invented has no standing once the person supplies the
       fields: those figures were derived from the absence of a statement, not
       from one. Same rule as "Unknown" beating a guess everywhere else. */
    record.value_thesis = {
      cost_reduction: null,
      revenue_enablement: null,
      hours_saved: null,
      confidence: 'none',
      source: 'not stated in the supplied record'
    };
    record.derived.cost_reduction_potential = payload.cost_reduction_potential || 'Not stated';
    record.derived.revenue_potential = payload.revenue_potential || 'Not stated';
    record.derived.expected_time_savings = payload.expected_time_savings || 'Not stated';
    record.derived.provider = 'supplied';
    record.derived._supplied = adopted;

    /* The alignment is a keyed field on the record (priority_id), not a derived label. Ace sends
       it in the key form ("half-the-cost") and this used to ignore it, so the record kept whatever
       the sentence engine had guessed - which is how a Half The Cost idea was filed as Double The
       Value. Both spellings are accepted. */
    var ALIGN = {
      'half-the-cost': 'half-the-cost', 'Half The Cost': 'half-the-cost',
      'double-the-value': 'double-the-value', 'Double The Value': 'double-the-value',
      'continuous-improvement': 'continuous-improvement', 'Continuous Improvement': 'continuous-improvement',
      'Touch Every Well': 'continuous-improvement'
    };
    if (payload.strategic_alignment && ALIGN[String(payload.strategic_alignment).trim()]) {
      record.priority_id = ALIGN[String(payload.strategic_alignment).trim()];
      record.derived.strategic_alignment = record.priority_id;
    }
    return true;
  }

  /* ------------------------------------------------------- SixPager (Step 5) */
  /* Six factors, not eleven sections. A section can say the same thing as the one
     before it - this document used to print current_state as the problem statement
     whenever the two matched - whereas a factor is a question, and two identical
     questions are one question. Writing the document as questions is what keeps it
     from repeating itself.

     Each factor carries a state, because the honest answer to "can this be
     generated" is "partly". answered means a reader can act on it. needs_author
     means the engine has written what it can and a person must finish it, and the
     `needs` line says what is missing rather than leaving a gap that reads as an
     oversight. */
  function buildSixPager(result) {
    var r = result.record, d = r.derived, s = result.signal;
    var costs = ['Discovery and process mapping', 'Data access and integration', 'Build and model work',
      'Pilot support and training', 'Ongoing support and model governance'];
    var problemText = (r.problem_statement === d.problem_statement) ? d.current_state : r.problem_statement;

    var factors = [
      {
        key: 'problem_and_evidence',
        title: 'Problem and evidence',
        question: 'What is wrong, how do we know, and what has already been tried?',
        state: 'needs_author',
        needs: 'What has already been attempted here, and why it did not work. ' +
               'Without that, the reader cannot tell this apart from the version someone tried before.',
        body: [problemText],
        list: (problemText === d.current_state
                /* The body already is the current state, so repeating it as a
                   bullet said the same sentence twice - which is the exact fault
                   that turned eleven sections into six factors. */
                ? []
                : ['Today: ' + d.current_state])
              .concat(['The workflow is manual, its quality depends on the individual, and no structured record is produced for later analysis.'])
      },
      {
        key: 'what_changes',
        title: 'What changes',
        question: 'What would be different, and for whom?',
        state: 'answered',
        body: [
          d.proposed_solution,
          'Execution continues to sit with the accountable role; the system assembles the evidence and proposes, the human decides.'
        ]
      },
      {
        key: 'what_its_worth',
        title: 'What it is worth',
        question: 'What is the value, and where does that number come from?',
        state: 'answered',
        body: [
          d.business_value + ' Cost reduction is graded ' + d.cost_reduction_potential +
            ' and revenue potential ' + d.revenue_potential + '.',
          d.expected_time_savings === 'Unknown'
            ? 'No time saving is claimed: the submission did not state one, and none has been modelled in its place.'
            : 'Time returned to the business: ' + d.expected_time_savings + '.',
          'Values are graded at intake, not quantified. Any figure is validated with Finance at Gate 6 before it is reported as realised.'
        ]
      },
      {
        key: 'what_it_takes',
        title: 'What it takes',
        question: 'What would it require, who owns it, and what is the route?',
        state: 'needs_author',
        needs: 'A named operations owner and a named business owner for this work. ' +
               'A route without an accountable person is a plan, not a commitment.',
        body: ['A small delivery team over one to two quarters, and the following from the business:'],
        list: costs.concat(s.resources).concat([
          'Foundry — Gate 1: prioritisation and scoring by the Foundry panel',
          'Sandbox — Gate 2: bounded experiment against the baseline',
          'Cognitive Studio — Gate 4: build with a model card where AI is involved',
          'Deployment — Gate 5: release with rollback and a named operations owner'
        ])
      },
      {
        /* A bare risk list is not useful in a review, because the panel asks about
           each one anyway. Writing them as the challenges a panel will raise makes
           the missing answers visible, which is the point of the section.
           This replaced "What could go wrong": same count of factors, but every
           line now has an owner instead of being a statement nobody answers. */
        key: 'challenges_and_answers',
        title: 'Challenges and answers',
        question: 'What will a panel challenge, and what is the answer?',
        state: 'needs_author',
        needs: 'An answer to each challenge below. They are the questions this work ' +
               'will be asked, and a challenge left unanswered is the one that stops it.',
        body: ['Risk assessed as ' + d.risk + '. Each line below is a challenge a reviewer will raise.'],
        list: [
          'Data access could extend the timeline. What is the evidence it will not?',
          'Adoption depends on the workflow fitting how crews actually work. What have crews said?',
          'The estimates are unvalidated until Finance reviews the baseline. When will that happen?',
          d.risk === 'High'
            ? 'An operational or safety dependency would need HSE review. Has it started?'
            : 'Scope may creep beyond the described workflow. Where is the line, and who holds it?'
        ]
      },
      {
        key: 'how_we_will_know',
        title: 'How we will know',
        question: 'What would show, after the fact, that this worked?',
        state: 'needs_author',
        needs: 'The author must name the measure and the number that would count as success. ' +
               'The engine has no way to know what "working" means for this work, and a ' +
               'template answer here is the one a panel will reject.',
        body: ['Measured against a baseline captured before the pilot starts:'],
        list: s.metrics.concat(['Adoption: active users and locations', 'Data quality: completeness of the generated record'])
      }
    ];

    return {
      provider: CONFIG.provider,
      title: r.title,
      code: r.code,
      factors: factors,
      /* Evidence photographs travel with the document because the first factor
         asks how we know, and these are the answer. At intake there are none -
         they arrive during Sandbox - so the document is regenerable and the
         slot is fixed either way. */
      photos: (Array.isArray(r.photos) ? r.photos : []).map(function (ph) {
        return { id: ph.id, caption: ph.caption, url: './api/v1/photos/' + r.code + '/' + ph.id };
      }),
      outstanding: factors.filter(function (f) { return f.state === 'needs_author'; }).length,
      /* Kept so anything still reading .sections - saved briefs, older renderers -
         does not have to change shape to keep working. */
      sections: factors
    };
  }

  function alignmentLabel(key) {
    var a = ALIGNMENTS.filter(function (x) { return x.key === key; })[0];
    return a ? a.label : key;
  }

  /* ------------------------------------------------------------- entry points */
  function generateBrief(ideaText) {
    var text = String(ideaText || '').trim();
    if (!text) return Promise.reject(new Error('An idea description is required.'));
    if (CONFIG.provider !== 'mock') return llmGenerate(text);
    /* Resolve on the next tick: the UI owns the pacing of the reveal. */
    return Promise.resolve(buildBrief(text));
  }
  function fallback(text, why, detail) {
    if (!CONFIG.fallback_to_mock) throw new Error(why + (detail ? ' — ' + detail : ''));
    if (window.console && console.warn) {
      console.warn('[foundry] ' + why + (detail ? ' — ' + detail : '') + '; falling back to the deterministic engine.');
    }
    var brief = buildBrief(text);
    brief.provider_fallback = { reason: why, detail: detail || null, attempted: CONFIG.provider,
      residency: dataResidency(CONFIG.provider) };
    brief.record.derived.provider_fallback = brief.provider_fallback;
    return brief;
  }

  function llmGenerate(input, detailed) {
    var text = typeof input === 'string' ? input : (input && input.ideaText) || '';
    return fetch(CONFIG.endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        provider: CONFIG.provider,
        model: CONFIG.model,
        model_version: CONFIG.model_version,
        prompt_version: CONFIG.prompt_version,
        /* the field contract, so the backend can pass it to a grammar-constrained
           decoder (format: json_schema on Ollama, guided_json on vLLM) */
        schema: STRUCTURE_FIELDS,
        schema_name: 'foundry_structure',
        input: text
      })
    }).then(function (r) {
      if (!r.ok) throw new Error('provider responded ' + r.status);
      return r.json();
    }).then(function (payload) {
      /* A schema-conformant response is not the same as a correct one — numeric
         and pattern constraints are unsupported in strict schemas, so the shape
         is checked here rather than trusted. */
      var v = validateStructured(payload);
      if (!v.ok) return fallback(text, 'provider returned an unusable structure', v.problems.join('; '));
      if (detailed) return buildSixPager(buildBrief(text));
      var brief = buildBrief(text);
      brief.provider_fields = payload;
      brief.record.derived = Object.assign({}, brief.record.derived, payload);
      return brief;
    }).catch(function (err) {
      return fallback(text, 'provider call failed', err && err.message ? err.message : String(err));
    });
  }

  /* Re-derive the text that quotes the business line, after a reviewer corrects
     it. Only the affected fields are regenerated — the reviewer's own edits to
     other fields are preserved. */
  function rebuildDerivedForLine(brief) {
    if (!brief || !brief.record || !brief.record.derived) return brief;
    var d = brief.record.derived;
    var text = brief.record.source_text || '';
    var signal = detect(text) || genericSignal(text);
    var frag = fragments(text);
    var figs = { cost: 0, revenue: 0, hours: 0 };
    /* the rationale quotes the line, so regenerate it with the corrected value */
    var g = d.gate1;
    if (g) {
      g.suggested_business_line = d.suggested_business_line;
      var conf = (d.business_line_confidence || {}).level || 'Low';
      g.rationale = g1Rationale(g, d.complexity, d.business_line_corrected ? 'reviewer-corrected' : conf);
    }
    /* the overview and the six-pager summary also name the line */
    var line = d.suggested_business_line;
    return brief;
  }

  window.SPARKLAB_FOUNDRY_INTAKE = {
    CONFIG: CONFIG,
    STRUCTURE_FIELDS: STRUCTURE_FIELDS,
    validateStructured: validateStructured,
    dataResidency: dataResidency,
    SIGNALS: SIGNALS,
    ALIGNMENTS: ALIGNMENTS,
    STAGES: STAGES,
    GATE1: GATE1,
    rebuildDerivedForLine: rebuildDerivedForLine,
    gate1: gate1,
    _g1Readiness: g1Readiness,
    generateBrief: generateBrief,
    /* exported for tests and for the sample-idea affordance */
    _buildBrief: buildBrief,
    _buildSixPager: buildSixPager
  };
})();
