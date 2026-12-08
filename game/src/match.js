/* match.js — the referee and the glue: cup rounds, tactics, phases, score, clock, restarts,
   goals, substitutions, full-time report, and the human turn. Other modules keep one job. */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});
  const C = FL.Config;
  const P = C.PITCH;
  const PL = C.PLAYER;
  const B = C.BALL;
  const M = C.MATCH;

  // Beyond 90 minutes the clock keeps counting in golden-goal extra time.
  function matchSecondsFor(realSeconds) {
    if (realSeconds <= M.realSeconds) return realSeconds / M.realSeconds * M.matchMinutes * 60;
    return M.matchMinutes * 60 + (realSeconds - M.realSeconds) * 45;
  }

  function formatClock(realSeconds) {
    const seconds = matchSecondsFor(realSeconds);
    const minutes = Math.floor(seconds / 60);
    const rest = Math.floor(seconds % 60);
    return String(minutes).padStart(2, '0') + ':' + String(rest).padStart(2, '0');
  }

  function createMatch(deps) {
    const scene = deps.scene;
    const hud = deps.hud;
    const audio = deps.audio;
    const crowd = deps.crowd;
    const cameraRig = deps.cameraRig;
    const input = deps.input;
    const scoreboard = deps.scoreboard;
    const commentary = deps.commentary || FL.Commentary.createCommentary();
    const cup = deps.cup || FL.Cup.createCup();
    const tactics = deps.tactics || FL.Tactics.createTactics();
    const stadiumExtras = deps.stadiumExtras || null;
    const radar = deps.radar || (FL.Radar ? FL.Radar.createRadar() : null);
    const stats = FL.Stats.createStats();

    const teams = FL.Players.createTeams(scene);
    const ball = FL.BallPhysics.createBall(scene);
    let homeMeta = FL.Squads.teamMeta('garuda');
    let awayMeta = FL.Squads.teamMeta(cup.current().opponent);
    let squads = { home: FL.Squads.squad('garuda'), away: FL.Squads.squad(cup.current().opponent) };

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
      passReceiver: null,
      goldenGoal: false,
      secondHalf: false,
      subsLeft: 3,
      matchTime: 0,
      momentum: 0,
      momentumTick: 0,
      targetTick: 0,
      lastShot: null,
      lastPass: null,
      shotWatch: null,
      tackles: []          // live slide windows: a tackle can win the ball over several frames
    };

    function minute() {
      return Math.max(1, Math.floor(matchSecondsFor(state.clock) / 60));
    }

    function squadFor(team) { return team === 0 ? squads.home : squads.away; }
    function teamName(team) { return team === 0 ? homeMeta.name : awayMeta.name; }
    function short(team) { return team === 0 ? homeMeta.short : awayMeta.short; }
    function playerList(team) { return team === 0 ? teams.home : teams.away; }

    function say(text, kind) { commentary.add(minute(), text, kind); }

    function nudge(team, amount) {
      state.momentum += (team === 0 ? 1 : -1) * amount;
      state.momentum = Math.max(-1, Math.min(1, state.momentum));
    }

    function setActive(player) {
      if (!player) return;
      teams.all.forEach(function (p) { FL.Players.setSelected(p, false); });
      state.activePlayer = player;
      FL.Players.setSelected(player, true);
      hud.setActive(player.name, player.number, teamName(player.team),
        player.role || player.formationRole, short(player.team));
      state.targetTick = 0;
    }

    // Right name plate: the ball carrier, or (when we carry it) the nearest opponent.
    function updateTargetPlate() {
      const active = state.activePlayer;
      const owner = ball.owner;
      let target = null;
      if (owner && owner.team === 1) target = owner;
      else if (owner && owner.team === 0 && owner !== active) target = owner;
      if (!target) {
        let bestD = Infinity;
        const list = playerList(1);
        for (let i = 0; i < list.length; i++) {
          const d = Math.hypot(list[i].pos.x - ball.pos.x, list[i].pos.z - ball.pos.z);
          if (d < bestD) { bestD = d; target = list[i]; }
        }
      }
      if (!target) return;
      hud.setTarget(target.name, target.number, target.role || target.formationRole,
        short(target.team), target.stamina / PL.staminaMax, target.team === 0);
    }

    function updateRadar() {
      if (radar) radar.update({ home: teams.home, away: teams.away }, ball, state.activePlayer);
    }

    function refreshScore() {
      hud.setScore(state.score[0], state.score[1]);
      scoreboard.update(state.score[0], state.score[1], formatClock(state.clock),
        homeMeta.name, awayMeta.name, cup.current().label);
    }

    function refreshClock() {
      const text = formatClock(state.clock);
      if (text !== state.lastClockText) {
        state.lastClockText = text;
        hud.setClock(text);
        scoreboard.update(state.score[0], state.score[1], text,
          homeMeta.name, awayMeta.name, cup.current().label);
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

    function keeperFor(team) {
      const list = playerList(team);
      for (let i = 0; i < list.length; i++) if (list[i].role === 'GK') return list[i];
      return list[0];
    }

    // Attach the current round's names, numbers, kits and formation to the two 3D sides.
    function prepareRound() {
      const round = cup.current();
      awayMeta = FL.Squads.teamMeta(round.opponent);
      squads.home = FL.Squads.squad('garuda');
      squads.away = FL.Squads.squad(round.opponent);

      squads.home.starters.forEach(function (entry, i) { FL.Players.setPlayerIdentity(teams.home[i], entry); });
      squads.away.starters.forEach(function (entry, i) { FL.Players.setPlayerIdentity(teams.away[i], entry); });
      FL.Players.recolorTeam(teams.home, 0, homeMeta);
      FL.Players.recolorTeam(teams.away, 1, awayMeta);
      FL.Tactics.applyFormation(teams.home, 0, tactics);
      // AI profile for the home side comes from the tactics board, for the away side from the cup.

      hud.setTeams(homeMeta, awayMeta);
      hud.setRound(round, cup);
      hud.setBoardData(squads.home);
      hud.setHalf('1ST HALF');
      state.subsLeft = 3;
      hud.setSubs(3);
      if (radar && radar.setTeams) radar.setTeams(homeMeta, awayMeta);
      if (stadiumExtras && stadiumExtras.setTeams) stadiumExtras.setTeams(homeMeta, awayMeta);
      refreshScore();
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
      const taker = playerList(team)[5];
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
      state.shotWatch = null;
      state.tackles.length = 0;
      setActive(team === 0 ? taker : teams.home[4]);
      hud.showBanner('KICK OFF', teamName(team), 1.0);
      cameraRig.snapTo(ball);
      audio.whistle();
      say('Kick off — ' + teamName(team) + ' get us underway.', 'play');
      refreshScore();
      refreshClock();
    }

    function beginPlay() {
      state.phase = 'play';
      hud.hideBanner();
      audio.whistle();
    }

    function chooseScorer(team, preferred) {
      if (preferred && preferred.team === team && preferred.role !== 'GK') return preferred;
      if (ball.owner && ball.owner.team === team && ball.owner.role !== 'GK') return ball.owner;
      if (state.lastShot && state.lastShot.team === team && state.lastShot.player.role !== 'GK') return state.lastShot.player;
      const fw = FL.Squads.findStarter(squadFor(team).starters, 'FW');
      const list = playerList(team);
      for (let i = 0; i < list.length; i++) {
        if (fw && list[i].name === fw.name) return list[i];
      }
      return list[6] || list[0];
    }

    function handleGoal(team, preferred, opts) {
      if (state.phase === 'title' || state.phase === 'tactics' || state.phase === 'stats') return;
      team = team === 1 ? 1 : 0;
      const scorer = chooseScorer(team, preferred);
      const options = opts || {};
      const when = minute();
      let assist = options.assist || null;
      if (!assist && state.lastPass && state.lastPass.team === team &&
          state.matchTime - state.lastPass.time < 8 && state.lastPass.from !== scorer) {
        assist = state.lastPass.from.name;
      }
      state.score[team]++;
      state.phase = 'goal';
      state.phaseTimer = M.celebrationSeconds;
      state.charging = false;
      state.chargeTime = 0;
      state.passReceiver = null;
      state.shotWatch = null;
      stats.recordGoal(team, scorer, when, assist);
      refreshScore();
      hud.setPower(0);
      const detail = '#' + scorer.number + ' ' + scorer.name + (assist ? '  ·  AST ' + FL.Squads.shortName(assist) : '');
      hud.showBanner(state.goldenGoal ? 'GOLDEN GOAL!' : 'GOAL!', detail, M.celebrationSeconds);
      say('GOAL! ' + scorer.name + (assist ? ' finishes a move from ' + FL.Squads.shortName(assist) : ' finds the net') + '.', 'goal');
      nudge(team, state.goldenGoal ? 0.9 : 0.7);
      audio.whistle();
      audio.roar();
      crowd.excite(1.4);
      cameraRig.addTrauma(0.85);
      playerList(team).forEach(function (p) { p.celebrate = M.celebrationSeconds; });
    }

    function recordSave(keeper) {
      if (!keeper) return;
      if (stats.markSave(keeper.team, keeper)) {
        say(keeper.name + ' saves — huge stop!', 'save');
        nudge(keeper.team, 0.16);
        state.shotWatch = null;
      }
    }

    function registerShot(team, shooter, dirX, dirZ, pos) {
      const x = pos ? pos.x : 0;
      const z = pos ? pos.z : 0;
      const xg = FL.Stats.xGFor(x, z, team);
      const onTarget = FL.Stats.predictOnTarget(x, z, dirX, dirZ, team);
      const shot = stats.recordShot(team, shooter, { x: x, z: z, xg: xg, onTarget: onTarget, minute: minute() });
      state.lastShot = { team: team, player: shooter, shot: shot, time: state.matchTime };
      state.shotWatch = { shot: shot, team: team, expires: state.matchTime + 4 };
      nudge(team, 0.22);
      if (Math.random() < 0.34) {
        say(FL.Squads.shortName(shooter.name) + ' lets fly — ' +
          (onTarget ? 'the keeper is at full stretch!' : 'it goes wide of the post.'), onTarget ? 'play' : 'warn');
      }
      return shot;
    }

    // A pass into space has no receiver: it counts as an attempted pass by the kicker,
    // never as a completed pass to a phantom player (which would pollute the ratings).
    function registerPass(from, to) {
      if (!from) return;
      const completed = !!(to && to.name && to.name !== 'space');
      state.lastPass = completed ? { team: from.team, from: from, to: to, time: state.matchTime } : null;
      stats.recordPass(from.team, from, completed);
    }

    function recordTackle(team, defender, won, foul, victim) {
      stats.recordTackle(team, defender, won, foul);
      nudge(team, won ? 0.1 : -0.06);
      if (won && victim && Math.random() < 0.22) {
        say(FL.Squads.shortName(defender.name) + ' wins the ball back.', 'play');
      }
    }

    // ai.js reports a late challenge here; the foul stat is already recorded by recordTackle.
    function awardFoul(foulTeam, victim, offender) {
      if (state.phase !== 'play') return;
      const x = Math.max(-P.halfLength + 6, Math.min(P.halfLength - 6, offender.pos.x));
      const z = Math.max(-P.halfWidth + 4, Math.min(P.halfWidth - 4, offender.pos.z));
      ball.resolved = true;
      ball.vel.set(0, 0, 0);
      ball.lastTouch = foulTeam;
      state.phase = 'out';
      state.phaseTimer = 1.35;
      state.charging = false;
      state.chargeTime = 0;
      state.passReceiver = null;
      state.shotWatch = null;
      hud.setPower(0);
      hud.showBanner('FREE KICK', victim ? victim.name : teamName(1 - foulTeam), 1.2);
      audio.whistle();
      say(FL.Squads.shortName(offender.name) + ' catches ' + (victim ? FL.Squads.shortName(victim.name) : 'a man') + ' late — free kick.', 'warn');
      nudge(1 - foulTeam, 0.12);
      state.pendingRestart = { x: x, z: z, taker: victim || nearestTaker(playerList(1 - foulTeam), x, z, false), team: 1 - foulTeam };
    }

    function handleOut(kind, team, sign, lastTouch) {
      state.phase = 'out';
      state.phaseTimer = 1.2;
      state.charging = false;
      state.chargeTime = 0;
      state.passReceiver = null;
      hud.setPower(0);
      const label = kind === 'throw' ? 'THROW-IN' : (kind === 'corner' ? 'CORNER' : 'GOAL KICK');
      hud.showBanner(label, teamName(team), 1.2);
      audio.whistle();
      if (kind === 'corner') {
        stats.recordCorner(team);
        say(short(team) + ' win a corner.', 'play');
        nudge(team, 0.1);
      } else if (kind === 'goalkick' && lastTouch === 1 - team) {
        recordSave(keeperFor(team));
      }
      const defending = kind === 'goalkick';
      const list = playerList(team);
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
      const taker = defending ? keeperFor(team) : nearestTaker(list, x, z, false);
      state.pendingRestart = { x: x, z: z, taker: taker, team: team };
    }

    function applyRestart() {
      const r = state.pendingRestart;
      if (!r) { beginPlay(); return; }
      FL.BallPhysics.resetBall(ball, r.x, r.z, r.taker, r.team);
      state.pendingRestart = null;
      beginPlay();
    }

    function endMatch(forced) {
      if (state.phase === 'stats') return;
      state.phase = 'stats';
      if (!state.goldenGoal) state.clock = M.realSeconds;
      state.charging = false;
      state.passReceiver = null;
      hud.setPower(0);
      hud.setClock(formatClock(state.clock));
      audio.whistle();
      audio.roar();
      crowd.excite(1.0);
      const score = state.score.slice();
      const winner = score[0] > score[1] ? 0 : (score[1] > score[0] ? 1 : -1);
      let message;
      if (winner === 0) message = cup.winMessage();
      else if (winner === 1) message = 'Cup run over';
      else message = forced ? 'Cup run over · draw' : 'Golden goal required';
      const buttonLabel = (winner === 0 && !cup.isFinal()) ? 'Next Round' : 'Restart Cup';
      const summary = stats.summary(winner);
      hud.showFulltime({
        score: score, message: message, buttonLabel: buttonLabel,
        table: summary.table, goals: summary.goals, shotMaps: summary.shotMaps,
        ratings: summary.ratings, motm: summary.motm
      });
      hud.showBanner('FULL TIME', short(0) + ' ' + score[0] + ' - ' + score[1] + ' ' + short(1), M.fulltimeBannerSeconds);
      say('Full time — ' + message + '.', 'goal');
      refreshScore();
      if (summary.motm) say('Man of the Match: ' + summary.motm.name + ' (' + summary.motm.rating.toFixed(1) + ').', 'goal');
    }

    function start() {
      prepareRound();
      stats.reset();
      stats.registerSquad(0, squads.home.starters.concat(squads.home.bench));
      stats.registerSquad(1, squads.away.starters.concat(squads.away.bench));
      commentary.clear();
      commentary.setMomentum(0, homeMeta.short, awayMeta.short);
      state.score[0] = 0;
      state.score[1] = 0;
      state.clock = 0;
      state.lastClockText = '';
      state.matchTime = 0;
      state.goldenGoal = false;
      state.secondHalf = false;
      state.subsLeft = 3;
      state.momentum = 0;
      state.lastShot = null;
      state.lastPass = null;
      state.shotWatch = null;
      state.tackles.length = 0;
      hud.setSubs(3);
      hud.setHalf('1ST HALF');
      teams.all.forEach(function (p) { p.stamina = PL.staminaMax; });
      hud.hideOverlays();
      kickoff(0);
    }

    function openTactics() {
      prepareRound();
      state.phase = 'tactics';
      hud.showTactics();
    }

    function nextRound() {
      if (state.phase !== 'stats') return;
      const winner = state.score[0] > state.score[1] ? 0 : (state.score[1] > state.score[0] ? 1 : -1);
      state.score[0] = 0;
      state.score[1] = 0;
      state.clock = 0;
      state.lastClockText = '';
      state.goldenGoal = false;
      hud.setClock(formatClock(0));
      hud.setHalf('1ST HALF');
      refreshScore();
      if (winner === 0 && !cup.isFinal()) {
        cup.advance();
        openTactics();
      } else {
        cup.reset();
        prepareRound();
        state.phase = 'title';
        hud.showTitle();
      }
    }

    function restart() { cup.reset(); start(); }

    function substitute() {
      if (state.phase !== 'play' || state.subsLeft <= 0) return;
      let worst = null;
      const list = teams.home;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (p.role === 'GK') continue;
        if (!worst || p.stamina < worst.stamina) worst = p;
      }
      if (!worst) return;
      const bench = squads.home.bench;
      const entry = bench[(bench.length - state.subsLeft) % bench.length] || bench[0];
      if (!entry) return;
      const old = { name: worst.name, number: worst.number, role: worst.role };
      FL.Players.setPlayerIdentity(worst, entry);
      worst.role = worst.formationRole; // tactics keeps ownership of AI roles
      worst.stamina = PL.staminaMax;
      stats.recordSubstitution(0, old, entry);
      state.subsLeft--;
      hud.setSubs(state.subsLeft);
      hud.showBanner('SUBSTITUTION', entry.name + ' on for ' + old.name, 1.2);
      say('Substitution: ' + entry.name + ' on for ' + old.name + '.', 'sub');
      audio.kick(0.5);
      if (worst === state.activePlayer) {
        hud.setActive(worst.name, worst.number, homeMeta.name, worst.role, homeMeta.short);
      }
    }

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
        if (dist < 4 || dist > 44) continue;
        const alignment = (dx * dir.x + dz * dir.z) / Math.max(0.001, dist);
        // The pass follows the held direction (or the mouse aim): a man well off that
        // line is never silently picked instead of the space the player aimed at.
        if (alignment < 0.3) continue;
        const ahead = (m.pos.x - player.pos.x) * 0.25;
        const score = alignment * 22 - dist * 0.12 + ahead + Math.random() * 0.4;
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
      registerPass(player, target);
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
      registerShot(0, player, dir.x, dir.z, player.pos);
      hud.setPower(0);
      audio.kick(1.0);
      crowd.excite(0.35 + p * 0.35);
      cameraRig.addTrauma(0.12 + p * 0.18);
    }

    function winBall(tackle, victim) {
      FL.BallPhysics.attachBall(ball, tackle.player);
      ball.assistBy = null;
      recordTackle(0, tackle.player, true, false, victim);
      crowd.excite(0.32);
      cameraRig.addTrauma(0.12);
      state.passReceiver = null;
      if (Math.random() < 0.35) {
        say(FL.Squads.shortName(tackle.player.name) + ' slides in and wins it back.', 'play');
      }
    }

    function humanTackle(player) {
      if (player.tackleCooldown > 0 || ball.owner === player) return;
      FL.Players.triggerTackle(player);
      audio.thump(0.75);
      // The lunge stays live for its whole animation: closing the last yard during the
      // slide counts as a well-timed tackle instead of an whiff on the press frame.
      state.tackles.push({ player: player, time: PL.tackleWindow, resolved: false });
    }

    function resolveTackles(dt) {
      if (!state.tackles.length) return;
      const owner = ball.owner;
      for (let i = state.tackles.length - 1; i >= 0; i--) {
        const tackle = state.tackles[i];
        tackle.time -= dt;
        if (!tackle.resolved && owner && owner.team !== tackle.player.team) {
          const d = FL.AI.distance(tackle.player.pos, owner.pos);
          if (d <= PL.tackleReach + 0.35 && owner.role !== 'GK') {
            tackle.resolved = true;
            const closeness = 1 - Math.min(1, d / (PL.tackleReach + 0.35));
            const edge = Math.max(-0.1, Math.min(0.1, (tackle.player.stamina - owner.stamina) / 200));
            const chance = 0.64 + closeness * 0.3 + edge + (owner.exposed ? 0.12 : 0);
            if (Math.random() < chance) {
              winBall(tackle, owner);
            } else if (Math.random() < 0.09) {
              recordTackle(0, tackle.player, false, true, owner);
              awardFoul(0, owner, tackle.player);
            } else {
              recordTackle(0, tackle.player, false, false, owner);
            }
          }
        } else if (!tackle.resolved && !owner && ball.pos.y < 2.0) {
          const d = FL.AI.distance(tackle.player.pos, ball.pos);
          if (d <= PL.tackleReach + 0.4) {
            tackle.resolved = true;
            let foeD = Infinity;
            const foes = teams.away;
            for (let j = 0; j < foes.length; j++) {
              const fd = FL.AI.distance(foes[j].pos, ball.pos);
              if (fd < foeD) foeD = fd;
            }
            if (d <= foeD + 0.7 || Math.random() < 0.55) {
              winBall(tackle, null);
            } else {
              // Lose the 50/50 but poke it clear: still a contested second ball.
              const dx = ball.pos.x - tackle.player.pos.x;
              const dz = ball.pos.z - tackle.player.pos.z;
              const len = Math.hypot(dx, dz) || 1;
              FL.BallPhysics.kickBall(ball, dx / len, dz / len, 11, 1.5, 0);
              recordTackle(0, tackle.player, false, false, null);
            }
          }
        }
        if (tackle.time <= 0) state.tackles.splice(i, 1);
      }
    }

    function onMistake(player) {
      nudge(0, 0.05);
      if (Math.random() < 0.45) {
        say(FL.Squads.shortName(player.name) + ' miscontrols under pressure — loose ball!', 'warn');
      }
    }

    function handleHuman(dt) {
      const player = state.activePlayer;

      if (input.consume('switch')) {
        setActive(FL.AI.chooseSwitchTarget({ teams: teams, activePlayer: player, ball: ball }));
      }
      if (input.consume('sub')) substitute();

      const move = input.movement();
      const moving = move.x !== 0 || move.z !== 0;
      const wantSprint = input.isDown('sprint') && moving && player.stamina > 2;
      player.sprintRamp = Math.max(0, Math.min(1, (player.sprintRamp || 0) +
        (wantSprint ? dt / PL.sprintRamp : -dt / (PL.sprintRamp * 0.55))));
      const sprinting = wantSprint && player.sprintRamp > 0.02;
      player.sprinting = sprinting && player.sprintRamp > 0.35;
      if (sprinting) player.stamina = Math.max(0, player.stamina - PL.staminaDrain * dt);
      else player.stamina = Math.min(PL.staminaMax, player.stamina + PL.staminaRegen * dt);
      // Analog-feeling speed build-up, but direction and direction changes are instant.
      const speed = PL.walkSpeed * (1 + (PL.sprintFactor - 1) * player.sprintRamp);
      FL.AI.movePlayer(player, move.x, move.z, speed, dt, true);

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
        if (state.goldenGoal) endMatch();
        else if (state.clock >= M.realSeconds) decideFulltime();
        else kickoff(state.restartTeam === 0 ? 1 : 0); // conceding side restarts
      }
    }

    function decideFulltime() {
      if (state.score[0] === state.score[1]) {
        state.goldenGoal = true;
        hud.setHalf('EXTRA TIME');
        hud.showBanner('GOLDEN GOAL', 'Next goal wins', 1.8);
        say('Level at 90 minutes — golden goal extra time.', 'goal');
        audio.whistle();
        crowd.excite(0.9);
      } else {
        endMatch();
      }
    }

    const aiDeps = {
      teams: teams,
      ball: ball,
      phase: 'title',
      activePlayer: null,
      audio: audio,
      crowd: crowd,
      tactics: tactics,
      cup: cup,
      registerPass: registerPass,
      registerShot: registerShot,
      recordTackle: recordTackle,
      awardFoul: awardFoul,
      onMistake: onMistake
    };

    function updateMomentum(dt) {
      const sides = stats.sides();
      const finalThird = (sides[0].finalThird - sides[1].finalThird) / Math.max(1, sides[0].finalThird + sides[1].finalThird);
      state.momentum *= Math.exp(-0.65 * dt);
      state.momentum += finalThird * dt * 0.12;
      state.momentum = Math.max(-1, Math.min(1, state.momentum));
      state.momentumTick -= dt;
      if (state.momentumTick <= 0) {
        state.momentumTick = 0.16;
        commentary.setMomentum(state.momentum, homeMeta.short, awayMeta.short);
      }
    }

    function update(dt) {
      state.matchTime += dt;
      if (state.phase !== 'play') state.tackles.length = 0;
      hud.tick(dt);

      if (state.phase === 'stats' || state.phase === 'title' || state.phase === 'tactics') {
        teams.all.forEach(function (p) { FL.Players.updatePlayerVisual(p, dt); });
        crowd.update(dt);
        cameraRig.update(dt, ball);
        updateRadar();
        return;
      }

      if (state.phase === 'play' || state.phase === 'kickoff') {
        if (state.goldenGoal) state.clock += dt;
        else state.clock = Math.min(M.realSeconds, state.clock + dt);
        refreshClock();
        if (!state.secondHalf && state.clock >= M.realSeconds / 2) {
          state.secondHalf = true;
          hud.setHalf('2ND HALF');
          hud.showBanner('HALF TIME', state.score[0] + ' - ' + state.score[1], 1.4);
          say('Half time — ' + state.score[0] + ' - ' + state.score[1] + '.', 'play');
          audio.whistle();
        }
      }

      if (state.phase === 'play') {
        handleHuman(dt);
        aiDeps.phase = state.phase;
        aiDeps.activePlayer = state.activePlayer;
        FL.AI.updateAI(aiDeps, dt);
        resolveTackles(dt);

        if (ball.owner) {
          const third = ball.owner.team === 0 ? ball.pos.x > 16 : ball.pos.x < -16;
          stats.recordPossession(ball.owner.team, dt, third);
        } else {
          stats.recordPossession(0, dt * 0.5, false);
          stats.recordPossession(1, dt * 0.5, false);
        }

        // Carrying the ball over the line is a goal too, not just a shot.
        if (ball.owner && Math.abs(ball.owner.pos.x) >= P.halfLength &&
            Math.abs(ball.owner.pos.z) < P.goalHalfWidth && !ball.resolved) {
          ball.resolved = true;
          handleGoal(ball.owner.team, ball.owner);
        }

        if (!ball.resolved && state.phase === 'play') {
          FL.BallPhysics.updateBall(ball, dt, teams.all, {
            onGoal: function (team) { if (!ball.resolved) handleGoal(team, null); },
            onOut: function (kind, team, sign, lastTouch) { handleOut(kind, team, sign, lastTouch); }
          });
        }

        if (state.shotWatch && state.matchTime < state.shotWatch.expires && ball.owner) {
          if (ball.owner.role === 'GK' && ball.owner.team !== state.shotWatch.team) recordSave(ball.owner);
        }

        // Taking a pass hands control to the receiver, like a real broadcast game.
        if (state.passReceiver && ball.owner === state.passReceiver) {
          setActive(state.passReceiver);
          state.passReceiver = null;
        }
        if (state.phase === 'play' && !state.goldenGoal && state.clock >= M.realSeconds) decideFulltime();
        updateMomentum(dt);
      } else {
        aiDeps.phase = state.phase;
        aiDeps.activePlayer = null;
        FL.AI.updateAI(aiDeps, dt);
      }

      teams.all.forEach(function (p) { FL.Players.updatePlayerVisual(p, dt); });
      hud.setStamina(state.activePlayer.stamina / PL.staminaMax);
      state.targetTick -= dt;
      if (state.targetTick <= 0) { state.targetTick = 0.1; updateTargetPlate(); }
      updateRadar();
      crowd.update(dt);
      cameraRig.update(dt, ball);
      updateTimers(dt);
    }

    function forceGoal(team) {
      if (state.phase === 'title' || state.phase === 'tactics' || state.phase === 'stats') return;
      handleGoal(team === undefined ? 0 : team, null, {});
    }
    function forceFulltime() { endMatch(true); }

    prepareRound();
    refreshScore();
    refreshClock();
    setActive(state.activePlayer);
    commentary.setMomentum(0, homeMeta.short, awayMeta.short);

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
      openTactics: openTactics,
      nextRound: nextRound,
      substitute: substitute,
      registerShot: registerShot,
      registerPass: registerPass,
      recordTackle: recordTackle,
      awardFoul: awardFoul,
      formatClock: formatClock,
      stats: stats,
      cup: cup,
      tactics: tactics,
      commentary: commentary,
      metas: function () { return [homeMeta, awayMeta]; },
      squads: function () { return squads; }
    };
  }

  FL.Match = { createMatch: createMatch, formatClock: formatClock };
})(window);
