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

  const ITEMS = {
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
        ok: (r) => !!text(r && r.sponsor_id) }
    ]
  };

  /* `check(record, 'G2')` -> { ok, items: [{key, label, ok, ask}] }
     Items that fail carry `ask`, which is the sentence the interface shows. A gate with
     no exit list is open, because inventing conditions for a gate nobody specified would
     be worse than having none. */
  function check(record, gate) {
    const list = ITEMS[gate];
    if (!list) return { ok: true, items: [] };
    const items = list.map((it) => ({
      key: it.key,
      label: it.label,
      ok: !!it.ok(record || {}),
      ask: it.ask
    }));
    return { ok: items.every((i) => i.ok), items };
  }

  function missing(record, gate) {
    return check(record, gate).items.filter((i) => !i.ok);
  }

  return { check, missing, ITEMS };
}));
