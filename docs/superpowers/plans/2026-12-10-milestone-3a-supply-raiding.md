# Milestone 3a — Supply and Raiding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Armies carry a baggage train, eat food every season, starve when it runs out, refill near their own cities, forage and ravage the land, and hire camp followers. Food lives on every hex and regrows.

**Architecture:** Extends the 2b monorepo. New pure modules in `packages/sim`:
- `supply.ts`: food caps, train capacity, follower effects, movement, the season's supply step.
- `raid.ts`: Forage and Ravage.
- `followers.ts`: hire and dismiss.

`GameState` gains a per-hex `food` map and the supply rules, `Army` gains a `train`, and `Settlement` gains ravaged and foraged marks. The save `version` becomes 4. Rules data (terrain food, follower kinds) lives in `data/supply/supply.json`. The client gets food and follower rows in the army panel, hiring and ravaged status in the city panel, a starvation warning in the HUD, and map icons on scarred hexes: smoke on ravaged land, an empty fruit tree on foraged land **[Pat]**.

**Tech Stack:** Node 22, pnpm 9 (run as `npx -y pnpm@9.15.9` here), TypeScript 5 strict, Vite 6, Vitest 2, PixiJS 8, React 19. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-09-milestone-3-supply-sieges-design.md` — §6 (3a) and the 3a parts of §8. Out of scope: everything in §7 (sieges, plan 3b), sappers' effect (stored, used in 3b), 3c.

## Global Constraints

- `packages/sim/src` stays pure and deterministic. It must not use `pixi.js`, `react`, the DOM, `node:*`, `Math.random()` or `Date`. `applyCommand` never mutates its input.
- No Roman names in rules: follower kinds and terrain food are data; code refers to effects (`capacity`, `heal`, `siegeWork`, `battleSurvival`), never to "sutlers".
- Save `version` becomes `4`. Version-3 saves are rejected with the existing `Unsupported save version` error.
- One turn is one season. "Several seasons" values below are in turns.
- Refilling never drives the treasury negative and never triggers desertion **[spec 6.2]**.
- Raiding never changes a city's owner **[spec 6.4]**. A ravaged mark stays with the settlement when it changes owner **[spec 6.4]**.
- Forage and Ravage give up the army's turn. The army must not have moved, and it can't move afterwards **[spec 6.3]**.
- At most 4 follower groups per army. Each repeat of a kind adds half as much as the one before **[spec 6.5]**.
- A train is lost only when its army is wiped out **[spec 6.6]**.
- Placeholder art only; UI copy is sentence case.
- Each task that changes what a player sees adds one line to `CHANGELOG.md` under `[Unreleased]` in its own commit. Task 7 also adds a dated section to `HISTORY.md`.

## Review Focus

1. The treasury can't pay for a full refill: the army buys what it can, and the treasury ends at 0 or more with no desertion (Task 2 `refill buys only what the treasury can pay`).
2. An army that already moved tries to Forage or Ravage: it is rejected, and after foraging it can't move (Task 3 `forage and ravage need an army that has not moved`, `an army can't move after foraging`).
3. Ravaging on your own land is rejected, and a ravage ring that touches your own land leaves those hexes alone (Task 3 `ravage rejects own land and spares own hexes`).
4. A ravaged city that the player later captures still pays reduced tax (Task 2 `a ravaged city pays reduced tax to its new owner`).
5. A starving army loses men, a unit at 0 men disappears, and an army with no units disappears (Task 2 `starvation removes emptied units and armies`).

---

## File Structure

