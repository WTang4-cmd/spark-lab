/* ============================================================================
   Spark Lab — Catalog artwork (procedural, deterministic, offline)
   ----------------------------------------------------------------------------
   Every listing needs a premium visual without shipping bitmap assets. These
   generators draw category-specific product imagery in the approved blue/white
   glass palette. Output is an inline SVG data URI, so cards carry zero network
   cost and every product gets artwork that matches its category.
   ========================================================================== */
window.SPARKLAB_ART = (function () {
  'use strict';

  const ID = { n: 0 };
  function uid(prefix) { ID.n += 1; return prefix + ID.n; }

  const PALETTE = {
    operations:   ['#061a3f', '#0f3d99', '#3b6fe0', '#7fd8ff'],
    ai:           ['#071e4d', '#1750c8', '#38bdf8', '#b9d8f7'],
    automation:   ['#08234f', '#1d4ed8', '#4a86d6', '#9fd4ff'],
    customer:     ['#0a2a6d', '#1642b8', '#5fd0ff', '#dceafb'],
    productivity: ['#061a3f', '#123f9e', '#4a86d6', '#b9d8f7']
  };

  /* ------------------------------------------------------------- primitives */
  function frame(w, h, c, seed) {
    const g1 = uid('g'), g2 = uid('g'), gp = uid('p');
    return {
      id: { sky: g1, glow: g2, grid: gp },
      defs: `
        <linearGradient id="${g1}" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="${c[0]}"/><stop offset="0.55" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[0]}"/>
        </linearGradient>
        <radialGradient id="${g2}" cx="0.72" cy="0.22" r="0.75">
          <stop offset="0" stop-color="${c[2]}" stop-opacity="0.5"/><stop offset="1" stop-color="${c[2]}" stop-opacity="0"/>
        </radialGradient>
        <pattern id="${gp}" width="26" height="26" patternUnits="userSpaceOnUse">
          <path d="M26 0H0V26" fill="none" stroke="${c[3]}" stroke-opacity="0.13" stroke-width="1"/>
        </pattern>`,
      base: `<rect width="${w}" height="${h}" fill="url(#${g1})"/>
             <rect width="${w}" height="${h}" fill="url(#${gp})"/>
             <rect width="${w}" height="${h}" fill="url(#${g2})"/>`
    };
  }

  /* soft glass panel used across all products */
  function panel(x, y, w, h, r, c, opacity) {
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#ffffff" fill-opacity="${opacity || 0.12}" stroke="#ffffff" stroke-opacity="0.35"/>`;
  }

  function huChip(x, y, label, c, value) {
    const w = Math.max(96, label.length * 6.6 + 22);
    const h = value ? 42 : 28;
    return `<g transform="translate(${x},${y})">
      <rect width="${w}" height="${h}" rx="8" fill="${c[0]}" fill-opacity="0.55" stroke="${c[3]}" stroke-opacity="0.45"/>
      <text x="11" y="${value ? 17 : 18}" font-family="Inter,Segoe UI,sans-serif" font-size="9" fill="${c[3]}" letter-spacing="1.1">${label}</text>
      ${value ? `<text x="11" y="34" font-family="Inter,Segoe UI,sans-serif" font-size="13" font-weight="700" fill="#eaf5ff">${value}</text>` : ''}
    </g>`;
  }

  function spark(x, y, w, h, pts, c) {
    const max = Math.max.apply(null, pts), min = Math.min.apply(null, pts);
    const span = (max - min) || 1;
    const d = pts.map((v, i) => {
      const px = x + (w * i) / (pts.length - 1);
      const py = y + h - ((v - min) / span) * h;
      return `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`;
    }).join(' ');
    const dots = pts.map((v, i) => {
      const px = x + (w * i) / (pts.length - 1);
      const py = y + h - ((v - min) / span) * h;
      return `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="2.6" fill="${c[3]}"/>`;
    }).join('');
    return `<path d="${d}" fill="none" stroke="${c[3]}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>${dots}`;
  }

  function bars(x, y, w, h, values, c) {
    const gap = 5, bw = (w - gap * (values.length - 1)) / values.length;
    const max = Math.max.apply(null, values) || 1;
    return values.map((v, i) => {
      const bh = Math.max(4, (v / max) * h);
      const bx = x + i * (bw + gap);
      return `<rect x="${bx.toFixed(1)}" y="${(y + h - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="2.5" fill="${c[3]}" fill-opacity="${0.45 + 0.5 * (v / max)}"/>`;
    }).join('');
  }

  function nodes(list, links, c) {
    const l = links.map(([a, b]) => {
      const p = list[a], q = list[b];
      return `<path d="M${p[0]} ${p[1]} L${q[0]} ${q[1]}" stroke="${c[3]}" stroke-opacity="0.4" stroke-width="1.2"/>`;
    }).join('');
    const n = list.map((p, i) => i === 0
      ? `<circle cx="${p[0]}" cy="${p[1]}" r="9" fill="${c[2]}"/><path d="M${p[0] - 4} ${p[1]} l2.8 2.8 l5.2 -5.6" stroke="#fff" stroke-width="1.7" fill="none" stroke-linecap="round"/>`
      : `<circle cx="${p[0]}" cy="${p[1]}" r="${p[2] || 5}" fill="#ffffff" fill-opacity="0.85" stroke="${c[2]}" stroke-width="1.5"/>`).join('');
    return l + n;
  }

  /* ------------------------------------------------------------ categories */
  const DRAW = {
    /* guided step-by-step execution */
    operations(w, h, c) {
      const rows = 3, out = [];
      out.push(panel(30, 46, 168, 168, 14, c, 0.1));
      for (let i = 0; i < rows; i++) {
        const y = 70 + i * 46;
        out.push(`<circle cx="58" cy="${y}" r="11" fill="${i === 1 ? c[2] : 'none'}" stroke="${c[3]}" stroke-opacity="0.7" stroke-width="1.6"/>`);
        if (i <= 1) out.push(`<path d="M53 ${y} l3.6 3.6 l6.4 -7" stroke="${i === 1 ? '#fff' : c[3]}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`);
        out.push(`<rect x="80" y="${y - 6}" width="${96 - i * 14}" height="7" rx="3.5" fill="${c[3]}" fill-opacity="0.5"/>`);
        out.push(`<rect x="80" y="${y + 6}" width="${64 - i * 8}" height="5" rx="2.5" fill="${c[3]}" fill-opacity="0.28"/>`);
      }
      out.push(panel(216, 62, 176, 136, 14, c, 0.12));
      out.push(bars(238, 92, 132, 84, [4, 7, 5, 9, 6, 10, 7], c));
      return out.join('');
    },
    /* model / inference surfaces */
    ai(w, h, c) {
      const out = [];
      out.push(panel(28, 44, 152, 150, 14, c, 0.12));
      out.push(nodes([[62, 92], [104, 74], [104, 122], [146, 96], [146, 150]], [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4]], c));
      out.push(huChip(196, 52, 'MODEL CONFIDENCE', c, '94.2%'));
      out.push(panel(196, 108, 196, 88, 14, c, 0.12));
      out.push(spark(216, 128, 156, 50, [3, 5, 4, 7, 9, 8, 12], c));
      out.push(`<rect x="196" y="208" width="196" height="1" fill="${c[3]}" fill-opacity="0.3"/>`);
      return out.join('');
    },
    /* flow / pipeline automation */
    automation(w, h, c) {
      const out = [];
      out.push(`<path d="M40 96 H140 M180 96 H250 M290 96 H380" stroke="${c[3]}" stroke-opacity="0.55" stroke-width="2" stroke-dasharray="7 6"/>`);
      out.push(`<rect x="140" y="74" width="40" height="44" rx="8" fill="#ffffff" fill-opacity="0.9"/>`);
      out.push(`<path d="M152 96 l7 7 l14 -16" stroke="${c[1]}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`);
      out.push(`<rect x="250" y="74" width="40" height="44" rx="8" fill="${c[2]}"/>`);
      out.push(`<path d="M262 96 h16 M270 88 v16" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>`);
      [[40, 96, 14], [380, 96, 14]].forEach(([x, y, r]) => {
        out.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="#ffffff" fill-opacity="0.9" stroke="${c[2]}" stroke-width="1.6"/>`);
      });
      out.push(`<text x="40" y="150" font-family="Inter,Segoe UI,sans-serif" font-size="9" fill="${c[3]}" letter-spacing="1.1">TRIGGER</text>`);
      out.push(`<text x="250" y="150" font-family="Inter,Segoe UI,sans-serif" font-size="9" fill="${c[3]}" letter-spacing="1.1">ACTION</text>`);
      out.push(panel(40, 176, 392, 62, 12, c, 0.1));
      out.push(bars(60, 192, 352, 34, [6, 4, 8, 5, 9, 6, 4, 7, 5, 8, 6, 9], c));
      return out.join('');
    },
    /* dashboards customers see */
    customer(w, h, c) {
      const out = [];
      out.push(panel(28, 46, 200, 200, 14, c, 0.12));
      out.push(`<rect x="44" y="62" width="80" height="7" rx="3.5" fill="${c[3]}" fill-opacity="0.6"/>`);
      out.push(bars(44, 86, 168, 70, [5, 8, 6, 9, 7], c));
      out.push(`<rect x="44" y="176" width="168" height="1" fill="${c[3]}" fill-opacity="0.25"/>`);
      out.push(spark(44, 190, 168, 40, [2, 4, 3, 6, 8, 7, 10], c));
      out.push(panel(248, 46, 176, 88, 14, c, 0.14));
      out.push(`<text x="266" y="72" font-family="Inter,Segoe UI,sans-serif" font-size="9" fill="${c[3]}" letter-spacing="1.1">SERVICE PERFORMANCE</text>`);
      out.push(`<text x="266" y="106" font-family="Inter,Segoe UI,sans-serif" font-size="26" font-weight="700" fill="#eaf5ff">98.4%</text>`);
      out.push(panel(248, 148, 176, 98, 14, c, 0.12));
      out.push(nodes([[290, 190], [340, 172], [340, 214], [390, 196]], [[0, 1], [0, 2], [1, 3], [2, 3]], c));
      return out.join('');
    },
    /* documents, knowledge, people */
    productivity(w, h, c) {
      const out = [];
      out.push(panel(46, 40, 150, 200, 12, c, 0.92));
      out.push(`<rect x="46" y="40" width="150" height="34" rx="12" fill="${c[1]}" fill-opacity="0.85"/>`);
      out.push(`<rect x="62" y="54" width="60" height="7" rx="3.5" fill="#eaf5ff" fill-opacity="0.9"/>`);
      [96, 118, 134, 156, 172, 194, 210].forEach((y, i) => {
        out.push(`<rect x="62" y="${y}" width="${i % 3 === 0 ? 112 : i % 3 === 1 ? 88 : 100}" height="6" rx="3" fill="${c[1]}" fill-opacity="0.32"/>`);
      });
      out.push(panel(214, 62, 200, 156, 14, c, 0.14));
      out.push(`<text x="234" y="90" font-family="Inter,Segoe UI,sans-serif" font-size="9" fill="${c[3]}" letter-spacing="1.1">ANSWERED IN FIELD</text>`);
      out.push(`<text x="234" y="126" font-family="Inter,Segoe UI,sans-serif" font-size="26" font-weight="700" fill="#eaf5ff">74%</text>`);
      out.push(`<path d="M234 146 H394" stroke="${c[3]}" stroke-opacity="0.25"/>`);
      out.push(spark(234, 158, 160, 44, [3, 4, 6, 5, 8, 9, 11], c));
      return out.join('');
    }
  };

  /* ---------------------------------------------------------------- public */
  function svg(product, w, h) {
    w = w || 480; h = h || 260;
    const c = PALETTE[product.category] || PALETTE.operations;
    const f = frame(w, h, c, product.slug);
    const art = (DRAW[product.category] || DRAW.operations)(w, h, c);
    /* slice (not meet): product imagery is decorative, so it fills the card frame
       edge to edge and crops, rather than letterboxing inside a different aspect. */
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${escAttr(product.name)} product artwork">` +
      `<defs>${f.defs}</defs>${f.base}${art}` +
      huChip(w - 160, h - 46, product.shortName || '', c) +
      `</svg>`;
  }

  function dataUri(product, w, h) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(product, w, h));
  }

  function escAttr(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ------------------------------------------- product detail "screenshots"
     Abstract UI mockups in the approved glass palette. Each product gets the
     same three surfaces so the detail page always has an Overview / Analytics /
     Evidence story rather than one decorative image. */
  function screenshot(product, kind) {
    const w = 900, h = 560, c = PALETTE[product.category] || PALETTE.operations;
    const f = frame(w, h, c, product.slug + kind);
    const titles = {
      overview: 'OPERATIONS VIEW',
      analytics: 'INSIGHTS &amp; TRENDS',
      evidence: 'EVIDENCE &amp; AUDIT'
    };
    const body = {
      overview: `
        <rect x="40" y="86" width="220" height="430" rx="16" fill="#ffffff" fill-opacity="0.13" stroke="#ffffff" stroke-opacity="0.3"/>
        ${[118, 164, 210, 256, 302].map((y, i) => `<rect x="62" y="${y}" width="${14}" height="14" rx="4" fill="${c[3]}" fill-opacity="${i === 0 ? 0.95 : 0.5}"/><rect x="88" y="${y + 3}" width="${140 - i * 12}" height="8" rx="4" fill="${c[3]}" fill-opacity="0.38"/>`).join('')}
        <rect x="286" y="86" width="574" height="200" rx="16" fill="#ffffff" fill-opacity="0.13" stroke="#ffffff" stroke-opacity="0.3"/>
        ${bars(318, 130, 510, 120, [5, 8, 6, 10, 7, 9, 6, 11, 8], c)}
        <rect x="286" y="302" width="278" height="214" rx="16" fill="#ffffff" fill-opacity="0.13" stroke="#ffffff" stroke-opacity="0.3"/>
        ${spark(316, 350, 218, 130, [3, 5, 4, 7, 6, 9, 12], c)}
        <rect x="582" y="302" width="278" height="214" rx="16" fill="#ffffff" fill-opacity="0.13" stroke="#ffffff" stroke-opacity="0.3"/>
        ${nodes([[640, 400], [720, 360], [720, 440], [800, 400], [800, 460]], [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4]], c)}`,
      analytics: `
        <rect x="40" y="86" width="820" height="200" rx="16" fill="#ffffff" fill-opacity="0.13" stroke="#ffffff" stroke-opacity="0.3"/>
        ${spark(80, 130, 740, 120, [2, 4, 3, 6, 5, 8, 7, 10, 9, 13], c)}
        ${[0, 1, 2, 3].map((i) => `<rect x="${40 + i * 210}" y="302" width="190" height="214" rx="16" fill="#ffffff" fill-opacity="0.13" stroke="#ffffff" stroke-opacity="0.3"/>
          <text x="${62 + i * 210}" y="336" font-family="Inter,Segoe UI,sans-serif" font-size="10" fill="${c[3]}" letter-spacing="1.2">KPI ${i + 1}</text>
          <text x="${62 + i * 210}" y="378" font-family="Inter,Segoe UI,sans-serif" font-size="28" font-weight="700" fill="#eaf5ff">${['18%', '94%', '2.1x', '62%'][i]}</text>
          ${bars(62 + i * 210, 400, 146, 92, [4 + i, 7, 5, 9, 6 + i], c)}`).join('')}`,
      evidence: `
        <rect x="40" y="86" width="500" height="430" rx="16" fill="#ffffff" fill-opacity="0.94"/>
        <rect x="40" y="86" width="500" height="48" rx="16" fill="${c[1]}" fill-opacity="0.9"/>
        <text x="64" y="116" font-family="Inter,Segoe UI,sans-serif" font-size="11" fill="#eaf5ff" letter-spacing="1.4">GENERATED EVIDENCE PACK</text>
        ${[162, 190, 218, 246, 274, 302, 330, 358, 386, 414, 442].map((y, i) => `<rect x="66" y="${y}" width="${i % 4 === 0 ? 300 : i % 3 === 0 ? 200 : 400}" height="8" rx="4" fill="${c[1]}" fill-opacity="0.3"/>`).join('')}
        <rect x="66" y="470" width="180" height="26" rx="13" fill="${c[1]}" fill-opacity="0.12"/>
        <rect x="262" y="470" width="120" height="26" rx="13" fill="${c[1]}" fill-opacity="0.12"/>
        <rect x="564" y="86" width="296" height="200" rx="16" fill="#ffffff" fill-opacity="0.13" stroke="#ffffff" stroke-opacity="0.3"/>
        <text x="588" y="120" font-family="Inter,Segoe UI,sans-serif" font-size="10" fill="${c[3]}" letter-spacing="1.2">REPRODUCIBILITY</text>
        ${nodes([[640, 190], [700, 160], [700, 224], [770, 190]], [[0, 1], [0, 2], [1, 3], [2, 3]], c)}
        <rect x="564" y="302" width="296" height="214" rx="16" fill="#ffffff" fill-opacity="0.13" stroke="#ffffff" stroke-opacity="0.3"/>
        ${bars(592, 348, 240, 130, [6, 9, 7, 11, 8], c)}`
    }[kind] || '';

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${escAttr(product.name)} — ${escAttr(titles[kind] || '')}">` +
      `<defs>${f.defs}</defs>${f.base}` +
      `<rect x="20" y="20" width="860" height="520" rx="20" fill="#ffffff" fill-opacity="0.06" stroke="#ffffff" stroke-opacity="0.28"/>` +
      `<circle cx="48" cy="52" r="5" fill="${c[3]}" fill-opacity="0.8"/><circle cx="66" cy="52" r="5" fill="${c[3]}" fill-opacity="0.5"/><circle cx="84" cy="52" r="5" fill="${c[3]}" fill-opacity="0.3"/>` +
      `<text x="820" y="57" text-anchor="end" font-family="Inter,Segoe UI,sans-serif" font-size="10" fill="${c[3]}" letter-spacing="1.3">${titles[kind] || ''}</text>` +
      body + `</svg>`;
  }

  function screenshotUri(product, kind) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(screenshot(product, kind));
  }

  return { svg, dataUri, screenshot, screenshotUri, PALETTE };
})();
