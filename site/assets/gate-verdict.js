/* ------------------------------------------------------------------ verdict ---
   Gate 3 asks one question: did the experiment reach what Gate 2 said it would?
   This is the recommendation, not the decision. A person confirms or overturns it, and
   overturning has to be argued - which is why the reason lives on the decision and not
   here. UMD, no dependencies: the server recomputes it rather than trusting the client. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GateVerdict = factory();
}(typeof self !== 'undefined' ? self : this, function () {

  function num(v) { return typeof v === 'number' && isFinite(v); }

  /* The latest reading for an indicator that no other reading has replaced. A
     superseded reading is history: it stays on the record, it does not count. */
  function latestReadings(record, experiment) {
    const list = Array.isArray(record && record.readings) ? record.readings : [];
    const superseded = new Set(list.map((r) => r && r.supersedes).filter(Boolean));
    const live = list.filter((r) => r && r.id && !superseded.has(r.id));
    const wanted = new Set((experiment && experiment.kpi_ids) || []);
    const out = {};
    live.forEach((r) => {
      if (wanted.size && !wanted.has(r.kpi_id)) return;
      const prior = out[r.kpi_id];
      if (!prior || String(r.at) > String(prior.at)) out[r.kpi_id] = r;
    });
    return out;
  }

  function judge(kpi, reading) {
    const baseline = kpi && kpi.baseline;
    const target = kpi && kpi.target;
    const direction = (kpi && kpi.direction) || 'down';
    if (!reading || !num(reading.value) || !num(target)) {
      return { baseline: baseline, target: target, direction, latest: reading ? reading.value : null,
               reached: false, moved: false };
    }
    const v = reading.value;
    const reached = direction === 'up' ? v >= target : v <= target;
    let moved = false;
    if (num(baseline) && !reached) {
      moved = direction === 'up' ? v > baseline : v < baseline;
    }
    return { baseline: baseline, target: target, direction: direction, latest: v, reached, moved };
  }

  /* recommend(record, experimentId) ->
       { recommendation, per_kpi: [...] }
     All indicators reached -> validated. At least one reached or moved -> partial.
     Otherwise not_validated, including the case where nothing was measured: an
     experiment with no measurement has not shown anything, and calling that validated
     would be the one lie this gate exists to prevent. */
  function recommend(record, experimentId) {
    const experiments = Array.isArray(record && record.experiments) ? record.experiments : [];
    const experiment = experimentId
      ? experiments.filter((e) => e && e.id === experimentId).pop()
      : experiments[experiments.length - 1];
    const kpis = Array.isArray(record && record.kpis) ? record.kpis : [];
    const readings = latestReadings(record, experiment);
    const wanted = (experiment && experiment.kpi_ids) || kpis.map((k) => k && k.id).filter(Boolean);

    const per = wanted.map((id) => {
      const kpi = kpis.filter((k) => k && k.id === id)[0] || { id, unit: null };
      const judged = judge(kpi, readings[id]);
      return { kpi_id: id, name: kpi.name || null, unit: kpi.unit || null,
               baseline: judged.baseline, target: judged.target, direction: judged.direction,
               latest: judged.latest, reached: judged.reached, moved: judged.moved };
    });

    const reached = per.filter((p) => p.reached).length;
    const moved = per.filter((p) => p.moved).length;
    let recommendation = 'not_validated';
    if (per.length && reached === per.length) recommendation = 'validated';
    else if (reached > 0 || moved > 0) recommendation = 'partial';

    return { recommendation, per_kpi: per, experiment_id: (experiment && experiment.id) || null };
  }

  return { recommend, latestReadings, judge };
}));
