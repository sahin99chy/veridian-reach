[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/sahin99chy/veridian-reach/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/sahin99chy/veridian-reach/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

# STARFALL SURVEY — Chart the Veridian Reach

A 2D canvas space exploration game, entered in the [make.fun "Make the best space exploration game" bounty](https://make.fun/bounty/best-space-exploration-game-20261204-1200).

Fly the survey ship **Kestrel** through the **Veridian Reach** and scan all **8 planets** before a **300-second survey window** closes. Manage **fuel** (thrust burns it; HELIOS GATE station refuels; ice asteroids carry fuel cells) and **hull** (big asteroids and the star's corona damage it). Mine small asteroids for **ore**, scan for **data**, and find **3 hidden sites** — DERELICT STATION, ANCIENT BEACON, CRASHED PROBE — each holding an **artifact** with a bonus (Efficient Thrusters, Long-Range Scanner, Reinforced Hull).

## Play

```sh
node serve.ts
# open http://localhost:8080
```

- **WASD / arrows** fly, **S** brake, **click** set a course, **P** pause, **M** mute, **Space** confirm.
- Hold inside a planet's scan range for 4 seconds to survey it.
- HUD: fuel/hull/time/score, ore/data/artifacts, survey progress, Survey Log, minimap.

## Build

Plain static files under `game/` — vanilla JS/HTML/CSS, no build step, no network, no library. `main.ts` hands the game in (copies `game/` + `screenshots/` to `/output` and writes `/output/dossier.json`).

## License

MIT — see [LICENSE](LICENSE).
