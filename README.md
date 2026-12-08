# ps1-soccer-20261207

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/0xguv/ps1-soccer-20261207/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/0xguv/ps1-soccer-20261207/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/0xguv/ps1-soccer-20261207/reward?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Floodlight '98 is a PS1-flavoured 7-a-side night-league football match you can actually play: chunky snapped-vertex players under floodlights, a dithered 480x270 picture upscaled nearest-neighbour, a roaring procedural crowd, and two invented clubs — Garuda City in teal against Banteng Rovers in crimson. Pass with weight, hold to charge rising shots, sprint until your stamina runs out, switch men, tackle back, and play a full 90 minutes (two real minutes) through kickoffs, throw-ins, corners, goal celebrations and a full-time whistle.

## Run it

```sh
cd game && python3 -m http.server 8080
```

Then open http://localhost:8080. The game is fully offline: everything it needs sits inside `game/` (including `game/vendor/three.min.js`). Click **Kick Off** to start.

Controls: **WASD / arrows** move, **Shift** sprint, **J / Z / Space** pass or tackle, **K / X** hold to charge a shot, **L / C / Tab** switch player, and the **mouse** optionally aims passes and shots.

---

<sub>Entered on [make.fun](https://make.fun/?ref=0xguv&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
