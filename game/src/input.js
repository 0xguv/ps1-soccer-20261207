/* input.js — keyboard edges and holds, optional mouse aim, and click-friendly UI plumbing.
   Gameplay never reads raw key codes; it asks for named actions. */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});
  const C = FL.Config;

  function createInput(canvas) {
    const held = new Set();
    const pressed = new Set();
    const released = new Set();
    const mouse = { x: 0, y: 0, lastMove: -100, active: false };
    const tracked = new Set();
    Object.keys(C.KEYMAP).forEach(function (action) {
      C.KEYMAP[action].forEach(function (code) { tracked.add(code); });
    });

    function onKeyDown(e) {
      if (tracked.has(e.code)) e.preventDefault();
      if (!held.has(e.code)) pressed.add(e.code);
      held.add(e.code);
      if (e.repeat) pressed.delete(e.code);
      global.__FL98_UNLOCK_AUDIO__ && global.__FL98_UNLOCK_AUDIO__();
    }
    function onKeyUp(e) {
      if (tracked.has(e.code)) e.preventDefault();
      held.delete(e.code);
      released.add(e.code);
    }
    function onMouseMove(e) {
      const rect = canvas.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      mouse.y = 1 - ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2;
      mouse.lastMove = performance.now();
      mouse.active = true;
    }
    function onBlur() { held.clear(); pressed.clear(); released.clear(); }

    global.addEventListener('keydown', onKeyDown);
    global.addEventListener('keyup', onKeyUp);
    global.addEventListener('mousemove', onMouseMove);
    global.addEventListener('blur', onBlur);

    function codes(action) { return C.KEYMAP[action] || []; }
    function isDown(action) {
      return codes(action).some(function (code) { return held.has(code); });
    }
    function consume(action) {
      const found = codes(action).some(function (code) { return pressed.has(code); });
      if (found) codes(action).forEach(function (code) { pressed.delete(code); });
      return found;
    }
    function consumeRelease(action) {
      const found = codes(action).some(function (code) { return released.has(code); });
      if (found) codes(action).forEach(function (code) { released.delete(code); });
      return found;
    }
    function endFrame() { pressed.clear(); released.clear(); }

    function aim() {
      if (!mouse.active || performance.now() - mouse.lastMove > 2600) return null;
      if (Math.abs(mouse.x) < 0.08 && Math.abs(mouse.y) < 0.08) return null;
      const x = mouse.x;
      const z = -mouse.y; // screen-up points to the far touchline (-z)
      const len = Math.hypot(x, z) || 1;
      return { x: x / len, z: z / len };
    }

    function movement() {
      let x = 0, z = 0;
      if (isDown('left')) x -= 1;
      if (isDown('right')) x += 1;
      if (isDown('up')) z -= 1;
      if (isDown('down')) z += 1;
      return { x: x, z: z };
    }

    return {
      isDown: isDown,
      consume: consume,
      consumeRelease: consumeRelease,
      endFrame: endFrame,
      aim: aim,
      movement: movement,
      dispose: function () {
        global.removeEventListener('keydown', onKeyDown);
        global.removeEventListener('keyup', onKeyUp);
        global.removeEventListener('mousemove', onMouseMove);
        global.removeEventListener('blur', onBlur);
      }
    };
  }

  FL.Input = { createInput: createInput };
})(window);
