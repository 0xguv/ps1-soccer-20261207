/* camera.js — side-on broadcast camera: lower and closer than a tactical view, smooth ball
   follow with a gentle final-third zoom, both goals kept in shot at centre/kickoff, and a
   trauma^2 shake offset owned here (never in the simulation). */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});
  const THREE = global.THREE;

  const HEIGHT = 32;       // lower than the old 46: a side-on, slightly elevated look
  const DEPTH = 75;        // both goals (and their nets) stay inside the frame at centre/kickoff
  const LOOK_Z = -4;       // puts the crowd + ad boards in a strip along the top

  function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
  function focusFor(ball) { return clamp(ball.pos.x * 0.45, -24, 24); }
  function zoomFor(ball) { return 1 - 0.2 * clamp(Math.abs(ball.pos.x) / 34, 0, 1); }

  function createBroadcastCamera(aspect) {
    const camera = new THREE.PerspectiveCamera(44, aspect || 1.78, 0.5, 420);
    const state = { focusX: 0, focusZ: 0, zoom: 1, trauma: 0, time: 0 };

    function addTrauma(amount) {
      state.trauma = Math.min(1, state.trauma + amount);
    }

    function resize(newAspect) {
      camera.aspect = newAspect;
      camera.updateProjectionMatrix();
    }

    function update(dt, ball) {
      const t = 1 - Math.exp(-3.1 * dt);
      state.focusX += (focusFor(ball) - state.focusX) * t;
      state.focusZ += (clamp(ball.pos.z * 0.16, -4, 4) - state.focusZ) * t;
      state.zoom += (zoomFor(ball) - state.zoom) * t;

      // Shake decays in real time and rides on top of the smoothed follow target.
      state.time += dt;
      state.trauma = Math.max(0, state.trauma - 1.35 * dt);
      const shake = state.trauma * state.trauma;
      const sx = shake * 2.6 * Math.sin(state.time * 27.3);
      const sy = shake * 1.9 * Math.sin(state.time * 21.7 + 1.3);
      const sz = shake * 1.2 * Math.sin(state.time * 18.1 + 2.6);

      camera.position.set(state.focusX + sx, HEIGHT * state.zoom + sy,
        DEPTH * state.zoom + state.focusZ + sz);
      camera.lookAt(state.focusX * 0.9, 1.1, LOOK_Z + state.focusZ * 0.35);
    }

    function snapTo(ball) {
      state.focusX = focusFor(ball);
      state.focusZ = 0;
      state.zoom = zoomFor(ball);
      state.trauma = 0;
      update(0, ball);
    }

    return { camera: camera, update: update, resize: resize, addTrauma: addTrauma, snapTo: snapTo, state: state };
  }

  FL.Camera = { createBroadcastCamera: createBroadcastCamera };
})(window);
