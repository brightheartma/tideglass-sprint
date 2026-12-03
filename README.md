# Tideglass Sprint

[![make.fun bounty](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![make.fun rank](https://make.fun/badge/best-racing-game-20261202-2000/brightheartma/tideglass-sprint/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![make.fun reward](https://make.fun/badge/best-racing-game-20261202-2000/brightheartma/tideglass-sprint/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

An original three lap night race around **Tideglass Coast**, a compact seaside circuit lit by harbor lamps and a small lantern garden.

## Play

This is a static browser game. It draws its own circuit, scenery, cars and HUD with Canvas, and makes engine and finish sounds with Web Audio. It uses no remote assets and makes no network requests while playing.

```sh
node serve.ts
```

Open [http://localhost:8080](http://localhost:8080) in desktop Chrome.

## Controls

| Action | Keyboard | Mouse |
| --- | --- | --- |
| Accelerate | W or ↑ | Hold the left mouse button |
| Brake | S or ↓ | — |
| Steer | A / D or ← / → | Hold and drag near the car |
| Boost | Space or Shift while accelerating | — |
| Pause / resume | P, Escape or Enter | Pause button in the HUD |
| Restart after the finish | R or Enter | Click the restart button |
| Toggle sound | M | Sound switch in the HUD |

Keep the car on the tarmac to carry speed through the three laps. The checkered line at the start of the coastal straight is the finish line.

## Build the make.fun hand-in

`main.ts` copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the official unchanged `vendor/makefun-game.ts` library.

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts
```

The final entry uses three or four real screenshots of the game under `screenshots/`, each PNG or JPEG and at most 256 KiB. The first filename in sort order is the cover.

## License

MIT. See [LICENSE](LICENSE).

Built for the [make.fun best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000).
