# Battle prototypes (throwaway)

Eight playable sketches of how battles in the Rome game could work, built to compare feel before choosing one.
They are not part of the game: no shared code with `packages/`, no tests, and every number is a guess.

## Run

Open `index.html` in a browser. There is no build step and nothing to install.

    open spikes/battle-cards/index.html

## The versions

| # | File | What it tests |
|---|------|---------------|
| 1 | `1-lanes.html` | Units placed in lanes with a front and back rank; actions drawn as cards |
| 2 | `2-spire.html` | Deck building against shown enemy intent; three battles, a new card after each |
| 3 | `3-ranks.html` | Position decides which skills work (Darkest Dungeon style); morale as well as men |
| 4 | `4-fronts.html` | Unit cards committed face down to three fronts, revealed together |
| 5 | `5-chessboard.html` | Small grid, no luck, every enemy attack marked in advance |
| 6 | `6-dice.html` | Roll dice, then choose which unit gets which one |
| 7 | `7-autobattler.html` | Buy and place units, then watch them fight; the enemy adapts |
| 8 | `8-orders.html` | Orders reach each wing late; you predict where the fight will be |

Every version uses the same Roman units (Velites, Hastati, Legionaries, Equites) and Curius as general, against Greek hoplites, peltasts and cavalry.
Camp followers are cards only (surgeons, sutlers in version 1), not units on the field.

## How to compare them

Play each at least twice; the first game is for learning the rules. Score 1 to 5 on:

- **Fun**: do you want another game?
- **Tactical depth**: did a different choice lead to a different result?
- **Would play again**: would you still want this on battle number 30?

Each page has a "How to play" section. Versions 3 and 5 have the most rules.

## Layout

- `index.html`: menu.
- `common.js`, `common.css`: units, damage rules and one click interface shared by versions 2 to 8.
  Each of those pages defines a game as `init`, `moves`, `apply`, `view` and `score`, and `run(game)` handles the clicks (click a thing, then a highlighted target).
- `1-lanes.html`: standalone, written before the shared code.

## Balance

Difficulty is one constant per page (`HARD`, plus `PACE` in version 3). It was tuned against two bots that play through each game's `moves` and `apply`: one picking random moves, one choosing the move with the best `score` after a single step.
Target: random play almost never wins, the simple bot wins roughly half to three quarters of games.
Only version 1 (tuned earlier, with its own bots) is not covered by this.

Known uneven spots: version 5 is easy for the bot (about 9 wins in 10) and version 4 is hard (about 4 in 10).
In version 7 the simple bot only slightly beats random purchases, so its choices may not matter enough yet.
Versions 4 and 5 leave out morale or men and use one number instead.

## Status

Nothing here has been decided. If a version is chosen, the design goes through the usual spec in `docs/superpowers/specs/`,. The campaign side will also need battles to start and finish as separate steps, because today `resolveBattle` returns a result in one call. The earlier card and tactical-map ideas are in `docs/ideas.md`.
