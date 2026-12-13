# FOGCHART II — Atlas of the Ink Sea

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/banken07/fogchart-ink-sea/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/banken07/fogchart-ink-sea/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

Entry for make.fun's [best maze game bounty](https://make.fun/bounty/best-maze-game-20261212-1200)
($100, top 50 paid). A complete, original, offline maze game: you are a
cartographer charting a sea of ink fog, one lantern-lit step at a time.

**8 seeded atlases × 3 difficulties · 18 feats · 5 relic upgrades ·
24 par stars · 106 relics · 3 warden kinds · portals, ink-pool traps,
checkpoint flags, hint threads**

## The game

Each atlas is a perfect maze (15×10 up to 27×18) drowned in fog. Your
lantern lights a small radius; explored cells stay as dim memory parchment
and ink themselves into the chart minimap, which fills as you go. The Dawn
Gate beacon glows through the fog from the start — the way out is marked,
but it is sealed until every sealed gate is open.

- **Step-by-step movement only** — WASD / arrows, or click a neighbouring
  cell. Far clicks are refused: no auto-pathfind, exploration is the game.
- **Ink keys and sealed gates in sequence** — 1–3 gates per atlas sit on
  the unique solution route of a perfect maze, each key placed in the
  region before its gate. There is no loop around a seal.
- **3 warden kinds** — patrols walk a beat, chasers hunt on line of sight,
  sentries sweep a vision cone from their post. A red banner warns when
  one has your scent; being caught costs a heart and sends you back to
  your checkpoint flag.
- **Portals** teleport within one region (never past a seal), **ink pools**
  drink lantern oil, **oil flasks** refill it, **relics** (106 across the
  eight atlases) are banked between atlases.
- **Upgrades between atlases**, bought with banked relics: Lantern+ (fog
  radius), Oil Tank, Swift Boots (par time/bonus), Warden Charm (grace),
  Chart Ink (chart reveal ring) — five cards, real effects.
- **18 feats** with a progress panel and unlock toasts, **par stars**
  (3 per atlas, 24 total) from solver-calibrated par, and a score whose
  breakdown always sums exactly in the HUD, panel and clear screen.
- **Lose clearly**: oil at zero or hearts at zero ends the run with a
  game-over screen and retry. Progress (bank, upgrades, feats, stars)
  persists in localStorage.
- **3 difficulties** — Calm / Standard / Tempest change fog radius, warden
  count and speed, oil drain and hearts, selectable in the UI.

Every run is timed and counted: TIME / MOVES / SCORE in the header, par
moves and par time in the expedition panel.

## Audit numbers (state-space BFS, shipped maze module)

200 seeds per atlas tier, solver state = (cell, keys mask, gates mask,
keys held), portals included:

| Atlas | Size | Gates | Solvable | Exit without key | Avg optimal | Shipped optimal | Par |
|---|---|---|---|---|---|---|---|
| I · First Ink | 15×10 | 1 | 200/200 (100%) | 0/200 (0%) | 72.3 | 62 | 81 moves · 65s |
| II · The Sealed Stacks | 17×11 | 1 | 200/200 (100%) | 0/200 (0%) | 89.4 | 86 | 112 moves · 90s |
| III · Atlas of Embers | 19×12 | 2 | 200/200 (100%) | 0/200 (0%) | 128.3 | 111 | 144 moves · 115s |
| IV · Warden's Margin | 21×13 | 2 | 200/200 (100%) | 0/200 (0%) | 159.7 | 142 | 185 moves · 148s |
| V · The Portal Reefs | 23×14 | 2 | 200/200 (100%) | 0/200 (0%) | 182.3 | 174 | 226 moves · 181s |
| VI · Three Seals Deep | 25×15 | 3 | 200/200 (100%) | 0/200 (0%) | 231.0 | 208 | 270 moves · 216s |
| VII · The Tempest Chart | 26×16 | 3 | 200/200 (100%) | 0/200 (0%) | 257.1 | 248 | 322 moves · 258s |
| VIII · Heart of the Ink Sea | 27×18 | 3 | 200/200 (100%) | 0/200 (0%) | 298.0 | 292 | 380 moves · 304s |

Par is calibrated, not guessed: solver-optimal moves on the shipped seed
× 1.3 for a human charting through fog, par time at 0.8s per par move
(Swift Boots add 15% per level). Seeds were tuned so optimal routes grow
monotonically 62 → 292 across the eight atlases.

## Scoring

Keys +150 · gates +200 · relics +100 · checkpoints +50 · oil flask +40 ·
clear bonus +500 · par bonus for finishing under par moves/time.
Hint thread −8 oil. The expedition panel always shows the live breakdown.

## Play / hand in

```sh
node serve.ts          # http://localhost:8080 — play offline, no network
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```

Static files under `game/` (index.html, style.css, js/maze.js, js/game.js,
js/render.js, js/audio.js — all original, no libraries, synthesized audio,
no external requests). `main.ts` copies `game/` and `screenshots/` to the
output directory and writes `dossier.json` with the kit's `buildDossier`
from `vendor/makefun-game.ts`, copied unchanged.

Screenshots are real headless-Chrome renders of the game's own code,
staged by walking the solver's route through the real step logic:
fog exploration with hint thread, the upgrade outfitter with feats,
a three-warden danger moment, and the Dawn Gate clear screen.

MIT — see [LICENSE](LICENSE).
