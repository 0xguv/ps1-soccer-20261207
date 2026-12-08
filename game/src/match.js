/* match.js — the referee and the glue: phases, score, match clock, restarts, kickoffs, goals,
   full time, and the human turn. Every other module keeps to one job. */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});
  const C = FL.Config;
  const P = C.PITCH;
  const PL = C.PLAYER;
  const B = C.BALL;
  const M = C.MATCH;

  function formatClock(realSeconds) {
    const matchSeconds = (realSeconds / M.realSeconds) * M.matchMinutes * 60;
    const minutes = Math.floor(matchSeconds / 60);
    const seconds = Math.floor(matchSeconds % 60);
    return String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0');
  }

  function createMatch(deps) {
    const scene = deps.scene;
    const hud = deps.hud;
    const audio = deps.audio;
    const crowd = deps.crowd;
    const cameraRig = deps.cameraRig;
    const input = deps.input;
    const scoreboard = deps.scoreboard;

    const teams = FL.Players.createTeams(scene);
    const ball = FL.BallPhysics.createBall(scene);
    const state = {
      score: [0, 0],
      clock: 0,
      phase: 'title',
      phaseTimer: 0,
      activePlayer: teams.home[5],
      charging: false,
      chargeTime: 0,
      lastClockText: '',
      pendingRestart: null,
      restartTeam: 0,
      passReceiver: null
    };

    function setActive(player) {
      if (!player) return;
      teams.all.forEach(function (p) { FL.Players.setSelected(p, false); });
      state.activePlayer = player;
      FL.Players.setSelected(player, true);
      hud.setActive(player.team === 0 ? C.TEAMS[0].name : C.TEAMS[1].name, player.number);
    }

    function refreshScore() {
      hud.setScore(state.score[0], state.score[1]);
      scoreboard.update(state.score[0], state.score[1], formatClock(state.clock));
    }

    function refreshClock() {
      const text = formatClock(state.clock);
      if (text !== state.lastClockText) {
        state.lastClockText = text;
        hud.setClock(text);
        scoreboard.update(state.score[0], state.score[1], text);
      }
    }

    function nearestTaker(list, x, z, preferKeeper) {
      let best = null;
      let bestD = Infinity;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (preferKeeper ? p.role !== 'GK' : p.role === 'GK') continue;
        const d = Math.hypot(p.pos.x - x, p.pos.z - z);
        if (d < bestD) { bestD = d; best = p; }
      }
      return best || list[0];
    }

    function kickoff(team) {
      teams.all.forEach(function (p) {
        p.pos.copy(p.home);
        p.vel.set(0, 0, 0);
        p.facing = C.TEAMS[p.team].side < 0 ? 0 : Math.PI;
        p.dive = 0;
        p.celebrate = 0;
        p.kickTimer = 0;
      });
      const taker = (team === 0 ? teams.home : teams.away)[5];
      taker.pos.x = team === 0 ? -2.5 : 2.5;
      taker.pos.z = 0;
      FL.BallPhysics.resetBall(ball, taker.pos.x + (team === 0 ? 1.8 : -1.8), 0, taker, team);
      ball.lastTouch = team;
      state.phase = 'kickoff';
      state.phaseTimer = M.kickoffSeconds;
      state.charging = false;
      state.chargeTime = 0;
      state.passReceiver = null;
      state.restartTeam = team;
      setActive(team === 0 ? taker : teams.home[4]);
      hud.showBanner('KICK OFF', C.TEAMS[team].name, 1.0);
      cameraRig.snapTo(ball);
      audio.whistle();
      refreshScore();
      refreshClock();
    }

    function beginPlay() {
      state.phase = 'play';
      hud.hideBanner();
      audio.whistle();
    }

    function handleGoal(team) {
      state.score[team]++;
      state.phase = 'goal';
      state.phaseTimer = M.celebrationSeconds;
      state.charging = false;
      state.chargeTime = 0;
      state.passReceiver = null;
      refreshScore();
      hud.setPower(0);
      hud.showBanner('GOAL!', C.TEAMS[team].name, M.celebrationSeconds);
      audio.whistle();
      audio.roar();
      crowd.excite(1.4);
      cameraRig.addTrauma(0.85);
      const celebrating = team === 0 ? teams.home : teams.away;
      celebrating.forEach(function (p) { p.celebrate = M.celebrationSeconds; });
    }

    function handleOut(kind, team, sign) {
      state.phase = 'out';
      state.phaseTimer = 1.2;
      state.charging = false;
      state.chargeTime = 0;
      state.passReceiver = null;
      hud.setPower(0);
      const label = kind === 'throw' ? 'THROW-IN' : (kind === 'corner' ? 'CORNER' : 'GOAL KICK');
      hud.showBanner(label, C.TEAMS[team].name, 1.2);
      audio.whistle();
      const defending = kind === 'goalkick';
      const list = team === 0 ? teams.home : teams.away;
      let x, z;
      if (kind === 'throw') {
        x = Math.max(-P.halfLength + 3, Math.min(P.halfLength - 3, ball.pos.x));
        z = sign * (P.halfWidth - 1.6);
      } else if (kind === 'corner') {
        x = team === 0 ? P.halfLength - 2 : -P.halfLength + 2;
        z = (ball.pos.z >= 0 ? 1 : -1) * (P.halfWidth - 2);
      } else {
        x = team === 0 ? -P.halfLength + 6 : P.halfLength - 6;
        z = (ball.pos.z >= 0 ? 1 : -1) * 10;
      }
      const taker = defending ? list[0] : nearestTaker(list, x, z, false);
      state.pendingRestart = { x: x, z: z, taker: taker, team: team };
    }

    function applyRestart() {
      const r = state.pendingRestart;
      if (!r) { beginPlay(); return; }
      FL.BallPhysics.resetBall(ball, r.x, r.z, r.taker, r.team);
      state.pendingRestart = null;
      beginPlay();
    }

    function endMatch() {
      if (state.phase === 'fulltime') return;
      state.phase = 'fulltime';
      state.clock = M.realSeconds;
      state.charging = false;
      state.passReceiver = null;
      hud.setPower(0);
      hud.setClock(formatClock(state.clock));
      audio.whistle();
      audio.roar();
      crowd.excite(1.0);
      hud.showFulltime(state.score[0], state.score[1]);
      hud.showBanner('FULL TIME', C.TEAMS[0].short + ' ' + state.score[0] + ' - ' + state.score[1] + ' ' + C.TEAMS[1].short, M.fulltimeBannerSeconds);
      refreshScore();
    }

    function start() {
      state.score[0] = 0;
      state.score[1] = 0;
      state.clock = 0;
      state.lastClockText = '';
      teams.all.forEach(function (p) { p.stamina = PL.staminaMax; });
      hud.hideOverlays();
      kickoff(0);
    }

    function restart() { start(); }

    function aimOrFacing(player) {
      const aim = input.aim();
      if (aim) {
        player.facing = Math.atan2(aim.z, aim.x);
        return { x: aim.x, z: aim.z };
      }
      return { x: Math.cos(player.facing), z: Math.sin(player.facing) };
    }

    function humanPass(player) {
      if (player.passCooldown > 0) return;
      const dir = aimOrFacing(player);
      const mates = teams.home;
      let target = null;
      let bestScore = -Infinity;
      for (let i = 0; i < mates.length; i++) {
        const m = mates[i];
        if (m === player || m.role === 'GK') continue;
        const dx = m.pos.x - player.pos.x;
        const dz = m.pos.z - player.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 4) continue;
        const alignment = (dx * dir.x + dz * dir.z) / Math.max(0.001, dist);
        const score = alignment * 14 - dist * 0.22 + (m.pos.x - player.pos.x) * 0.25 + Math.random();
        if (score > bestScore) { bestScore = score; target = m; }
      }
      state.passReceiver = target;
      let tx, tz;
      if (target) {
        tx = target.pos.x + target.vel.x * 0.3 - player.pos.x;
        tz = target.pos.z + target.vel.z * 0.3 - player.pos.z;
      } else {
        tx = dir.x * 20;
        tz = dir.z * 20;
      }
      const len = Math.hypot(tx, tz) || 1;
      player.facing = Math.atan2(tz, tx);
      const gap = target ? Math.hypot(tx, tz) : 22;
      FL.BallPhysics.kickBall(ball, tx / len, tz / len, B.passSpeed * (0.8 + Math.min(gap, 48) / 80), B.passLift, 0);
      player.passCooldown = PL.passCooldown;
      FL.Players.triggerKick(player, false);
      audio.kick(0.82);
    }

    function humanShoot(player, power) {
      const dir = aimOrFacing(player);
      const p = Math.max(0.12, Math.min(1, power));
      const speed = B.shotSpeedMin + p * (B.shotSpeedMax - B.shotSpeedMin);
      const lift = B.shotLiftMin + p * (B.shotLiftMax - B.shotLiftMin);
      FL.BallPhysics.kickBall(ball, dir.x, dir.z, speed, lift, 0);
      FL.Players.triggerKick(player, true);
      player.passCooldown = PL.passCooldown;
      player.stamina = Math.max(0, player.stamina - 7);
      hud.setPower(0);
      audio.kick(1.0);
      crowd.excite(0.35 + p * 0.35);
      cameraRig.addTrauma(0.12 + p * 0.18);
    }

    function humanTackle(player) {
      if (player.tackleCooldown > 0) return;
      FL.Players.triggerTackle(player);
      audio.thump(0.75);
      const owner = ball.owner;
      if (owner && owner.team === 1) {
        const d = FL.AI.distance(player.pos, owner.pos);
        if (d <= PL.tackleReach) {
          const chance = 0.46 + (player.stamina - owner.stamina) / 220 + Math.random() * 0.2;
          if (chance > 0.5) {
            FL.BallPhysics.attachBall(ball, player);
            crowd.excite(0.3);
          }
        }
      }
    }

    function handleHuman(dt) {
      const player = state.activePlayer;

      if (input.consume('switch')) {
        setActive(FL.AI.chooseSwitchTarget({ teams: teams, activePlayer: player, ball: ball }));
      }

      const move = input.movement();
      const sprinting = input.isDown('sprint') && player.stamina > 2 && (move.x !== 0 || move.z !== 0);
      player.sprinting = sprinting;
      if (sprinting) player.stamina = Math.max(0, player.stamina - PL.staminaDrain * dt);
      else player.stamina = Math.min(PL.staminaMax, player.stamina + PL.staminaRegen * dt);
      const speed = PL.walkSpeed * (sprinting ? PL.sprintFactor : 1);
      FL.AI.movePlayer(player, move.x, move.z, speed, dt);

      if (input.consume('action')) {
        if (ball.owner === player) humanPass(player);
        else humanTackle(player);
      }

      if (ball.owner === player && input.isDown('shoot')) {
        state.charging = true;
        state.chargeTime = Math.min(PL.chargeSeconds, state.chargeTime + dt);
        hud.setPower(state.chargeTime / PL.chargeSeconds);
      }
      if (state.charging && input.consumeRelease('shoot')) {
        const power = state.chargeTime / PL.chargeSeconds;
        state.charging = false;
        state.chargeTime = 0;
        if (ball.owner === player) humanShoot(player, power);
      }
      if (!input.isDown('shoot') && !state.charging) hud.setPower(0);
    }

    function updateTimers(dt) {
      if (state.phaseTimer <= 0) return;
      state.phaseTimer -= dt;
      if (state.phaseTimer > 0) return;
      if (state.phase === 'kickoff') beginPlay();
      else if (state.phase === 'out') applyRestart();
      else if (state.phase === 'goal') {
        if (state.clock >= M.realSeconds) endMatch();
        else kickoff(state.restartTeam === 0 ? 1 : 0); // conceding side restarts
      }
    }

    function update(dt) {
      hud.tick(dt);

      if (state.phase === 'fulltime') {
        teams.all.forEach(function (p) { FL.Players.updatePlayerVisual(p, dt); });
        crowd.update(dt);
        cameraRig.update(dt, ball);
        return;
      }

      if (state.phase === 'title') {
        teams.all.forEach(function (p) { FL.Players.updatePlayerVisual(p, dt); });
        crowd.update(dt);
        cameraRig.update(dt, ball);
        return;
      }

      if (state.phase === 'play' || state.phase === 'kickoff') {
        state.clock = Math.min(M.realSeconds, state.clock + dt);
        refreshClock();
      }

      if (state.phase === 'play') {
        handleHuman(dt);
        FL.AI.updateAI({ teams: teams, ball: ball, phase: state.phase, activePlayer: state.activePlayer, audio: audio, crowd: crowd }, dt);

        // Carrying the ball over the line is a goal too, not just a shot.
        if (ball.owner && Math.abs(ball.owner.pos.x) >= P.halfLength &&
            Math.abs(ball.owner.pos.z) < P.goalHalfWidth && !ball.resolved) {
          ball.resolved = true;
          handleGoal(ball.owner.team);
        }

        if (!ball.resolved && state.phase === 'play') {
          FL.BallPhysics.updateBall(ball, dt, teams.all, {
            onGoal: function (team) { if (!ball.resolved) handleGoal(team); },
            onOut: function (kind, team, sign) { handleOut(kind, team, sign); }
          });
        }
        // Taking a pass hands control to the receiver, like a real broadcast game.
        if (state.passReceiver && ball.owner === state.passReceiver) {
          setActive(state.passReceiver);
          state.passReceiver = null;
        }
        if (state.phase === 'play' && state.clock >= M.realSeconds) endMatch();
      } else {
        FL.AI.updateAI({ teams: teams, ball: ball, phase: state.phase, activePlayer: null, audio: audio, crowd: crowd }, dt);
      }

      teams.all.forEach(function (p) { FL.Players.updatePlayerVisual(p, dt); });
      hud.setStamina(state.activePlayer.stamina / PL.staminaMax);
      crowd.update(dt);
      cameraRig.update(dt, ball);
      updateTimers(dt);
    }

    function forceGoal(team) {
      if (state.phase === 'title' || state.phase === 'fulltime') return;
      handleGoal(team === undefined ? 0 : team);
    }
    function forceFulltime() { endMatch(); }

    refreshScore();
    refreshClock();
    setActive(state.activePlayer);

    return {
      state: state,
      teams: teams,
      ball: ball,
      audio: audio,
      crowd: crowd,
      cameraRig: cameraRig,
      update: update,
      start: start,
      restart: restart,
      kickoff: kickoff,
      handleGoal: handleGoal,
      handleOut: handleOut,
      endMatch: endMatch,
      forceGoal: forceGoal,
      forceFulltime: forceFulltime,
      formatClock: formatClock
    };
  }

  FL.Match = { createMatch: createMatch, formatClock: formatClock };
})(window);
