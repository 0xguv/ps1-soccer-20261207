/* main.js — boot only: build the scene once, wire the modules together, run one render loop,
   handle resize, and expose the QA hook used for screenshot checks. */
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
    const stadiumExtras = FL.StadiumExtras.createStadiumExtras(scene);

    const crowd = FL.CrowdAudio.createCrowd(scene, stands.crowdSpots);
    const audio = FL.CrowdAudio.createAudio();
    const input = FL.Input.createInput(canvas);
    const tactics = FL.Tactics.createTactics();
    const cup = FL.Cup.createCup();
    const commentary = FL.Commentary.createCommentary();
    let api = null;
    const hud = FL.HUD.createHUD({
      onTactics: function () { if (api) api.openTactics(); },
      onTacticsChange: function () { /* tactics object is shared; the board re-renders itself */ },
      onKickoff: function () { if (api) api.start(); },
      onNextRound: function () { if (api) api.nextRound(); },
      onRestart: function () { if (api) api.restart(); }
    }, { tactics: tactics, cup: cup, commentary: commentary });

    api = FL.Match.createMatch({
      scene: scene, hud: hud, audio: audio, crowd: crowd,
      cameraRig: cameraRig, input: input, scoreboard: scoreboard,
      tactics: tactics, cup: cup, commentary: commentary, stadiumExtras: stadiumExtras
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

    // QA hook: read a snapshot or force states for screenshot checks. Phases are
    // title, tactics, kickoff, play, out, goal and stats (the full-time report).
    global.__game = {
      get score() { return api.state.score.slice(); },
      get clock() { return api.state.clock; },
      get clockText() { return api.formatClock(api.state.clock); },
      get phase() { return api.state.phase; },
      get screen() { return api.state.phase; },
      get isFulltime() { return api.state.phase === 'stats'; },
      get phases() { return ['title', 'tactics', 'kickoff', 'play', 'out', 'goal', 'stats']; },
      get round() {
        const r = api.cup.current();
        return { index: api.cup.index, label: r.label, opponent: r.opponent, progress: api.cup.progress(), goldenGoal: api.state.goldenGoal };
      },
      get stats() { return api.stats.snapshot(); },
      get summary() { return api.stats.summary(api.state.score[0] > api.state.score[1] ? 0 : (api.state.score[1] > api.state.score[0] ? 1 : -1)); },
      get commentary() { return api.commentary.lines(); },
      get tactics() { return { formation: api.tactics.formation, mentality: api.tactics.mentality, pressing: api.tactics.pressing }; },
      get subsLeft() { return api.state.subsLeft; },
      get ball() { return { x: api.ball.pos.x, y: api.ball.pos.y, z: api.ball.pos.z, owner: api.ball.owner ? api.ball.owner.name : null }; },
      // Read-only inspection handle for automated QA (player rigs, positions, phases).
      get debug() { return api; },
      get renderer() { return renderer; },
      get scene() { return scene; },
      get lowResTarget() { return target; },
      forceGoal: function (team) { api.forceGoal(team); },
      forceFulltime: function () { api.forceFulltime(); },
      giveBall: function () { FL.BallPhysics.attachBall(api.ball, api.state.activePlayer); },
      restart: function () { api.restart(); },
      kickoff: function (team) { api.kickoff(team || 0); },
      start: function () { api.start(); },
      openTactics: function () { api.openTactics(); },
      nextRound: function () { api.nextRound(); },
      substitute: function () { api.substitute(); },
      setTactics: function (kind, value) {
        api.tactics.setOption(kind, value);
        hud.renderTacticsBoard(); // keep the board in sync when driven from the QA hook
      },
      setClock: function (seconds) { api.state.clock = Math.max(0, seconds); }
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
