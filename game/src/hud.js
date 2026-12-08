/* hud.js — screen flow (title, tactics, match, full-time report) and a compact event-driven HUD:
   callers push state in when it changes; this file never polls gameplay internals. */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});
  const C = FL.Config;
  const doc = global.document;

  function esc(text) {
    return FL.Commentary ? FL.Commentary.escapeText(text) : String(text);
  }

  function badge(meta, size) {
    return FL.Badges && meta ? FL.Badges.svg(meta, size) : '';
  }

  function createHUD(handlers, deps) {
    handlers = handlers || {};
    deps = deps || {};
    const el = {
      score: doc.getElementById('score'),
      clock: doc.getElementById('clock-value'),
      half: doc.getElementById('half-label'),
      stamina: doc.getElementById('stamina-fill'),
      power: doc.getElementById('power-fill'),
      plateLeft: doc.getElementById('plate-left'),
      plateRight: doc.getElementById('plate-right'),
      activeRole: doc.getElementById('active-role'),
      activeNum: doc.getElementById('active-num'),
      activeName: doc.getElementById('active-name'),
      activeTeam: doc.getElementById('active-team'),
      targetRole: doc.getElementById('target-role'),
      targetNum: doc.getElementById('target-num'),
      targetName: doc.getElementById('target-name'),
      targetTeam: doc.getElementById('target-team'),
      targetStamina: doc.getElementById('target-stamina'),
      subs: doc.getElementById('subs-left'),
      bugHome: doc.getElementById('bug-home'),
      bugAway: doc.getElementById('bug-away'),
      homeBadge: doc.getElementById('home-badge'),
      awayBadge: doc.getElementById('away-badge'),
      roundLabel: doc.getElementById('round-label'),
      roundProgress: doc.getElementById('round-progress'),
      statHomeCode: doc.getElementById('stat-home-code'),
      statAwayCode: doc.getElementById('stat-away-code'),
      banner: doc.getElementById('banner'),
      bannerMain: doc.getElementById('banner-main'),
      bannerSub: doc.getElementById('banner-sub'),
      title: doc.getElementById('title-overlay'),
      tactics: doc.getElementById('tactics-overlay'),
      fulltime: doc.getElementById('fulltime-overlay'),
      titleRound: doc.getElementById('title-round'),
      titleHome: doc.getElementById('title-home'),
      titleAway: doc.getElementById('title-away'),
      titleHomeBadge: doc.getElementById('title-home-badge'),
      titleAwayBadge: doc.getElementById('title-away-badge'),
      tacticsRound: doc.getElementById('tactics-round'),
      tacticsOpponent: doc.getElementById('tactics-opponent'),
      tacticsHomeBadge: doc.getElementById('tactics-home-badge'),
      tacticsAwayBadge: doc.getElementById('tactics-away-badge'),
      tacticsPitch: doc.getElementById('tactics-pitch'),
      starterList: doc.getElementById('starter-list'),
      benchList: doc.getElementById('bench-list'),
      tacticsSummary: doc.getElementById('tactics-summary'),
      ftScore: doc.getElementById('fulltime-score'),
      ftResult: doc.getElementById('fulltime-result'),
      ftHomeBadge: doc.getElementById('ft-home-badge'),
      ftAwayBadge: doc.getElementById('ft-away-badge'),
      scorersHome: doc.getElementById('scorers-home'),
      scorersAway: doc.getElementById('scorers-away'),
      statTable: doc.getElementById('stat-table'),
      shotHome: doc.getElementById('shotmap-home'),
      shotAway: doc.getElementById('shotmap-away'),
      shotHomeLabel: doc.getElementById('shotmap-home-label'),
      shotAwayLabel: doc.getElementById('shotmap-away-label'),
      ratingList: doc.getElementById('rating-list'),
      nextRound: doc.getElementById('next-round-btn')
    };

    let metas = [C.TEAMS[0], C.TEAMS[1]];
    let board = { starters: [], bench: [] };
    let bannerLeft = 0;
    let targetKey = '';

    // --- buttons: every screen change is one explicit handler call ---
    doc.getElementById('tactics-btn').addEventListener('click', function () {
      global.__FL98_UNLOCK_AUDIO__ && global.__FL98_UNLOCK_AUDIO__();
      handlers.onTactics && handlers.onTactics();
    });
    doc.getElementById('kickoff-btn').addEventListener('click', function () {
      global.__FL98_UNLOCK_AUDIO__ && global.__FL98_UNLOCK_AUDIO__();
      handlers.onKickoff && handlers.onKickoff();
    });
    el.nextRound.addEventListener('click', function () {
      global.__FL98_UNLOCK_AUDIO__ && global.__FL98_UNLOCK_AUDIO__();
      handlers.onNextRound && handlers.onNextRound();
    });

    const optionButtons = Array.prototype.slice.call(doc.querySelectorAll('.opt[data-formation], .opt[data-mentality], .opt[data-pressing]'));
    optionButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        let kind = null;
        let value = null;
        if (button.dataset.formation) { kind = 'formation'; value = button.dataset.formation; }
        else if (button.dataset.mentality) { kind = 'mentality'; value = button.dataset.mentality; }
        else if (button.dataset.pressing) { kind = 'pressing'; value = button.dataset.pressing; }
        if (!kind || !deps.tactics) return;
        deps.tactics.setOption(kind, value);
        handlers.onTacticsChange && handlers.onTacticsChange(kind, value);
        updateOptions();
        renderTacticsBoard();
      });
    });

    function setTeams(homeMeta, awayMeta) {
      if (homeMeta) metas[0] = homeMeta;
      if (awayMeta) metas[1] = awayMeta;
      el.bugHome.textContent = metas[0].short;
      el.bugAway.textContent = metas[1].short;
      el.statHomeCode.textContent = metas[0].short;
      el.statAwayCode.textContent = metas[1].short;
      el.titleHome.textContent = metas[0].name;
      el.titleAway.textContent = metas[1].name;
      el.tacticsOpponent.textContent = metas[1].name;
      el.shotHomeLabel.textContent = metas[0].name;
      el.shotAwayLabel.textContent = metas[1].name;
      el.homeBadge.innerHTML = badge(metas[0], 16);
      el.awayBadge.innerHTML = badge(metas[1], 16);
      el.titleHomeBadge.innerHTML = badge(metas[0], 26);
      el.titleAwayBadge.innerHTML = badge(metas[1], 26);
      el.tacticsHomeBadge.innerHTML = badge(metas[0], 22);
      el.tacticsAwayBadge.innerHTML = badge(metas[1], 22);
      el.ftHomeBadge.innerHTML = badge(metas[0], 30);
      el.ftAwayBadge.innerHTML = badge(metas[1], 30);
      targetKey = '';
    }

    function setRound(round, cup) {
      if (!round) return;
      el.roundLabel.textContent = round.label;
      el.titleRound.textContent = round.label + '  ·  ' + (cup ? cup.progress() : '1 / 3');
      el.tacticsRound.textContent = round.label;
      el.roundProgress.textContent = cup ? cup.progress() : '1 / 3';
    }

    function setHalf(text) { el.half.textContent = text; }

    // Shots/xG stay on the full-time stats screen; the match scorebug is kept tiny.
    function setMini() {}

    function setScore(home, away) { el.score.textContent = home + ' - ' + away; }
    function setClock(text) { el.clock.textContent = text; }
    function setStamina(ratio) { el.stamina.style.width = Math.max(0, Math.min(1, ratio)) * 100 + '%'; }
    function setPower(ratio) {
      const p = Math.max(0, Math.min(1, ratio || 0));
      el.power.style.width = p * 100 + '%';
      el.plateLeft.classList.toggle('charging', p > 0.01);
    }
    function setActive(name, number, teamName, role, short) {
      el.activeRole.textContent = role || 'MF';
      el.activeNum.textContent = number;
      el.activeName.textContent = name || '';
      el.activeTeam.textContent = short || teamName || '';
      el.activeName.title = (teamName || '') + ' #' + number + ' ' + (name || '');
    }
    function setTarget(name, number, role, short, stamina, isHome) {
      const key = name + '|' + number + '|' + short;
      if (key !== targetKey) {
        targetKey = key;
        el.targetRole.textContent = role || 'MF';
        el.targetNum.textContent = number;
        el.targetName.textContent = name || '';
        el.targetTeam.textContent = short || '';
        el.plateRight.classList.toggle('away', !isHome);
      }
      el.targetStamina.style.width = Math.max(0, Math.min(1, stamina === undefined ? 1 : stamina)) * 100 + '%';
    }
    function setSubs(left) { el.subs.textContent = String(left); }

    function showBanner(main, sub, seconds) {
      el.bannerMain.textContent = main;
      el.bannerSub.textContent = sub || '';
      el.banner.classList.add('show');
      bannerLeft = Math.min(1.2, seconds || 1.2);
    }
    function hideBanner() {
      bannerLeft = 0;
      el.banner.classList.remove('show');
    }
    function tick(dt) {
      if (bannerLeft > 0) {
        bannerLeft -= dt;
        if (bannerLeft <= 0) hideBanner();
      }
    }

    function updateOptions() {
      if (!deps.tactics) return;
      optionButtons.forEach(function (button) {
        const on = button.dataset.formation ? deps.tactics.formation === button.dataset.formation
          : (button.dataset.mentality ? deps.tactics.mentality === button.dataset.mentality
            : deps.tactics.pressing === button.dataset.pressing);
        button.classList.toggle('selected', !!on);
      });
      if (deps.tactics.description) el.tacticsSummary.textContent = deps.tactics.description();
    }

    function setBoardData(squad) {
      board = squad || { starters: [], bench: [] };
      renderTacticsBoard();
    }

    function renderTacticsBoard() {
      updateOptions();
      if (!el.tacticsPitch) return;
      const slots = FL.Tactics.slots(0, deps.tactics);
      const starters = board.starters || [];
      let dots = '';
      let rows = '';
      for (let i = 0; i < slots.length; i++) {
        const entry = starters[i] || { number: i + 1, name: 'Player ' + (i + 1), role: slots[i].role };
        const left = Math.max(4, Math.min(96, (slots[i].x + 50)));
        const top = Math.max(6, Math.min(94, (slots[i].z + 32) / 64 * 100));
        dots += '<span class="tactics-dot' + (slots[i].role === 'GK' ? ' gk' : '') + '" style="left:' + left.toFixed(1) + '%;top:' + top.toFixed(1) + '%" title="' + esc(entry.name) + '"><b>' + esc(entry.number) + '</b><small>' + esc(slots[i].role) + '</small></span>';
        const rating = Number(entry.rating) || (slots[i].role === 'GK' ? 6.7 : (slots[i].role === 'FW' ? 7.4 : 7.0));
        rows += '<div class="starter-row"><span class="st-num">' + esc(entry.number) + '</span>' +
          '<span class="st-name">' + esc(FL.Squads.shortName(entry.name)) + '</span>' +
          '<span class="st-role">' + esc(slots[i].role) + '</span>' +
          '<span class="rating-bar"><i style="width:' + (rating * 10).toFixed(0) + '%"></i></span></div>';
      }
      el.tacticsPitch.innerHTML = dots;
      el.starterList.innerHTML = rows;
      const bench = board.bench || [];
      el.benchList.innerHTML = bench.map(function (entry) {
        return '<span class="bench-chip"><b>' + esc(entry.number) + '</b> ' + esc(entry.name) + ' ' + esc(entry.role) + '</span>';
      }).join('');
    }

    function showTitle() {
      el.title.classList.add('show');
      el.tactics.classList.remove('show');
      el.fulltime.classList.remove('show');
    }
    function showTactics() {
      renderTacticsBoard();
      el.title.classList.remove('show');
      el.tactics.classList.add('show');
      el.fulltime.classList.remove('show');
    }
    function hideOverlays() {
      el.title.classList.remove('show');
      el.tactics.classList.remove('show');
      el.fulltime.classList.remove('show');
    }
    function setPhase(phase) {
      if (phase === 'title') showTitle();
      else if (phase === 'tactics') showTactics();
      else if (phase === 'fulltime') { /* the report is shown with its own data */ }
      else hideOverlays();
    }

    function renderStats(table) {
      let max = 1;
      (table || []).forEach(function (row) { max = Math.max(max, row.av || 0, row.bv || 0); });
      el.statTable.innerHTML = (table || []).map(function (row) {
        const hw = row.av > 0 ? Math.max(7, row.av / max * 100) : 0;
        const aw = row.bv > 0 ? Math.max(7, row.bv / max * 100) : 0;
        return '<div class="stat-row"><span class="stat-label">' + esc(row.label) + '</span>' +
          '<span class="stat-bar home"><i style="width:' + hw.toFixed(1) + '%"></i></span>' +
          '<span class="stat-val">' + esc(row.a) + '</span><span class="stat-val">' + esc(row.b) + '</span>' +
          '<span class="stat-bar away"><i style="width:' + aw.toFixed(1) + '%"></i></span></div>';
      }).join('');
    }

    function renderGoals(goals, team) {
      const list = (goals && goals[team]) || [];
      if (!list.length) return '<b>' + esc(metas[team].short) + '</b> — no goals';
      return '<b>' + esc(metas[team].short) + '</b> ' + list.map(function (g) {
        return esc(g.minute) + "' " + esc(g.scorer) + (g.assist ? ' (' + esc(g.assist) + ')' : '');
      }).join(', ');
    }

    function renderShotMap(map, host) {
      if (!host) return;
      host.innerHTML = (map || []).map(function (shot) {
        const cls = shot.goal ? 'goal' : (shot.saved ? 'saved' : (shot.onTarget ? '' : 'miss'));
        return '<i class="shot-dot ' + cls + '" style="left:' + Number(shot.x).toFixed(1) + '%;top:' + Number(shot.y).toFixed(1) + '%" title="' + esc(shot.minute + "' " + shot.scorer) + '"></i>';
      }).join('');
    }

    function renderRatings(ratings, motm) {
      return (ratings || []).map(function (r, i) {
        const star = motm && r.name === motm.name && r.team === motm.team;
        const value = Number(r.rating) || 6;
        return '<div class="rating-row' + (star ? ' motm' : '') + '">' +
          '<span>' + (star ? '★' : String(i + 1)) + '</span>' +
          '<span>#' + esc(r.number) + ' ' + esc(r.name) + ' <small>[' + esc(metas[r.team] ? metas[r.team].short : '') + ']</small></span>' +
          '<span class="rating-bar"><i style="width:' + Math.max(0, Math.min(100, value * 10)).toFixed(0) + '%"></i></span>' +
          '<span class="rate-val">' + value.toFixed(1) + '</span></div>';
      }).join('');
    }

    function showFulltime(report) {
      report = report || {};
      el.ftScore.textContent = (report.score || [0, 0]).join(' - ');
      el.ftResult.textContent = report.message || 'DRAW';
      el.nextRound.textContent = report.buttonLabel || 'Next Round';
      el.scorersHome.innerHTML = renderGoals(report.goals, 0);
      el.scorersAway.innerHTML = renderGoals(report.goals, 1);
      renderStats(report.table);
      const maps = report.shotMaps || [[], []];
      renderShotMap(maps[0], el.shotHome);
      renderShotMap(maps[1], el.shotAway);
      el.ratingList.innerHTML = renderRatings(report.ratings, report.motm);
      el.title.classList.remove('show');
      el.tactics.classList.remove('show');
      el.fulltime.classList.add('show');
    }

    updateOptions();
    return {
      setTeams: setTeams, setRound: setRound, setHalf: setHalf, setMini: setMini,
      setScore: setScore, setClock: setClock, setStamina: setStamina, setPower: setPower,
      setActive: setActive, setTarget: setTarget, setSubs: setSubs,
      showBanner: showBanner, hideBanner: hideBanner, tick: tick,
      setBoardData: setBoardData, renderTacticsBoard: renderTacticsBoard,
      showTitle: showTitle, showTactics: showTactics, showFulltime: showFulltime,
      hideOverlays: hideOverlays, setPhase: setPhase
    };
  }

  FL.HUD = { createHUD: createHUD };
})(window);
