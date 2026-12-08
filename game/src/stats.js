/* stats.js — all per-team match numbers, xG, shot maps and player ratings.
   Every value is pushed in by match.js events; nothing is polled from gameplay state. */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});
  const C = FL.Config;
  const P = C.PITCH;

  function round2(value) { return Math.round(value * 100) / 100; }

  // Distance and angle model: close, central chances are worth far more than long ones.
  function xGFor(x, z, team) {
    const goalX = team === 0 ? P.halfLength : -P.halfLength;
    const dist = Math.hypot(goalX - x, z);
    const angle = Math.abs(Math.atan2(z, Math.max(1, Math.abs(goalX - x))));
    const value = 0.86 * Math.exp(-dist / 21) * (1 - 0.55 * angle);
    return Math.max(0.02, Math.min(0.92, value));
  }

  function predictOnTarget(x, z, dirX, dirZ, team) {
    const goalX = team === 0 ? P.halfLength : -P.halfLength;
    const dx = goalX - x;
    if ((team === 0 && dx <= 0) || (team === 1 && dx >= 0)) return false;
    const step = dx / (Math.abs(dirX) < 0.0001 ? 0.0001 : dirX);
    if (step <= 0) return false;
    const landingZ = z + dirZ * step;
    return Math.abs(landingZ) <= P.goalHalfWidth * 1.05;
  }

  function makeSide() {
    return {
      possession: 0, finalThird: 0,
      shots: 0, onTarget: 0, xg: 0, bigChances: 0, saves: 0,
      passesAttempted: 0, passesCompleted: 0,
      tackles: 0, tacklesWon: 0, corners: 0, fouls: 0,
      shotsLog: [], goals: []
    };
  }

  function createStats() {
    let sides = [makeSide(), makeSide()];
    let players = Object.create(null);
    let lastShot = [null, null];
    let shotId = 0;

    function key(team, entry) { return team + ':' + entry.number + ':' + entry.name; }

    function ensurePlayer(team, entry) {
      if (!entry) return null;
      const id = key(team, entry);
      if (!players[id]) {
        players[id] = {
          team: team, name: entry.name, number: entry.number, role: entry.role,
          rating: 6.0, goals: 0, assists: 0, shots: 0, onTarget: 0, saves: 0,
          tackles: 0, tacklesWon: 0, passesAttempted: 0, passesCompleted: 0,
          fouls: 0, substituted: false
        };
      }
      return players[id];
    }

    function adjust(record, delta) {
      if (record) record.rating = Math.max(3.0, Math.min(10.0, round2(record.rating + delta)));
    }

    function reset() {
      sides = [makeSide(), makeSide()];
      players = Object.create(null);
      lastShot = [null, null];
      shotId = 0;
    }

    function registerSquad(team, entries) {
      for (let i = 0; i < entries.length; i++) ensurePlayer(team, entries[i]);
    }

    function recordPossession(team, dt, inFinalThird) {
      if (team !== 0 && team !== 1) return;
      sides[team].possession += dt;
      if (inFinalThird) sides[team].finalThird += dt;
    }

    function recordShot(team, shooter, info) {
      const data = info || {};
      const x = data.x === undefined ? 0 : data.x;
      const z = data.z === undefined ? 0 : data.z;
      const xg = data.xg === undefined ? xGFor(x, z, team) : data.xg;
      const onTarget = !!data.onTarget;
      const shot = {
        id: ++shotId, team: team, x: x, z: z, xg: round2(xg),
        onTarget: onTarget, goal: false, saved: false,
        minute: data.minute || 0,
        scorer: shooter ? shooter.name : 'Unknown',
        number: shooter ? shooter.number : 0
      };
      sides[team].shots++;
      sides[team].xg += xg;
      if (onTarget) sides[team].onTarget++;
      if (xg >= 0.30) sides[team].bigChances++;
      sides[team].shotsLog.push(shot);
      lastShot[team] = shot;
      const player = ensurePlayer(team, shooter || { name: shot.scorer, number: 0, role: 'FW' });
      player.shots++;
      adjust(player, 0.12 + (onTarget ? 0.10 : 0));
      return shot;
    }

    function recordGoal(team, scorer, minute, assistName) {
      const side = sides[team];
      let shot = null;
      for (let i = side.shotsLog.length - 1; i >= 0; i--) {
        if (!side.shotsLog[i].goal && side.shotsLog[i].minute <= minute) { shot = side.shotsLog[i]; break; }
      }
      if (!shot) {
        shot = recordShot(team, scorer, {
          x: (team === 0 ? P.halfLength : -P.halfLength) * 0.92,
          z: 0, xg: 0.62, onTarget: true, minute: minute
        });
      }
      shot.goal = true;
      shot.onTarget = true;
      shot.minute = minute;
      side.goals.push({ scorer: scorer ? scorer.name : 'Unknown', number: scorer ? scorer.number : 0, minute: minute, assist: assistName || null });
      const scorerRec = ensurePlayer(team, scorer || { name: 'Unknown', number: 0, role: 'FW' });
      scorerRec.goals++;
      adjust(scorerRec, 1.0);
      if (assistName) {
        const names = Object.keys(players);
        for (let i = 0; i < names.length; i++) {
          const rec = players[names[i]];
          if (rec.team === team && rec.name === assistName) {
            rec.assists++;
            adjust(rec, 0.55);
            break;
          }
        }
      }
      return shot;
    }

    function markSave(defendingTeam, keeper) {
      const attacking = 1 - defendingTeam;
      const shot = lastShot[attacking];
      if (!shot || shot.goal || shot.saved) return false;
      shot.saved = true;
      if (!shot.onTarget) {
        shot.onTarget = true;
        sides[attacking].onTarget++;
      }
      sides[defendingTeam].saves++;
      const rec = ensurePlayer(defendingTeam, keeper);
      if (rec) { rec.saves++; adjust(rec, 0.34); }
      return true;
    }

    function recordPass(team, from, completed) {
      sides[team].passesAttempted++;
      const rec = ensurePlayer(team, from);
      if (rec) rec.passesAttempted++;
      if (completed) {
        sides[team].passesCompleted++;
        if (rec) { rec.passesCompleted++; adjust(rec, 0.02); }
      } else if (rec) {
        adjust(rec, -0.03);
      }
    }

    function recordTackle(team, defender, won, foul) {
      sides[team].tackles++;
      const rec = ensurePlayer(team, defender);
      if (rec) rec.tackles++;
      if (won) {
        sides[team].tacklesWon++;
        if (rec) { rec.tacklesWon++; adjust(rec, 0.20); }
      } else if (rec) {
        adjust(rec, -0.04);
      }
      if (foul) recordFoul(team, defender);
    }

    function recordFoul(team, offender) {
      sides[team].fouls++;
      const rec = ensurePlayer(team, offender);
      if (rec) { rec.fouls++; adjust(rec, -0.18); }
    }

    function recordCorner(team) { sides[team].corners++; }

    function recordSubstitution(team, outEntry, inEntry) {
      const rec = ensurePlayer(team, inEntry);
      if (rec) { rec.substituted = true; adjust(rec, -0.25); }
      if (outEntry) ensurePlayer(team, outEntry);
    }

    function num(value) { return Math.round(value); }
    function val(value, digits) {
      const d = digits === undefined ? 0 : digits;
      return value.toFixed(d);
    }

    function table() {
      const possessionTotal = sides[0].possession + sides[1].possession;
      const poss = possessionTotal > 0 ? sides[0].possession / possessionTotal * 100 : 50;
      return [
        { label: 'POSSESSION', a: val(poss) + '%', b: val(100 - poss) + '%', av: poss / 100, bv: (100 - poss) / 100 },
        { label: 'SHOTS', a: num(sides[0].shots), b: num(sides[1].shots), av: sides[0].shots, bv: sides[1].shots },
        { label: 'ON TARGET', a: num(sides[0].onTarget), b: num(sides[1].onTarget), av: sides[0].onTarget, bv: sides[1].onTarget },
        { label: 'EXPECTED GOALS', a: val(sides[0].xg, 2), b: val(sides[1].xg, 2), av: sides[0].xg, bv: sides[1].xg },
        { label: 'BIG CHANCES', a: num(sides[0].bigChances), b: num(sides[1].bigChances), av: sides[0].bigChances, bv: sides[1].bigChances },
        { label: 'PASSES MADE', a: sides[0].passesCompleted + '/' + sides[0].passesAttempted, b: sides[1].passesCompleted + '/' + sides[1].passesAttempted, av: sides[0].passesCompleted, bv: sides[1].passesCompleted },
        { label: 'TACKLES WON', a: num(sides[0].tacklesWon), b: num(sides[1].tacklesWon), av: sides[0].tacklesWon, bv: sides[1].tacklesWon },
        { label: 'CORNERS', a: num(sides[0].corners), b: num(sides[1].corners), av: sides[0].corners, bv: sides[1].corners },
        { label: 'FOULS', a: num(sides[0].fouls), b: num(sides[1].fouls), av: sides[0].fouls, bv: sides[1].fouls }
      ];
    }

    function shotMaps() {
      return sides.map(function (side, team) {
        return side.shotsLog.map(function (shot) {
          const x = team === 0 ? shot.x : -shot.x;
          return {
            x: Math.max(0, Math.min(100, (x + P.halfLength) / (P.halfLength * 2) * 100)),
            y: Math.max(0, Math.min(100, (shot.z + P.halfWidth) / (P.halfWidth * 2) * 100)),
            goal: shot.goal, onTarget: shot.onTarget, minute: shot.minute, scorer: shot.scorer
          };
        });
      });
    }

    function ratings(winner) {
      const list = Object.keys(players).map(function (k) { return players[k]; });
      list.sort(function (a, b) {
        if (b.rating !== a.rating) return b.rating - a.rating;
        if (winner === 0 || winner === 1) {
          if (a.team === winner && b.team !== winner) return -1;
          if (b.team === winner && a.team !== winner) return 1;
        }
        return b.goals - a.goals;
      });
      return { top: list.slice(0, 5), motm: list.length ? list[0] : null, all: list };
    }

    function summary(winner) {
      const rate = ratings(winner);
      return {
        table: table(),
        goals: sides.map(function (s) { return s.goals.slice(); }),
        shotMaps: shotMaps(),
        ratings: rate.top,
        motm: rate.motm,
        players: rate.all,
        xg: [round2(sides[0].xg), round2(sides[1].xg)],
        shots: [sides[0].shots, sides[1].shots]
      };
    }

    function snapshot() {
      return {
        xg: [round2(sides[0].xg), round2(sides[1].xg)],
        shots: [sides[0].shots, sides[1].shots],
        teams: [
          { possession: round2(sides[0].possession), finalThird: round2(sides[0].finalThird), shots: sides[0].shots, onTarget: sides[0].onTarget, xg: round2(sides[0].xg), bigChances: sides[0].bigChances, passesAttempted: sides[0].passesAttempted, passesCompleted: sides[0].passesCompleted, tackles: sides[0].tackles, tacklesWon: sides[0].tacklesWon, corners: sides[0].corners, fouls: sides[0].fouls, saves: sides[0].saves, goals: sides[0].goals.slice() },
          { possession: round2(sides[1].possession), finalThird: round2(sides[1].finalThird), shots: sides[1].shots, onTarget: sides[1].onTarget, xg: round2(sides[1].xg), bigChances: sides[1].bigChances, passesAttempted: sides[1].passesAttempted, passesCompleted: sides[1].passesCompleted, tackles: sides[1].tackles, tacklesWon: sides[1].tacklesWon, corners: sides[1].corners, fouls: sides[1].fouls, saves: sides[1].saves, goals: sides[1].goals.slice() }
        ]
      };
    }

    return {
      reset: reset, registerSquad: registerSquad,
      recordPossession: recordPossession, recordShot: recordShot, recordGoal: recordGoal,
      markSave: markSave, recordPass: recordPass, recordTackle: recordTackle,
      recordFoul: recordFoul, recordCorner: recordCorner, recordSubstitution: recordSubstitution,
      xGFor: xGFor, predictOnTarget: predictOnTarget,
      summary: summary, snapshot: snapshot, sides: function () { return sides; }
    };
  }

  FL.Stats = { createStats: createStats, xGFor: xGFor, predictOnTarget: predictOnTarget };
})(window);
