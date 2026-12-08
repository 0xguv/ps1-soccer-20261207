# ps1-soccer-20261207

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/0xguv/ps1-soccer-20261207/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/0xguv/ps1-soccer-20261207/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Floodlight '98 is a PS1-flavoured 7-a-side night-league football match you can actually play: chunky snapped-vertex players under floodlights, a dithered 480x270 picture upscaled nearest-neighbour, a roaring procedural crowd, and invented clubs under the floodlights. This is a **three-round cup run** — quarter-final, semi-final and final, each against a stronger opponent. Pass with weight, hold to charge rising shots, sprint until your stamina runs out, switch men, tackle back, and play a full 90 minutes (two real minutes) through kickoffs, throw-ins, corners, free kicks, goal celebrations and a full-time whistle. Draws go to golden goal, so every cup tie has a winner.

## Run it

```sh
cd game && python3 -m http.server 8080
```

Then open http://localhost:8080. The game is fully offline: everything it needs sits inside `game/` (including `game/vendor/three.min.js`). Click **Tactics Board**, set your choices, then **Kick Off**.

Controls: **WASD / arrows** move, **Shift** sprint, **J / Z / Space** pass or tackle, **K / X** hold to charge a shot, **L / C / Tab** switch player, **T** make a substitution (max 3), and the **mouse** optionally aims passes and shots.

## What's in the cup build

- **Cup run** (`src/cup.js`): quarter-final vs Kala United, semi-final vs Banteng Rovers, final vs Singa Royals. Round labels appear on the scoreboard, title, tactics and full-time screens; win to advance with **Next Round**, lose and restart the cup.
- **Named squads** (`src/squads.js`): 7 starters + 3 bench per club with names, shirt numbers and GK/DF/MF/FW roles. Visible kit numbers are decals on all four sides of each player mesh. Scorers with minutes, assists and Man of the Match appear at full time.
- **Tactics board** (`src/tactics.js`): choose a 2-3-1 / 3-2-1 / 2-2-2 formation, Defend / Balanced / Attack mentality and Sit off / Selective / Relentless pressing. These are not cosmetic: they rewrite the home side's positions and roles, how many men get forward, how high the covering line sits, and how fast and how many defenders close down the ball carrier (`src/ai.js`). The mini pitch shows the starting seven and the bench list.
- **Substitutions**: press **T** during play to bring on the next bench player for your most tired outfielder; three subs per match, announced in the commentary.
- **Stats depth** (`src/stats.js`): possession, shots, shots on target, xG (distance + angle model), big chances, passes, tackles won, corners, fouls and saves. The full-time report shows comparison bars and shot maps with goals highlighted, plus player ratings derived from goals, assists, shots, saves, tackles and passes.
- **Live commentary + momentum** (`src/commentary.js`): one minute-stamped bottom-edge line showing the latest kickoff, shot, save, goal, tackle, foul, corner, substitution, half or full-time event, plus a thin two-colour momentum strip under the scorebug driven by final-third possession and shots.
- **PS1 broadcast UI** (`src/hud.js`, `src/radar.js`, `src/camera.js`): a compact corner scorebug (club badges, short codes, score, clock and half), bottom-left active-player name plate with stamina and a charge-only shot-power bar, live radar mini-map and bottom-right ball-carrier plate. The camera follows the ball side-on with a gentle final-third zoom while keeping both goals in shot at centre. Shots/xG stay on the full-time report; one font, one panel style and one grid are shared by the HUD, tactics board and stats screen. `src/stadium-extras.js`, `src/badges.js` and `src/pitch.js` supply the crowd, ad boards, SVG badges and canvas-rendered text. No fonts, images or audio files are fetched.

## QA hook

`window.__game` exposes `phase`, `score`, `clock`, `clockText`, `round`, `stats`, `summary`, `commentary`, `tactics`, `subsLeft`, `ball`, plus `forceGoal(teamIndex)` (credits a named scorer and fires the banner, commentary and stats), `forceFulltime()`, `setTactics(kind, value)`, `start()`, `openTactics()`, `nextRound()`, `substitute()`, `giveBall()`, `kickoff(team)` and `setClock(seconds)`. Phases are `title`, `tactics`, `kickoff`, `play`, `out`, `goal` and `stats`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=0xguv&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