```
data/supply/supply.json             terrain food caps, follower kinds
packages/sim/src/
  types.ts        modified: FollowerEffect, FollowerDef, SupplyRules, Train; Army.train; Settlement marks; GameState food, supply, version 4; Commands
  supply.ts       constants, foodCap, followerTotal, trainCapacity, armyMovement, foodEaten, applySeasonSupply
  raid.ts         provinceOwner, forageCheck, forage, ravageCheck, ravage
  followers.ts    hireCheck, hireFollower, dismissFollower
  economy.ts      modified: follower upkeep, ravaged tax, slowed growth
  game.ts, save.ts, assault.ts, battle.ts, battleReport.ts, index.ts   modified
packages/client/src/
  ui/armyInfo.ts, ui/ArmyPanel.tsx, ui/cityInfo.ts, ui/CityPanel.tsx, ui/format.ts, ui/Hud.tsx, App.tsx   modified
  render/scars.ts (new), render/layers.ts (modified), content.ts (modified)
```

---

### Task 1: Supply rules, food map, trains, state v4

**Files:**
- Create: `packages/sim/src/supply.ts`, `data/supply/supply.json`, `packages/sim/test/supply.test.ts`
- Modify: `types.ts`, `game.ts`, `save.ts`, `index.ts`, `test/game.test.ts`, `test/save.test.ts`, `test/content.test.ts`, `packages/client/src/content.ts`

**Interfaces:**
- Produces (`types.ts`):
  ```ts
  interface FollowerEffect { capacity?: number; heal?: number; siegeWork?: number; battleSurvival?: number }
  interface FollowerDef { id: string; name: string; gold: number; upkeep: number; effect: FollowerEffect }
  interface SupplyRules { terrainFood: Record<Terrain, number>; followers: FollowerDef[] }
  interface Train { food: number; /** follower def ids, in hiring order */ followers: string[] }
  // Army gains: train: Train
  // Settlement gains: ravagedUntil?: number; foragedUntil?: number   (a mark is active while state.turn < until)
  type Scar = 'ravaged' | 'foraged'
  // GameState: version: 4; food: Record<HexKey, number>; scars: Record<HexKey, Scar>; supply: { terrainFood: Record<Terrain, number>; followers: Record<string, FollowerDef> }
  ```
- Produces (`supply.ts`). Constants:
  - `BASE_TRAIN_CAPACITY = 20`
  - `FOOD_PRICE = 5`
  - `STARVE_RATE = 0.1`
  - `REGROW_SHARE = { spring: 0.25, summer: 0.25, autumn: 0.25, winter: 0 }`
  - `SETTLEMENT_FOOD_RADIUS = 2`, `SETTLEMENT_FOOD_MULTIPLIER = 2`
  - `FOLLOWER_MOVEMENT_PENALTY = 2`, `MAX_FOLLOWERS = 4`, `FOLLOWER_DIMINISH = 0.5`
  - `DEFAULT_SUPPLY: SupplyRules = { terrainFood: { water: 0, plains: 6, forest: 3, hills: 3, marsh: 2, mountains: 1 }, followers: [] }`

  Functions:
  - `foodCap(state: GameState, hex: Hex): number`: `terrainFood[terrain] × (a settlement within SETTLEMENT_FOOD_RADIUS ? 2 : 1)`; 0 off the map.
  - `followerTotal(state: GameState, army: Army, field: keyof FollowerEffect): number`: for each kind, the n-th group of that kind adds `effect[field] × 0.5^(n−1)`.
  - `trainCapacity(state, army): number` = `BASE_TRAIN_CAPACITY + floor(followerTotal(state, army, 'capacity'))`
  - `armyMovement(army: Army): number` = `BASE_MOVEMENT − 2 × army.train.followers.length`
  - `armyMen(army: Army): number`; `foodEaten(army: Army): number` = `ceil(armyMen / 100)`
- Produces (`game.ts`): `createGame(map, scenario, unitDefs = [], supply: SupplyRules = DEFAULT_SUPPLY)`.
  - `food[k] = foodCap(...)` for every land hex.
  - Scenario armies start with `train: { food: BASE_TRAIN_CAPACITY, followers: [] }`.
  - `endTurn` resets movement to `armyMovement(army)`.
  - `recruit` (in `recruit.ts`) gives a new army `train: { food: 0, followers: [] }`.
