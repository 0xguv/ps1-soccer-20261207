/* tactics.js — the pre-match board. Formation, mentality and pressing are real choices:
   they rewrite home positions/roles and the numbers ai.js reads every frame. */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});
  const C = FL.Config;

  // a = 0 at our own goal line, 1 at the opponent's. z is the lateral starting lane.
  const FORMATIONS = {
    '2-3-1': [
      { a: 0.00, z: 0, role: 'GK' },
      { a: 0.28, z: -12, role: 'DF' }, { a: 0.28, z: 12, role: 'DF' },
      { a: 0.55, z: -10, role: 'MF' }, { a: 0.60, z: 0, role: 'MF' }, { a: 0.55, z: 10, role: 'MF' },
      { a: 0.88, z: 0, role: 'FW' }
    ],
    '3-2-1': [
      { a: 0.00, z: 0, role: 'GK' },
      { a: 0.25, z: -14, role: 'DF' }, { a: 0.25, z: 14, role: 'DF' }, { a: 0.31, z: 0, role: 'DF' },
      { a: 0.61, z: -9, role: 'MF' }, { a: 0.61, z: 9, role: 'MF' },
      { a: 0.89, z: 0, role: 'FW' }
    ],
    '2-2-2': [
      { a: 0.00, z: 0, role: 'GK' },
      { a: 0.29, z: -12, role: 'DF' }, { a: 0.29, z: 12, role: 'DF' },
      { a: 0.58, z: -9, role: 'MF' }, { a: 0.58, z: 9, role: 'MF' },
      { a: 0.85, z: -8, role: 'FW' }, { a: 0.85, z: 8, role: 'FW' }
    ]
  };

  const MENTALITIES = ['Defend', 'Balanced', 'Attack'];
  const PRESSING = ['Sit off', 'Selective', 'Relentless'];

  const MENTALITY_SHIFT = { Defend: -0.055, Balanced: 0, Attack: 0.065 };

  // Mentality has a live effect too, not just the starting dots: push moves the support
  // runners and the covering line, runners limits how many men get forward.
  const MENTALITY_PROFILE = {
    Defend: { push: -1, runners: 2, line: -0.06 },
    Balanced: { push: 0, runners: 3, line: 0 },
    Attack: { push: 1, runners: 5, line: 0.07 }
  };

  const PRESS_PROFILE = {
    'Sit off': { speed: 0.86, reaction: 0.80, pressCount: 1, accuracy: 0.95 },
    'Selective': { speed: 1.00, reaction: 1.00, pressCount: 2, accuracy: 1.00 },
    'Relentless': { speed: 1.16, reaction: 1.22, pressCount: 3, accuracy: 1.08 }
  };

  function createTactics() {
    return {
      formation: '2-3-1',
      mentality: 'Balanced',
      pressing: 'Selective',
      setOption: function (kind, value) {
        if (kind === 'formation' && FORMATIONS[value]) this.formation = value;
        else if (kind === 'mentality' && MENTALITIES.indexOf(value) >= 0) this.mentality = value;
        else if (kind === 'pressing' && PRESSING.indexOf(value) >= 0) this.pressing = value;
        return this;
      },
      profile: function () {
        const press = PRESS_PROFILE[this.pressing] || PRESS_PROFILE.Selective;
        const mind = MENTALITY_PROFILE[this.mentality] || MENTALITY_PROFILE.Balanced;
        return {
          speed: press.speed, reaction: press.reaction,
          pressCount: press.pressCount, accuracy: press.accuracy,
          push: mind.push, runners: mind.runners, line: mind.line
        };
      },
      description: function () {
        return this.formation + '  /  ' + this.mentality + '  /  ' + this.pressing;
      }
    };
  }

  function defaultTactics() {
    return {
      formation: '2-3-1', mentality: 'Balanced', pressing: 'Selective',
      profile: function () {
        const press = PRESS_PROFILE.Selective;
        const mind = MENTALITY_PROFILE.Balanced;
        return { speed: press.speed, reaction: press.reaction, pressCount: press.pressCount,
          accuracy: press.accuracy, push: mind.push, runners: mind.runners, line: mind.line };
      }
    };
  }

  // World-space home spots for one side. Mentality moves the defensive line and the runners.
  function slots(teamIndex, tactics) {
    const side = C.TEAMS[teamIndex] && C.TEAMS[teamIndex].side ? C.TEAMS[teamIndex].side : -1;
    const t = tactics || createTactics();
    const base = FORMATIONS[t.formation] || FORMATIONS['2-3-1'];
    const shift = MENTALITY_SHIFT[t.mentality] || 0;
    return base.map(function (slot) {
      let a = slot.a;
      if (slot.role !== 'GK') {
        a += shift;
        if (t.mentality === 'Attack' && (slot.role === 'MF' || slot.role === 'FW')) a += 0.035;
        if (t.mentality === 'Defend' && slot.role === 'FW') a -= 0.035;
      }
      a = Math.max(0.02, Math.min(0.94, a));
      return { x: side * (46 - 55 * a), z: slot.z, role: slot.role };
    });
  }

  function applyFormation(players, teamIndex, tactics) {
    const spots = slots(teamIndex, tactics);
    for (let i = 0; i < players.length && i < spots.length; i++) {
      const spot = spots[i];
      players[i].home.set(spot.x, 0, spot.z);
      players[i].role = spot.role;
      players[i].formationRole = spot.role;
    }
    return spots;
  }

  FL.Tactics = {
    FORMATIONS: FORMATIONS,
    MENTALITIES: MENTALITIES,
    PRESSING: PRESSING,
    PRESS_PROFILE: PRESS_PROFILE,
    MENTALITY_PROFILE: MENTALITY_PROFILE,
    createTactics: createTactics,
    defaultTactics: defaultTactics,
    slots: slots,
    applyFormation: applyFormation
  };
})(window);
