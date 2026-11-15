/* ============================================================================
   Spark Lab — server settings that are numbers somebody may want to change

   Deliberately not in the browser's stored config: that lives in localStorage
   and vanishes with a profile, which is fine for a display toggle and useless
   for a threshold that gates a stage.

   A missing key falls back to the default in code, so a missing or partial file
   is never an error. Every read is logged by the caller when it changes.
   ============================================================================ */
'use strict';

const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  six_pager: { capex_threshold_usd: 5000 }
};

function load(dataDir) {
  let parsed = null;
  try {
    parsed = JSON.parse(fs.readFileSync(path.join(dataDir, 'config.json'), 'utf8'));
  } catch (e) {
    parsed = null;
  }
  const six = (parsed && parsed.six_pager) || {};
  const n = Number(six.capex_threshold_usd);
  return {
    six_pager: {
      capex_threshold_usd: isFinite(n) && n > 0 ? n : DEFAULTS.six_pager.capex_threshold_usd
    }
  };
}

module.exports = { load, DEFAULTS, FILE: 'config.json' };
