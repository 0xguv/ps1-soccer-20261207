/* commentary.js — the live ticker and momentum bar. Event-driven: match.js pushes lines in,
   this module only renders them and never reads gameplay state. */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});
  const doc = global.document;

  function escapeText(text) {
    return String(text).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function createCommentary() {
    const linesEl = doc.getElementById('commentary-lines');
    const homeFill = doc.getElementById('mom-home');
    const awayFill = doc.getElementById('mom-away');
    const homeLabel = doc.getElementById('mom-home-label');
    const awayLabel = doc.getElementById('mom-away-label');
    const entries = [];
    let lastMomentum = 999;

    function render() {
      if (!linesEl) return;
      const shown = entries.slice(0, 4);
      let html = '';
      for (let i = 0; i < shown.length; i++) {
        const item = shown[i];
        html += '<div class="tick-line ' + (i === 0 ? 'latest' : '') + ' ' + item.kind + '">' +
          '<span class="tick-minute">' + item.minute + "'</span>" +
          '<span class="tick-text">' + escapeText(item.text) + '</span></div>';
      }
      linesEl.innerHTML = html;
    }

    function add(minute, text, kind) {
      entries.unshift({ minute: String(minute), text: text, kind: kind || 'play' });
      if (entries.length > 24) entries.length = 24;
      render();
    }

    function setMomentum(value, home, away) {
      const v = Math.max(-1, Math.min(1, value || 0));
      if (homeLabel && home) homeLabel.textContent = home;
      if (awayLabel && away) awayLabel.textContent = away;
      if (Math.abs(v - lastMomentum) < 0.015) return;
      lastMomentum = v;
      const share = (v + 1) / 2 * 100;
      if (homeFill) homeFill.style.width = share + '%';
      if (awayFill) awayFill.style.width = (100 - share) + '%';
    }

    function clear() {
      entries.length = 0;
      lastMomentum = 999;
      setMomentum(0);
      render();
    }

    return {
      add: add,
      setMomentum: setMomentum,
      clear: clear,
      render: render,
      lines: function () { return entries.slice(0, 8).map(function (e) { return e.minute + "' " + e.text; }); }
    };
  }

  FL.Commentary = { createCommentary: createCommentary, escapeText: escapeText };
})(window);
