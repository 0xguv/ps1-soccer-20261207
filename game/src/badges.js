/* badges.js — small SVG shield badges built from each club's invented colours and initials.
   Used in the scoreboard, tactics board and full-time report. */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});

  function hex(value) {
    if (typeof value === 'string') return value;
    return '#' + (value >>> 0).toString(16).padStart(6, '0');
  }

  function svg(meta, size) {
    const s = size || 28;
    const fill = hex(meta.kit || 0x2ad3bb);
    const trim = hex(meta.trim || 0xffe06a);
    const initials = FL.Commentary ? FL.Commentary.escapeText(meta.initials || meta.short) : meta.initials;
    return '<svg class="badge-svg" width="' + s + '" height="' + Math.round(s * 1.15) + '" viewBox="0 0 40 46" aria-hidden="true">' +
      '<path d="M20 1 L38 7 V24 C38 34 30 41 20 45 C10 41 2 34 2 24 V7 Z" fill="' + fill + '" stroke="' + trim + '" stroke-width="3"/>' +
      '<path d="M20 4 L35 9 V24 C35 32 28 38 20 42 Z" fill="rgba(255,255,255,.12)"/>' +
      '<text x="20" y="28" text-anchor="middle" font-family="Courier New, monospace" font-size="15" font-weight="700" fill="#ffffff" stroke="#07101c" stroke-width="2.6" paint-order="stroke">' + initials + '</text>' +
      '</svg>';
  }

  FL.Badges = { svg: svg, hex: hex };
})(window);
