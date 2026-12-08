/* hud.js — screen flow (title, match, full time) and an event-driven HUD: callers push state in
   when it changes; this file never polls gameplay internals. */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});
  const C = FL.Config;
  const doc = global.document;

  function createHUD(handlers) {
    const el = {
      score: doc.getElementById('score'),
      clock: doc.getElementById('clock-value'),
      stamina: doc.getElementById('stamina-fill'),
      power: doc.getElementById('power-fill'),
      note: doc.getElementById('meter-note'),
      homeName: doc.getElementById('home-name'),
      awayName: doc.getElementById('away-name'),
      banner: doc.getElementById('banner'),
      bannerMain: doc.getElementById('banner-main'),
      bannerSub: doc.getElementById('banner-sub'),
      title: doc.getElementById('title-overlay'),
      fulltime: doc.getElementById('fulltime-overlay'),
      ftScore: doc.getElementById('fulltime-score'),
      ftResult: doc.getElementById('fulltime-result')
    };
    el.homeName.textContent = C.TEAMS[0].name;
    el.awayName.textContent = C.TEAMS[1].name;

    doc.getElementById('kickoff-btn').addEventListener('click', function () {
      global.__FL98_UNLOCK_AUDIO__ && global.__FL98_UNLOCK_AUDIO__();
      handlers.onKickoff && handlers.onKickoff();
    });
    doc.getElementById('restart-btn').addEventListener('click', function () {
      global.__FL98_UNLOCK_AUDIO__ && global.__FL98_UNLOCK_AUDIO__();
      handlers.onRestart && handlers.onRestart();
    });

    let bannerLeft = 0;

    function setScore(home, away) {
      el.score.textContent = home + ' - ' + away;
    }
    function setClock(text) {
      el.clock.textContent = text;
    }
    function setStamina(ratio) {
      el.stamina.style.width = Math.max(0, Math.min(1, ratio)) * 100 + '%';
    }
    function setPower(ratio) {
      el.power.style.width = Math.max(0, Math.min(1, ratio)) * 100 + '%';
    }
    function setActive(name, number) {
      el.note.textContent = 'ACTIVE: ' + name + ' #' + number;
    }
    function showBanner(main, sub, seconds) {
      el.bannerMain.textContent = main;
      el.bannerSub.textContent = sub || '';
      el.banner.classList.add('show');
      bannerLeft = seconds || 2;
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
    function showTitle() {
      el.title.classList.add('show');
      el.fulltime.classList.remove('show');
    }
    function hideOverlays() {
      el.title.classList.remove('show');
      el.fulltime.classList.remove('show');
    }
    function showFulltime(home, away) {
      el.ftScore.textContent = home + ' - ' + away;
      el.ftResult.textContent = home > away ? C.TEAMS[0].name + ' WIN' : (away > home ? C.TEAMS[1].name + ' WIN' : 'DRAW');
      el.fulltime.classList.add('show');
    }
    function setPhase(phase) {
      if (phase === 'title') showTitle();
      else if (phase === 'fulltime') { /* the full-time panel is shown with its result */ }
      else hideOverlays();
    }

    return {
      setScore: setScore, setClock: setClock, setStamina: setStamina, setPower: setPower,
      setActive: setActive, showBanner: showBanner, hideBanner: hideBanner, tick: tick,
      showTitle: showTitle, showFulltime: showFulltime, hideOverlays: hideOverlays, setPhase: setPhase
    };
  }

  FL.HUD = { createHUD: createHUD };
})(window);
