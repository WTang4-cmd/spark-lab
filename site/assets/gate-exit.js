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
      { key: 'duration', label: 'Experiment period', ask: 'how long the experiment runs',
        ok: (r) => !!from(r, 'duration') },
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
