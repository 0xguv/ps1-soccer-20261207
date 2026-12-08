/* config.js — every tunable number and the two invented clubs. No behaviour lives here. */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});

  const PITCH = {
    halfLength: 50,       // goals sit at x = +/-50
    halfWidth: 32,        // touchlines at z = +/-32
    goalHalfWidth: 4.6,
    goalHeight: 2.9,
    goalDepth: 3.4,
    lineWidth: 0.42,
    boxDepth: 12,
    boxHalfWidth: 15,
    sixDepth: 5,
    sixHalfWidth: 8
  };

  const MATCH = {
    realSeconds: 120,     // two real minutes = ninety match minutes
    matchMinutes: 90,
    celebrationSeconds: 3.2,
    kickoffSeconds: 1.1,
    fulltimeBannerSeconds: 2.0
  };

  const PLAYER = {
    perTeam: 7,           // six outfield players and one keeper
    radius: 1.05,
    walkSpeed: 14.0,
    sprintFactor: 1.48,
    accel: 62,
    friction: 9,
    staminaMax: 100,
    staminaDrain: 26,     // per second while sprinting
    staminaRegen: 15,     // per second while not sprinting
    tackleCooldown: 0.85,
    tackleReach: 3.2,
    passCooldown: 0.32,
    chargeSeconds: 1.15
  };

  const BALL = {
    radius: 1.2,          // 1.4x the old 0.86: ball, physics and view all scale from this one value
    gravity: 29,
    groundFriction: 1.45,
    airDrag: 0.22,
    bounce: 0.52,
    rollStop: 1.2,
    collectReach: 2.35,
    collectCooldown: 0.42,
    passSpeed: 30,
    passLift: 1.6,
    shotSpeedMin: 27,
    shotSpeedMax: 58,
    shotLiftMin: 3.5,
    shotLiftMax: 13.5,
    carryOffset: 1.75
  };

  const TEAMS = [
    {
      name: 'GARUDA CITY', short: 'GAR', side: -1, // defends the left goal, attacks +x
      kit: 0x21c5ae, shorts: 0x0c5c58, socks: 0xe6fff7, trim: 0xffe06a,
      skin: [0xd19a6c, 0xb87a52, 0xe0b184, 0x9c603f]
    },
    {
      name: 'BANTENG ROVERS', short: 'BAN', side: 1, // defends the right goal, attacks -x
      kit: 0xe0384a, shorts: 0x59131c, socks: 0xffe8d2, trim: 0x2ad3bb,
      skin: [0xc98a5e, 0xa96c48, 0xdba77d, 0x8f573a]
    }
  ];

  const LOOK = {
    renderWidth: 480,
    renderHeight: 270,
    snapStep: 0.22,       // geometry quantisation: the PS1 vertex wobble
    sky: 0x060b18,
    fogNear: 82,
    fogFar: 195,
    nightTint: 0x9db8ff
  };

  const KEYMAP = {
    up: ['KeyW', 'ArrowUp'],
    down: ['KeyS', 'ArrowDown'],
    left: ['KeyA', 'ArrowLeft'],
    right: ['KeyD', 'ArrowRight'],
    action: ['KeyJ', 'KeyZ', 'Space'],
    shoot: ['KeyK', 'KeyX'],
    sprint: ['ShiftLeft', 'ShiftRight'],
    switch: ['KeyL', 'KeyC', 'Tab'],
    sub: ['KeyT']
  };

  FL.Config = { PITCH, MATCH, PLAYER, BALL, TEAMS, LOOK, KEYMAP };
})(window);
