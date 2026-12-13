[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/imart2/tidebound-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/imart2/tidebound-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

# Tidebound — Outrun the Flood

A complete, original maze game for the make.fun bounty
["Make the best maze game"](https://make.fun/bounty/best-maze-game-20261212-1200)
(best-maze-game-20261212-1200). It runs offline in a desktop browser from
static files, with no network request, no library and no build step.

## The idea

The maze is a harbour, and the sea is coming through it. The tide floods the
corridors **ring by ring behind you**, spreading by shortest-path distance
from the harbour mouth — so a dead end is not a shrug, it is ground the water
eats while you back out. Gather every **tide pearl** (they sit on detours off
the direct route, so each one costs flood-distance), drop **sandbags** behind
you to dam a choke point for a few seconds, and reach the **lighthouse**
before the water is three rings past your lantern. Wading is possible but
slow, and the HUD tide gauge shows the flood, your position, and the gap.
The live wavefront is a bright cyan crest with a thick white foam edge
against the deep navy of old water, and when it is within five cells the
harbour edges pulse red — you feel the pressure before you read it.

## How to play

Open `game/index.html` in desktop Chrome (or run `node serve.ts` and open
http://localhost:8080). Click **Start running** or press Enter.

- **Move:** WASD or arrow keys. **Sprint:** hold Shift (the lantern trail streams behind you).
- **Mouse:** click any corridor — the keeper walks the shortest dry route there.
- **Sandbag:** Space / B, or the gold button — dams the cell behind you.
- **Tide compass:** the gold needle ring around the keeper points at the
  next pearl, then at the lighthouse — detours are a choice, not a guess.
- **Pause:** P or Esc · **Restart:** R · **Sound:** M.

Five harbours — Low Tide, Harbour Wall, The Narrows, Storm Surge, King Tide —
each bigger, with more pearls and a faster tide. Every run is timed and
move-counted, the side **chart fills in as you explore** (unexplored sea
stays dark), and a win is rated 1–3 stars against par.

## What is in the game

- `game/index.html` — page, HUD (level, time, moves, pearls, sandbags), chart panel, tide gauge.
- `game/style.css` — the deep-sea harbour look.
- `game/src/config.js` — the five harbours and every tunable number.
- `game/src/random.js` — seeded RNG so harbours replay and shot scenes are stable.
- `game/src/maze.js` — maze generation with loop walls, flood distances, dry-route pathfinding.
- `game/src/world.js` — a run: pearls on detours, the flood wavefront, sandbag dams, chart %, stars.
- `game/src/input.js` — keyboard steering and click-to-walk.
- `game/src/audio.js` — WebAudio-synthesised steps, splashes, pearl chimes and fanfares.
- `game/src/render.js` — hedge-stone walls, animated flood with foam edges, lantern keeper, lighthouse beam, fog-of-war minimap.
- `game/src/main.js` — the loop, flood clock, HUD, overlays, screenshot scenes (`?shot=cover|pearl|flood|win`).

## Hand-in

`main.ts` copies `game/` and `screenshots/` to `/output` and writes
`/output/dossier.json` with `buildDossier` from `vendor/makefun-game.ts`
(the kit's copy, unchanged). `LICENSE` is MIT.

Local check: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
