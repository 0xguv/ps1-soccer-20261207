/* radar.js — the little broadcast mini-map: pitch markings in a canvas, two kit-coloured
   dot sets, a distinct ball dot and a ring around the active player. Owns no game state:
   match.js pushes positions in every frame. */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});
  const C = FL.Config;
  const P = C.PITCH;

  function createRadar(canvas) {
    canvas = canvas || (global.document && global.document.getElementById('radar'));
    const ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    const W = canvas && canvas.width ? canvas.width : 132;
    const H = canvas && canvas.height ? canvas.height : 84;
    const inset = 5;
    const left = inset;
    const top = inset;
    const width = W - inset * 2;
    const height = H - inset * 2;
    const kit = ['#2ad3bb', '#ff6a78'];

    function mapX(x) { return left + (x + P.halfLength) / (P.halfLength * 2) * width; }
    function mapZ(z) { return top + (z + P.halfWidth) / (P.halfWidth * 2) * height; }

    function setTeams(homeMeta, awayMeta) {
      if (homeMeta) kit[0] = homeMeta.color || (FL.Badges ? FL.Badges.hex(homeMeta.kit) : kit[0]);
      if (awayMeta) kit[1] = awayMeta.color || (FL.Badges ? FL.Badges.hex(awayMeta.kit) : kit[1]);
    }

    function box(x1, z1, x2, z2) {
      const a = mapX(x1), b = mapZ(z1);
      ctx.strokeRect(a, b, mapX(x2) - a, mapZ(z2) - b);
    }

    function markings() {
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(226,246,255,.82)';
      ctx.fillStyle = 'rgba(226,246,255,.82)';
      box(-P.halfLength, -P.halfWidth, P.halfLength, P.halfWidth);
      ctx.beginPath();
      ctx.moveTo(mapX(0), mapZ(-P.halfWidth));
      ctx.lineTo(mapX(0), mapZ(P.halfWidth));
      ctx.stroke();
      ctx.beginPath();
      const rx = 9.2 / P.halfLength * width / 2;
      const ry = 9.2 / P.halfWidth * height / 2;
      if (ctx.ellipse) {
        ctx.ellipse(mapX(0), mapZ(0), rx, ry, 0, 0, Math.PI * 2);
      } else {
        ctx.save();
        ctx.translate(mapX(0), mapZ(0));
        ctx.scale(rx, ry);
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.restore();
      }
      ctx.stroke();
      [-1, 1].forEach(function (side) {
        const far = side < 0 ? -P.halfLength : P.halfLength - P.boxDepth;
        const six = side < 0 ? -P.halfLength : P.halfLength - P.sixDepth;
        box(far, -P.boxHalfWidth, far + P.boxDepth, P.boxHalfWidth);
        box(six, -P.sixHalfWidth, six + P.sixDepth, P.sixHalfWidth);
        ctx.beginPath();
        ctx.arc(mapX(side * (P.halfLength - 8.2)), mapZ(0), 1, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    function dot(x, y, color, radius, outline) {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      if (outline) {
        ctx.lineWidth = 1;
        ctx.strokeStyle = outline;
        ctx.stroke();
      }
    }

    function update(teams, ball, active) {
      if (!ctx || !teams || !ball || !ball.pos) return;
      ctx.clearRect(0, 0, W, H);
      markings();
      for (let team = 0; team < 2; team++) {
        const list = team === 0 ? teams.home : teams.away;
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          if (!p || !p.pos) continue;
          const x = mapX(p.pos.x), y = mapZ(p.pos.z);
          dot(x, y, kit[team], 2, 'rgba(4,10,18,.85)');
          if (p === active) {
            ctx.beginPath();
            ctx.arc(x, y, 3.6, 0, Math.PI * 2);
            ctx.lineWidth = 1;
            ctx.strokeStyle = '#ffffff';
            ctx.stroke();
          }
        }
      }
      dot(mapX(ball.pos.x), mapZ(ball.pos.z), '#ffffff', 2.4, '#ffd35c');
    }

    return { update: update, setTeams: setTeams, canvas: canvas };
  }

  FL.Radar = { createRadar: createRadar };
})(window);
