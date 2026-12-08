/* stadium-extras.js — the extra visual density: near-touchline ad boards with invented brands
   and text banners hanging in the stands. All textures are canvas-generated, never fetched. */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});
  const THREE = global.THREE;
  const L = FL.Look;
  const C = FL.Config;
  const P = C.PITCH;

  const BRANDS = [
    ['PIXEL RADIO 98.7', '#ffe06a'],
    ['SATE SENJA', '#ff9a5c'],
    ['NUSANTARA ENERGY', '#5ff0d6'],
    ['KOPED SPORT', '#9fd8ff'],
    ['MIE GORENG 98', '#ffd35c'],
    ['CAHAYA STADIUM', '#e8f4ff']
  ];

  function makeFace(text, fg, width, height) {
    const tex = L.makeLabelTexture(text, { width: 512, height: 128, bg: '#0a1830', fg: fg, size: 56, border: null });
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
    );
    mesh.userData.texture = tex;
    return mesh;
  }

  function replaceFace(mesh, text, fg) {
    if (!mesh) return;
    const old = mesh.userData.texture;
    const tex = L.makeLabelTexture(text, { width: 512, height: 128, bg: '#0a1830', fg: fg, size: 56, border: null });
    mesh.material.map = tex;
    mesh.material.needsUpdate = true;
    mesh.userData.texture = tex;
    if (old) old.dispose();
  }

  function createStadiumExtras(scene) {
    const group = new THREE.Group();
    group.name = 'stadium-extras';
    scene.add(group);
    const backingMat = L.flatMaterial(0x0a1830);

    // Near-side boards face the broadcast camera, so the slogans read in the screenshot.
    for (let i = 0; i < BRANDS.length; i++) {
      const x = -43.5 + i * 17.4;
      const board = new THREE.Mesh(L.snapGeometry(new THREE.BoxGeometry(16.4, 2.3, 0.3)), backingMat);
      board.position.set(x, 1.55, P.halfWidth + 2.3);
      group.add(board);
      const face = makeFace(BRANDS[i][0], BRANDS[i][1], 16.0, 2.0);
      face.position.set(x, 1.55, P.halfWidth + 2.52);
      group.add(face);
    }

    // Four crowd banners above the far stand rows. Two are replaced with the cup tie's clubs.
    const banners = [];
    const bannerSpecs = [
      { x: -42, text: "FLOODLIGHT '98", fg: '#ffe06a' },
      { x: -14, text: 'GARUDA CITY', fg: '#5ff0d6' },
      { x: 14, text: 'KALA UNITED', fg: '#8bb8ff' },
      { x: 42, text: 'NIGHT LEAGUE', fg: '#ff9a5c' }
    ];
    bannerSpecs.forEach(function (spec) {
      const banner = makeFace(spec.text, spec.fg, 23, 4.2);
      banner.position.set(spec.x, 7.4, -40.5);
      group.add(banner);
      banners.push(banner);
    });

    function setTeams(homeMeta, awayMeta) {
      if (homeMeta) replaceFace(banners[1], homeMeta.name, homeMeta.color || '#5ff0d6');
      if (awayMeta) replaceFace(banners[2], awayMeta.name, awayMeta.color || '#ff6a78');
    }

    return { group: group, setTeams: setTeams, banners: banners };
  }

  FL.StadiumExtras = { createStadiumExtras: createStadiumExtras, BRANDS: BRANDS };
})(window);
