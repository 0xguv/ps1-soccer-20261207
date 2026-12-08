/* players.js — chunky low-poly player construction, smooth facing and the visual animation of
   running, kicking, sprinting, tackling and keeper dives. No match decisions are made here.

   Model axes: local +x is the player's front (face, chest stripe), local -x is his back
   (shirt number), local +/-z are his sides. The group yaws so +x follows the world-space
   facing angle; a nested body group carries lean, bob, lunge and dive so the feet still
   plant on the pitch. */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});
  const THREE = global.THREE;
  const L = FL.Look;
  const C = FL.Config;
  const TAU = Math.PI * 2;

  const FORMATION = [
    { a: 0.00, z: 0, role: 'GK' },
    { a: 0.28, z: -12, role: 'DEF' },
    { a: 0.28, z: 12, role: 'DEF' },
    { a: 0.30, z: 0, role: 'DEF' },
    { a: 0.62, z: -10, role: 'MID' },
    { a: 0.62, z: 10, role: 'MID' },
    { a: 0.88, z: 0, role: 'FWD' }
  ];

  function formationSlot(teamIndex, index) {
    const team = C.TEAMS[teamIndex];
    const slot = FORMATION[index];
    return { x: team.side * (46 - 55 * slot.a), z: slot.z, role: slot.role };
  }

  function makeNumberTexture(number) {
    const canvas = global.document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0b2130';
    ctx.fillRect(0, 0, 96, 96);
    ctx.strokeStyle = '#f2f8ff';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, 88, 88);
    ctx.fillStyle = '#f7fbff';
    ctx.font = 'bold ' + (String(number).length > 1 ? 54 : 62) + 'px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(number), 48, 52);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.LinearSRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    return texture;
  }

  function wrapAngle(a) {
    a = a % TAU;
    if (a > Math.PI) a -= TAU;
    if (a < -Math.PI) a += TAU;
    return a;
  }

  // Shortest-arc turn with a hard rate limit: the body never whipped around on a dime.
  function turnToward(current, target, maxStep) {
    const delta = wrapAngle(target - current);
    if (Math.abs(delta) <= maxStep) return wrapAngle(target);
    return wrapAngle(current + (delta > 0 ? maxStep : -maxStep));
  }

  function createPlayer(scene, teamIndex, index) {
    const team = C.TEAMS[teamIndex];
    const slot = formationSlot(teamIndex, index);
    const keeper = slot.role === 'GK';
    const kitHex = keeper ? (team.keeper || (teamIndex === 0 ? 0xffd35c : 0x6fd7ff)) : team.kit;
    const skin = team.skin[index % team.skin.length];

    const group = new THREE.Group();
    group.name = team.short + '-' + (index + 1);
    scene.add(group);
    const body = new THREE.Group(); // lean/bob/lunge; never yaws independently of the group
    group.add(body);

    const kitMat = L.flatMaterial(kitHex);
    const shortsMat = L.flatMaterial(keeper ? 0x27394a : team.shorts);
    const skinMat = L.flatMaterial(skin);
    const sockMat = L.flatMaterial(team.socks);
    const trimMat = L.flatMaterial(team.trim);
    const bootMat = L.flatMaterial(0x11161e);
    const hairMat = L.flatMaterial(index % 2 ? 0x2b1d16 : 0x4a3222);
    const eyeMat = L.flatMaterial(0x101018);
    const gloveMat = L.flatMaterial(0xf4f8ff);

    function box(parent, w, h, d, mat, px, py, pz) {
      const m = new THREE.Mesh(L.snapGeometry(new THREE.BoxGeometry(w, h, d)), mat);
      m.position.set(px, py, pz);
      parent.add(m);
      return m;
    }

    // Torso is deeper front-to-back than it is wide: shoulders run along local z.
    box(body, 0.82, 1.32, 1.22, kitMat, 0, 2.3, 0);
    box(body, 0.86, 0.62, 1.12, shortsMat, 0, 1.5, 0);
    // A chest stripe and crest make the FRONT unmistakable from the broadcast camera.
    box(body, 0.06, 0.26, 0.88, trimMat, 0.44, 2.62, 0);
    box(body, 0.07, 0.2, 0.2, trimMat, 0.45, 2.22, 0.3);

    // The shirt number lives on the BACK only (-x): running away towards the far goal
    // shows the number, running towards the camera shows the face and the chest stripe.
    const numberTex = makeNumberTexture(index + 1);
    const numberMat = new THREE.MeshBasicMaterial({ map: numberTex });
    const shirtNum = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.78), numberMat);
    shirtNum.rotation.y = -Math.PI / 2;
    shirtNum.position.set(-0.425, 2.3, 0);
    body.add(shirtNum);

    // Head: skin front with eyes and a nose, hair on the crown and the back of the skull.
    const head = new THREE.Mesh(L.snapGeometry(new THREE.IcosahedronGeometry(0.5, 0)), skinMat);
    head.position.set(0, 3.2, 0);
    body.add(head);
    box(body, 0.22, 0.36, 0.5, skinMat, 0.41, 3.18, 0);
    box(body, 0.12, 0.1, 0.12, skinMat, 0.55, 3.13, 0);
    box(body, 0.06, 0.08, 0.1, eyeMat, 0.53, 3.29, 0.15);
    box(body, 0.06, 0.08, 0.1, eyeMat, 0.53, 3.29, -0.15);
    const hair = new THREE.Mesh(
      L.snapGeometry(new THREE.SphereGeometry(0.52, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2)), hairMat
    );
    hair.position.set(-0.02, 3.36, 0);
    body.add(hair);
    box(body, 0.34, 0.34, 0.8, hairMat, -0.3, 3.1, 0);

    // Articulated limbs: shoulder/hip -> upper -> elbow/knee -> lower -> hand/boot.
    function leg(side) {
      const hip = new THREE.Group();
      hip.position.set(0, 1.5, side * 0.32);
      body.add(hip);
      box(hip, 0.36, 0.66, 0.36, skinMat, 0, -0.33, 0);
      const knee = new THREE.Group();
      knee.position.set(0, -0.66, 0);
      hip.add(knee);
      box(knee, 0.34, 0.64, 0.34, skinMat, 0, -0.32, 0);
      box(knee, 0.36, 0.34, 0.36, sockMat, 0, -0.49, 0);
      box(knee, 0.6, 0.22, 0.42, bootMat, 0.12, -0.73, 0);
      return { root: hip, mid: knee };
    }

    function arm(side) {
      const shoulder = new THREE.Group();
      shoulder.position.set(0, 2.78, side * 0.68);
      body.add(shoulder);
      box(shoulder, 0.3, 0.56, 0.3, kitMat, 0, -0.28, 0);
      const elbow = new THREE.Group();
      elbow.position.set(0, -0.56, 0);
      shoulder.add(elbow);
      box(elbow, 0.27, 0.52, 0.27, skinMat, 0, -0.26, 0);
      box(elbow, 0.3, 0.16, 0.3, keeper ? gloveMat : skinMat, 0, -0.56, 0);
      return { root: shoulder, mid: elbow };
    }

    const legL = leg(-1);
    const legR = leg(1);
    const armL = arm(-1);
    const armR = arm(1);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.3, 1.55, 18),
      new THREE.MeshBasicMaterial({ color: 0xffe06a, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.11;
    ring.visible = false;
    group.add(ring);

    const shadow = L.createBlobShadow(scene, 1.35);

    const facing = team.side < 0 ? 0 : Math.PI;
    const player = {
      team: teamIndex,
      index: index,
      name: 'Player ' + (index + 1),
      role: slot.role,
      formationRole: slot.role,
      number: index + 1,
      squadEntry: null,
      kitMat: kitMat,
      shortsMat: shortsMat,
      sockMat: sockMat,
      trimMat: trimMat,
      shirtNum: shirtNum,
      numberTex: numberTex,
      group: group,
      body: body,
      shadow: shadow,
      ring: ring,
      legL: legL,
      legR: legR,
      armL: armL,
      armR: armR,
      pos: new THREE.Vector3(slot.x, 0, slot.z),
      home: new THREE.Vector3(slot.x, 0, slot.z),
      vel: new THREE.Vector3(),
      facing: facing,      // logical heading used by the ball and by passes/shots
      yaw: facing,         // rendered heading; chases facing at a limited turn rate
      stamina: C.PLAYER.staminaMax,
      sprinting: false,
      animTime: Math.random() * 6,
      kickTimer: 0,
      kickDuration: 0.24,
      tackleTimer: 0,
      tackleCooldown: 0,
      passCooldown: 0,
      dive: 0,
      celebrate: 0,
      headerTimer: 0,
      headerCooldown: 0
    };
    group.position.copy(player.pos);
    group.rotation.y = -player.yaw;
    shadow.position.set(player.pos.x, 0.055, player.pos.z);
    return player;
  }

  function createTeams(scene) {
    const home = [];
    const away = [];
    for (let i = 0; i < C.PLAYER.perTeam; i++) {
      home.push(createPlayer(scene, 0, i));
      away.push(createPlayer(scene, 1, i));
    }
    return { home: home, away: away, all: home.concat(away) };
  }

  // Re-skin a whole side when the cup opponent changes; the base meshes are built once.
  // meta may be a squads.js team entry, so away kits follow the round's opponent.
  function recolorTeam(players, teamIndex, meta) {
    const team = meta || C.TEAMS[teamIndex];
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      const keeper = p.index === 0;
      p.kitMat.color.setHex(keeper ? (team.keeper || (teamIndex === 0 ? 0xffd35c : 0x6fd7ff)) : team.kit);
      p.shortsMat.color.setHex(keeper ? 0x27394a : team.shorts);
      p.sockMat.color.setHex(team.socks);
      if (p.trimMat && team.trim) p.trimMat.color.setHex(team.trim);
    }
  }

  // A substitution swaps identity on the same 3D body, including the visible shirt number.
  function setPlayerIdentity(player, entry) {
    if (!player || !entry) return;
    player.name = entry.name;
    player.number = entry.number;
    player.role = entry.role;
    player.squadEntry = { name: entry.name, number: entry.number, role: entry.role };
    if (player.numberTex) player.numberTex.dispose();
    player.numberTex = makeNumberTexture(entry.number);
    if (player.shirtNum) {
      player.shirtNum.material.map = player.numberTex;
      player.shirtNum.material.needsUpdate = true;
    }
  }

  function setSelected(player, selected) {
    if (player) player.ring.visible = selected;
  }

  function triggerKick(player, big) {
    player.kickTimer = big ? 0.42 : 0.24;
    player.kickDuration = player.kickTimer;
  }

  function triggerTackle(player) {
    player.tackleTimer = 0.35;
    player.tackleCooldown = C.PLAYER.tackleCooldown;
  }

  function updatePlayerVisual(player, dt, ball) {
    const speed = Math.hypot(player.vel.x, player.vel.z);
    const move = Math.min(speed / C.PLAYER.walkSpeed, 1.35);

    // Idle men turn to the ball; a carrier at rest looks up-pitch, keepers track the ball
    // even while shuffling sideways. Moving men keep the heading movePlayer gave them.
    if (ball && player.kickTimer <= 0 && player.tackleTimer <= 0 &&
        player.celebrate <= 0 && player.dive <= 0) {
      if (player.role === 'GK') {
        player.facing = Math.atan2(ball.pos.z - player.pos.z, ball.pos.x - player.pos.x);
      } else if (speed < 0.8) {
        if (ball.owner === player) {
          player.facing = C.TEAMS[player.team].side < 0 ? 0 : Math.PI;
        } else {
          player.facing = Math.atan2(ball.pos.z - player.pos.z, ball.pos.x - player.pos.x);
        }
      }
    }

    // Yaw is -facing because local +x maps to world (cos f, sin f) under a -f rotation.
    const turnRate = 7.2 + Math.min(speed, 22) * 0.18;
    player.yaw = turnToward(player.yaw, -player.facing, turnRate * dt);
    player.group.position.set(player.pos.x, 0, player.pos.z);
    player.group.rotation.y = player.yaw;

    // Run cycle: stride frequency and limb amplitude both scale with real speed.
    player.animTime += dt * (3.2 + speed * 0.55);
    const stride = Math.sin(player.animTime);
    const swing = stride * 0.82 * move;
    const idleSway = (1 - Math.min(1, move)) * Math.sin(player.animTime * 0.6) * 0.055;
    let legLSwing = swing;
    const legRSwing = -swing;
    const armLSwing = -swing * 0.72 + idleSway;
    const armRSwing = swing * 0.72 - idleSway;

    player.legL.root.rotation.set(0, 0, legLSwing);
    player.legR.root.rotation.set(0, 0, legRSwing);
    player.legL.mid.rotation.set(0, 0, Math.max(0, -legLSwing) * 0.9);
    player.legR.mid.rotation.set(0, 0, Math.max(0, -legRSwing) * 0.9);
    player.armL.root.rotation.set(0, 0, armLSwing);
    player.armR.root.rotation.set(0, 0, armRSwing);
    player.armL.mid.rotation.set(0, 0, 0.24 + Math.abs(armLSwing) * 0.3);
    player.armR.mid.rotation.set(0, 0, 0.24 + Math.abs(armRSwing) * 0.3);

    // Two body bobs per stride, a subtle side roll and a lean that grows into a sprint.
    let lift = Math.abs(Math.cos(player.animTime)) * 0.085 * move +
               Math.sin(player.animTime * 0.35) * 0.014;
    let lean = 0.035 + move * 0.11 + (player.sprinting ? 0.1 : 0);
    let roll = Math.sin(player.animTime) * 0.03 * move;
    let slide = 0;

    // Passing / shooting / clearing: a short backswing into a high follow-through.
    if (player.kickTimer > 0) {
      player.kickTimer = Math.max(0, player.kickTimer - dt);
      const p = 1 - player.kickTimer / player.kickDuration;
      const wind = -0.5 * Math.sin(Math.PI * Math.min(1, p / 0.3));
      const follow = 1.5 * Math.sin(Math.PI * Math.max(0, (p - 0.25) / 0.75));
      const kickAngle = wind + follow;
      player.legR.root.rotation.z = kickAngle;
      player.legR.mid.rotation.z = Math.max(0, -kickAngle) * 0.5;
      player.legL.root.rotation.z *= 0.3;
      player.armL.root.rotation.z = -0.9 * Math.sin(Math.PI * p);
      player.armR.root.rotation.z = 0.7 * Math.sin(Math.PI * p);
      lean += 0.16 * Math.sin(Math.PI * p);
    }

    // Sliding tackle: feet-first. Local +x is the facing direction, so the leading
    // leg reaches forward along it while the torso sits BACK (negative lean, chest
    // up) and the hips drop towards the turf. p rises then falls over the 0.35s
    // window, so the slide eases smoothly back into the running pose.
    if (player.tackleTimer > 0) {
      player.tackleTimer = Math.max(0, player.tackleTimer - dt);
      const p = Math.sin(Math.PI * (1 - player.tackleTimer / 0.35));
      lean += (-0.45 - lean) * p;                 // blend to head back/up, never nose-first
      lift -= 0.68 * p;                          // hips low, sliding on the backside
      slide = 0.3 * p;                           // visual travel in the facing direction
      player.legL.root.rotation.z = 0.65 * p;    // leading leg: near-straight, out in front
      player.legL.mid.rotation.z = 0.08 * p;     // slight hyperextension lifts the toe
      player.legR.root.rotation.z = -0.95 * p;   // trailing thigh folded back
      player.legR.mid.rotation.z = 1.9 * p;      // shin tucked under the body
      player.armL.root.rotation.z = 0.3 * p;     // one hand down towards the pitch
      player.armL.mid.rotation.z = 0;
      player.armR.root.rotation.z = -0.65 * p;   // other arm counterbalances behind
      player.armR.mid.rotation.z = 0.3 * p;
    }

    // Keeper dive: roll the whole body around its forward axis and spread both arms.
    if (player.dive > 0) {
      player.dive = Math.max(0, player.dive - dt * 1.7);
      roll += player.dive * 1.2;
      lift += player.dive * 0.5;
      player.armL.root.rotation.x = -player.dive * 1.3;
      player.armR.root.rotation.x = player.dive * 1.3;
      player.armL.root.rotation.z *= 1 - player.dive;
      player.armR.root.rotation.z *= 1 - player.dive;
      legLSwing *= 1 - player.dive;
    } else {
      player.armL.root.rotation.x = 0;
      player.armR.root.rotation.x = 0;
    }

    // Header: a small hop with both arms raised when a high ball arrives near the head.
    if (player.headerCooldown > 0) player.headerCooldown = Math.max(0, player.headerCooldown - dt);
    if (ball && player.headerTimer <= 0 && player.headerCooldown <= 0 && player.dive <= 0 &&
        ball.owner !== player && ball.pos.y > 2.1 && ball.pos.y < 3.5 &&
        Math.hypot(ball.pos.x - player.pos.x, ball.pos.z - player.pos.z) < 1.9) {
      player.headerTimer = 0.4;
      player.headerCooldown = 1.6;
    }
    if (player.headerTimer > 0) {
      player.headerTimer = Math.max(0, player.headerTimer - dt);
      const p = Math.sin(Math.PI * (1 - player.headerTimer / 0.4));
      lift += p * 0.34;
      player.armL.root.rotation.z = 2.3 * p;
      player.armR.root.rotation.z = 2.3 * p;
      lean -= 0.12 * p;
    }

    if (player.celebrate > 0) {
      player.celebrate = Math.max(0, player.celebrate - dt);
      lift += Math.abs(Math.sin(player.animTime * 3)) * 0.4;
      // These are limb rigs ({root, mid}), not Object3Ds: animate the joint roots.
      player.armL.root.rotation.z = 2.5;
      player.armR.root.rotation.z = 2.5;
    }

    player.body.position.set(slide, lift, 0);
    player.body.rotation.set(roll, 0, -lean);
    if (player.passCooldown > 0) player.passCooldown = Math.max(0, player.passCooldown - dt);
    if (player.tackleCooldown > 0) player.tackleCooldown = Math.max(0, player.tackleCooldown - dt);

    player.shadow.position.set(player.pos.x, 0.055, player.pos.z);
    player.shadow.scale.setScalar(Math.max(0.6, 1 - Math.max(0, lift) * 0.3));
    player.shadow.material.opacity = 0.32 - Math.max(0, lift) * 0.12;
  }

  FL.Players = {
    FORMATION: FORMATION,
    formationSlot: formationSlot,
    createPlayer: createPlayer,
    createTeams: createTeams,
    recolorTeam: recolorTeam,
    setPlayerIdentity: setPlayerIdentity,
    makeNumberTexture: makeNumberTexture,
    setSelected: setSelected,
    triggerKick: triggerKick,
    triggerTackle: triggerTackle,
    updatePlayerVisual: updatePlayerVisual
  };
})(window);
