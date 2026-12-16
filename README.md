# Rome

A turn-based grand-strategy game in the browser, in the vein of Rome: Total War. Rome starts small in 270 BC and has to take Italy: you march armies across a hex map, keep them fed, raise troops and besiege or storm cities.

It is an early prototype. All the numbers are first guesses.

## What's in it

- A hex map of Italy, Sicily, Sardinia, Corsica and the Carthaginian coast, with fog of war and four seasons a year.
- Cities that grow, pay tax and recruit units of their own culture.
- Supply: armies carry food, forage and ravage the land, and hire camp followers.
- War: assaults resolved automatically with morale and flanking, and sieges that starve a city or wear down its walls.

The other factions don't move yet: there are no enemy armies or AI turns.

See `CHANGELOG.md` for the details of play.

## Run it

You need Node 22 and pnpm 9 (`corepack enable` provides it).

```
pnpm install
pnpm dev
```

Then open the address Vite prints.

**Known problem on macOS:** the client does not build or type-check on a case-insensitive disk, the macOS default. `packages/client/src/ui/AttackDialog.tsx` and `attackDialog.ts` differ only in capitals, so imports of one find the other. Linux, including CI and the Docker image, is not affected.

## Develop

```
pnpm test        # all tests
pnpm typecheck   # both packages
```

Run many seeded battles to check unit balance (unit ids are in `data/units/units.json`):

```
pnpm --filter sim battle --attacker hastati:2,velites --defender gallic_warband:2
```

## Layout

| Path | Contents |
|------|----------|
| `packages/sim` | The game rules, in plain TypeScript with no browser code |
| `packages/client` | The map (PixiJS) and the interface (React) |
| `data` | Map, units, supply and the starting scenario |
| `docs` | Designs, plans, ideas and hosting |
| `HISTORY.md` | What was built, decided and learned |

Saves are kept in the browser's local storage.

## Hosting

A Docker image serves the built game with nginx, and Portainer redeploys it when `main` changes. See `docs/deploy.md`.

## Battle experiments

The `battle-prototypes` branch holds eight throwaway sketches of hand-played battles, with their own README in `spikes/battle-cards/`. Nothing from them is in the game.
