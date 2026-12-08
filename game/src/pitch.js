/* pitch.js — the stadium geometry: marked pitch, two goals with nets, stands, floodlights,
   advertising boards, night sky and the big physical scoreboard behind the far stand. */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});
  const THREE = global.THREE;
  const L = FL.Look;
  const C = FL.Config;
  const P = C.PITCH;

  function addLine(group, x1, z1, x2, z2, width, color) {
    const dx = x2 - x1, dz = z2 - z1;
    const length = Math.hypot(dx, dz);
    const mesh = new THREE.Mesh(
      L.snapGeometry(new THREE.BoxGeometry(length, 0.05, width || P.lineWidth)),
      L.unlitMaterial(color === undefined ? 0xe9f6ff : color)
    );
    mesh.position.set((x1 + x2) / 2, 0.075, (z1 + z2) / 2);
    mesh.rotation.y = -Math.atan2(dz, dx);
    group.add(mesh);
    return mesh;
  }

  function addCircle(group, cx, cz, radius, width, color) {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(radius - width / 2, radius + width / 2, 36),
      L.unlitMaterial(color === undefined ? 0xe9f6ff : color, { side: THREE.DoubleSide })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(cx, 0.08, cz);
    group.add(mesh);
    return mesh;
  }

  // Small procedural turf tile: a 4x4 ordered Bayer dither plus a pinch of stable speckle.
  // It is greyscale on purpose — it only nudges lightness, never the warm olive hue.
  function makeTurfGrainTexture() {
    const size = 64;
    const canvas = global.document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(size, size);
    const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const d = bayer[(y & 3) * 4 + (x & 3)] / 15;
        const n = ((x * 73 + y * 151 + ((x * y) & 7) * 29) % 17) / 16;
        const v = Math.max(0.82, Math.min(1, 0.955 + (d - 0.5) * 0.1 + (n - 0.5) * 0.035));
        const byte = Math.round(v * 255);
        const o = (y * size + x) * 4;
        img.data[o] = byte;
        img.data[o + 1] = byte;
        img.data[o + 2] = byte;
        img.data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.LinearSRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    texture.repeat.set(2, 12);
    return texture;
  }

  function addPenaltyArea(group, side, depth, halfWidth) {
    const goalX = side * P.halfLength;
    const innerX = goalX - side * depth;
    addLine(group, innerX, -halfWidth, innerX, halfWidth);
    addLine(group, goalX, -halfWidth, innerX, -halfWidth);
    addLine(group, goalX, halfWidth, innerX, halfWidth);
  }

  function createPitch(scene) {
    const group = new THREE.Group();
    group.name = 'marked-pitch';
    scene.add(group);

    // Mown stripes: warm PS1 olive. Both stripes share one hue (~89deg) and differ only in
    // lightness, so the alternating bands never read as blue-green against the floodlights.
    const turfGrain = makeTurfGrainTexture();
    const turfLight = L.unlitMaterial(0x4a6b2c, { map: turfGrain });
    const turfDark = L.unlitMaterial(0x415e27, { map: turfGrain });
    const stripes = 10;
    const stripeLen = (P.halfLength * 2) / stripes;
    for (let i = 0; i < stripes; i++) {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(stripeLen + 0.02, P.halfWidth * 2),
        i % 2 === 0 ? turfLight : turfDark
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(-P.halfLength + stripeLen * (i + 0.5), 0.01, 0);
      group.add(mesh);
    }

    // Runoff apron so the pitch never sits on a void at the edges.
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(132, 104),
      L.flatMaterial(0x2a3819)
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.04;
    apron.receiveShadow = false;
    group.add(apron);

    const line = 0xeaf6ff;
    addLine(group, -P.halfLength, -P.halfWidth, P.halfLength, -P.halfWidth, P.lineWidth, line);
    addLine(group, -P.halfLength, P.halfWidth, P.halfLength, P.halfWidth, P.lineWidth, line);
    addLine(group, -P.halfLength, -P.halfWidth, -P.halfLength, P.halfWidth, P.lineWidth, line);
    addLine(group, P.halfLength, -P.halfWidth, P.halfLength, P.halfWidth, P.lineWidth, line);
    addLine(group, 0, -P.halfWidth, 0, P.halfWidth, P.lineWidth, line);
    addCircle(group, 0, 0, 9.2, P.lineWidth, line);

    addPenaltyArea(group, -1, P.boxDepth, P.boxHalfWidth);
    addPenaltyArea(group, 1, P.boxDepth, P.boxHalfWidth);
    addPenaltyArea(group, -1, P.sixDepth, P.sixHalfWidth);
    addPenaltyArea(group, 1, P.sixDepth, P.sixHalfWidth);

    // Penalty spots and the small spot circles.
    [-1, 1].forEach(function (side) {
      const spot = new THREE.Mesh(new THREE.CircleGeometry(0.38, 10), L.unlitMaterial(line));
      spot.rotation.x = -Math.PI / 2;
      spot.position.set(side * (P.halfLength - 8.2), 0.09, 0);
      group.add(spot);
      addCircle(group, side * (P.halfLength - 8.2), 0, 2.6, 0.22, line);
    });

    // Corner arcs, clipped visually by the touchlines.
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(function (c) {
      const arc = new THREE.Mesh(
        new THREE.RingGeometry(1.2, 1.55, 12, 1, c[0] < 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI / 2),
        L.unlitMaterial(line, { side: THREE.DoubleSide })
      );
      arc.rotation.x = -Math.PI / 2;
      arc.position.set(c[0] * P.halfLength, 0.085, c[1] * P.halfWidth);
      group.add(arc);
    });

    return group;
  }

  function createGoal(scene, side) {
    const group = new THREE.Group();
    group.name = side < 0 ? 'goal-left' : 'goal-right';
    scene.add(group);
    const x = side * P.halfLength;
    const backX = x + side * P.goalDepth;
    const postMat = L.flatMaterial(0xf2f7ff);

    function post(px, py, pz, sx, sy, sz) {
      const mesh = new THREE.Mesh(L.snapGeometry(new THREE.BoxGeometry(sx, sy, sz)), postMat);
      mesh.position.set(px, py, pz);
      group.add(mesh);
    }
    post(x, P.goalHeight / 2, -P.goalHalfWidth, 0.24, P.goalHeight, 0.24);
    post(x, P.goalHeight / 2, P.goalHalfWidth, 0.24, P.goalHeight, 0.24);
    post(x, P.goalHeight, 0, 0.24, 0.24, P.goalHalfWidth * 2 + 0.24);
    post(backX, P.goalHeight / 2, -P.goalHalfWidth, 0.18, P.goalHeight, 0.18);
    post(backX, P.goalHeight / 2, P.goalHalfWidth, 0.18, P.goalHeight, 0.18);
    post(backX, P.goalHeight, 0, 0.18, 0.18, P.goalHalfWidth * 2);

    // Net drawn as sparse line segments: cheap, and it reads correctly at 480x270.
    const points = [];
    for (let i = 0; i <= 10; i++) {
      const z = -P.goalHalfWidth + (i / 10) * P.goalHalfWidth * 2;
      points.push(x, 0, z, backX, 0, z);
      points.push(x, P.goalHeight, z, backX, P.goalHeight, z);
      points.push(backX, 0, z, backX, P.goalHeight, z);
    }
    for (let j = 0; j <= 6; j++) {
      const y = (j / 6) * P.goalHeight;
      points.push(backX, y, -P.goalHalfWidth, backX, y, P.goalHalfWidth);
      points.push(x, y, -P.goalHalfWidth, backX, y, -P.goalHalfWidth);
      points.push(x, y, P.goalHalfWidth, backX, y, P.goalHalfWidth);
    }
    for (let k = 0; k <= 7; k++) {
      const t = k / 7;
      const sx = x + (backX - x) * t;
      points.push(sx, 0, -P.goalHalfWidth, sx, P.goalHeight, -P.goalHalfWidth);
      points.push(sx, 0, P.goalHalfWidth, sx, P.goalHeight, P.goalHalfWidth);
      points.push(sx, P.goalHeight, -P.goalHalfWidth, sx, P.goalHeight, P.goalHalfWidth);
    }
    const netGeo = new THREE.BufferGeometry();
    netGeo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    const net = new THREE.LineSegments(netGeo, new THREE.LineBasicMaterial({ color: 0xb9d4e6, transparent: true, opacity: 0.42 }));
    group.add(net);
    return group;
  }

  function createStands(scene) {
    const group = new THREE.Group();
    group.name = 'stands';
    scene.add(group);
    const crowdSpots = [];
    const concrete = L.flatMaterial(0x243449);
    const concreteDark = L.flatMaterial(0x182636);

    // Only the far side and the two goal ends rise high; the near side is kept low so the
    // broadcast camera never looks through a wall of people.
    for (let row = 0; row < 5; row++) {
      const y = 0.9 + row * 1.45;
      const z = -37 - row * 3.1;
      const step = new THREE.Mesh(L.snapGeometry(new THREE.BoxGeometry(124, 1.5, 3.1)), row % 2 ? concreteDark : concrete);
      step.position.set(0, y - 0.75, z);
      group.add(step);
      for (let s = 0; s < 44; s++) {
        const cx = -59 + s * 2.72;
        crowdSpots.push({ x: cx, y: y + 0.72, z: z, side: 'far' });
      }
    }
    [-1, 1].forEach(function (side) {
      for (let row = 0; row < 4; row++) {
        const y = 0.9 + row * 1.45;
        const x = side * (57 + row * 3.1);
        const step = new THREE.Mesh(L.snapGeometry(new THREE.BoxGeometry(3.1, 1.5, 78)), row % 2 ? concreteDark : concrete);
        step.position.set(x, y - 0.75, 0);
        group.add(step);
        for (let s = 0; s < 26; s++) {
          crowdSpots.push({ x: x, y: y + 0.72, z: -37 + s * 2.95, side: side < 0 ? 'left' : 'right' });
        }
      }
    });

    // A low near-side wall, well below the sightline.
    const nearWall = new THREE.Mesh(L.snapGeometry(new THREE.BoxGeometry(124, 1.0, 2.4)), concreteDark);
    nearWall.position.set(0, 0.5, 35.6);
    group.add(nearWall);
    return { group: group, crowdSpots: crowdSpots };
  }

  function createFloodlights(scene) {
    const group = new THREE.Group();
    group.name = 'floodlights';
    scene.add(group);
    const poleMat = L.flatMaterial(0x6c8299);
    const lampMat = L.unlitMaterial(0xfff3c8);
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xfff0b8, transparent: true, opacity: 0.15, depthWrite: false, side: THREE.DoubleSide });

    [[-58, -46], [58, -46], [-58, 46], [58, 46]].forEach(function (p) {
      const pole = new THREE.Mesh(L.snapGeometry(new THREE.BoxGeometry(0.85, 27, 0.85)), poleMat);
      pole.position.set(p[0], 13.5, p[1]);
      group.add(pole);
      const rack = new THREE.Mesh(L.snapGeometry(new THREE.BoxGeometry(0.9, 5.2, 9.5)), L.flatMaterial(0x33465c));
      rack.position.set(p[0], 27.2, p[1]);
      group.add(rack);
      for (let i = -1; i <= 1; i++) {
        const lamp = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.55), lampMat);
        lamp.position.set(p[0] - Math.sign(p[0]) * 0.5, 27.2, p[1] + i * 3.0);
        lamp.rotation.y = p[0] < 0 ? Math.PI / 2 : -Math.PI / 2;
        group.add(lamp);
        const glow = new THREE.Mesh(new THREE.PlaneGeometry(9, 7), glowMat);
        glow.position.copy(lamp.position);
        glow.position.x -= Math.sign(p[0]) * 0.4;
        glow.rotation.y = lamp.rotation.y;
        group.add(glow);
      }
    });

    const hemi = new THREE.HemisphereLight(0xbcd4ff, 0x25331a, 0.95);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff2d0, 2.35);
    key.position.set(-28, 54, 34);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffd9a0, 0.85);
    fill.position.set(36, 46, -38);
    scene.add(fill);
    return group;
  }

  function createAdBoards(scene) {
    const group = new THREE.Group();
    group.name = 'ad-boards';
    scene.add(group);
    const slogans = [
      ["FLOODLIGHT '98", "#ffe06a"],
      ['NIGHT LEAGUE', '#4ff0d3'],
      ['GARUDA CITY', '#5ff0d6'],
      ['BANTENG ROVERS', '#ff6a78'],
      ['PLAY IT LOUD', '#ffe06a'],
      ['KOPED STADIUM', '#9fd8ff'],
      ['NO DAYLIGHT', '#ff9a5c'],
      ['SEVEN A SIDE', '#e8f4ff']
    ];
    const boardGeo = L.snapGeometry(new THREE.BoxGeometry(12.4, 2.1, 0.35));
    const backing = L.flatMaterial(0x0a1830);

    for (let i = 0; i < 8; i++) {
      const x = -45.5 + i * 13;
      const backingMesh = new THREE.Mesh(boardGeo, backing);
      backingMesh.position.set(x, 1.1, -34.6);
      group.add(backingMesh);
      const tex = L.makeLabelTexture(slogans[i][0], { bg: '#0a1830', fg: slogans[i][1], border: null, size: 66 });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(12.1, 1.95), new THREE.MeshBasicMaterial({ map: tex }));
      face.position.set(x, 1.1, -34.38);
      group.add(face);
    }

    [-1, 1].forEach(function (side, s) {
      for (let i = 0; i < 3; i++) {
        const z = -20 + i * 20;
        const x = side * 61.5;
        const backingMesh = new THREE.Mesh(boardGeo, backing);
        backingMesh.rotation.y = Math.PI / 2;
        backingMesh.position.set(x, 1.1, z);
        group.add(backingMesh);
        const tex = L.makeLabelTexture(slogans[(s * 3 + i + 2) % slogans.length][0], { bg: '#0a1830', fg: slogans[(s * 3 + i + 2) % slogans.length][1], border: null, size: 62 });
        const face = new THREE.Mesh(new THREE.PlaneGeometry(12.1, 1.95), new THREE.MeshBasicMaterial({ map: tex }));
        face.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
        face.position.set(x - side * 0.2, 1.1, z);
        group.add(face);
      }
    });
    return group;
  }

  function createNightSky(scene) {
    const count = 220;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 320;
      positions[i * 3 + 1] = 55 + Math.random() * 80;
      positions[i * 3 + 2] = -90 - Math.random() * 90;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const stars = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xbfd8ff, size: 0.85, sizeAttenuation: true, fog: false }));
    stars.name = 'night-stars';
    scene.add(stars);
    return stars;
  }

  function createBigScoreboard(scene) {
    const group = new THREE.Group();
    group.name = 'stadium-scoreboard';
    group.position.set(0, 13.6, -66);
    scene.add(group);

    const shell = new THREE.Mesh(L.snapGeometry(new THREE.BoxGeometry(30, 8.6, 1.2)), L.flatMaterial(0x0b1b30));
    group.add(shell);
    const canvas = global.document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.LinearSRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(29, 7.3), new THREE.MeshBasicMaterial({ map: texture }));
    face.position.z = 0.62;
    group.add(face);

    function update(home, away, clockText, homeName, awayName, roundLabel) {
      ctx.fillStyle = '#071425';
      ctx.fillRect(0, 0, 1024, 256);
      ctx.strokeStyle = '#7fa8cc';
      ctx.lineWidth = 7;
      ctx.strokeRect(6, 6, 1012, 244);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 54px "Courier New", monospace';
      ctx.fillStyle = '#2ad3bb';
      ctx.fillText(homeName || C.TEAMS[0].name, 258, 92);
      ctx.fillStyle = '#ff4a5b';
      ctx.fillText(awayName || C.TEAMS[1].name, 766, 92);
      ctx.fillStyle = '#ffe06a';
      ctx.font = 'bold 104px "Courier New", monospace';
      ctx.fillText(home + ' - ' + away, 512, 122);
      ctx.fillStyle = '#d6e9ff';
      ctx.font = 'bold 38px "Courier New", monospace';
      ctx.fillText((roundLabel ? roundLabel + '  /  ' : "FLOODLIGHT '98  /  ") + clockText, 512, 208);
      texture.needsUpdate = true;
    }
    update(0, 0, '00:00');
    return { group: group, update: update };
  }

  FL.Pitch = {
    createPitch: createPitch,
    createGoal: createGoal,
    createStands: createStands,
    createFloodlights: createFloodlights,
    createAdBoards: createAdBoards,
    createNightSky: createNightSky,
    createBigScoreboard: createBigScoreboard
  };
})(window);
