/* look.js — low-resolution render target, PS1 post effect, snapped geometry, flat materials,
   procedural text textures and blob shadows. Owns the visual language of the whole game. */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});
  const THREE = global.THREE;
  const C = FL.Config;

  // Raw, unmanaged colours: the hex we write is the hex displayed. Retro-correct and predictable.
  THREE.ColorManagement.enabled = false;

  function createRenderer(canvas) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.setPixelRatio(1);
    renderer.setSize(global.innerWidth, global.innerHeight, false);
    renderer.autoClear = true;
    return renderer;
  }

  function createLowResTarget() {
    const target = new THREE.WebGLRenderTarget(C.LOOK.renderWidth, C.LOOK.renderHeight, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: true,
      stencilBuffer: false,
      generateMipmaps: false
    });
    target.texture.colorSpace = THREE.LinearSRGBColorSpace;
    return target;
  }

  // Full-screen pass: nearest upscale happens in the target filtering, dithering and scanlines here.
  function createPostFX() {
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: null },
        uResolution: { value: new THREE.Vector2(C.LOOK.renderWidth, C.LOOK.renderHeight) },
        uTime: { value: 0 }
      },
      vertexShader: [
        'varying vec2 vUv;',
        'void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
      ].join('\n'),
      fragmentShader: [
        'precision mediump float;',
        'uniform sampler2D tDiffuse;',
        'uniform vec2 uResolution;',
        'uniform float uTime;',
        'varying vec2 vUv;',
        'float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }',
        'float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }',
        'void main() {',
        '  vec3 col = texture2D(tDiffuse, vUv).rgb;',
        '  float dither = (bayer4(floor(vUv * uResolution)) - 0.6) / 28.0;',
        '  col = floor((col + dither) * 30.0 + 0.5) / 30.0;',
        '  col *= 0.955 + 0.045 * sin(vUv.y * uResolution.y * 3.14159265);',
        '  vec2 q = vUv - 0.5;',
        '  col *= 1.0 - 0.42 * dot(q, q);',
        '  col += vec3(0.012, 0.018, 0.035) * (0.5 + 0.5 * sin(uTime * 0.7));',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    quad.frustumCulled = false;
    scene.add(quad);
    return {
      scene: scene,
      camera: camera,
      material: material,
      render: function (renderer, target, time) {
        material.uniforms.tDiffuse.value = target.texture;
        material.uniforms.uTime.value = time;
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
      }
    };
  }

  // Quantise vertices in local space: as a chunky body rotates, its silhouette snaps between
  // steps, which is the characteristic low-poly console wobble. No custom shader needed.
  function snapGeometry(geometry, step) {
    const amount = step || C.LOOK.snapStep;
    const pos = geometry.attributes.position;
    if (!pos) return geometry;
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(i,
        Math.round(pos.getX(i) / amount) * amount,
        Math.round(pos.getY(i) / amount) * amount,
        Math.round(pos.getZ(i) / amount) * amount
      );
    }
    pos.needsUpdate = true;
    if (geometry.attributes.normal) geometry.computeVertexNormals();
    return geometry;
  }

  function flatMaterial(color, options) {
    const opts = Object.assign({ color: color, flatShading: true }, options || {});
    return new THREE.MeshLambertMaterial(opts);
  }

  function unlitMaterial(color, options) {
    const opts = Object.assign({ color: color }, options || {});
    return new THREE.MeshBasicMaterial(opts);
  }

  // A canvas is our entire text pipeline: no fonts or images are fetched from the network.
  function makeLabelTexture(lines, options) {
    const opts = Object.assign({ width: 512, height: 128, bg: '#0b2233', fg: '#ffe06a', border: '#e8f4ff', size: 58 }, options || {});
    const canvas = global.document.createElement('canvas');
    canvas.width = opts.width;
    canvas.height = opts.height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = opts.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (opts.border) {
      ctx.strokeStyle = opts.border;
      ctx.lineWidth = 6;
      ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);
    }
    ctx.fillStyle = opts.fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold ' + opts.size + 'px "Courier New", monospace';
    const list = Array.isArray(lines) ? lines : [lines];
    const lineHeight = canvas.height / (list.length + 0.35);
    for (let i = 0; i < list.length; i++) {
      ctx.fillText(String(list[i]), canvas.width / 2, canvas.height * (i + 0.68) / (list.length + 0.35));
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.LinearSRGBColorSpace;
    return texture;
  }

  function createBlobShadow(scene, radius) {
    const mesh = new THREE.Mesh(
      new THREE.CircleGeometry(radius || 1.3, 12),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.055;
    scene.add(mesh);
    return mesh;
  }

  function roundedScoredBoard(text, width, height, fg) {
    const texture = makeLabelTexture(text, {
      width: 512, height: 128, bg: '#0a1b2c', fg: fg || '#ffe06a', size: 52
    });
    return new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide })
    );
  }

  FL.Look = {
    createRenderer: createRenderer,
    createLowResTarget: createLowResTarget,
    createPostFX: createPostFX,
    snapGeometry: snapGeometry,
    flatMaterial: flatMaterial,
    unlitMaterial: unlitMaterial,
    makeLabelTexture: makeLabelTexture,
    createBlobShadow: createBlobShadow,
    roundedScoredBoard: roundedScoredBoard
  };
})(window);