- `createGame` starts with `scars: {}`.
- Produces (`save.ts`): accepts only `version === 4`; requires `isObject(food)`, `isObject(scars)` and `isObject(supply)`.
- `data/supply/supply.json`: `terrainFood` equal to `DEFAULT_SUPPLY.terrainFood`, plus `followers`. Copy and starting numbers:
  - `sutlers` "Sutlers" gold 300, upkeep 20, `{capacity: 10}`
  - `smiths` "Smiths" gold 400, upkeep 25, `{heal: 0.1}`
  - `sappers` "Sappers" gold 300, upkeep 20, `{siegeWork: 1}`
  - `surgeons` "Surgeons" gold 400, upkeep 25, `{battleSurvival: 0.25}`
- The client's `content.ts` loads it and passes it to `createGame`.

- [ ] **Step 1: Write failing tests.**
  - `supply.test.ts`:
    - `foodCap doubles near settlements`: a plains hex next to a settlement → 12; a plains hex 3 away → 6; water → 0.
    - `followerTotal halves each repeat`: followers `[a, a, a]` with `{capacity: 10}` → 17.5; `trainCapacity` → 37.
    - `armyMovement drops 2 per group`: 0 groups → 24, 3 groups → 18.
    - `foodEaten rounds up per 100 men`: 600 → 6, 601 → 7, 0 → 0.
  - `game.test.ts`: `new game is version 4 with a full food map and trains` — version 4; every land hex has `food === foodCap`; `legio1.train` is `{ food: 20, followers: [] }`. Update the version-3 expectation.
  - `save.test.ts`: `deserialize rejects version 3 saves`; `deserialize rejects a save missing food`; the wrong-version test moves to 5.
  - `content.test.ts`: `supply data covers every terrain and the four follower kinds` — terrainFood keys = the six terrains; follower ids `['sutlers','smiths','sappers','surgeons']`, each with exactly one effect field > 0.
  - `recruit.test.ts`: `a recruited new army starts with an empty train`.
- [ ] **Step 2: Run** `npx -y pnpm@9.15.9 --filter sim test` → FAIL.
- [ ] **Step 3: Implement** the types, `supply.ts`, `createGame`, the movement reset, the recruit change, the save checks, the data file and `content.ts`.
- [ ] **Step 4: Run** `npx -y pnpm@9.15.9 test` and `npx -y pnpm@9.15.9 typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(sim): food map, baggage trains, supply rules, save v4`

---

### Task 2: The season's supply step (eat, starve, refill, heal, regrow, marks)

