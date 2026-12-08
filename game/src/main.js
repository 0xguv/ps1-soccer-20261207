/* main.js — boot only: build the scene once, wire the modules together, run one render loop,
   handle resize, and expose a small debug hook for screenshot QA. */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});
  const THREE = global.THREE;
  const C = FL.Config;

  function boot() {
    const canvas = global.document.getElementById('scene');
    const renderer = FL.Look.createRenderer(canvas);
    const target = FL.Look.createLowResTarget();
    const postFX = FL.Look.createPostFX();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(C.LOOK.sky);
    scene.fog = new THREE.Fog(C.LOOK.sky, C.LOOK.fogNear, C.LOOK.fogFar);

    const cameraRig = FL.Camera.createBroadcastCamera(global.innerWidth / global.innerHeight);
    FL.Pitch.createPitch(scene);
    FL.Pitch.createGoal(scene, -1);
    FL.Pitch.createGoal(scene, 1);
    const stands = FL.Pitch.createStands(scene);
    FL.Pitch.createFloodlights(scene);
    FL.Pitch.createAdBoards(scene);
    FL.Pitch.createNightSky(scene);
    const scoreboard = FL.Pitch.createBigScoreboard(scene);

    const crowd = FL.CrowdAudio.createCrowd(scene, stands.crowdSpots);
    const audio = FL.CrowdAudio.createAudio();
    const input = FL.Input.createInput(canvas);
    let api = null;
    const hud = FL.HUD.createHUD({
      onKickoff: function () { if (api) api.start(); },
      onRestart: function () { if (api) api.restart(); }
    });

    api = FL.Match.createMatch({
      scene: scene, hud: hud, audio: audio, crowd: crowd,
      cameraRig: cameraRig, input: input, scoreboard: scoreboard
    });
    hud.showTitle();
    cameraRig.snapTo(api.ball);

    global.addEventListener('resize', function () {
      renderer.setSize(global.innerWidth, global.innerHeight, false);
      cameraRig.resize(global.innerWidth / global.innerHeight);
    });
    global.document.addEventListener('pointerdown', function () {
      global.__FL98_UNLOCK_AUDIO__ && global.__FL98_UNLOCK_AUDIO__();
    });

    // Harmless QA hook: read a snapshot or force states for screenshots.
    global.__game = {
      get score() { return api.state.score.slice(); },
      get clock() { return api.state.clock; },
      get clockText() { return api.formatClock(api.state.clock); },
      get phase() { return api.state.phase; },
      get ball() { return { x: api.ball.pos.x, y: api.ball.pos.y, z: api.ball.pos.z, owner: api.ball.owner ? api.ball.owner.group.name : null }; },
      get renderer() { return renderer; },
      get scene() { return scene; },
      get lowResTarget() { return target; },
      forceGoal: function (team) { api.forceGoal(team); },
      forceFulltime: function () { api.forceFulltime(); },
      giveBall: function () { FL.BallPhysics.attachBall(api.ball, api.state.activePlayer); },
      restart: function () { api.restart(); },
      kickoff: function (team) { api.kickoff(team || 0); },
      start: function () { api.start(); },
      setClock: function (seconds) { api.state.clock = Math.max(0, Math.min(C.MATCH.realSeconds, seconds)); }
    };

    let last = performance.now();
    let elapsed = 0;
    function frame(now) {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      elapsed += dt;
      api.update(dt);
      input.endFrame();
      renderer.setRenderTarget(target);
      renderer.render(scene, cameraRig.camera);
      postFX.render(renderer, target, elapsed);
      global.requestAnimationFrame(frame);
    }
    global.requestAnimationFrame(frame);
  }

  if (global.document.readyState === 'loading') {
    global.document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
