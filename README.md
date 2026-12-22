# neon-ridge-kart-gp

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/zhaoxm0518-sys/neon-ridge-kart-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/zhaoxm0518-sys/neon-ridge-kart-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Neon Ridge Kart GP — drift the mountain, boost through the arch.**
Eight karts on a lantern-lit starting grid, three laps of a neon
mountain circuit at sunset: hairpins worth drifting, glowing item
boxes that hand trailing karts a comeback, and a start/finish arch
with a checker line you cross first or not at all.

![Drifting past rivals toward the item boxes and the finish arch](screenshots/1-cover.jpg)

## The race

- **8-kart grid, you start last.** Seven AI rivals with rubber-band
  pace, racing lines and names on their karts; position, lap counter
  (LAP 2/3), speed, standings and a live minimap are always on screen.
- **Drift with intent.** Hold Shift and steer through a bend: sparks
  climb yellow → orange → cyan, release for a boost that reads.
- **Item-box comebacks.** Rows of glowing ? boxes grant a chili flame
  boost, an ink splash that spins rivals ahead exactly once, or a
  magnet slingshot — weighted stronger the further back you are.
- **A track with a secret.** Lantern slaloms, pagoda climbs, banner
  gates, a gravel shortcut shoulder on the downhill sweeper, and the
  checker arch closing every lap. Final-lap bell, confetti finish,
  full results table with best-lap times.
- Synthesized sound throughout: engine hum, countdown beeps, pickup
  chime, boost whoosh. No audio files, no network requests.

## How to play

- **← → / A D** steer, **↑ / W** gas, **↓ / S** brake.
- **Shift + steer** drifts; release Shift to fire the drift boost.
- **Space** uses the held item. Hold the mouse and move to steer.
- **P** pause, **M** mute, **R** restart, **Enter / click** to race.

## Run it

Static files, no build step:

```sh
node serve.ts 8123        # then open http://localhost:8123/game/
# or serve game/ with any static HTTP server
```

Screenshot states (real mid-race states, parked):
`game/?shot=cover|grid|item|finish`

Hand-in build (copies `game/` + `screenshots/` and writes `dossier.json`):

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/src/config.js` — canvas, road geometry, palette, racer roster
- `game/src/track.js` — the mountain circuit: curves, hills, scenery, item rows
- `game/src/state.js` — grid, laps, positions, AI pace, drift charge, item effects
- `game/src/render.js` — pseudo-3D road, karts, arch, HUD, standings, minimap
- `game/src/audio.js` — synthesized engine, beeps, chimes and fanfare
- `game/src/input.js` — keyboard and mouse driving
- `game/src/main.js` — frame loop and screenshot scenes
- `main.ts` — hand-in: copies `game/` + `screenshots/`, writes `dossier.json`

MIT licensed.

---

<sub>Entered on [make.fun](https://make.fun/?ref=ad59jmt6&utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