**Files:**
- Modify: `supply.ts`, `economy.ts`, `game.ts` (`endTurn`)
- Test: `packages/sim/test/supply.test.ts`; update `test/economy.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces (`economy.ts`):
  - `seasonUpkeep` also adds each player army's followers' `upkeep`.
  - `RAVAGED_TAX_MULTIPLIER = 0.5`, `MARKED_GROWTH_MULTIPLIER = 0.5`.
  - `settlementTax(state, s): number` = `taxFor(...)`, times 0.5 while `state.turn < (s.ravagedUntil ?? 0)`. `seasonIncome` uses it.
  - Growth: while ravaged or foraged, a city grows by half the usual amount: `p + floor((growPopulation(p) − p) × 0.5)`.
- Produces (`supply.ts`): `applySeasonSupply(state: GameState): GameState`. It runs in `endTurn` after `applySeasonEconomy` and before `restoreGarrisons`, with `state.season` still the season that is ending. Steps, in order:
  1. For each army (in `Object.keys` order):
     a. **Eat.** `need = foodEaten(army)`. If `train.food ≥ need`, subtract. Otherwise set the food to 0, and every unit loses `max(1, floor(men × STARVE_RATE))` men. Remove units at 0 men; remove the army if it has none.
     b. **Heal.** If `followerTotal(…,'heal') > 0`, each unit below its def's men gains `floor(def.men × heal)`, capped at `def.men`.
     c. **Refill.** Only if the army belongs to the player, stands on or next to (`hexDistance ≤ 1`) a settlement its faction owns, and its train is below capacity. It buys `min(capacity − food, floor(treasury / FOOD_PRICE))` food and pays `bought × FOOD_PRICE`.
  2. **Regrow.** Every land hex: `food = min(cap, food + ceil(cap × REGROW_SHARE[season]))`. A hex back at its cap loses its scar.

- [ ] **Step 1: Write failing tests** (`supply.test.ts`). The fixture: one row of plains, a player city at col 0, and an army of two 300-man units at col 1 with a full train, treasury 1000.
  - `an army eats every season`: after `endTurn`, the army ate 6, then refilled 6 for 30 gold. The train is full again and the treasury is 30 lower than economy alone would give.
  - `an army away from home does not refill`: the army is at col 5, so the train goes 20 → 14.
  - `refill buys only what the treasury can pay`: treasury 12 after economy, need 6 → buys 2. The treasury ends ≥ 0; no unit lost men.
  - `starvation removes emptied units and armies`: train food 0. Units of 300 and 5 men become 270 and 4. A unit of 1 man disappears. An army whose only unit disappears is removed.
  - `smiths heal wounded units`: one smiths group (`heal 0.1`) and a 300-man unit at 100 → 130 after the turn; a unit at 295 → 300.
  - `food regrows by a quarter of the cap, none in winter`: a plains hex at 0 food, cap 6 → 2 after a spring turn; 0 after a winter turn.
  - `a scar clears when the hex is back at its cap`: a `foraged` hex at cap − 1 loses its scar after a spring turn; one at 0 keeps it.
  - `follower upkeep is charged`: one 20-upkeep group adds 20 to `seasonUpkeep`.
  - `a ravaged city pays reduced tax to its new owner`: a settlement with `ravagedUntil: 4` changes owner to the player at turn 0. Its tax in `seasonIncome` is half of `taxFor`; at turn 4 it is full.
  - `ravaged and foraged cities grow half as fast`.
  - In `economy.test.ts`, update `endTurn applies income minus upkeep` from 1140 to 1110 (Legio eats 6 and refills for 30), and the related `no desertion…` value from 140 to 110. Recompute any other expectation that changes only because of refill, and say so in the commit message.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `applySeasonSupply` and the economy changes; wire `endTurn`.
- [ ] **Step 4: Run** `npx -y pnpm@9.15.9 test` and typecheck → PASS.
- [ ] **Step 5: Commit** `feat(sim): armies eat, starve, refill near home; land regrows` (with a CHANGELOG line)

---

### Task 3: Forage and Ravage

**Files:**
- Create: `packages/sim/src/raid.ts`, `packages/sim/test/raid.test.ts`
- Modify: `types.ts` (Command), `game.ts` (dispatcher), `index.ts`

**Interfaces:**
- Consumes: `foodCap`, `trainCapacity`, `armyMovement`, `updateFog`, `hexesInRange`, `neighbors`.
- Produces (`types.ts`): `Command` gains `{ type: 'forage'; armyId: string }` and `{ type: 'ravage'; armyId: string }`.
- Produces (`raid.ts`):
  - Constants: `FORAGE_POP_LOSS = 0.02`, `FORAGE_SEASONS = 2`, `RAVAGE_RADIUS = 2`, `RAVAGE_POP_LOSS = 0.05`, `RAVAGE_SEASONS = 4`, `RAVAGE_SETTLEMENT_RADIUS = 3`, `LOOT_PER_FOOD = 3`.
  - `provinceOwner(state, hex): string | null`: the faction of the settlement whose province contains the hex.
  - `forageCheck(state, armyId): string | null`. Errors, in order:
    - `'No such army'`
    - `'Not your army'`
    - `'Army has moved'` (`movementLeft < armyMovement(army)`)
    - `'Train is full'`
  - `forage(state, armyId): CommandResult`.
    - Take food from the army's hex, then from its neighbours in `neighbors()` order. From each, take `min(food, space left)` until the train is full.
    - Every hex food was taken from gets scar `foraged`, unless it is already `ravaged`.
    - Every settlement within distance 2 of the army loses `floor(population × 0.02)` and gets `foragedUntil = turn + 2`.
    - `movementLeft` becomes 0. Update fog.
  - `ravageCheck(state, armyId): string | null`. Errors, in order:
    - `'No such army'`
    - `'Not your army'`
    - `'Army has moved'`
    - `'Not enemy land'` (`provinceOwner` of the army's hex is null or the army's faction)
  - `ravage(state, armyId): CommandResult`.
    - Every land hex within `RAVAGE_RADIUS` whose `provinceOwner` is not the army's faction drops to 0 food and gets scar `ravaged`.
    - `stripped` = the total food removed. The train gains `min(stripped, free space)`, and the treasury gains `stripped × LOOT_PER_FOOD`.
    - Every settlement of another faction within distance 3 loses `floor(population × 0.05)` and gets `ravagedUntil = turn + 4`.
    - `movementLeft` becomes 0. No settlement changes owner.

- [ ] **Step 1: Write failing tests** (`raid.test.ts`). The fixture is a 3-row plains map. A player city `rome` sits at col 0 and a Gallic city `gal` at col 6, each owning its province by nearest hex. The army stands at col 4, row 1 with an empty train.
  - `forage fills the train from the nearest hexes`: the train is 20. The army's hex and some neighbours are depleted, the total taken equals 20, and exactly the hexes food came from have scar `foraged`.
  - `forage hurts nearby cities`: `gal` is within 2 of the army, so it loses 2% and gets `foragedUntil` 2.
  - `forage and ravage need an army that has not moved`: after a 1-hex move, both return `'Army has moved'` and the state is unchanged.
  - `an army can't move after foraging`: `moveArmy` → `'No movement left'`.
  - `ravage strips enemy land, takes loot and marks cities`: every foreign land hex within 2 is at 0 with scar `ravaged` (including one that was `foraged`). The treasury rises by `stripped × 3`. `gal` loses 5% and gets `ravagedUntil` 4. `gal`'s owner is unchanged.
  - `ravage rejects own land and spares own hexes`: an army on Roman land → `'Not enemy land'`. A ravage on the border leaves the Roman hexes in its ring untouched.
  - `forage with a full train is rejected`: → `'Train is full'`.
  - `raid commands do not mutate input`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `raid.ts` and the dispatcher cases.
