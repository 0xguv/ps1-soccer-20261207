/* camera.js — elevated broadcast sideline camera: frame-rate independent smooth ball follow,
   both goals kept in shot, and a trauma^2 shake offset owned here (never in the simulation). */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});
  const THREE = global.THREE;

  function createBroadcastCamera(aspect) {
    const camera = new THREE.PerspectiveCamera(44, aspect || 1.78, 0.5, 420);
    const state = { focusX: 0, focusZ: 0, trauma: 0, time: 0 };

    function addTrauma(amount) {
      state.trauma = Math.min(1, state.trauma + amount);
    }

    function resize(newAspect) {
      camera.aspect = newAspect;
      camera.updateProjectionMatrix();
    }

    function update(dt, ball) {
      // Follow only a fraction of ball x: the whole pitch, and both goals, stay readable.
      const targetX = Math.max(-11, Math.min(11, ball.pos.x * 0.28));
      const targetZ = Math.max(-3.5, Math.min(3.5, ball.pos.z * 0.12));
      const t = 1 - Math.exp(-3.1 * dt);
      state.focusX += (targetX - state.focusX) * t;
      state.focusZ += (targetZ - state.focusZ) * t;

      // Shake decays in real time and rides on top of the smoothed follow target.
      state.time += dt;
      state.trauma = Math.max(0, state.trauma - 1.35 * dt);
      const shake = state.trauma * state.trauma;
      const sx = shake * 2.6 * Math.sin(state.time * 27.3);
      const sy = shake * 1.9 * Math.sin(state.time * 21.7 + 1.3);
      const sz = shake * 1.2 * Math.sin(state.time * 18.1 + 2.6);

      camera.position.set(state.focusX + sx, 46 + sy, 76 + state.focusZ + sz);
      camera.lookAt(state.focusX * 0.82, 0.6, -2 + state.focusZ * 0.35);
    }

    function snapTo(ball) {
      state.focusX = Math.max(-11, Math.min(11, ball.pos.x * 0.28));
      state.focusZ = 0;
      state.trauma = 0;
      update(0, ball);
    }

    return { camera: camera, update: update, resize: resize, addTrauma: addTrauma, snapTo: snapTo, state: state };
  }

  FL.Camera = { createBroadcastCamera: createBroadcastCamera };
})(window);
