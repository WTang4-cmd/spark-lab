/* ============================================================================
   Spark Lab — the prompt for the six pages

   The company AI has no connection to this application, so the application
   cannot call it. What it can do is hand the author a prompt assembled from the
   record they already filled in, so they are not retyping their own case into a
   chat window - and so the output comes back in a shape this page can read.

   UMD, so the shape of the prompt can be tested without a browser.
   ============================================================================ */
(function () {
  'use strict';

  const SECTIONS = [
    ['what_and_why', 'What and why', 'the problem, who it affects, and what decision this document asks for'],
    ['evidence', 'What we know', 'how it is done today, with the baseline figures and where each came from'],
    ['design', 'How it would work', 'the smallest experiment that would test it, what is measured, against what target, over what period'],
    ['results', 'What we measured', 'the readings against their baselines; if there are none yet, say what will be measured'],
    ['worth', 'What it is worth', 'the value and where the number comes from'],
    ['next', 'What happens next', 'what is being asked for: resources, time, and who approves']
  ];

  function line(label, value) {
    const v = value == null ? '' : String(value).trim();
    return v ? label + ': ' + v : null;
  }

  /* Everything the record knows, in the order somebody would read it. Blank fields are left out
     rather than printed as empty labels - an empty label invites the model to fill it. */
  function evidence(record) {
    const r = record || {};
    const out = [];
    const push = (l, v) => { const s = line(l, v); if (s) out.push(s); };

    push('Title', r.title);
    push('Problem', r.problem_statement);
    push('Current state', r.current_state);
    push('Proposed solution', r.proposed_solution);
    push('What we expect to change', r.hypothesis);
    push('Expected business value', r.business_value);
    if (r.capex_usd != null) push('Capital needed (USD)', r.capex_usd);
    if (r.priority_id) push('Strategic priority', r.priority_id);

    const kpis = Array.isArray(r.kpis) ? r.kpis : [];
    if (kpis.length) {
      out.push('Indicators:');
      kpis.forEach((k) => {
        if (!k) return;
        const bits = [];
        if (k.baseline != null) bits.push('baseline ' + k.baseline + (k.unit ? ' ' + k.unit : ''));
        if (k.target != null) bits.push('target ' + k.target + (k.unit ? ' ' + k.unit : ''));
        out.push('  - ' + (k.name || k.id) + (bits.length ? ' (' + bits.join(', ') + ')' : ''));
      });
    }

    const readings = (Array.isArray(r.readings) ? r.readings : [])
      .filter((x) => x && !x.superseded_by);
    if (readings.length) {
      out.push('Readings already recorded:');
      readings.forEach((x) => {
        const k = kpis.filter((y) => y && y.id === x.kpi_id)[0] || {};
        out.push('  - ' + (k.name || x.kpi_id) + ': ' + x.value + ' ' + x.unit +
          (x.by ? ' (measured by ' + x.by + ')' : ''));
      });
    } else {
      out.push('Readings already recorded: none yet.');
    }

    const tenets = Array.isArray(r.tenets) ? r.tenets.filter(Boolean) : [];
    if (tenets.length) {
      out.push('Tenets this will not compromise:');
      tenets.forEach((t) => out.push('  - ' + t));
    }
    return out.join('\n');
  }

  function build(record, opts) {
    const o = opts || {};
    const threshold = typeof o.capexThreshold === 'number' ? o.capexThreshold : 5000;
    return [
      'You are writing the six pages of an innovation record for Spark Lab, for an idea that needs',
      'capital of ' + (record && record.capex_usd != null ? '$' + record.capex_usd : 'at least $' + threshold) + '.',
      'The reader decides whether to fund it. Write for that decision.',
      '',
      'Return ONE JSON object with exactly these six keys and nothing else. No prose before or after,',
      'no markdown fences, no extra keys:',
      SECTIONS.map((s) => '  "' + s[0] + '": "..."').join('\n').replace(/^/, '{\n') + '\n}',
      '',
      'What each section is for:',
      SECTIONS.map((s) => '  ' + s[0] + ' — ' + s[2] + '.').join('\n'),
      '',
      'Rules:',
      '- Use only the numbers below. Never invent one. If a figure is not given, write "not yet measured"',
      '  rather than estimating, because somebody will ask where the number came from.',
      '- Label every figure you do use as measured or estimated, and name its source.',
      '- Where there are no readings yet, say what the experiment will measure. Never present a plan as',
      '  a result.',
      '- Two to five sentences per section, in plain English. No bullet lists inside a value.',
      '- If the material below is in Chinese, write the values in English.',
      '',
      'The record so far:',
      evidence(record)
    ].join('\n');
  }

  const API = { build: build, evidence: evidence, SECTIONS: SECTIONS };

  if (typeof module === 'object' && module.exports) module.exports = API;
  else window.SPARKLAB_SIXPAGER_PROMPT = API;
})();