- [ ] **Step 4: Run** `npx -y pnpm@9.15.9 test` → PASS.
- [ ] **Step 5: Commit** `feat(sim): forage and ravage orders` (with a CHANGELOG line)

---

### Task 4: Hiring and dismissing camp followers

**Files:**
- Create: `packages/sim/src/followers.ts`, `packages/sim/test/followers.test.ts`
- Modify: `types.ts` (Command), `game.ts`, `index.ts`

**Interfaces:**
- Consumes: `MAX_FOLLOWERS`, `armyMovement`, `trainCapacity`.
- Produces (`types.ts`): `Command` gains `{ type: 'hireFollower'; settlementId: string; followerId: string; armyId?: string }` and `{ type: 'dismissFollower'; armyId: string; index: number }`.
- Produces (`followers.ts`):
  - `hireCheck(state, settlementId, followerId, armyId?): string | null`. Errors, in order:
    - `'No such city'`
    - `'Not your city'`
    - `'No such follower'`
    - `'No army here'`: there is no player army on the city's hex, or `armyId` is given but is not such an army. Without `armyId`, the first player army on the hex is used.
    - `'Too many followers'` (4 already)
    - `'Not enough gold'`
  - `hireFollower(state, settlementId, followerId, armyId?): CommandResult`: the treasury pays `gold`, the follower id is appended, and `movementLeft = min(movementLeft, armyMovement(updated))`.
  - `dismissFollower(state, armyId, index): CommandResult`. Errors: `'No such army'`, `'No such follower'`. It removes that entry and clamps `train.food` to the new capacity.

