/* players.js — chunky low-poly player construction, formations and the visual animation of
   running, kicking, sprinting and keeper dives. No decisions are made here. */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});
  const THREE = global.THREE;
  const L = FL.Look;
  const C = FL.Config;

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

  function createPlayer(scene, teamIndex, index) {
    const team = C.TEAMS[teamIndex];
    const slot = formationSlot(teamIndex, index);
    const keeper = slot.role === 'GK';
    const kitHex = keeper ? (team.keeper || (teamIndex === 0 ? 0xffd35c : 0x6fd7ff)) : team.kit;
    const skin = team.skin[index % team.skin.length];

    const group = new THREE.Group();
    group.name = team.short + '-' + (index + 1);
    scene.add(group);

    const kitMat = L.flatMaterial(kitHex);
    const shortsMat = L.flatMaterial(keeper ? 0x27394a : team.shorts);
    const skinMat = L.flatMaterial(skin);
    const sockMat = L.flatMaterial(team.socks);
    const bootMat = L.flatMaterial(0x11161e);
    const hairMat = L.flatMaterial(index % 2 ? 0x2b1d16 : 0x4a3222);

    function box(w, h, d, mat, px, py, pz) {
      const m = new THREE.Mesh(L.snapGeometry(new THREE.BoxGeometry(w, h, d)), mat);
      m.position.set(px, py, pz);
      group.add(m);
      return m;
    }

    box(1.22, 1.32, 0.78, kitMat, 0, 1.95, 0);
    box(1.1, 0.6, 0.82, shortsMat, 0, 1.12, 0);

    const head = new THREE.Mesh(L.snapGeometry(new THREE.IcosahedronGeometry(0.48, 0)), skinMat);
    head.position.set(0.04, 3.0, 0);
    group.add(head);
    const hair = new THREE.Mesh(L.snapGeometry(new THREE.SphereGeometry(0.5, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2)), hairMat);
    hair.position.set(0.0, 3.12, 0);
    group.add(hair);

    // Numbers on all four sides of the chunky torso: the broadcast camera looks down
    // from +z, so a single side-facing decal would only ever show edge-on.
    const numberTex = makeNumberTexture(index + 1);
    const numberMat = new THREE.MeshBasicMaterial({ map: numberTex });
    const shirtNum = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72), numberMat);
    shirtNum.rotation.y = Math.PI / 2;
    shirtNum.position.set(0.626, 2.05, 0);
    group.add(shirtNum);
    const shirtNumLeft = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72), numberMat);
    shirtNumLeft.rotation.y = -Math.PI / 2;
    shirtNumLeft.position.set(-0.626, 2.05, 0);
    group.add(shirtNumLeft);
    const shirtNumNear = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72), numberMat);
    shirtNumNear.position.set(0, 2.05, 0.401);
    group.add(shirtNumNear);
    const shirtNumFar = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72), numberMat);
    shirtNumFar.rotation.y = Math.PI;
    shirtNumFar.position.set(0, 2.05, -0.401);
    group.add(shirtNumFar);

    function limb(side, isLeg) {
      const pivot = new THREE.Group();
      pivot.position.set(isLeg ? side * 0.31 : side * 0.73, isLeg ? 1.02 : 2.48, 0);
      group.add(pivot);
      if (isLeg) {
        const upper = new THREE.Mesh(L.snapGeometry(new THREE.BoxGeometry(0.31, 0.56, 0.34)), skinMat);
        upper.position.y = -0.28;
        pivot.add(upper);
        const sock = new THREE.Mesh(L.snapGeometry(new THREE.BoxGeometry(0.33, 0.42, 0.36)), sockMat);
        sock.position.y = -0.75;
        pivot.add(sock);
        const boot = new THREE.Mesh(L.snapGeometry(new THREE.BoxGeometry(0.52, 0.22, 0.42)), bootMat);
        boot.position.set(0.12, -1.0, 0);
        pivot.add(boot);
      } else {
        const arm = new THREE.Mesh(L.snapGeometry(new THREE.BoxGeometry(0.28, 0.78, 0.3)), skinMat);
        arm.position.y = -0.39;
        pivot.add(arm);
        if (keeper) {
          const glove = new THREE.Mesh(L.snapGeometry(new THREE.BoxGeometry(0.34, 0.26, 0.36)), L.flatMaterial(0xf4f8ff));
          glove.position.y = -0.84;
          pivot.add(glove);
        }
      }
      return pivot;
    }

    const legL = limb(-1, true);
    const legR = limb(1, true);
    const armL = limb(-1, false);
    const armR = limb(1, false);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.3, 1.55, 18),
      new THREE.MeshBasicMaterial({ color: 0xffe06a, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.11;
    ring.visible = false;
    group.add(ring);

    const shadow = L.createBlobShadow(scene, 1.35);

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
      shirtNum: shirtNum,
      numberTex: numberTex,
      group: group,
      shadow: shadow,
      ring: ring,
      legL: legL,
      legR: legR,
      armL: armL,
      armR: armR,
      pos: new THREE.Vector3(slot.x, 0, slot.z),
      home: new THREE.Vector3(slot.x, 0, slot.z),
      vel: new THREE.Vector3(),
      facing: team.side < 0 ? 0 : Math.PI,
      stamina: C.PLAYER.staminaMax,
      sprinting: false,
      animTime: Math.random() * 6,
      kickTimer: 0,
      tackleTimer: 0,
      tackleCooldown: 0,
      passCooldown: 0,
      dive: 0,
      celebrate: 0
    };
    group.position.copy(player.pos);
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
  }

  function triggerTackle(player) {
    player.tackleTimer = 0.35;
    player.tackleCooldown = C.PLAYER.tackleCooldown;
  }

  function updatePlayerVisual(player, dt) {
    const speed = Math.hypot(player.vel.x, player.vel.z);
    const move = Math.min(speed / C.PLAYER.walkSpeed, 1.4);
    player.animTime += dt * (4.5 + speed * 0.85);
    const swing = Math.sin(player.animTime) * 0.72 * move;
    player.legL.rotation.x = swing;
    player.legR.rotation.x = -swing;
    player.armL.rotation.x = -swing * 0.75;
    player.armR.rotation.x = swing * 0.75;

    player.group.position.set(player.pos.x, 0, player.pos.z);
    player.group.rotation.y = -player.facing;

    // Kicking leg snaps forward; keeper dive rolls the whole chunky body.
    if (player.kickTimer > 0) {
      player.kickTimer = Math.max(0, player.kickTimer - dt);
      player.legR.rotation.x = -1.25 * Math.min(1, player.kickTimer * 5);
      player.armL.rotation.x = -1.1;
    }
    if (player.tackleTimer > 0) {
      player.tackleTimer = Math.max(0, player.tackleTimer - dt);
      player.group.rotation.z = -0.85 * Math.min(1, player.tackleTimer * 4);
      player.legL.rotation.x = 1.0;
    } else {
      player.group.rotation.z = 0;
    }
    if (player.dive > 0) {
      player.dive = Math.max(0, player.dive - dt * 1.7);
      player.group.rotation.z = -player.dive * 1.15;
      player.group.position.y = player.dive * 0.55;
    }
    if (player.celebrate > 0) {
      player.celebrate = Math.max(0, player.celebrate - dt);
      player.group.position.y = Math.abs(Math.sin(player.animTime * 3)) * 0.4;
      player.armL.rotation.x = -2.4;
      player.armR.rotation.x = -2.4;
    }
    if (player.passCooldown > 0) player.passCooldown = Math.max(0, player.passCooldown - dt);
    if (player.tackleCooldown > 0) player.tackleCooldown = Math.max(0, player.tackleCooldown - dt);

    player.shadow.position.set(player.pos.x, 0.055, player.pos.z);
    player.shadow.material.opacity = 0.32 - player.group.position.y * 0.12;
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
