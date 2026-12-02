/* ---------------------------------------------------------------- gate exits ---
   What must be true before a record may leave a stage. One function, used by the
   server to refuse the move and by the browser to grey out the button and say what is
   missing. The same code in both places, because a browser that hides a button and a
   server that refuses the request must not disagree.

   UMD: `window.GateExit` in the browser, `require()` on the server. No dependencies. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GateExit = factory();
}(typeof self !== 'undefined' ? self : this, function () {

  function text(v) { return v == null ? '' : String(v).trim(); }
  function num(v) { return typeof v === 'number' && isFinite(v); }

  /* The four things Gate 2 has always asked for are not top-level fields on a record.
     They are written into `derived`, which is the free-form area a record already has,
     so the exit check reads from there and falls back to the top level. No new field
     was added for this. */
  function from(record, key) {
    const d = record && record.derived && typeof record.derived === 'object' ? record.derived : {};
    if (text(d[key])) return text(d[key]);
    return text(record && record[key]);
  }

  /* Gate 3 asks whether the experiment answered the question Gate 2 admitted. Its items
     read the record's own experiment and readings, not a browser session. */
  function experimentsOf(r) { return Array.isArray(r && r.experiments) ? r.experiments : []; }
  function latestOpen(r) { return experimentsOf(r).slice().pop() || null; }
  function liveReadings(r) {
    const list = Array.isArray(r && r.readings) ? r.readings : [];
    const superseded = new Set(list.map((x) => x && x.supersedes).filter(Boolean));
    return list.filter((x) => x && x.id && !superseded.has(x.id));
  }

  /* A note for whoever adds the next gate: any item whose answer comes from a field that
     names a person's act (`validated_by`, `decided_by`, `recorded_by`) is only as trustworthy
     as the writer of that field. Those fields are set in server.js from the session or from
     the signature, never accepted from the request. An exit rule that reads a client-writable
     "who" field is a gate that anybody can walk through by typing a name. */
  const ITEMS = {
    G3: [
      { key: 'experiment_closed', label: 'A closed experiment',
        ask: 'an experiment that has finished',
        ok: (r) => experimentsOf(r).some((e) => e && e.closed_at) },
      { key: 'run_present', label: 'At least one run',
        ask: 'a run recorded with the parameters it ran with',
        ok: (r) => {
          const done = experimentsOf(r).filter((e) => e && e.closed_at).pop();
          return !!done && Array.isArray(done.runs) && done.runs.length > 0;
        } },
      { key: 'kpi_read', label: 'Every indicator measured',
        ask: 'a reading against each indicator the experiment was admitted for',
        ok: (r) => {
          const done = experimentsOf(r).filter((e) => e && e.closed_at).pop();
          if (!done) return false;
          const live = liveReadings(r);
          const wanted = (done.kpi_ids || []);
          return wanted.length > 0 && wanted.every((id) => live.some((x) => x.kpi_id === id));
        } },
      { key: 'unit_match', label: 'Readings in the indicator\'s own unit',
        ask: 'measurements recorded in the unit the indicator is defined in',
        ok: (r) => {
          const done = experimentsOf(r).filter((e) => e && e.closed_at).pop();
          if (!done) return false;
          const kpis = Array.isArray(r && r.kpis) ? r.kpis : [];
          const live = liveReadings(r).filter((x) => (done.kpi_ids || []).indexOf(x.kpi_id) >= 0);
          return live.every((x) => {
            const k = kpis.filter((y) => y && y.id === x.kpi_id)[0];
            return k && String(x.unit) === String(k.unit);
          });
        } }
    ],
    G2: [
      { key: 'hypothesis', label: 'The hypothesis', ask: 'a falsifiable statement',
        ok: (r) => !!text(r && r.hypothesis) },
      { key: 'data_access', label: 'Data access', ask: 'where the data comes from, and that it is reachable',
        ok: (r) => !!from(r, 'data_access') },
      { key: 'environment', label: 'Experiment environment', ask: 'somewhere reversible to run the experiment',
        ok: (r) => !!from(r, 'environment') },
      { key: 'effort', label: 'Effort estimate', ask: 'how much work the experiment is',
        ok: (r) => !!from(r, 'effort') },
      /* The period is a number of weeks, because the server dates the sandbox window from it.
         Records written before that change carry a sentence instead, so both are accepted and the
         check is about presence either way. */
      { key: 'duration', label: 'Experiment period', ask: 'how many weeks the experiment runs',
        ok: (r) => !!(from(r, 'duration_weeks') || from(r, 'duration')) },
      { key: 'kpi_defined', label: 'At least one indicator', ask: 'what will be measured',
        ok: (r) => Array.isArray(r && r.kpis) && r.kpis.length > 0 },
      { key: 'kpi_complete', label: 'Each indicator with a unit, a baseline and a target',
        ask: 'unit, baseline and target for every indicator',
        ok: (r) => Array.isArray(r && r.kpis) && r.kpis.length > 0 && r.kpis.every(
          (k) => k && text(k.unit) && num(k.baseline) && num(k.target)) },
      { key: 'owner', label: 'An idea owner', ask: 'who owns the experiment',
        ok: (r) => !!text(r && r.owner_id) },
      { key: 'sponsor', label: 'A sponsor', ask: 'which business owner backs it',
        ok: (r) => !!text(r && r.sponsor_id) },
      /* The six pages, and only for an idea that needs money. The threshold is passed in because
         it is a number that may change, and a number written twice - once in the page and once
         here - is a number that will disagree with itself. */
      { key: 'six_pager', label: 'The six pages',
        ask: 'a written case, because this one needs CAPEX',
        ok: (r, o) => {
          const threshold = o && typeof o.capexThreshold === 'number' ? o.capexThreshold : 5000;
          const capex = r && r.capex_usd != null ? Number(r.capex_usd) : null;
          if (capex === null || !isFinite(capex) || capex < threshold) return true;
          return !!text(r && r.six_pager);
        } }
    ],

    /* Gates 4, 5 and 6 were checked only in the browser until now: the pages computed a
       level and greyed the button, while the API moved the record regardless. A walk-through
       with an empty record reached "benefit realised" through all three. These items read
       what the page writes onto the record, so the server refuses what the page would have
       refused. */

    G4: [
      /* Productising needs a case someone can fund, not a sentence. The unit matters
         because Gate 6 compares an actual against a target, and a target with no unit
         cannot be compared with anything. */
      { key: 'business_case', label: 'A stated business case',
        ask: 'what the value is and why it is worth building',
        ok: (r) => {
          const bc = (r && r.productisation && r.productisation.business_case) || {};
          return !!text(bc.value_thesis) || !!text(bc.summary);
        } },
      { key: 'business_case_measurable', label: 'A baseline, a target and a unit',
        ask: 'numbers Gate 6 can hold the result against',
        ok: (r) => {
          const bc = (r && r.productisation && r.productisation.business_case) || {};
          return !!text(bc.baseline_value) && !!text(bc.target_value) && !!text(bc.unit);
        } },
      { key: 'architecture', label: 'The design',
        ask: 'components, interfaces, and a note on how they fit',
        ok: (r) => {
          const p4 = (r && r.productisation) || {};
          const components = Array.isArray(p4.components) ? p4.components : [];
          const interfaces = Array.isArray(p4.interfaces) ? p4.interfaces : [];
          return (components.length > 0 || interfaces.length > 0) && !!text(p4.architecture_note);
        } },
      /* I6. An AI model needs a card, the card needs its fields, and a stale card is not a
         card: the review date is the whole point of keeping one. */
      { key: 'model_card', label: 'A current model card',
        ask: 'purpose, limits, oversight and a review date inside 180 days',
        ok: (r) => {
          const p4 = (r && r.productisation) || {};
          const type = text(p4.type) || text(r && r.type) || 'digital_product';
          if (type !== 'ai_model') return true;
          const mc = p4.model_card || {};
          const required = ['purpose', 'limits', 'oversight', 'review_date'];
          if (!required.every((k) => !!text(mc[k]))) return false;
          const when = Date.parse(text(mc.review_date));
          if (!isFinite(when)) return false;
          return (Date.now() - when) / 86400000 <= 180;
        } },
      /* I7: no export activity of any kind before a classification is registered. */
      { key: 'trade_compliance', label: 'A trade compliance classification',
        ask: 'registered in DPM before anything is released (I7)',
        ok: (r) => {
          const tcc = (r && r.productisation && r.productisation.tcc) || {};
          return text(tcc.classification) !== '' && text(tcc.classification) !== 'unregistered';
        } }
    ],

    G5: [
      /* I4: software nobody owns is nobody's responsibility. */
      { key: 'ops_owner', label: 'A named operational owner',
        ask: 'who is accountable for running it (I4)',
        ok: (r) => {
          const d = (r && r.deployment) || {};
          const rel = (r && r.release) || {};
          return !!text(d.ops_owner) || !!text(rel.operations_owner_id);
        } },
      { key: 'rollback', label: 'A rollback plan',
        ask: 'how it is taken back out if it goes wrong',
        ok: (r) => {
          const d = (r && r.deployment) || {};
          return !!text(d.rollback_plan) || !!text(d.rollback_ref) || !!text((r && r.release || {}).rollback_plan);
        } },
      /* The checklist is six booleans with an owner. An empty checklist must not pass as a
         completed one, which is why this counts the ticks rather than testing the object. */
      { key: 'readiness', label: 'A completed readiness checklist',
        ask: 'monitoring, access, data, support, training and decommissioning all answered',
        ok: (r) => {
          const c = (r && r.deployment && r.deployment.checklist) || {};
          const needed = ['monitoring', 'access', 'data', 'support', 'training', 'decommission'];
          return needed.every((k) => c[k] === true);
        } },
      { key: 'release_version', label: 'A released version',
        ask: 'what was released, so the version can be named later',
        ok: (r) => {
          const rel = (r && r.release) || {};
          return !!text(rel.version);
        } }
    ],

    G6: [
      /* I5: the number is a result only when Finance has validated it against the target
         set at Gate 4. */
      /* The field names are the ones Gate 6's own module writes, not names invented here:
         `measurement_method` and `validated_by` are what a benefit case carries, and a rule
         that read different names would refuse every record the page produced. */
      { key: 'benefit_case', label: 'A benefit case with a measured actual',
        ask: 'the baseline, the actual, and the method that produced it',
        ok: (r) => {
          const b = (r && r.benefit_case) || {};
          return b.baseline_value != null && text(b.baseline_value) !== '' &&
                 b.actual_value != null && text(b.actual_value) !== '' &&
                 !!(text(b.measurement_method) || text(b.method));
        } },
      { key: 'finance_validated', label: 'Finance validation',
        ask: 'the Finance partner who verified the number (I5)',
        ok: (r) => {
          const b = (r && r.benefit_case) || {};
          return !!(text(b.validated_by) || text(b.finance_validated_by));
        } },
      { key: 'adoption', label: 'Measured adoption',
        ask: 'who actually uses it, not who could',
        ok: (r) => {
          const b = (r && r.benefit_case) || {};
          const a = b.adoption;
          if (a && typeof a === 'object') return Object.keys(a).length > 0;
          return !!text(a);
        } }
    ]
  };

  /* `check(record, 'G2')` -> { ok, items: [{key, label, ok, ask}] }
     Items that fail carry `ask`, which is the sentence the interface shows. A gate with
     no exit list is open, because inventing conditions for a gate nobody specified would
     be worse than having none. */
    function check(record, gate, options) {
    const list = ITEMS[gate];
    if (!list) return { ok: true, items: [] };
    const items = list.map((it) => ({
      key: it.key,
      label: it.label,
        ok: !!it.ok(record || {}, options || {}),
      ask: it.ask
    }));
    return { ok: items.every((i) => i.ok), items };
  }

  function missing(record, gate) {
    return check(record, gate).items.filter((i) => !i.ok);
  }

  return { check, missing, ITEMS };
}));
