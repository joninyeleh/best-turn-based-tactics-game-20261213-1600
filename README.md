# Emberfall Tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/joninyeleh/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/joninyeleh/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics game in the browser: five heroes, three
hand-built battlefields, and one burning vale to take back from the Ashen
raiders. Vanilla JavaScript and Canvas 2D - no build step, no external assets,
no network requests. All art is drawn procedurally and all sound is
synthesized with WebAudio.

## How to play

Serve the `game/` folder with any static file server and open `index.html`
in desktop Chrome, for example:

```sh
cd game && python3 -m http.server 8080
# then open http://localhost:8080
```

On your turn, click a hero: **blue tiles** are where they can move, **red
tiles** are their attack range. Click a blue tile to move (Undo Move is free
until you act), then **Attack**, use the hero's **Ability**, or **Wait**.
Hovering an enemy previews hit chance, damage range and the counterattack
before you commit. Press **END TURN** and the enemy AI moves, heals, burns
clusters and retreats when dying.

Win all three missions - Ember Ford, the Ruins of Vhal and the Ashen Tower -
to free the vale. Stars reward fast wins with heroes standing; score carries
across the campaign. If the party falls, retry the mission.

## Controls

- Mouse: select, move, attack, abilities, buttons. Right-click cancels.
- `Tab` next hero · Arrow keys + `Enter` keyboard cursor · `Esc` cancel
- `E` / `Space` end turn · `H` help · `M` mute · `F` animation speed

## Features

- **5 hero classes** with distinct silhouettes and abilities: Knight
  (Shield Wall), Archer (Piercing Shot), Mage (Emberfall 3x3 area fire),
  Cleric (Mend), Scout (Venom Dash) - against 6 enemy classes including the
  Ashen Warlord boss.
- **Terrain that changes the plan**: forest and ruins give cover and soften
  damage, hills extend ranged reach and accuracy, crags block line of sight,
  and the river can only be crossed at the bridge.
- **Real tactics systems**: Dijkstra movement with terrain costs, hit chance
  and damage previews, counterattacks, shields, Burning / Poisoned / Stunned
  statuses, ability cooldowns, undo-move, turn-order strip, battle log.
- **Enemy AI** that scores every reachable tile and target by expected value,
  focuses wounded heroes and healers, uses area abilities on clusters, heals
  its own wounded and falls back when dying.
- **Polish**: animated movement, projectiles, lunges, floating damage numbers,
  particles, screen shake, procedural music and sound effects, title / help /
  victory / defeat screens, star rating and campaign score.

## Source layout

| File | Job |
| --- | --- |
| `game/index.html`, `game/style.css` | Page shell |
| `game/src/config.js` | Terrain, classes, abilities, statuses |
| `game/src/maps.js` | The three battlefields |
| `game/src/units.js` | Unit construction and queries |
| `game/src/pathfinding.js` | Reachability, paths, line of sight, attack tiles |
| `game/src/combat.js` | Hit chance, damage, attacks, abilities, statuses |
| `game/src/ai.js` | Enemy decision making |
| `game/src/render.js` | Procedural terrain, unit figures, effects |
| `game/src/hud.js` | Top bar, turn order, side panel, overlays |
| `game/src/input.js` | Mouse and keyboard |
| `game/src/audio.js` | Synthesized effects and music |
| `game/src/main.js` | Controller: turn flow, animation, campaign, shot states |
| `tests/logic.test.mjs` | Node self-tests for the pure logic modules |

Run the logic tests with `node tests/logic.test.mjs`.
Screenshot states: `?shot=cover`, `?shot=battle2`, `?shot=ability`,
`?shot=victory` (see `shots.json`).
