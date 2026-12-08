/* cup.js — the three-round cup ladder. Holds round labels, opponent ids and the AI profile
   that gets stronger each round. No match state lives here; createMatch owns the cup instance. */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});

  const ROUNDS = [
    {
      id: 'qf', label: 'QUARTER-FINAL', opponent: 'kala', next: 'Semi-final',
      ai: { speed: 1.00, reaction: 1.00, pressCount: 2, accuracy: 1.00 }
    },
    {
      id: 'sf', label: 'SEMI-FINAL', opponent: 'banteng', next: 'Final',
      ai: { speed: 1.07, reaction: 1.16, pressCount: 3, accuracy: 1.16 }
    },
    {
      id: 'final', label: 'FINAL', opponent: 'singa', next: 'CHAMPIONS',
      ai: { speed: 1.14, reaction: 1.34, pressCount: 3, accuracy: 1.34 }
    }
  ];

  function createCup() {
    const cup = {
      rounds: ROUNDS,
      index: 0,
      current: function () { return ROUNDS[Math.min(this.index, ROUNDS.length - 1)]; },
      isFinal: function () { return this.index >= ROUNDS.length - 1; },
      advance: function () {
        if (!this.isFinal()) this.index++;
        return this.current();
      },
      reset: function () { this.index = 0; return this.current(); },
      winMessage: function () {
        const round = this.current();
        return round.next === 'CHAMPIONS' ? 'CHAMPIONS!' : 'Through to the ' + round.next + '!';
      },
      progress: function () {
        return (this.index + 1) + ' / ' + ROUNDS.length;
      }
    };
    return cup;
  }

  FL.Cup = { ROUNDS: ROUNDS, createCup: createCup };
})(window);
