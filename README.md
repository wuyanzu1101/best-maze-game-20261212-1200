# best-maze-game-20261212-1200

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/wuyanzu1101/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/wuyanzu1101/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Emberlight — The Lantern Maze: a complete, original maze game that plays
offline in a desktop browser from static files. You keep the last lantern
in a maze that rearranges itself nightly: find the brass keys hidden in
far dead ends, unchain the green exit gate, chart the map as your lantern
reveals it, and mind the oil while shadow wisps hunt the flame.

## The game

- Procedural mazes that deepen without end: bigger grids, more brass
  keys, more wisps, hungrier dark, across three difficulties.
- A map that fills in as you explore, with the EXIT always marked green
  and keys marked gold once seen; a compass points to the next key and
  the gate, so a wrong turn is a choice, never a dead loss.
- Every run is timed and counted: time, steps, gems, keys, oil and score
  in the corner, with par time, shortest-route steps and stars at the
  gate.
- Oil drains as you walk and the lantern pinches as it falls; amber
  flasks refill it, gems reward detours, and wisps spill it on contact.
- Keyboard and mouse: WASD/arrows with smooth wall sliding, click a
  charted corridor to walk there along a dotted route, wheel to zoom,
  P pause, M mute, R restart the depth. All art and sound are drawn and
  synthesised by the game's own code; there are no assets and no network
  requests.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

`?seed=N` fixes the night's mazes; `?shot=cover|play|deep|end&seed=27`
stages the screenshot scenes. The hand-in program copies `game/` and
`screenshots/` to `/output` and writes the dossier:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed. All names, art and sounds are original, made for this game.
