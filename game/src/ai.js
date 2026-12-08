/* ai.js — shared player stepping plus the football brains: support runs, pressing, keeper
   positioning, passing, shooting and tackles. All decisions read plain match state. */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});
  const THREE = global.THREE;
  const C = FL.Config;
  const P = C.PITCH;
  const PL = C.PLAYER;
  const B = C.BALL;

  function clampToField(player) {
    player.pos.x = Math.max(-P.halfLength + 1.2, Math.min(P.halfLength - 1.2, player.pos.x));
    const limit = player.role === 'GK' ? 7.2 : P.halfWidth - 1.2;
    player.pos.z = Math.max(-limit, Math.min(limit, player.pos.z));
  }

  function movePlayer(player, dirX, dirZ, speed, dt) {
    const len = Math.hypot(dirX, dirZ);
    let wantX = 0, wantZ = 0;
    if (len > 0.001) {
      wantX = (dirX / len) * speed;
      wantZ = (dirZ / len) * speed;
    }
    const blend = Math.min(1, (PL.accel / PL.walkSpeed) * dt);
    player.vel.x += (wantX - player.vel.x) * blend;
    player.vel.z += (wantZ - player.vel.z) * blend;
    if (len < 0.001) {
      const damp = Math.exp(-PL.friction * dt);
      player.vel.x *= damp;
      player.vel.z *= damp;
    }
    player.pos.x += player.vel.x * dt;
    player.pos.z += player.vel.z * dt;
    clampToField(player);
    const moving = Math.hypot(player.vel.x, player.vel.z);
    if (moving > 0.6) player.facing = Math.atan2(player.vel.z, player.vel.x);
    return moving;
  }

  function distance(a, b) {
    return Math.hypot(a.x - b.x, a.z - b.z);
  }

  // Home reads the tactics board; away reads the current cup round's AI profile.
  function profileFor(match, player) {
    const base = { speed: 1, reaction: 1, pressCount: 2, accuracy: 1 };
    if (!match) return base;
    if (player.team === 0) {
      const tactics = match.tactics;
      return tactics && tactics.profile ? tactics.profile() : base;
    }
    const round = match.cup && match.cup.current ? match.cup.current() : null;
    return (round && round.ai) || base;
  }

  function aiSpeed(match, player, speed) {
    return speed * profileFor(match, player).speed;
  }

  function attackDirection(team) {
    return -C.TEAMS[team].side; // team 0 pushes +x, team 1 pushes -x
  }

  function goalCenter(team) {
    return { x: -attackDirection(team) * P.halfLength, z: 0 };
  }

  function pressureOn(player, all) {
    let nearest = 100;
    for (let i = 0; i < all.length; i++) {
      const other = all[i];
      if (other.team === player.team) continue;
      const d = distance(player.pos, other.pos);
      if (d < nearest) nearest = d;
    }
    return nearest;
  }

  function pickPassTarget(owner, mates) {
    let best = null;
    let bestScore = -Infinity;
    const dir = attackDirection(owner.team);
    for (let i = 0; i < mates.length; i++) {
      const m = mates[i];
      if (m === owner || m.role === 'GK') continue;
      const ahead = (m.pos.x - owner.pos.x) * dir;
      const gap = distance(owner.pos, m.pos);
      const open = pressureOn(m, FL.__allPlayers || []);
      if (gap < 5) continue;
      const score = ahead * 1.4 + open * 0.8 - Math.abs(m.pos.z) * 0.12 + Math.random() * 2;
      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    }
    return best;
  }

  function aiPass(match, owner) {
    const mates = owner.team === 0 ? match.teams.home : match.teams.away;
    const target = pickPassTarget(owner, mates);
    if (!target) return false;
    const lead = 0.32;
    const tx = target.pos.x + target.vel.x * lead;
    const tz = target.pos.z + target.vel.z * lead;
    const gap = Math.hypot(tx - owner.pos.x, tz - owner.pos.z);
    owner.facing = Math.atan2(tz - owner.pos.z, tx - owner.pos.x);
    const speed = B.passSpeed * (0.78 + Math.min(gap, 45) / 75);
    FL.BallPhysics.kickBall(match.ball, Math.cos(owner.facing), Math.sin(owner.facing), speed, B.passLift, owner.team);
    owner.passCooldown = PL.passCooldown;
    FL.Players.triggerKick(owner, false);
    if (match.audio) match.audio.kick(0.75);
    if (match.registerPass) match.registerPass(owner, target);
    return true;
  }

  function aiShoot(match, owner) {
    const goal = goalCenter(owner.team);
    const dist = Math.hypot(goal.x - owner.pos.x, goal.z - owner.pos.z);
    const accuracy = profileFor(match, owner).accuracy;
    const power = Math.min(1, 0.45 + (26 - dist) / 28 + (accuracy - 1) * 0.05);
    const aimZ = Math.max(-3.4, Math.min(3.4, goal.z + (Math.random() - 0.5) * 2.6 / accuracy));
    const dx = goal.x - owner.pos.x;
    const dz = aimZ - owner.pos.z;
    owner.facing = Math.atan2(dz, dx);
    const speed = B.shotSpeedMin + power * (B.shotSpeedMax - B.shotSpeedMin);
    const lift = B.shotLiftMin + power * (B.shotLiftMax - B.shotLiftMin);
    FL.BallPhysics.kickBall(match.ball, Math.cos(owner.facing), Math.sin(owner.facing), speed, lift, owner.team);
    owner.passCooldown = PL.passCooldown;
    FL.Players.triggerKick(owner, true);
    if (match.audio) match.audio.kick(1.0);
    if (match.crowd) match.crowd.excite(0.45);
    if (match.registerShot) match.registerShot(owner.team, owner, Math.cos(owner.facing), Math.sin(owner.facing), owner.pos);
  }

  function updateKeeper(match, keeper, dt) {
    const ball = match.ball;
    const side = C.TEAMS[keeper.team].side;
    const goalX = side * (P.halfLength - 1.8);
    const targetZ = Math.max(-6.4, Math.min(6.4, ball.pos.z * 0.72));
    const incoming = Math.abs(ball.pos.x - goalX) < 24 && ball.pos.x * side > 20;
    const threat = !ball.owner || ball.owner.team !== keeper.team;
    const dx = goalX - keeper.pos.x;
    const dz = targetZ - keeper.pos.z;
    const speed = aiSpeed(match, keeper, PL.walkSpeed * (incoming && threat ? 1.2 : 0.68));
    movePlayer(keeper, dx * 0.16 + (side < 0 ? 0.03 : -0.03), dz * 0.16, speed, dt);

    if (threat && incoming && distance(keeper.pos, ball.pos) < 7.5 && ball.pos.y < 2.4) {
      const d = distance(keeper.pos, ball.pos);
      keeper.dive = Math.max(keeper.dive, Math.min(1, (7.5 - d) / 5));
      movePlayer(keeper, ball.pos.x - keeper.pos.x, ball.pos.z - keeper.pos.z, aiSpeed(match, keeper, PL.walkSpeed * 1.7), dt);
    }
    if (ball.owner === keeper && keeper.passCooldown <= 0) {
      aiPass(match, keeper);
    }
  }

  function chaseFreeBall(match, player, dt) {
    const ball = match.ball;
    return movePlayer(player, ball.pos.x - player.pos.x, ball.pos.z - player.pos.z, aiSpeed(match, player, PL.walkSpeed * 1.08), dt);
  }

  function supportRun(match, player, owner, dt) {
    const dir = attackDirection(player.team);
    const profile = profileFor(match, player);
    const push = profile.push || 0;
    const runners = profile.runners === undefined ? 99 : profile.runners;
    // Attack sends more men beyond the ball; Defend leaves the back men holding shape.
    let targetX = owner.pos.x + dir * (13 + push * 4) + (player.index % 3) * 2.2;
    if (player.index > runners + 1) targetX = owner.pos.x - dir * 6;
    const spread = player.team === 0 ? [ -13, 13, -5, 5, -18, 18, 0 ] : [ 13, -13, 5, -5, 18, -18, 0 ];
    const targetZ = spread[player.index] * 0.75 + owner.pos.z * 0.25;
    const dx = targetX - player.pos.x;
    const dz = targetZ - player.pos.z;
    const moving = movePlayer(player, dx, dz, aiSpeed(match, player, PL.walkSpeed * 0.92), dt);
    if (moving < 0.8 && owner.passCooldown <= 0 && Math.random() < dt * 0.35) {
      player.facing = Math.atan2(owner.pos.z - player.pos.z, owner.pos.x - player.pos.x);
    }
  }

  function markOpponent(match, player, dt) {
    const foes = player.team === 0 ? match.teams.away : match.teams.home;
    let target = null;
    let best = Infinity;
    for (let i = 0; i < foes.length; i++) {
      if (foes[i].role === 'GK') continue;
      const d = distance(player.pos, foes[i].pos);
      if (d < best) { best = d; target = foes[i]; }
    }
    if (!target) return;
    const dir = attackDirection(player.team);
    const line = (profileFor(match, player).line || 0) * 36;
    const tx = target.pos.x - dir * 2.0 + dir * line;
    const tz = target.pos.z * 0.85;
    movePlayer(player, tx - player.pos.x, tz - player.pos.z, aiSpeed(match, player, PL.walkSpeed * 0.87), dt);
  }

  function tryTackle(match, defender, owner) {
    if (defender.tackleCooldown > 0) return false;
    const d = distance(defender.pos, owner.pos);
    if (d > PL.tackleReach) return false;
    FL.Players.triggerTackle(defender);
    if (match.audio) match.audio.thump(0.7);
    const staminaEdge = (defender.stamina - owner.stamina) / 200;
    const chance = 0.42 + staminaEdge + Math.random() * 0.22;
    const won = chance > 0.56 && owner.role !== 'GK';
    // A late challenge from behind sometimes gives away a free kick.
    const foul = !won && Math.random() < (owner.role === 'GK' ? 0.05 : 0.22);
    if (match.recordTackle) match.recordTackle(defender.team, defender, won, foul, owner);
    if (won) {
      FL.BallPhysics.attachBall(match.ball, defender);
      if (match.ball) match.ball.assistBy = null;
      owner.facing = Math.atan2(defender.pos.z - owner.pos.z, defender.pos.x - owner.pos.x);
      if (match.crowd) match.crowd.excite(0.32);
    } else if (foul && match.awardFoul) {
      match.awardFoul(defender.team, owner, defender);
    }
    return won;
  }

  function updateAI(match, dt) {
    FL.__allPlayers = match.teams.all;
    const all = match.teams.all;
    const ball = match.ball;
    const owner = ball.owner;
    for (let i = 0; i < all.length; i++) {
      const player = all[i];
      if (match.phase === 'play' && player === match.activePlayer) continue;
      // During a stoppage the kickoff taker must stay on the spot for the referee.
      if (match.phase !== 'play' && player === ball.owner) continue;
      if (player.role === 'GK') {
        updateKeeper(match, player, dt);
        continue;
      }
      if (match.phase !== 'play') {
        movePlayer(player, player.home.x - player.pos.x, player.home.z - player.pos.z, aiSpeed(match, player, PL.walkSpeed * 0.6), dt);
        continue;
      }

      if (owner === player) {
        const dir = attackDirection(player.team);
        const goal = goalCenter(player.team);
        const close = Math.hypot(goal.x - player.pos.x, goal.z - player.pos.z);
        const press = pressureOn(player, all);
        const reaction = profileFor(match, player).reaction;
        if (close < 27 && press > 4.5 && player.passCooldown <= 0 && Math.random() < dt * 1.6 * reaction) {
          aiShoot(match, player);
        } else if (press < 5.5 && player.passCooldown <= 0 && Math.random() < dt * 3.2 * reaction) {
          aiPass(match, player);
        } else {
          const targetZ = Math.max(-P.halfWidth + 6, Math.min(P.halfWidth - 6, goal.z * 0.2 + player.pos.z * 0.35));
          const sprint = press < 7 && player.stamina > 20;
          if (sprint) player.stamina = Math.max(0, player.stamina - PL.staminaDrain * 0.65 * dt);
          else player.stamina = Math.min(PL.staminaMax, player.stamina + PL.staminaRegen * 0.6 * dt);
          movePlayer(player, dir, (targetZ - player.pos.z) * 0.09, aiSpeed(match, player, PL.walkSpeed * (sprint ? 1.28 : 0.95)), dt);
        }
        continue;
      }

      if (owner && owner.team === player.team) {
        supportRun(match, player, owner, dt);
        continue;
      }

      if (owner && owner.team !== player.team) {
        // The two closest defenders press; everyone else drops into a covering shape.
        let rank = 0;
        for (let j = 0; j < all.length; j++) {
          const other = all[j];
          if (other.team !== player.team || other.role === 'GK') continue;
          if (distance(other.pos, owner.pos) < distance(player.pos, owner.pos)) rank++;
        }
        if (rank < profileFor(match, player).pressCount) {
          const sprint = player.stamina > 15;
          if (sprint) player.stamina = Math.max(0, player.stamina - PL.staminaDrain * 0.7 * dt);
          movePlayer(player, owner.pos.x - player.pos.x, owner.pos.z - player.pos.z, aiSpeed(match, player, PL.walkSpeed * (sprint ? 1.22 : 0.95)), dt);
          tryTackle(match, player, owner);
        } else {
          markOpponent(match, player, dt);
        }
        continue;
      }

      // Loose ball: the nearest player on each side chases, the rest shape up.
      let closer = 0;
      for (let j = 0; j < all.length; j++) {
        const other = all[j];
        if (other.team !== player.team || other.role === 'GK') continue;
        if (distance(other.pos, ball.pos) < distance(player.pos, ball.pos)) closer++;
      }
      if (closer === 0 && ball.pos.y < 3.2) {
        chaseFreeBall(match, player, dt);
      } else if (owner) {
        supportRun(match, player, owner, dt);
      } else {
        markOpponent(match, player, dt);
      }
    }
  }

  function chooseSwitchTarget(match) {
    const mates = match.teams.home;
    const ball = match.ball;
    const current = match.activePlayer;
    let best = null;
    let bestScore = Infinity;
    for (let i = 0; i < mates.length; i++) {
      const p = mates[i];
      if (p === current) continue;
      if (p.role === 'GK' && ball.owner !== p) continue;
      const d = distance(p.pos, ball.pos) + (p.stamina < 12 ? 8 : 0);
      if (d < bestScore) { bestScore = d; best = p; }
    }
    return best || current;
  }

  FL.AI = {
    movePlayer: movePlayer,
    updateAI: updateAI,
    chooseSwitchTarget: chooseSwitchTarget,
    attackDirection: attackDirection,
    goalCenter: goalCenter,
    aiPass: aiPass,
    aiShoot: aiShoot,
    distance: distance,
    profileFor: profileFor
  };
})(window);
