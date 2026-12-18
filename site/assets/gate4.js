/* ============================================================================
   Spark Lab — Gate 4: Productise (Cognitive Studio)
   ----------------------------------------------------------------------------
   Architecture §7.3:
     G4 Productise — "Should we build it for real?"
       evidence required: business case, architecture, interfaces, model card
                          (AI), guardrails
       decision rights:   Product Owner + Council

   §7.2  validated -> productising when "Productisation approved (business case
                           + design)", target 3 weeks
   §5.3  productising entry artefacts: model card (if AI), architecture,
                           interfaces, DPM registration + TCC classification
                           requested (added with §7.6)

   INVARIANTS ENFORCED HERE, NOT MERELY DOCUMENTED
     I6  a record of type `ai_model` always carries a ModelCard, and it must be
         current — a card older than 180 days does not satisfy the gate
     I7  reaching `productising` requires DPM registration and a TCC
         classification at least requested (§7.6)
     I8  a model that runs outside the SLB estate needs a recorded egress
         assessment, because that is the point where content leaves the estate

   The ModelCard is the artefact that answers "what is this model for, what is it
   NOT for, and who is accountable for it". It is also the document a reviewer
   asks for, which is why an incomplete one blocks the gate rather than warning.
   ========================================================================== */
(function () {
  'use strict';

  var LEVELS = { HIGH: 'High', MEDIUM: 'Medium', LOW: 'Low' };

  /* §5.2.1 type enum — the gate behaves differently for ai_model */
  var TYPES = ['digital_product', 'ai_model', 'automation', 'analytics', 'process'];

  /* The key is what the store holds; this is what a person reads. "digital_product" in a dropdown
     looks like a database column, because it is one. */
  var TYPE_LABELS = {
    digital_product: 'Digital product',
    ai_model: 'AI model',
    automation: 'Automation',
    analytics: 'Analytics',
    process: 'Process'
  };
  function typeLabel(t) { return TYPE_LABELS[t] || t; }

  var PRODUCT_TYPES = TYPES;

  /* §5.2.7 status */
  var PRODUCT_STATUS = ['build', 'pilot', 'live', 'deprecated', 'retired'];

  /* §7.6 — where a classification can be */
  var TCC_STATES = {
    unregistered: { key: 'unregistered', label: 'Not Registered' },
    requested:    { key: 'requested',    label: 'Classification Requested' },
    classified:   { key: 'classified',   label: 'Classified' },
    exempt:       { key: 'exempt',       label: 'Exempt (recorded)' },
    restricted:   { key: 'restricted',   label: 'Classified With Restrictions' }
  };

  var RECOMMENDATION = {
    productise: { key: 'productise', label: 'Ready To Productise' },
    complete:   { key: 'complete',   label: 'Artefacts Incomplete' },
    reject:     { key: 'reject',     label: 'Not For Build' }
  };

  /* The five things Gate 4 asks for, straight from §7.3. */
  /* The five questions were written for a software team. Most of what comes through here is a
     continuous-improvement or field change, where a model card does not exist and "architecture"
     means the steps somebody follows. The list is filtered by record type, and the words are the
     ones people use: "how it works", "controls". */
  var EVIDENCE = [
    { key: 'business_case', label: 'Business case',
      question: 'Is the value stated with a baseline, a target and a unit?' },
    { key: 'design', label: 'How it works',
      question: 'Is it written down well enough for somebody else to run it - the parts, the steps, the hand-offs?' },
    { key: 'model_card', label: 'Model card', types: ['ai_model'],
      question: 'For an AI model: purpose, limits, oversight and review date?' },
    { key: 'guardrails', label: 'Controls',
      question: 'What stops this going wrong once people are using it?' },
    { key: 'trade_compliance', label: 'Trade compliance',
      question: 'Is it registered in DPM and is the classification requested?' }
  ];

  /* Which questions apply to a record of this type. A process improvement is not asked for a model
     card, and the page does not show the item it will not ask for. */
  function evidenceFor(type) {
    var t = esc(type) || 'digital_product';
    return EVIDENCE.filter(function (e) { return !e.types || e.types.indexOf(t) >= 0; });
  }

  var MODEL_CARD_REQUIRED = ['purpose', 'intended_use', 'out_of_scope_use', 'approved_by'];
  var MODEL_CARD_RECOMMENDED = ['training_data_lineage', 'evaluation_metrics', 'bias_checks', 'drift_policy'];

  var MODEL_CARD_MAX_AGE_DAYS = 180;

  function esc(s) { return String(s == null ? '' : s); }
  function filled(v) {
    if (v == null) return false;
    if (Array.isArray(v)) return v.length > 0;
    if (typeof v === 'object') return Object.keys(v).length > 0;
    return esc(v).trim() !== '';
  }
  function daysBetween(iso, now) {
    var t = new Date(iso).getTime();
    if (isNaN(t)) return null;
    /* `now` arrives as an ISO string from assess() and as a number elsewhere. A
       string minus a number is NaN, and NaN fails every comparison - so a card
       three hundred days old graded as "not stale", which meant I6 never fired.
       Coerced here rather than at each call site, because this is the one place
       that knows both shapes reach it. */
    var ref = now === undefined || now === null ? Date.now() : new Date(now).getTime();
    if (isNaN(ref)) ref = Date.now();
    return Math.floor((ref - t) / 86400000);
  }

  /* ------------------------------------------------------------ model card -- */
  /* Grade a ModelCard. Returns the grade plus the specific gaps, because "your
     card is incomplete" is useless without saying which field is missing. */
  function gradeModelCard(card, type, now) {
    if (type !== 'ai_model') {
      return { required: false, level: null, missing: [], stale: false,
        note: 'not an AI model, so a model card is not required' };
    }
    if (!card || !filled(card)) {
      return { required: true, level: LEVELS.LOW, missing: MODEL_CARD_REQUIRED.slice(), stale: false,
        note: 'this is an AI model, so invariant I6 requires a model card and there is none' };
    }
    var missing = MODEL_CARD_REQUIRED.filter(function (k) { return !filled(card[k]); });
    var recommendedMissing = MODEL_CARD_RECOMMENDED.filter(function (k) { return !filled(card[k]); });

    /* I6 says "current within 180 days" — an old card is not a current card */
    var age = card.last_reviewed_at ? daysBetween(card.last_reviewed_at, now) : null;
    var stale = age === null || age > MODEL_CARD_MAX_AGE_DAYS;

    /* I8: a model that runs outside the estate needs a recorded egress assessment */
    var outside = card.runs_outside_estate === true;
    var egressMissing = outside && !filled(card.egress_assessment);

    if (missing.length) {
      return { required: true, level: LEVELS.LOW, missing: missing, stale: stale,
        note: 'the model card is missing: ' + missing.join(', ') };
    }
    if (stale) {
      return { required: true, level: LEVELS.LOW, missing: [], stale: true,
        note: age === null
          ? 'the model card has never been reviewed, so I6 cannot be satisfied'
          : 'the model card was last reviewed ' + age + ' days ago, beyond the 180-day limit' };
    }
    if (egressMissing) {
      return { required: true, level: LEVELS.MEDIUM, missing: [], stale: false,
        note: 'the model runs outside the SLB estate and has no recorded egress assessment (I8)' };
    }
    if (recommendedMissing.length) {
      return { required: true, level: LEVELS.MEDIUM, missing: [], stale: false,
        recommended_missing: recommendedMissing,
        note: 'the card is complete but omits ' + recommendedMissing.join(', ') };
    }
    return { required: true, level: LEVELS.HIGH, missing: [], stale: false,
      note: 'purpose, limits, oversight and review date are all recorded and current' };
  }

  /* ----------------------------------------------------------- assessment --- */
  function assess(draft, context) {
    var d = draft || {};
    var ctx = context || {};
    var now = ctx.now || Date.now();
    var type = d.type || 'digital_product';

    /* --- business case --------------------------------------------------- */
    var bc = d.business_case || {};
    var hasThesis = filled(bc.value_thesis) || filled(bc.summary);
    var hasNumbers = filled(bc.baseline_value) && filled(bc.target_value);
    var business_case;
    if (!hasThesis) {
      business_case = { level: LEVELS.LOW, note: 'no business case has been stated' };
    } else if (hasNumbers && filled(bc.unit)) {
      business_case = { level: LEVELS.HIGH, note: 'a value thesis with a baseline, a target and a unit — this can be validated at Gate 6' };
    } else if (hasNumbers) {
      business_case = { level: LEVELS.MEDIUM, note: 'a baseline and target are given but the unit is missing, so the claim cannot be measured' };
    } else {
      business_case = { level: LEVELS.MEDIUM, note: 'the value case is stated without a baseline or target, so it cannot be tested later' };
    }

    /* --- design: architecture + interfaces ------------------------------- */
    var components = d.components || [];
    var interfaces = d.interfaces || [];
    var design;
    if (!components.length && !interfaces.length) {
      design = { level: LEVELS.LOW, note: 'no components or interfaces are specified' };
    } else if (components.length && interfaces.length && filled(d.architecture_note)) {
      design = { level: LEVELS.HIGH, note: components.length + ' components and ' + interfaces.length + ' interfaces defined' };
    } else if (components.length || interfaces.length) {
      design = { level: LEVELS.MEDIUM, note: 'a partial design is recorded' };
    } else {
      design = { level: LEVELS.LOW, note: 'no components or interfaces are specified' };
    }

    /* --- guardrails ------------------------------------------------------ */
    var guardrails = d.guardrails || [];
    var guardrailsGrade;
    if (!guardrails.length) {
      guardrailsGrade = { level: LEVELS.LOW, note: 'no guardrails are recorded' };
    } else if (type === 'ai_model' && guardrails.length < 2) {
      guardrailsGrade = { level: LEVELS.MEDIUM, note: 'an AI model usually needs more than one guardrail — accuracy, scope and human oversight are separate concerns' };
    } else {
      guardrailsGrade = { level: LEVELS.HIGH, note: guardrails.length + ' guardrails recorded' };
    }

    /* --- trade compliance (§7.6, I7) ------------------------------------- */
    var tcc = d.tcc || {};
    var tccState = tcc.classification || 'unregistered';
    var trade_compliance;
    if (tccState === 'unregistered') {
      trade_compliance = { level: LEVELS.LOW, note: 'not registered in DPM, so no export activity including beta testing is permitted (I7)' };
    } else if (tccState === 'requested') {
      trade_compliance = { level: LEVELS.MEDIUM, note: 'classification requested — the 3–4 week TCC lead time now applies to the release date' };
    } else {
      /* A classification WITH restrictions still permits the software — it
         constrains movement, use or support. Blocking productisation would be
         wrong; the restrictions simply have to be carried forward and read, so
         this satisfies I7 and says what must be respected. */
      var limits = (tcc.restrictions || []).length;
      trade_compliance = {
        level: LEVELS.HIGH,
        note: 'classification recorded' + (tcc.ref ? ' (' + tcc.ref + ')' : '') +
          (tccState === 'restricted'
            ? ' with ' + (limits ? limits + ' movement/use/support restriction' + (limits === 1 ? '' : 's') : 'restrictions') +
              ' that must be read before release'
            : '')
      };
    }

    /* --- model card ------------------------------------------------------ */
    var mc = gradeModelCard(d.model_card, type, now);
    var model_card = mc.required
      ? { level: mc.level, note: mc.note }
      : { level: LEVELS.HIGH, note: mc.note };

    var evidence = {
      business_case: business_case,
      design: design,
      model_card: model_card,
      guardrails: guardrailsGrade,
      trade_compliance: trade_compliance
    };

    var applicable = evidenceFor(type);
    var levels = applicable.map(function (e) { return evidence[e.key].level; });
    var low = levels.filter(function (l) { return l === LEVELS.LOW; }).length;

    var recommendation;
    var canProductise = false;
    if (low === 0 && levels.every(function (l) { return l === LEVELS.HIGH; })) {
      canProductise = true;
      recommendation = { key: 'productise', label: RECOMMENDATION.productise.label,
        reason: 'business case, design, guardrails' + (mc.required ? ', model card' : '') +
          ' and trade compliance are all in place' };
    } else if (low > 0) {
      var missing = EVIDENCE.filter(function (e) { return evidence[e.key].level === LEVELS.LOW; })
        .map(function (e) { return e.label; });
      recommendation = { key: 'complete', label: RECOMMENDATION.complete.label,
        reason: missing.length + ' of the five required artefacts are not in place: ' + missing.join(', ') };
    } else {
      var partial = EVIDENCE.filter(function (e) { return evidence[e.key].level === LEVELS.MEDIUM; })[0];
      recommendation = { key: 'complete', label: RECOMMENDATION.complete.label,
        reason: partial ? partial.label + ' is only partial — ' + evidence[partial.key].note
          : 'the artefacts are not yet complete' };
    }

    return {
      evidence: evidence,
      type: type,
      model_card_required: mc.required,
      model_card_missing: mc.missing || [],
      model_card_stale: !!mc.stale,
      recommendation: recommendation,
      can_productise: canProductise,
      /* §7.4 transition target */
      target_stage: 'productising'
    };
  }

  /* ------------------------------------------------------------ decisions --- */
  var G4_KEY = 'sparklab.gate4.productisations.v1';

  function readProductisations() {
    try {
      var raw = window.sessionStorage.getItem(G4_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  }
  function writeProductisations(map) {
    try { window.sessionStorage.setItem(G4_KEY, JSON.stringify(map)); } catch (e) {}
  }

  function save(code, draft) {
    if (!code) return { error: 'A record code is required.' };
    var map = readProductisations();
    map[code] = Object.assign({}, map[code] || {}, draft, { updated_at: new Date().toISOString() });
    writeProductisations(map);
    return map[code];
  }
  function forCode(code) { return readProductisations()[code] || null; }

  /* §7.3 gives G4 to the Product Owner AND the Council — two distinct bodies, so
     two names. One person cannot satisfy both, for the same reason a Gate 3
     reviewer cannot be the owner of the result. */
  function decide(code, draft, decision) {
    var d = decision || {};
    if (!code) return { error: 'A record code is required.' };
    /* One signature. Gate 4 is the TDM's decision - the same person decides whether the thing is
       worth building and signs for it, so a second name here was a second signature the operating
       model never asked for. */
    if (!esc(d.product_owner).trim()) return { error: 'A productisation decision must name the TDM.' };
    if (!esc(d.reason).trim()) return { error: 'A productisation decision must record a reason.' };

    var a = assess(draft, {});
    var approving = d.key === 'productise';

    /* I6/I7 are hard gates. An approval that ignores them would make the
       invariants decorative. */
    if (approving && !a.can_productise) {
      return { error: 'Cannot approve productisation: ' + a.recommendation.reason };
    }
    if (approving && a.model_card_stale) {
      return { error: 'Cannot approve: the model card is not current (I6 requires review within 180 days).' };
    }

    var map = readProductisations();
    var now = new Date().toISOString();
    var entry = {
      record_code: code,
      decision: d.key,
      decision_label: approving ? 'Production' : 'Not For Build',
      approved: approving,
      decided_at: now,
      product_owner: esc(d.product_owner).trim(),
      council_member: null,
      reason: esc(d.reason).trim(),
      /* §5.2.7 DigitalProduct, created on approval */
      product: approving ? {
        record_id: code,
        name: esc(draft.name).trim() || null,
        type: a.type,
        status: 'build',
        owner_id: esc(d.product_owner).trim(),
        dpm_id: (draft.tcc || {}).dpm_id || null,
        tcc_classification: (draft.tcc || {}).classification || 'unregistered',
        tcc_ref: (draft.tcc || {}).ref || null,
        components: draft.components || [],
        interfaces: draft.interfaces || [],
        guardrails: draft.guardrails || [],
        /* who signed each section: 'me' (the owner) or 'cic'. Defaults come from the
           Gate 3 validator, but the choice is part of the record. */
        written_by: draft.written_by || null,
        model_card: a.model_card_required ? (draft.model_card || null) : null
      } : null,
      transition: {
        from: 'validated',
        to: approving ? 'productising' : 'validated',
        gate: 'G4',
        decided_by: esc(d.product_owner).trim(),
        reason: esc(d.reason).trim(),
        at: now
      }
    };
    map[code] = Object.assign({}, map[code] || {}, draft, entry);
    writeProductisations(map);
    /* Attached, not discarded: a gate that needs two signatures answers 202 and the record
       does not move, so the page must be able to tell the difference. */
    map[code]._send = persistToRecord(code, map[code]);
    return map[code];
  }

  /* The entry above already describes a transition, and the record has a place for
     one with `from`, `to`, `gate`, `decided_by`, `reason` and `at`. Nothing was ever
     sending it: the decision stopped at sessionStorage, so it ceased to exist when
     the tab closed. The local copy is kept as a draft, the server copy is the record. */
  function persistToRecord(code, entry) {
    if (!code || !entry || !entry.transition) return Promise.resolve(null);
    /* Only send when the code is a record code. A gate screen driven with a made-up
       code has no record to write to, and a request that must 404 only puts noise in
       the console - the browser logs the 404 itself, so it cannot be caught here. */
    /* The code format is SLB-<region>-<unit>-<year>-<n> (SLB-WEC-CHG-2026-0001). The old check assumed
       SLB-<WC>-<year>-<n>, so every current record code failed it and the decision was never sent - the
       page said 'the record did not move' while the server never saw a request. */
    if (!/^SLB-[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*-\d{4}(?:-\d+)?$/.test(String(code))) return Promise.resolve(null);
    var body = {
      gate: entry.transition.gate,
      reason: entry.transition.reason,
      decision: entry,
      /* The evidence travels with the decision. It used to stay in sessionStorage, so the
         record could be moved through Gate 4 without a business case, a model card or a
         trade-compliance classification ever reaching the server - which is exactly what a
         walk-through with an empty record did. The server now refuses that move. */
      productisation: {
        type: entry.type,
        business_case: entry.business_case,
        components: entry.components,
        interfaces: entry.interfaces,
        architecture_note: entry.architecture_note,
        guardrails: entry.guardrails,
        model_card: entry.model_card,
        tcc: entry.tcc
      }
    };
    /* Only a real stage change is sent as a stage change; a refusal leaves the
       record where it was and is still recorded as a decision. */
    if (entry.approved && entry.transition.to && entry.transition.to !== entry.transition.from) {
      body.stage = entry.transition.to;
    }
    return fetch('./api/v1/records/' + encodeURIComponent(code), {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (r) {
      return r.json().then(function (body) { return { saved: r.ok, status: r.status, body: body }; });
    }).catch(function (e) {
      return { saved: false, status: 0, body: { error: (e && e.message) || 'network' } };
    });
  }

  function reopen(code) {
    var map = readProductisations();
    if (map[code]) {
      delete map[code].decision;
      delete map[code].decision_label;
      delete map[code].approved;
      delete map[code].decided_at;
      delete map[code].transition;
      delete map[code].product;
      writeProductisations(map);
    }
    return map[code] || null;
  }

  function productisedCount() {
    var map = readProductisations();
    return Object.keys(map).filter(function (k) { return map[k].approved === true; }).length;
  }

  window.SPARKLAB_GATE4 = {
    LEVELS: LEVELS, TYPES: TYPES, PRODUCT_TYPES: PRODUCT_TYPES, PRODUCT_STATUS: PRODUCT_STATUS,
    TCC_STATES: TCC_STATES, RECOMMENDATION: RECOMMENDATION, EVIDENCE: EVIDENCE,
    EVIDENCE_FOR: evidenceFor,
    TYPE_LABELS: TYPE_LABELS,
    typeLabel: typeLabel,
    MODEL_CARD_REQUIRED: MODEL_CARD_REQUIRED, MODEL_CARD_RECOMMENDED: MODEL_CARD_RECOMMENDED,
    MODEL_CARD_MAX_AGE_DAYS: MODEL_CARD_MAX_AGE_DAYS, G4_KEY: G4_KEY,
    gradeModelCard: gradeModelCard, assess: assess, save: save, forCode: forCode,
    decide: decide, reopen: reopen, readProductisations: readProductisations,
    productisedCount: productisedCount
  };
})();
