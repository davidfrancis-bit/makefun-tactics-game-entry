# Lantern Reef Tactics

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/davidfrancis-bit/makefun-tactics-game-entry/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/davidfrancis-bit/makefun-tactics-game-entry/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

Bounty: https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600

![Lantern Reef Tactics — Wren the Tide Archer plots her shot across the channel](screenshots/1-cover.jpg)

A storm drowned the east lanterns of Saltmere, and the Gloam came crawling up
the channel. Lead six reef wardens — a sabre captain, an anchor-hammer
bulwark, a tide archer, a lantern keeper who mends the wounded, a skiff
runner and a mistcaller — across coral groves, tide rocks, shallows and
plank piers, and defeat all nine Gloam husks, including the Herald of the
Gloam, before your wardens fall. One map, one night, a dawn to earn.

## How to play

Open `game/index.html` in a desktop browser — no build step, no network,
everything (art and sound included) is generated in code. Pick a difficulty
(Story / Standard / Hard) and begin the defence.

- **Select a warden** with the mouse, or move the cursor with arrow keys /
  WASD and press Enter. Blue tiles are movement; red tiles are every tile
  the warden can strike this turn. Tab cycles to the next ready warden.
- **Move, then act.** Click a blue tile (the path is previewed), then choose
  Attack, Mend, Wait — or Undo the move and think again. Keys `1` / `2` / `3`
  pick the action, `U` undoes, `Esc` cancels.
- **Forecast before you commit.** Attacking first shows damage, hit %, crit
  chance, whether the blow is lethal, and exactly what the counterattack
  will cost you. Confirm with STRIKE or back out.
- **Use the reef.** Coral groves and storm lanterns give +2 defence (lanterns
  also mend their keeper 4 HP each phase), tide rocks give +1, shallows are
  slow and exposed, the deep channel can only be crossed by pier, and
  drowned ruins block ranged shots. Archers strike at range 2–3 and cannot
  counter up close; the Lantern Keeper mends allies for 12 HP, three times.
- **End turn** (`E` or the button) and the Gloam answers: husks, brine
  spitters, eel shades, a wreck brute and the Herald hunt your wardens with
  real pathfinding — they finish the wounded, avoid suicidal counters, and
  take cover where they can.
- Wardens gain XP for fighting and mending; level-ups raise HP and attack or
  defence. Win by defeating all nine husks; lose if every warden falls. Your
  end-of-battle rating (S/A/B/C) rewards a swift, bloodless dawn.
- `H` help · `P` pause · `M` mute · `R` restart after the battle. Battles are
  seeded: add `?seed=N` to the URL to replay the same night.

## Features

- Complete turn-based tactics on a 14×10 grid: terrain movement costs and
  cover, Dijkstra movement ranges with path preview, threat ranges, attack
  forecasts with counterattacks, crits, healing with limited charges, XP and
  level-ups, and a visible turn order strip for all fifteen units.
- Six distinct warden classes and five enemy types, each drawn in code with
  its own silhouette and gear; animated movement, projectiles, hit flashes,
  floating damage numbers and synthesized WebAudio sound effects (no assets).
- Enemy AI that scores every reachable tile: expected damage, kills,
  wounded and valuable targets, counterattack risk and defensive ground —
  then advances over the piers when no shot is in reach.
- Title screen with difficulty select, help overlay, pause, victory/defeat
  screens with battle stats and a warden rating, battle log, and full
  keyboard + mouse control.
- Pure logic modules (`game/src/logic.js`, `data.js`, `rng.js`) separated
  from rendering, covered by `node --test "tests/*.test.mjs"` — including
  full AI-vs-AI battles that must reach an ending.

## Layout

- `game/index.html` + `game/src/*.js` — the game (static, offline).
- `screenshots/` — seeded `?shot=` scenes; regenerate with
  `node tools/screenshot.mjs` (headless Chromium, 1280×720).
- `main.ts` — copies `game/` and `screenshots/` to the output directory and
  writes `dossier.json` via the vendored make.fun library.
- `tests/` — logic tests. `vendor/` — make.fun kit library, unchanged.

## License

MIT — see [LICENSE](LICENSE).
