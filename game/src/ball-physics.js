/* ball-physics.js — the ball as plain state plus a view mesh: roll, gravity, bounce patches,
   possession, weighty passes, rising shots, goal lines and out-of-play detection. */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});
  const THREE = global.THREE;
  const L = FL.Look;
  const C = FL.Config;
  const B = C.BALL;
  const P = C.PITCH;

  function createBallMesh() {
    let geo = new THREE.IcosahedronGeometry(B.radius, 1);
    if (geo.index) geo = geo.toNonIndexed();
    const count = geo.attributes.position.count;
    const colors = new Float32Array(count * 3);
    // Alternating dark panels over a strong white shell: the classic chunky TV ball.
    for (let face = 0; face < count / 3; face++) {
      const dark = (face * 7 + Math.floor(face / 5)) % 4 === 0;
      const v = dark ? 0.04 : 1.0;
      for (let k = 0; k < 3; k++) {
        colors[(face * 3 + k) * 3] = v;
        colors[(face * 3 + k) * 3 + 1] = v;
        colors[(face * 3 + k) * 3 + 2] = dark ? 0.06 : 1.0;
      }
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    L.snapGeometry(geo, 0.06);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, flatShading: true });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'match-ball';
    return mesh;
  }

  function createBall(scene) {
    const mesh = createBallMesh();
    scene.add(mesh);
    const shadow = L.createBlobShadow(scene, B.radius * 1.55);
    return {
      mesh: mesh,
      shadow: shadow,
      pos: new THREE.Vector3(0, B.radius, 0),
      vel: new THREE.Vector3(),
      owner: null,
      kickCooldown: 0,
      lastTouch: 0,
      spin: 0,
      resolved: false
    };
  }

  function resetBall(ball, x, z, owner, team) {
    ball.pos.set(x, B.radius, z);
    ball.vel.set(0, 0, 0);
    ball.owner = owner || null;
    ball.kickCooldown = owner ? 0 : B.collectCooldown;
    ball.lastTouch = team === undefined ? ball.lastTouch : team;
    ball.resolved = false;
    syncView(ball);
  }

  function attachBall(ball, player) {
    ball.owner = player;
    ball.vel.set(0, 0, 0);
    ball.lastTouch = player.team;
    ball.resolved = false;
  }

  function kickBall(ball, dirX, dirZ, speed, lift, team) {
    const len = Math.hypot(dirX, dirZ) || 1;
    ball.owner = null;
    ball.vel.set((dirX / len) * speed, lift, (dirZ / len) * speed);
    ball.kickCooldown = B.collectCooldown;
    ball.lastTouch = team;
    ball.resolved = false;
  }

  function syncView(ball) {
    ball.mesh.position.copy(ball.pos);
    ball.mesh.rotation.set(ball.spin * 0.7, ball.spin * 0.35, ball.spin);
    ball.shadow.position.set(ball.pos.x, 0.056, ball.pos.z);
    const lift = Math.max(0, ball.pos.y - B.radius);
    const scale = Math.max(0.45, 1 - lift * 0.045);
    ball.shadow.scale.setScalar(scale);
    ball.shadow.material.opacity = 0.3 * scale;
  }

  function nearestCollector(ball, players) {
    let best = null;
    let bestDist = B.collectReach * B.collectReach;
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      const dx = p.pos.x - ball.pos.x;
      const dz = p.pos.z - ball.pos.z;
      const dist = dx * dx + dz * dz;
      const heightOK = ball.pos.y < (p.role === 'GK' ? 2.7 : 2.0);
      if (heightOK && dist < bestDist) {
        bestDist = dist;
        best = p;
      }
    }
    return best;
  }

  function updateBall(ball, dt, players, callbacks) {
    if (ball.kickCooldown > 0) ball.kickCooldown = Math.max(0, ball.kickCooldown - dt);

    if (ball.owner) {
      const owner = ball.owner;
      const fx = Math.cos(owner.facing);
      const fz = Math.sin(owner.facing);
      const bob = Math.abs(Math.sin(owner.animTime)) * 0.1;
      ball.pos.set(owner.pos.x + fx * B.carryOffset, B.radius + bob, owner.pos.z + fz * B.carryOffset);
      ball.spin += dt * Math.hypot(owner.vel.x, owner.vel.z) * 0.5;
      syncView(ball);
      return;
    }

    // Vertical motion and bounce.
    if (ball.pos.y > B.radius || ball.vel.y > 0) {
      ball.vel.y -= B.gravity * dt;
      ball.pos.y += ball.vel.y * dt;
      if (ball.pos.y <= B.radius) {
        ball.pos.y = B.radius;
        if (ball.vel.y < -2.0) ball.vel.y = -ball.vel.y * B.bounce;
        else ball.vel.y = 0;
      }
    }

    // Horizontal roll with friction, plus spin for the visual roll.
    ball.pos.x += ball.vel.x * dt;
    ball.pos.z += ball.vel.z * dt;
    const grounded = ball.pos.y <= B.radius + 0.01;
    const drag = Math.exp(-(grounded ? B.groundFriction : B.airDrag) * dt);
    ball.vel.x *= drag;
    ball.vel.z *= drag;
    ball.spin += Math.hypot(ball.vel.x, ball.vel.z) * dt * 0.9;
    if (grounded && Math.hypot(ball.vel.x, ball.vel.z) < B.rollStop) {
      ball.vel.x = 0;
      ball.vel.z = 0;
    }

    // Goal mouth: inside the posts and under the bar. The bar clearance scales with the
    // ball radius so a smaller ball still has to fit under the woodwork.
    const mouthHeight = P.goalHeight - B.radius * 0.35;
    if (!ball.resolved && Math.abs(ball.pos.x) >= P.halfLength &&
        Math.abs(ball.pos.z) < P.goalHalfWidth - B.radius * 0.25 && ball.pos.y < mouthHeight) {
      ball.vel.set(0, 0, 0);
      const scoringTeam = ball.pos.x > 0 ? 0 : 1; // right goal is defended by team 1
      if (callbacks.onGoal) callbacks.onGoal(scoringTeam);
      ball.resolved = true;
      syncView(ball);
      return;
    }

    // Touchlines and the area behind either goal: simple, announced restarts.
    if (!ball.resolved && Math.abs(ball.pos.z) > P.halfWidth + 1.0) {
      ball.resolved = true;
      const restartTeam = 1 - ball.lastTouch;
      if (callbacks.onOut) callbacks.onOut('throw', restartTeam, ball.pos.z > 0 ? 1 : -1);
      syncView(ball);
      return;
    }
    if (!ball.resolved && Math.abs(ball.pos.x) > P.halfLength + P.goalDepth + 1.0) {
      ball.resolved = true;
      const defendingTeam = ball.pos.x > 0 ? 1 : 0;
      const wide = Math.abs(ball.pos.z) >= P.goalHalfWidth;
      // A defender putting the ball wide behind their own goal line concedes a corner;
      // otherwise it is a goal kick. The restart always belongs to the team in possession
      // of the resulting set piece.
      const kind = (wide && ball.lastTouch === defendingTeam) ? 'corner' : 'goalkick';
      const restartTeam = kind === 'corner' ? 1 - defendingTeam : defendingTeam;
      if (callbacks.onOut) callbacks.onOut(kind, restartTeam, 0, ball.lastTouch);
      syncView(ball);
      return;
    }

    if (!ball.resolved && ball.kickCooldown <= 0) {
      const collector = nearestCollector(ball, players);
      if (collector) attachBall(ball, collector);
    }
    syncView(ball);
  }

  FL.BallPhysics = {
    createBall: createBall,
    resetBall: resetBall,
    attachBall: attachBall,
    kickBall: kickBall,
    updateBall: updateBall,
    syncView: syncView
  };
})(window);