- [ ] **Step 1: Write failing tests** (`followers.test.ts`, with `supply` rules passed to `createGame`):
  - `hire adds a follower and costs gold`
  - `hiring lowers movement this turn`: 24 → 22
  - `hire rejects bad orders`: one test per error string, each with the state unchanged
  - `dismissing sutlers clamps food to the new capacity`: capacity 30 and food 30 → after dismiss, food 20
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx -y pnpm@9.15.9 test` → PASS.
- [ ] **Step 5: Commit** `feat(sim): hire and dismiss camp followers` (with a CHANGELOG line)

---

### Task 5: The baggage train and surgeons in battles

**Files:**
- Modify: `battle.ts` (BattleInput), `battleReport.ts`, `assault.ts`
- Test: `test/battle.test.ts`, `test/battleReport.test.ts`, `test/assault.test.ts`

**Interfaces:**
- Consumes: `followerTotal`, `Train`.
- Produces:
  - `BattleInput.trains?: { attacker?: Train; defender?: Train }`. `resolveBattle` ignores it: it is a placeholder for a later battle system.
  - `battleReport(input, result, names, extraLines: string[] = [])`. Extra lines go just before the ending line. Event lines are trimmed so the report stays at 6 lines or fewer.
  - `assault`:
    - passes `trains: { attacker: army.train }`;
    - after the battle, applies surgeons: `survival = min(0.9, followerTotal(state, army, 'battleSurvival'))`, and each attacker survivor (`menAfter > 0`) gets `men = min(unit.men, menAfter + floor((unit.men − menAfter) × survival))`;
    - extra lines (exact copy): `Surgeons saved {n} men.` when n > 0, and `The baggage train was taken.` when the army is wiped out.

- [ ] **Step 1: Write failing tests.**
  - `battle.test.ts` `trains do not change the battle`: the same seed with and without `trains` gives equal results.
  - `battleReport.test.ts` `extra lines sit before the ending and the report stays at six lines`: 9 events and 2 extra lines → 6 lines, the extra lines at positions 4 and 5 (0-based), the ending last.
  - `assault.test.ts`:
    - `surgeons save men after an assault`: with two surgeons groups (0.375), a survivor that went 400 → 200 ends at 275; the report includes `Surgeons saved 75 men.`
    - `a wiped-out army loses its train`: the report includes `The baggage train was taken.`
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx -y pnpm@9.15.9 test` → PASS.
- [ ] **Step 5: Commit** `feat(sim): baggage train placeholder in battles, surgeons` (with a CHANGELOG line)

---

### Task 6: Client — army and city panels

**Files:**
- Modify: `packages/client/src/ui/armyInfo.ts`, `ui/ArmyPanel.tsx`, `ui/cityInfo.ts`, `ui/CityPanel.tsx`, `App.tsx`
- Test: `packages/client/test/armyInfo.test.ts`, `test/cityInfo.test.ts`

**Interfaces:**
- Consumes: `trainCapacity`, `foodEaten`, `forageCheck`, `ravageCheck`, `hireCheck`.
- Produces:
  - `ArmyInfo` gains:
    - `food: number`, `capacity: number`
    - `seasonsLeft: number | null`: `floor(food / foodEaten)`, or `null` when the army eats 0
    - `followers: { index: number; name: string }[]`
    - `forage: string | null`, `ravage: string | null`: blocked reasons
  - `CityInfo` gains:
    - `ravagedSeasons: number`: `max(0, ravagedUntil − turn)`
    - `hire: { followerId: string; name: string; gold: number; blocked: string | null }[] | null`: null unless the city is the player's
  - Army panel copy:
    - `Food {food} of {capacity} · {n} seasons` (`1 season` when n is 1; the `·` part is left out when `seasonsLeft` is null)
    - follower rows, each with a `Dismiss` button
    - `Forage` and `Ravage` buttons, disabled with the reason as hover text
  - City panel copy:
    - `Ravaged: {n} more seasons` when n > 0
    - a `Camp followers` list of hire buttons in the recruit style (`{name}: {gold} gold`), disabled with the reason
  - App: the buttons dispatch `forage`, `ravage`, `hireFollower` and `dismissFollower`, and show errors on the HUD message line.

