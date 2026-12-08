/* ai.js — shared player stepping plus the football brains: team shape, support runs,
   pressing, marking, keeper positioning, passing, shooting and tackles. All decisions read
   plain match state; no module owns another module's state. */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});
  const THREE = global.THREE;
  const C = FL.Config;
  const P = C.PITCH;
  const PL = C.PLAYER;
  const B = C.BALL;

  const SPACING = 7.6;      // minimum comfortable gap between two outfield team-mates
  const MAX_PRESSERS = 2;   // only the nearest one or two defenders chase the carrier

  function clamp(value, lo, hi) { return Math.max(lo, Math.min(hi, value)); }

  function clampToField(player) {
    player.pos.x = Math.max(-P.halfLength + 1.2, Math.min(P.halfLength - 1.2, player.pos.x));
    const limit = player.role === 'GK' ? 7.2 : P.halfWidth - 1.2;
    player.pos.z = Math.max(-limit, Math.min(limit, player.pos.z));
  }

  // direct = human controller: the direction changes on the frame the keys change,
  // with only a very short speed ramp from a standing start. No velocity smoothing.
  function movePlayer(player, dirX, dirZ, speed, dt, direct) {
    const len = Math.hypot(dirX, dirZ);
    let wantX = 0, wantZ = 0;
    if (len > 0.001) {
      wantX = (dirX / len) * speed;
      wantZ = (dirZ / len) * speed;
    }
    if (direct) {
      if (len > 0.001) {
        player.moveRamp = Math.min(1, (player.moveRamp || 0) + dt * 16);
        player.vel.x = wantX * player.moveRamp;
        player.vel.z = wantZ * player.moveRamp;
        player.facing = Math.atan2(dirZ, dirX);
      } else {
        player.vel.x = 0;
        player.vel.z = 0;
        player.moveRamp = 0;
      }
    } else {
      const blend = Math.min(1, (PL.accel / PL.walkSpeed) * dt);
      player.vel.x += (wantX - player.vel.x) * blend;
      player.vel.z += (wantZ - player.vel.z) * blend;
      if (len < 0.001) {
        const damp = Math.exp(-PL.friction * dt);
        player.vel.x *= damp;
        player.vel.z *= damp;
      }
      const moving = Math.hypot(player.vel.x, player.vel.z);
      if (moving > 0.6) player.facing = Math.atan2(player.vel.z, player.vel.x);
    }
    player.pos.x += player.vel.x * dt;
    player.pos.z += player.vel.z * dt;
    clampToField(player);
    return Math.hypot(player.vel.x, player.vel.z);
  }

  function distance(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }

  // Home reads the tactics board; away reads the current cup round's AI profile.
  function profileFor(match, player) {
    const base = { speed: 1, reaction: 1, pressCount: 2, accuracy: 1,
      push: 0, runners: 99, line: 0, mistake: 1 };
    if (!match) return base;
    if (player && player.team === 0) {
      const tactics = match.tactics;
      return tactics && tactics.profile ? Object.assign({}, base, tactics.profile()) : base;
    }
    const round = match.cup && match.cup.current ? match.cup.current() : null;
    return Object.assign({}, base, (round && round.ai) || {});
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
      if (other.team === player.team || other.role === 'GK') continue;
      const d = distance(player.pos, other.pos);
      if (d < nearest) nearest = d;
    }
    return nearest;
  }

  function outfield(list) {
    return list.filter(function (p) { return p.role !== 'GK'; });
  }

  // The block is one shape: it slides up and down the pitch with the ball and leans
  // sideways towards it without collapsing the wide lanes.
  function teamBlock(match, team) {
    const ball = match.ball;
    const dir = attackDirection(team);
    const ownGoalX = C.TEAMS[team].side * (P.halfLength - 4);
    const progress = (ball.pos.x - ownGoalX) * dir;
    return {
      x: clamp((progress - 45) * 0.36, -14, 14) * dir,
      z: clamp(ball.pos.z * 0.34, -8.5, 8.5),
      dir: dir
    };
  }

  function formationTarget(match, player, block) {
    const profile = profileFor(match, player);
    const role = player.role || player.formationRole;
    const along = role === 'GK' ? 0 : (role === 'DEF' ? 0.58 : (role === 'MID' ? 1 : 1.14));
    const wide = Math.abs(player.home.z) > 8;
    const across = role === 'GK' ? 0.6 : (wide ? 0.36 : 0.72);
    const line = role === 'DEF' ? clamp(profile.line || 0, -0.1, 0.12) * 30 * block.dir : 0;
    const x = clamp(player.home.x + block.x * along + line, -P.halfLength + 4, P.halfLength - 4);
    const z = clamp(player.home.z + block.z * across, -P.halfWidth + 3.4, P.halfWidth - 3.4);
    return { x: x, z: z };
  }

  // Steer away from team-mates as well as towards the target: this is what stops the
  // old "everyone chases the ball" pile-up before it starts.
  function separation(player, mates) {
    let sx = 0, sz = 0;
    for (let i = 0; i < mates.length; i++) {
      const m = mates[i];
      if (m === player || m.role === 'GK') continue;
      const dx = player.pos.x - m.pos.x;
      const dz = player.pos.z - m.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.01 && d < SPACING) {
        const w = (SPACING - d) / SPACING;
        sx += (dx / d) * w;
        sz += (dz / d) * w;
      }
    }
    return { x: sx * 5.8, z: sz * 5.8 };
  }

  // Hard spacing on the destination itself. Steering alone can be out-voted by a
  // strong target (e.g. two midfielders offering the same passing angle); projecting
  // the target out of every team-mate's bubble makes the minimum gap non-negotiable.
  function spaceTarget(player, target, mates) {
    const t = { x: clamp(target.x, -P.halfLength + 4, P.halfLength - 4),
      z: clamp(target.z, -P.halfWidth + 3.4, P.halfWidth - 3.4) };
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < mates.length; i++) {
        const m = mates[i];
        if (m === player || m.role === 'GK') continue;
        let dx = t.x - m.pos.x;
        let dz = t.z - m.pos.z;
        let d = Math.hypot(dx, dz);
        if (d >= SPACING) continue;
        if (d < 0.01) { dx = player.index % 2 ? 1 : -1; dz = (player.index % 3) - 1; d = Math.hypot(dx, dz) || 1; }
        const push = SPACING - d;
        t.x = clamp(t.x + (dx / d) * push, -P.halfLength + 4, P.halfLength - 4);
        t.z = clamp(t.z + (dz / d) * push, -P.halfWidth + 3.4, P.halfWidth - 3.4);
      }
    }
    return t;
  }

  function matesOf(match, player) {
    return player.team === 0 ? match.teams.home : match.teams.away;
  }

  function holdShape(match, player, block, dt, pace) {
    const mates = matesOf(match, player);
    const target = spaceTarget(player, formationTarget(match, player, block), mates);
    const sep = separation(player, mates);
    return movePlayer(player,
      target.x + sep.x - player.pos.x, target.z + sep.z - player.pos.z,
      aiSpeed(match, player, PL.walkSpeed * pace), dt);
  }

  function pickPassTarget(owner, mates, all) {
    let best = null;
    let bestScore = -Infinity;
    const dir = attackDirection(owner.team);
    for (let i = 0; i < mates.length; i++) {
      const m = mates[i];
      if (m === owner || m.role === 'GK') continue;
      const ahead = (m.pos.x - owner.pos.x) * dir;
      const gap = distance(owner.pos, m.pos);
      const open = pressureOn(m, all);
      if (gap < 6) continue;
      const score = ahead * 1.4 + open * 0.8 - Math.abs(m.pos.z) * 0.12 + Math.random() * 2;
      if (score > bestScore) { bestScore = score; best = m; }
    }
    return best;
  }

  function aiPass(match, owner) {
    const mates = matesOf(match, owner);
    const target = pickPassTarget(owner, mates, FL.__allPlayers || match.teams.all);
    if (!target) return false;
    const lead = 0.32;
    let tx = target.pos.x + target.vel.x * lead - owner.pos.x;
    let tz = target.pos.z + target.vel.z * lead - owner.pos.z;
    // Under pressure, a rushed pass has an error; calm players pick their man.
    const press = pressureOn(owner, FL.__allPlayers || match.teams.all);
    const err = press < 5.5 ? (Math.random() - 0.5) * 0.42 : (Math.random() - 0.5) * 0.08;
    const cos = Math.cos(err), sin = Math.sin(err);
    const rx = tx * cos - tz * sin;
    const rz = tx * sin + tz * cos;
    tx = rx; tz = rz;
    owner.facing = Math.atan2(tz, tx);
    const gap = Math.hypot(tx, tz);
    const speed = B.passSpeed * (0.78 + Math.min(gap, 45) / 75) * (press < 5.5 ? 1.1 : 1);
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
      movePlayer(keeper, ball.pos.x - keeper.pos.x, ball.pos.z - keeper.pos.z,
        aiSpeed(match, keeper, PL.walkSpeed * 1.7), dt);
    }
    if (ball.owner === keeper && keeper.passCooldown <= 0) aiPass(match, keeper);
  }

  function chaseFreeBall(match, player, dt, pace) {
    const ball = match.ball;
    return movePlayer(player, ball.pos.x - player.pos.x, ball.pos.z - player.pos.z,
      aiSpeed(match, player, PL.walkSpeed * (pace || 1.12)), dt);
  }

  function supportRun(match, player, owner, block, dt) {
    const dir = block.dir;
    const profile = profileFor(match, player);
    const push = profile.push || 0;
    const role = player.role || player.formationRole;
    const runners = profile.runners === undefined ? 99 : profile.runners;
    const target = formationTarget(match, player, block);
    const mates = matesOf(match, player);

    if (role === 'FW') {
      // Forwards hold the wide lanes and run beyond the ball into space. When the ball
      // is on their side they tuck in a little; on the far side they stretch the pitch.
      const side = Math.sign(player.home.z) || (player.index % 2 ? 1 : -1);
      const lane = side * (13 + (player.index % 2) * 4);
      target.z = clamp(lane * (ballSideFactor(player, match.ball, side)) + block.z * 0.25,
        -P.halfWidth + 3.4, P.halfWidth - 3.4);
      target.x = clamp(Math.max(target.x, owner.pos.x + dir * (7 + push * 2)),
        -P.halfLength + 4, P.halfLength - 4);
    } else if (role === 'MID') {
      // Midfielders offer a passing angle: out to the side and just ahead of the ball.
      const side = Math.sign(player.home.z) || (player.index % 2 ? 1 : -1);
      target.x = owner.pos.x + dir * (3 + push * 2.5) + (player.index % 2 ? 2 : -3);
      target.z = clamp(owner.pos.z + side * 10 + block.z * 0.2, -22, 22);
      if (Math.hypot(target.x - owner.pos.x, target.z - owner.pos.z) < 7) target.z += side * 5;
    }

    // tactics.runners limits how many men get beyond the ball; the rest keep the shape.
    if (player.index > runners + 1 && role !== 'DEF') {
      const home = formationTarget(match, player, block);
      target.x = home.x;
      target.z = home.z;
    }

    const spaced = spaceTarget(player, target, mates);
    const sep = separation(player, mates);
    movePlayer(player, spaced.x + sep.x - player.pos.x, spaced.z + sep.z - player.pos.z,
      aiSpeed(match, player, PL.walkSpeed * 0.94), dt);
    if (Math.hypot(player.vel.x, player.vel.z) < 0.8 && owner.passCooldown <= 0 && Math.random() < dt * 0.4) {
      player.facing = Math.atan2(owner.pos.z - player.pos.z, owner.pos.x - player.pos.x);
    }
  }

  function ballSideFactor(player, ball, side) {
    return (ball.pos.z * side > 2) ? 0.85 : 1.18;
  }

  function markOpponent(match, player, owner, block, dt) {
    const foes = outfield(player.team === 0 ? match.teams.away : match.teams.home);
    if (!foes.length) return;
    const assigned = foes[(player.index - 1) % foes.length] || foes[0];
    const home = formationTarget(match, player, block);
    const dir = block.dir;
    const profile = profileFor(match, player);
    const line = clamp(profile.line || 0, -0.1, 0.12) * 20 * dir;

    // Sit goal-side of the assigned man, but never abandon the defensive line: half
    // the target is the mark, half is the home slot, plus separation from team-mates.
    let tx = (assigned.pos.x - dir * 2.2 + line) * 0.55 + home.x * 0.45;
    let tz = (assigned.pos.z * 0.9) * 0.55 + home.z * 0.45;
    if (owner && owner.team !== player.team && assigned !== owner) {
      // Cover the passing lane between the carrier and his team-mate.
      const lx = owner.pos.x * 0.3 + assigned.pos.x * 0.7;
      const lz = owner.pos.z * 0.3 + assigned.pos.z * 0.7;
      tx = tx * 0.7 + lx * 0.3;
      tz = tz * 0.7 + lz * 0.3;
    }
    const mates = matesOf(match, player);
    const spaced = spaceTarget(player, { x: tx, z: tz }, mates);
    const sep = separation(player, mates);
    movePlayer(player, spaced.x + sep.x - player.pos.x, spaced.z + sep.z - player.pos.z,
      aiSpeed(match, player, PL.walkSpeed * 0.88), dt);
  }

  function tryTackle(match, defender, owner) {
    if (defender.tackleCooldown > 0) return false;
    const d = distance(defender.pos, owner.pos);
    if (d > PL.tackleReach + 0.4) return false;
    FL.Players.triggerTackle(defender);
    if (match.audio) match.audio.thump(0.7);
    const staminaEdge = (defender.stamina - owner.stamina) / 190;
    const chance = 0.5 + staminaEdge + (owner.exposed ? 0.16 : 0) + Math.random() * 0.25;
    const won = chance > 0.62 && owner.role !== 'GK';
    const foul = !won && Math.random() < (owner.role === 'GK' ? 0.04 : 0.14);
    if (match.recordTackle) match.recordTackle(defender.team, defender, won, foul, owner);
    if (won) {
      FL.BallPhysics.attachBall(match.ball, defender);
      match.ball.assistBy = null;
      owner.facing = Math.atan2(defender.pos.z - owner.pos.z, defender.pos.x - owner.pos.x);
      if (match.crowd) match.crowd.excite(0.32);
    } else if (foul && match.awardFoul) {
      match.awardFoul(defender.team, owner, defender);
    }
    return won;
  }

  function carrierAI(match, player, dt) {
    const dir = attackDirection(player.team);
    const goal = goalCenter(player.team);
    const close = Math.hypot(goal.x - player.pos.x, goal.z - player.pos.z);
    const press = pressureOn(player, FL.__allPlayers || match.teams.all);
    const profile = profileFor(match, player);
    const reaction = profile.reaction;

    // Being closed down leaves a player exposed: he shields imperfectly, dwells on
    // the ball and can mis-control it. This is what makes second balls winnable.
    player.exposed = press < 5.5 ? 1 : Math.max(0, (player.exposed || 0) - dt * 1.5);
    const errorRate = 0.34 * clamp((5 - press) / 5, 0, 1) / (profile.accuracy || 1);
    if (press < 5 && Math.random() < dt * errorRate) {
      const sideways = (Math.random() - 0.5) * 1.1;
      const len = Math.hypot(dir, sideways) || 1;
      FL.BallPhysics.kickBall(match.ball, dir / len, sideways / len,
        9 + Math.random() * 6, 1.5, player.team);
      player.passCooldown = 0.25;
      player.exposed = 1;
      if (match.onMistake) match.onMistake(player);
      return;
    }

    if (close < 27 && press > 4.5 && player.passCooldown <= 0 && Math.random() < dt * 1.6 * reaction) {
      aiShoot(match, player);
    } else if (press < 5.5 && player.passCooldown <= 0 && Math.random() < dt * 3.2 * reaction) {
      aiPass(match, player);
    } else {
      const targetZ = clamp(goal.z * 0.2 + player.pos.z * 0.35, -P.halfWidth + 6, P.halfWidth - 6);
      const sprint = press < 7 && player.stamina > 20;
      if (sprint) player.stamina = Math.max(0, player.stamina - PL.staminaDrain * 0.65 * dt);
      else player.stamina = Math.min(PL.staminaMax, player.stamina + PL.staminaRegen * 0.6 * dt);
      const pace = PL.walkSpeed * (sprint ? 1.28 : 0.95) * (press < 5 ? 0.86 : 1);
      movePlayer(player, dir, (targetZ - player.pos.z) * 0.09, aiSpeed(match, player, pace), dt);
      if (press < 4.5) player.facing += (Math.random() - 0.5) * dt * 0.9;
    }
  }

  function updateAI(match, dt) {
    // Live tactics changes (the QA hook or the board) rewrite home roles and slots.
    if (match.tactics && FL.Tactics && FL.Tactics.applyFormation) {
      const t = match.tactics;
      const key = t.formation + '|' + t.mentality;
      if (match._shapeKey !== key) {
        FL.Tactics.applyFormation(match.teams.home, 0, t);
        match._shapeKey = key;
      }
    }

    FL.__allPlayers = match.teams.all;
    const all = match.teams.all;
    const ball = match.ball;
    const owner = ball.owner;

    for (let i = 0; i < all.length; i++) {
      const player = all[i];
      if (match.phase === 'play' && player === match.activePlayer) continue;
      if (match.phase !== 'play' && player === ball.owner) continue;
      if (player.role === 'GK') { updateKeeper(match, player, dt); continue; }

      const block = teamBlock(match, player.team);
      if (match.phase !== 'play') {
        holdShape(match, player, block, dt, 0.6);
        continue;
      }

      if (owner === player) { carrierAI(match, player, dt); continue; }

      if (owner && owner.team === player.team) {
        supportRun(match, player, owner, block, dt);
        continue;
      }

      if (owner && owner.team !== player.team) {
        // Rank defenders by distance to the carrier; only the nearest one or two press.
        const mates = outfield(matesOf(match, player));
        let rank = 0;
        for (let j = 0; j < mates.length; j++) {
          const other = mates[j];
          if (other === player || other === match.activePlayer) continue;
          if (distance(other.pos, owner.pos) < distance(player.pos, owner.pos)) rank++;
        }
        const pressureCount = Math.min(MAX_PRESSERS, Math.max(1, profileFor(match, player).pressCount || 1));
        if (rank < pressureCount) {
          const sprint = player.stamina > 15;
          if (sprint) player.stamina = Math.max(0, player.stamina - PL.staminaDrain * 0.7 * dt);
          else player.stamina = Math.min(PL.staminaMax, player.stamina + PL.staminaRegen * 0.6 * dt);
          if (rank === 0) {
            movePlayer(player, owner.pos.x - player.pos.x, owner.pos.z - player.pos.z,
              aiSpeed(match, player, PL.walkSpeed * (sprint ? 1.22 : 0.95)), dt);
          } else {
            // Second presser cuts the passing lane instead of piling into the carrier.
            const options = outfield(owner.team === 0 ? match.teams.home : match.teams.away);
            let lane = null;
            let bestAhead = -Infinity;
            const dir = attackDirection(owner.team);
            for (let k = 0; k < options.length; k++) {
              const o = options[k];
              if (o === owner) continue;
              const ahead = (o.pos.x - owner.pos.x) * dir;
              if (ahead > bestAhead) { bestAhead = ahead; lane = o; }
            }
            let tx = owner.pos.x, tz = owner.pos.z;
            if (lane) { tx = owner.pos.x * 0.5 + lane.pos.x * 0.5; tz = owner.pos.z * 0.5 + lane.pos.z * 0.5; }
            const mates = matesOf(match, player);
            const spaced = spaceTarget(player, { x: tx, z: tz }, mates);
            const sep = separation(player, mates);
            movePlayer(player, spaced.x + sep.x - player.pos.x, spaced.z + sep.z - player.pos.z,
              aiSpeed(match, player, PL.walkSpeed * (sprint ? 1.12 : 0.9)), dt);
          }
          tryTackle(match, player, owner);
        } else {
          markOpponent(match, player, owner, block, dt);
        }
        continue;
      }

      // Loose ball: the closest man on each side goes, the others keep the unit shape.
      const mates = outfield(matesOf(match, player));
      let closer = 0;
      for (let j = 0; j < mates.length; j++) {
        const other = mates[j];
        if (other === player || other === match.activePlayer) continue;
        if (distance(other.pos, ball.pos) < distance(player.pos, ball.pos)) closer++;
      }
      if (closer === 0 && ball.pos.y < 3.2) chaseFreeBall(match, player, dt, 1.12);
      else {
        const target = formationTarget(match, player, block);
        target.x += (ball.pos.x - target.x) * 0.12;
        target.z += (ball.pos.z - target.z) * 0.12;
        const mates = matesOf(match, player);
        const spaced = spaceTarget(player, target, mates);
        const sep = separation(player, mates);
        movePlayer(player, spaced.x + sep.x - player.pos.x, spaced.z + sep.z - player.pos.z,
          aiSpeed(match, player, PL.walkSpeed * 0.78), dt);
      }
    }
    enforceSpacing(match);
  }

  // Final invariant: no two same-side outfield players may end a frame closer than the
  // minimum gap (the human controller is never pushed around). Steering can still be
  // out-voted by a target; this pass makes the shape hold under every tactic.
  function enforceSpacing(match) {
    const lists = [match.teams.home, match.teams.away];
    for (let t = 0; t < lists.length; t++) {
      const list = outfield(lists[t]);
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i], b = list[j];
          let dx = b.pos.x - a.pos.x;
          let dz = b.pos.z - a.pos.z;
          let d = Math.hypot(dx, dz);
          if (d >= SPACING) continue;
          if (d < 0.01) { dx = (i % 2 ? 1 : -1); dz = (j % 2 ? 1 : -1); d = Math.hypot(dx, dz) || 1; }
          const aFixed = a === match.activePlayer && match.phase === 'play';
          const bFixed = b === match.activePlayer && match.phase === 'play';
          const push = SPACING - d;
          const ux = dx / d, uz = dz / d;
          const shareA = aFixed ? 0 : (bFixed ? 1 : 0.5);
          const shareB = bFixed ? 0 : (aFixed ? 1 : 0.5);
          a.pos.x -= ux * push * shareA;
          a.pos.z -= uz * push * shareA;
          b.pos.x += ux * push * shareB;
          b.pos.z += uz * push * shareB;
          clampToField(a);
          clampToField(b);
        }
      }
    }
  }

  function chooseSwitchTarget(match) {
    const mates = match.teams.home;
    const ball = match.ball;
    const current = match.activePlayer;
    const defending = !(ball.owner && ball.owner.team === 0);
    let best = null;
    let bestScore = -Infinity;
    for (let i = 0; i < mates.length; i++) {
      const p = mates[i];
      if (p === current) continue;
      if (p.role === 'GK' && ball.owner !== p) continue;
      const d = distance(p.pos, ball.pos);
      let score = -d + (p.stamina < 14 ? -7 : 0);
      if (defending) {
        if (p.role === 'DF') score += 9;              // a defender, not another forward
        if (p.pos.x < ball.pos.x) score += 4;         // already goal-side of the ball
        score += (p.stamina / PL.staminaMax) * 2;
      } else if (p.role === 'MF' || p.role === 'FW') {
        score += 3;
      }
      if (d > 38) score -= (d - 38) * 2;             // don't switch to someone out of the play
      if (score > bestScore) { bestScore = score; best = p; }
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
    profileFor: profileFor,
    teamBlock: teamBlock,
    formationTarget: formationTarget
  };
})(window);
