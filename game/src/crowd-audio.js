/* crowd-audio.js — animated stand crowd and a fully procedural WebAudio mix (crowd bed,
   goal roar, kick thumps, whistle). No audio files, no network requests. */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});
  const THREE = global.THREE;
  const L = FL.Look;
  const C = FL.Config;

  function createCrowd(scene, spots) {
    const geometry = L.snapGeometry(new THREE.BoxGeometry(0.62, 1.25, 0.62), 0.09);
    // Unlit so the coloured dots stay readable under the night fog and at 480x270.
    const material = L.unlitMaterial(0xffffff);
    const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
    mesh.name = 'animated-crowd';
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);

    const palette = [
      new THREE.Color(0x1fc6ad), new THREE.Color(0xe23a4b), new THREE.Color(0xf4d14d),
      new THREE.Color(0xdfe9f5), new THREE.Color(0x3f7fd0), new THREE.Color(0xf28a4b),
      new THREE.Color(0x8da6bd), new THREE.Color(0x1a2b40)
    ];
    const phases = new Float32Array(spots.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      phases[i] = Math.random() * Math.PI * 2;
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, (Math.random() - 0.5) * 0.35, 0);
      dummy.scale.set(0.85 + Math.random() * 0.35, 0.8 + Math.random() * 0.45, 0.85 + Math.random() * 0.3);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, palette[(i * 7 + Math.floor(Math.random() * 3)) % palette.length]);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    const state = { roar: 0, time: 0 };
    function excite(amount) {
      state.roar = Math.min(1.4, Math.max(state.roar, amount));
    }
    function update(dt) {
      state.time += dt;
      state.roar = Math.max(0, state.roar - dt * 0.42);
      const amp = 0.16 + state.roar * 0.95;
      const speed = 3.0 + state.roar * 5.0;
      for (let i = 0; i < spots.length; i++) {
        const s = spots[i];
        const wave = Math.sin(state.time * speed + phases[i] + s.x * 0.07 + s.z * 0.11);
        dummy.position.set(s.x, s.y + Math.max(0, wave) * amp + state.roar * 0.3, s.z);
        dummy.rotation.set(0, 0, wave * 0.09 * (1 + state.roar));
        dummy.scale.set(0.95, 0.9 + Math.max(0, wave) * 0.18, 0.95);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    return { mesh: mesh, update: update, excite: excite, state: state };
  }

  function createAudio() {
    let ctx = null;
    let master = null;
    let crowdGain = null;
    let crowdSource = null;
    let muted = false;
    let baseCrowd = 0.085;

    function makeNoiseBuffer() {
      const seconds = 2;
      const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let smooth = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        smooth = smooth * 0.86 + white * 0.14;
        data[i] = smooth * 1.8;
      }
      return buffer;
    }

    function unlock() {
      if (ctx) {
        if (ctx.state === 'suspended') ctx.resume();
        return;
      }
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return;
      try { ctx = new AC(); } catch (e) { return; }
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.42;
      master.connect(ctx.destination);

      crowdGain = ctx.createGain();
      crowdGain.gain.value = baseCrowd;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 720;
      band.Q.value = 0.55;
      crowdSource = ctx.createBufferSource();
      crowdSource.buffer = makeNoiseBuffer();
      crowdSource.loop = true;
      crowdSource.connect(band);
      band.connect(crowdGain);
      crowdGain.connect(master);
      crowdSource.start();
    }

    function envelope(gain, peak, attack, decay) {
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), now + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + attack + decay);
    }

    function kick(power) {
      if (!ctx || ctx.state !== 'running') return;
      const p = Math.max(0.2, Math.min(1, power || 0.7));
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(190 + p * 90, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(58, ctx.currentTime + 0.13);
      envelope(gain, 0.34 * p, 0.006, 0.14);
      osc.connect(gain).connect(master);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    }

    function thump(power) {
      if (!ctx || ctx.state !== 'running') return;
      const p = power || 0.7;
      const src = ctx.createBufferSource();
      src.buffer = makeNoiseBuffer();
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 340;
      const gain = ctx.createGain();
      envelope(gain, 0.2 * p, 0.005, 0.11);
      src.connect(low).connect(gain).connect(master);
      src.start();
      src.stop(ctx.currentTime + 0.18);
    }

    function whistle() {
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      [1720, 2480].forEach(function (freq, i) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.linearRampToValueAtTime(freq + 90, now + 0.18);
        osc.frequency.linearRampToValueAtTime(freq - 40, now + 0.42);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(i ? 0.06 : 0.14, now + 0.03);
        gain.gain.setValueAtTime(i ? 0.06 : 0.14, now + 0.3);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);
        osc.connect(gain).connect(master);
        osc.start();
        osc.stop(now + 0.5);
      });
    }

    function roar() {
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      crowdGain.gain.cancelScheduledValues(now);
      crowdGain.gain.setValueAtTime(crowdGain.gain.value, now);
      crowdGain.gain.linearRampToValueAtTime(0.62, now + 0.16);
      crowdGain.gain.setValueAtTime(0.62, now + 0.85);
      crowdGain.gain.exponentialRampToValueAtTime(baseCrowd, now + 3.0);
    }

    function setMuted(value) {
      muted = value;
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.42, ctx.currentTime, 0.05);
    }

    global.__FL98_UNLOCK_AUDIO__ = unlock;
    return {
      unlock: unlock,
      kick: kick,
      thump: thump,
      whistle: whistle,
      roar: roar,
      setMuted: setMuted,
      get muted() { return muted; }
    };
  }

  FL.CrowdAudio = { createCrowd: createCrowd, createAudio: createAudio };
})(window);