- [ ] **Step 1: Write failing tests.**
  - `armyInfo`: `train food, capacity and seasons left` (food 14, 600 men → `seasonsLeft` 2); `forage blocked after moving` (`forage === 'Army has moved'`); `follower names` from `state.supply`.
  - `cityInfo`: `own city lists camp followers with blocked reasons` (treasury 0 → `'Not enough gold'`); `ravagedSeasons counts down`; `foreign city has no hire list`.
- [ ] **Step 2: Run** `npx -y pnpm@9.15.9 --filter client test` → FAIL.
- [ ] **Step 3: Implement** the helpers, the panel rows and the App wiring.
- [ ] **Step 4: Run** `npx -y pnpm@9.15.9 test` and typecheck → PASS.
- [ ] **Step 5: Commit** `feat(client): food, followers, forage and ravage in the panels` (with a CHANGELOG line)

---

### Task 7: Client — starvation warning, smoke and empty trees on the map, docs

**Files:**
- Create: `packages/client/src/render/scars.ts`, `packages/client/test/scars.test.ts`
- Modify: `ui/format.ts`, `ui/Hud.tsx`, `render/layers.ts`, `CHANGELOG.md`, `HISTORY.md`
- Test: `packages/client/test/format.test.ts`

**Interfaces:**
- Produces:
  - `supplyWarnings(state: GameState): string[]`, one line per player army with `seasonsLeft ≤ 2`:
    - `{army} has food for {n} seasons` (`1 season` when n is 1)
    - `{army} is starving` when n is 0

    Armies that eat 0 are skipped. The HUD shows the lines under the treasury line.
  - `visibleScars(state: GameState): { hex: Hex; scar: Scar }[]` in `render/scars.ts`: every scarred hex the player has explored or can see (not `unexplored`).
  - `layers.ts` draws one icon per entry with Pixi shapes (placeholder art) **[Pat]**:
    - `ravaged`: smoke coming out of the hex: a small dark ember at the hex centre with three grey puffs of growing size rising up and drifting to one side.
    - `foraged`: an empty fruit tree: a brown trunk with bare branches and no fruit.
    - Icons sit under settlement and army icons so they never hide them.

- [ ] **Step 1: Write failing tests.** `format.test.ts`: `supplyWarnings` gives `[]` for a full train; `Legio I has food for 1 season` at food 6 with 600 men; `Legio I is starving` at 0. `scars.test.ts`: `visibleScars` lists a `ravaged` and a `foraged` hex in sight, and leaves out a scarred hex that is `unexplored`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement**; add `HISTORY.md` section `2026-12-10: Milestone 3a, supply and raiding`.
- [ ] **Step 4: Run** `npx -y pnpm@9.15.9 test` and typecheck → PASS. Then do a manual check in headless Chromium. Use `LD_LIBRARY_PATH=/home/paseo/chromelibs/root/usr/lib/x86_64-linux-gnu`, and read text with `textContent`, since fonts don't render. Check:
  - The army panel shows `Food 20 of 20`.
  - March Legio I away from home and end turns: the food falls, the HUD warns, and the army starves.
  - Forage refills the train and the hexes show empty fruit trees (screenshot).
  - Ravage on Etruscan land gives gold, its hexes show smoke (screenshot), and the city panel shows `Ravaged: 4 more seasons`.
  - Hire sutlers at Roma: the capacity is 30 and movement 22.
  - Save and Load still work.
- [ ] **Step 5: Commit** `feat(client): starvation warning, smoke and empty trees on the map` (with the HISTORY section and a CHANGELOG line)

---

## Done when

`npx -y pnpm@9.15.9 test` and `npx -y pnpm@9.15.9 typecheck` pass, and the Task 7 manual check works end to end.
