# Milestone 2a — Cities and Economy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rome starts small in a re-owned Italy; cities grow through size tiers, Rome has a treasury, earns tax, pays upkeep, and recruits units out of city population, all visible in the client.

**Architecture:** Extends the Milestone 1 monorepo. New pure rules live in `packages/sim` (`city.ts`, `economy.ts`, `recruit.ts`), `GameState` gains units, a treasury and unit definitions (save `version` 2). Data in `/data`. The client gets tier icons, a treasury line, a city panel and an army panel that read state and send commands.

**Tech Stack:** Node, pnpm 9, TypeScript 5 strict, Vite 6, Vitest 2, PixiJS 8, React 19 (unchanged from Milestone 1).

**Spec:** `docs/superpowers/specs/2026-12-08-milestone-2-cities-war-design.md` (§5.1 to §5.4 and the 2a parts of §5.8; parent: `2026-12-08-campaign-design.md` §5.3, §5.10). Out of scope here (plan 2b): unit combat stats, battles, the battle tester, capturing cities, stance and report screens.

## Global Constraints

- `packages/sim` stays pure and deterministic: no `pixi.js`, `react`, `window`/`document`/`localStorage`, no `Math.random()` or `Date`; tsconfig `lib: ["ES2022"]`. State is plain JSON; `applyCommand` never mutates its input.
- Hexes are pointy-top axial `{ q, r }`; key format `` `${q},${r}` ``.
- Save `version` becomes `2`. Version-1 saves are rejected with the existing "Unsupported save version" error.
- An army holds up to 8 units (`ARMY_MAX_UNITS = 8`).
- Placeholder art only: city icons are drawn with Pixi shapes. UI copy is sentence case.
- Each task that changes what a player sees adds one line to `CHANGELOG.md` under `[Unreleased]` in its own commit. Task 7 also adds a dated section to `HISTORY.md`.

## Review Focus

1. Recruiting that would drop a city below its tier's minimum population → rejected, state unchanged (Task 4 `recruit rejects dropping below tier minimum`).
2. Treasury short at season end → desertion; a unit reduced to 0 men disappears, an army with no units disappears, treasury never ends negative (Task 3 `desertion removes emptied units and armies`).
3. Loading a version-1 save → error, current game untouched (Task 2 `deserialize rejects version 1 saves`).
4. Growth never exceeds the cap or shrinks a city, including a city already at the cap (Task 1 `growPopulation stays within bounds`).
5. Recruiting a unit of the wrong culture, in a city you don't own, or into a full army → error, state unchanged (Task 4 `recruit rejects wrong culture, foreign city and full army`).

---

## File Structure

```
data/units/units.json                  unit roster (all cultures)
data/map/italy/settlements.json        modified: new owners, new settlements
data/scenarios/rome-270bc.json         modified: factions, starting army units, treasury
packages/sim/src/
  types.ts      modified: Tier, UnitDef, Unit; Army.units; Settlement.garrison; GameState fields
  city.ts       tiers, walls, growth, tax, garrison composition
  economy.ts    seasonIncome, seasonUpkeep, applySeasonEconomy
  recruit.ts    recruitCheck, recruit, disband
  game.ts       modified: createGame, endTurn, dispatcher
  save.ts       modified: version 2 shape checks
packages/client/src/
  render/icons.ts       settlementIcon(tier) (pure, no pixi import)
  render/layers.ts      modified: draw tier icons
  ui/format.ts          treasuryLine(state)
  ui/cityInfo.ts        cityInfo(state, id) · ui/armyInfo.ts  armyInfo(state, id)
  ui/CityPanel.tsx, ui/ArmyPanel.tsx, ui/Hud.tsx (modified), App.tsx (modified), content.ts (modified)
```

---

### Task 1: Tiers, growth, tax, garrison composition

**Files:**
- Modify: `packages/sim/src/types.ts` (add types below)
- Create: `packages/sim/src/city.ts`
- Test: `packages/sim/test/city.test.ts`
- Modify: `packages/sim/src/index.ts` (export `./city`)

**Interfaces:**
- Produces (`types.ts`):
  ```ts
  type Tier = 'village'|'town'|'city'|'large_city'|'metropolis'
  interface UnitDef { id: string; name: string; culture: string; men: number; gold: number; upkeep: number; minTier: Tier }
  interface Unit { id: string; defId: string; men: number }
  ```
- Produces (`city.ts`):
  - `TIER_ORDER: Tier[]` (as above order); `TIER_MIN: Record<Tier, number>` = village 0, town 2000, city 6000, large_city 12000, metropolis 20000
  - `tierOf(population: number): Tier`; `hasWalls(tier: Tier): boolean` (town and above)
  - `POPULATION_CAP = 30000`; `SEASON_GROWTH: Record<Season, number>` = spring 0.012, summer 0.012, autumn 0.006, winter 0.002
  - `growPopulation(population: number, season: Season): number` = `floor(p + p·rate·(1 − p/CAP))`, never below `p`, `p` unchanged if `p ≥ CAP`
  - `TAX_RATE = 0.02`, `AUTUMN_TAX_MULTIPLIER = 1.5`; `taxFor(population: number, season: Season): number` = `floor(p·TAX_RATE·(autumn ? 1.5 : 1))`
  - `garrisonDefIds(culture: string, tier: Tier, defs: UnitDef[]): string[]` — roster = defs of that culture in array order; count = tier index + 1; i-th id = `roster[i % roster.length]`; `[]` if roster empty

- [ ] **Step 1: Write failing tests** (`city.test.ts`):
  - `tierOf boundaries`: 1999→village, 2000→town, 5999→town, 6000→city, 11999→city, 12000→large_city, 19999→large_city, 20000→metropolis
  - `hasWalls`: village false; town, metropolis true
  - `growPopulation matches formula`: `(10000,'spring')`→10080, `(10000,'winter')`→10013
  - `growPopulation stays within bounds`: for populations 0, 1, 29999, 30000, 45000 and every season, result ≥ input and (input ≤ 30000 ⇒ result ≤ 30000); `(30000,'spring')`→30000, `(45000,'spring')`→45000
  - `taxFor`: `(20000,'spring')`→400, `(20000,'autumn')`→600
  - `garrisonDefIds`: roster [a, b], tier `city` → `['a','b','a']`; culture with no defs → `[]`
- [ ] **Step 2: Run** `pnpm --filter sim test city` → FAIL (module not found).
- [ ] **Step 3: Implement** types and `city.ts` as specified; export from `index.ts`.
- [ ] **Step 4: Run** `pnpm --filter sim test` and `pnpm --filter sim typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(sim): city tiers, growth, tax, garrison rule`

---

### Task 2: State shape v2 (units, treasury, unit definitions, garrisons)

**Files:**
- Modify: `types.ts`, `game.ts`, `map/parse.ts` (settlements get `garrison: []`), `save.ts`
- Modify tests: `test/fixtures.ts`, `test/game.test.ts`, `test/save.test.ts`, `test/fog.test.ts` and `test/movement.test.ts` (only if they break)

**Interfaces:**
- Consumes: Task 1 types and `garrisonDefIds`, `tierOf`.
- Produces (`types.ts`): `Army.units: Unit[]`; `Settlement.garrison: Unit[]`; `GameState.version: 2`; `GameState.treasury: number`; `GameState.nextId: number`; `GameState.unitDefs: Record<string, UnitDef>`; `ARMY_MAX_UNITS = 8` (export from `game.ts`).
- Produces (`game.ts`): `Scenario` gains optional `treasury?: number` (default 0) and each scenario army gains optional `units?: string[]` (def ids, default `[]`); `createGame(map: MapData, scenario: Scenario, unitDefs: UnitDef[] = []): GameState`.
  - Ids: `u<n>` for units, from `nextId` starting at 1. Armies get ids from the scenario. Assign unit ids to scenario armies first (scenario order), then garrisons (settlement order).
  - Garrison: settlements owned by a non-player faction get `garrisonDefIds(factionCulture, tierOf(population), defs)` as units (`men` from def); player settlements get `[]`.
- Produces (`save.ts`): `deserialize` accepts only `version === 2` and additionally requires `typeof treasury === 'number'`, `typeof nextId === 'number'`, `unitDefs` an object.

- [ ] **Step 1: Update fixtures and write failing tests.** `fixtures.ts`: add `tinyUnitDefs: UnitDef[]` (`hastati`: roman, men 300, gold 400, upkeep 30, minTier town; `velites`: roman, men 150, gold 150, upkeep 15, minTier village); `tinyScenario` gains `treasury: 1000` and `legio1.units: ['hastati','hastati']`. Tests (`game.test.ts`): `new game is version 2 with treasury and unit definitions` (version 2, treasury 1000, `unitDefs.hastati` equals the def, `nextId` 3); `scenario army units become unit instances` (legio1.units equals `[{id:'u1',defId:'hastati',men:300},{id:'u2',defId:'hastati',men:300}]`); `independent city gets a garrison by tier and culture` (inline map, one settlement pop 3000 owned by faction `gauls` culture `gallic`, defs with two gallic units → garrison has 2 units); `player city has no garrison`. Update `new game starts spring 270 BC turn 0` to expect `version: 2`. `save.test.ts`: `deserialize rejects version 1 saves` (`{...g, version: 1}` → `ok:false`, error contains `version`); change the existing wrong-version test to use 3; add `deserialize rejects a save missing treasury`.
- [ ] **Step 2: Run** `pnpm --filter sim test` → FAIL.
- [ ] **Step 3: Implement** the shape changes; `createGame` default param keeps old two-argument calls (client tests) valid.
- [ ] **Step 4: Run** `pnpm test` (whole repo) and `pnpm typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(sim): state v2 with units, treasury, garrisons`

---

### Task 3: Seasonal economy (growth, tax, upkeep, desertion)

**Files:**
- Create: `packages/sim/src/economy.ts`; Modify: `game.ts` (`endTurn`), `index.ts`
- Test: `packages/sim/test/economy.test.ts`

**Interfaces:**
- Consumes: `taxFor`, `growPopulation`, `UnitDef.upkeep` (Tasks 1–2).
- Produces (`economy.ts`):
  - `DESERTION_RATE = 0.1`
  - `seasonIncome(state: GameState): number` — sum of `taxFor(population, state.season)` over settlements owned by the player faction
  - `seasonUpkeep(state: GameState): number` — sum of `unitDefs[unit.defId].upkeep` over units in the player faction's armies
  - `applySeasonEconomy(state: GameState): GameState` — in order: `treasury += income − upkeep` (using pre-growth populations); then every settlement's population `= growPopulation(pop, state.season)`; if `treasury < 0`: treasury becomes 0 and every unit in the player's armies loses `max(1, floor(men × 0.1))` men; units reaching 0 men are removed; armies left with no units are removed.
- `endTurn` calls `applySeasonEconomy` before advancing the season (so `state.season` is the season that is ending), then fog as before.

- [ ] **Step 1: Write failing tests** (own small fixture: one player city pop 10000, one army with two `hastati`, treasury 1000):
  - `income and upkeep`: `seasonIncome` 200 in spring, 300 in autumn; `seasonUpkeep` 60
  - `endTurn applies income minus upkeep`: treasury 1140, city population 10080
  - `endTurn grows independent cities too`: an independent city pop 10000 → 10080
  - `desertion on shortfall`: treasury 10, no city, one unit of 100 men upkeep 30 → treasury 0, unit has 90 men
  - `desertion removes emptied units and armies`: a unit of 1 man disappears; an army whose only unit disappears is removed from `armies`; a unit of 5 men becomes 4
  - `no desertion when the treasury covers upkeep`
  - `endTurn does not mutate input` (deep-freeze, as in game tests)
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `economy.ts` and wire `endTurn`.
- [ ] **Step 4: Run** `pnpm test` → PASS (existing endTurn tests still pass).
- [ ] **Step 5: Commit** `feat(sim): seasonal growth, tax, upkeep, desertion` (with CHANGELOG line)

---

### Task 4: Recruit and disband

**Files:**
- Create: `packages/sim/src/recruit.ts`; Modify: `types.ts` (Command), `game.ts` (dispatcher), `index.ts`
- Test: `packages/sim/test/recruit.test.ts`

**Interfaces:**
- Consumes: `tierOf`, `TIER_MIN`, `TIER_ORDER`, `ARMY_MAX_UNITS`, `updateFog`.
- Produces: `Command` gains `{ type: 'recruit'; settlementId: string; unitDefId: string; armyId?: string }` and `{ type: 'disband'; armyId: string }`.
- `recruitCheck(state: GameState, settlementId: string, unitDefId: string, armyId?: string): string | null` — first failing of, in order: `'No such city'`, `'Not your city'` (owner ≠ player faction), `'No such unit'`, `'Wrong culture'` (def culture ≠ owner faction culture), `'Needs a bigger city'` (tier below `def.minTier`), `'Not enough gold'` (treasury < def.gold), `'Not enough people'` (`population − def.men < TIER_MIN[tierOf(population)]`), `'No such army'` (armyId given but not a player army on the city's hex), `'Army is full'` (target army already has 8 units).
- `recruit(state, cmd): CommandResult` — on `recruitCheck` error returns `{ok:false,state,error}`. Else: treasury −= gold, population −= men; target army = given `armyId`, else the first player army on the settlement hex, else a new army (`id: 'a<nextId>'`, `name: 'Army <nextId>'`, at the settlement hex, `movementLeft: 0`); append `{ id: 'u<nextId>', defId, men }`; `nextId` advances for every id used; then `updateFog` for the player.
- `disband(state, armyId): CommandResult` — error `'No such army'`. Removes the army. If a settlement of the army's faction is on its hex or adjacent (`hexDistance ≤ 1`, nearest first, ties in settlement order), that settlement gains `floor(totalMen / 2)`; otherwise the men are lost. Updates fog.

- [ ] **Step 1: Write failing tests** (fixture: player city pop 7000; defs `legion` roman men 500 gold 400 upkeep 40 minTier town; `elite` minTier city, men 100 gold 100; treasury 1000):
  - `recruit adds a unit to the army in the city`: treasury 600, population 6500, army has the new unit `{id:'u1'…}`
  - `recruit forms a new army when none is present`: new army has 0 movement, id/name from `nextId`, and `nextId` advanced by 2
  - `recruit rejects dropping below tier minimum`: after two recruits (population 6000) the third → `'Not enough people'`, state unchanged; a village of pop 1000 can still recruit a 500-man unit (down to 500, since a village's minimum is 0)
  - `recruit rejects wrong culture, foreign city and full army`: unit of another culture → `'Wrong culture'`; independent city → `'Not your city'`; army with 8 units → `'Army is full'`; each leaves state equal to input
  - `recruit rejects small city and poor treasury`: village + `minTier: town` def → `'Needs a bigger city'`; treasury 10 → `'Not enough gold'`
  - `recruit does not mutate input`
  - `disband returns half the men to a friendly city nearby`: army of 2 units (300 + 300 men) on the city hex → population +300, army gone
  - `disband far from any city loses the men`: population unchanged
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `recruitCheck`, `recruit`, `disband`; route both commands in `applyCommand`.
- [ ] **Step 4: Run** `pnpm test` and `pnpm typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(sim): recruit units from city population, disband armies` (with CHANGELOG line)

---

### Task 5: The new Italy (data)

**Files:**
- Create: `data/units/units.json`
- Modify: `data/map/italy/settlements.json`, `data/scenarios/rome-270bc.json`
- Modify: `packages/sim/test/content.test.ts`

**Content:**
- `units.json`: array of `UnitDef`. Romans: `velites`, `hastati`, `legionaries`, `equites`. Italic, Greek, Gallic, Etruscan: three each (e.g. spearmen, warriors, horse). Cultures: `roman`, `italic`, `greek`, `gallic`, `etruscan`. Bounds: men 100–400, gold 100–700, upkeep 10–60. `legionaries` and `equites` have `minTier` city; `hastati` town; cheapest units village. Combat stats are plan 2b.
- Factions in the scenario (all but `romans` have `isPlayer: false`): `romans` (roman), `carthage` (punic), `greek_cities` (greek), `rebels` (barbarian), `etruscans` (etruscan), `samnites` (italic), `gauls` (gallic), `messapians` (italic).
- Settlements: keep the existing 12 ids and hexes. Owners: `roma` romans; `arretium` etruscans; `capua`, plus new towns, samnites; `neapolis`, `tarentum`, `rhegium` greek_cities; `ariminum` gauls; `brundisium` messapians; `syracusae` greek_cities; `messana`, `lilybaeum`, `carthago` carthage. Roma population 24000.
- New settlements (13), ids and approximate real positions; place each on a land, non-mountain hex using the Milestone 1 projection (column ≈ (lon − 7.5) × 4.66, row ≈ (46.3 − lat) × 7.1, odd rows shift half a column right), nudged so no two settlements are adjacent. Romans (3 Latin towns, pop 2500–3500): `antium` (12.63E 41.45N), `tibur` (12.8E 41.96N), `signia` (13.0E 41.6N). Etruscans (3, pop 2500–5000): `volsinii` (11.9E 42.64N), `caere` (12.1E 42.0N), `clusium` (11.95E 43.02N). Samnites (4, pop 2000–4000): `beneventum` (14.78E 41.13N), `bovianum` (14.47E 41.48N), `aesernia` (14.23E 41.6N), `paestum` (15.0E 40.42N). Gauls (3, pop 2000–4000): `mutina` (10.93E 44.65N), `bononia` (11.34E 44.5N), `placentia` (9.7E 45.05N). Messapians: `hydruntum` (18.5E 40.15N, owner `messapians`, pop 2000).
- Scenario: `treasury: 3000`; `legio_i` gets `units: ['velites','hastati','hastati']`.
- `roads.json` unchanged.

- [ ] **Step 1: Update tests** (`content.test.ts`, loading units too and passing them to `createGame`): replace "has the 12 settlements" with `Italy has at least 20 settlements reachable by land from Roma` (every settlement except `syracusae`, `messana`, `lilybaeum`, `carthago` has a `findPath` from Roma, and there are ≥ 20); `Rome owns Roma and three Latin towns` (romans own exactly 4: roma, antium, tibur, signia); `every non-Roman Italian faction owns at least one settlement`; `no two settlements are adjacent`; `Roma is the largest` (24000, replacing the old largest test); `every settlement's owner exists and has units to garrison` (independent Italian settlements have a non-empty garrison); update the factions test to the 8 factions above; `validateMap` → `[]`; `Legio I starts with three units and the treasury is 3000`.
- [ ] **Step 2: Run** `pnpm --filter sim test content` → FAIL.
- [ ] **Step 3: Author** the three data files.
- [ ] **Step 4: Run** `pnpm test` → PASS.
- [ ] **Step 5: Commit** `feat(data): Rome starts small, independent Italian peoples, unit roster` (with CHANGELOG line)

---

### Task 6: Client — tier icons and treasury line

**Files:**
- Create: `packages/client/src/render/icons.ts`, `packages/client/src/ui/format.ts`
- Modify: `render/layers.ts`, `ui/Hud.tsx`, `content.ts` (load `data/units/units.json`, pass to `createGame`), `App.tsx` if props change
- Test: `packages/client/test/icons.test.ts`, `packages/client/test/format.test.ts`

**Interfaces:**
- Consumes: `tierOf`, `hasWalls`, `seasonIncome`, `seasonUpkeep` (sim).
- Produces: `settlementIcon(tier: Tier): { radius: number; walls: boolean }` — radius village 4, town 6, city 8, large_city 10, metropolis 12; walls from town up. `treasuryLine(state: GameState): string` — `Treasury 1,140 denarii (+140 a season)`; net uses `seasonIncome − seasonUpkeep`; negative shown with `−`, zero as `±0`; thousands separators in `en-US`.

- [ ] **Step 1: Write failing tests**: `settlementIcon` values per tier (radius 4/6/8/10/12; walls false for village only); `treasuryLine` for a state with income 200, upkeep 60, treasury 1140 → `Treasury 1,140 denarii (+140 a season)`, one with upkeep > income → contains `−`, one with net 0 → contains `±0`.
- [ ] **Step 2: Run** `pnpm --filter client test` → FAIL.
- [ ] **Step 3: Implement** both modules. In `layers.ts` draw each settlement with `settlementIcon(tierOf(population))`: filled circle of that radius, plus a wall ring (stroke 2px, radius + 3) when `walls`; label offset follows the radius. In `Hud.tsx` show `treasuryLine` under the season. `content.ts` passes the roster to `createGame`.
- [ ] **Step 4: Run** tests and typecheck → PASS. Visual check in headless Chrome or a browser: Roma shows the largest icon with a wall ring, small villages none; HUD shows `Treasury 3,000 denarii (+…)`; ending turns changes the treasury and, after several seasons, a growing city's icon steps up.
- [ ] **Step 5: Commit** `feat(client): city tier icons and treasury line` (with CHANGELOG line)

---

### Task 7: Client — city panel, army panel, recruit and disband

**Files:**
- Create: `ui/cityInfo.ts`, `ui/armyInfo.ts`, `ui/CityPanel.tsx`, `ui/ArmyPanel.tsx`
- Modify: `App.tsx`; Modify `HISTORY.md` and `CHANGELOG.md`
- Test: `packages/client/test/cityInfo.test.ts`, `packages/client/test/armyInfo.test.ts`

**Interfaces:**
- Consumes: `recruitCheck`, `tierOf` (sim), store `dispatch`.
- Produces:
  - `cityInfo(state, settlementId): CityInfo | null` where `CityInfo = { id; name; ownerName; culture; tier: Tier; population: number; garrison: { name: string; men: number }[]; recruit: { defId: string; name: string; gold: number; men: number; blocked: string | null }[] | null }`. Returns `null` for a settlement that is not the player's and not currently `visible` in the player's fog. `recruit` is `null` for cities the player does not own; otherwise one row per unit def of the owner's culture, `blocked` = `recruitCheck(...)` result.
  - `armyInfo(state, armyId): { id; name: string; units: { id: string; name: string; men: number }[]; totalMen: number; movementLeft: number } | null`
- App behaviour: `selectedCityId` state. Clicking your own army selects it and, if it stands on a settlement, opens that city's panel. With no army selected, clicking a settlement hex opens its panel; if `cityInfo` is `null` the HUD message is `Out of sight`. With an army selected, clicking another hex still means a move order. Esc and right-click close both panels. City panel recruit buttons dispatch `{type:'recruit', settlementId, unitDefId}` and show the error on the HUD message line; a blocked row is disabled with its reason as hover text. Army panel has a `Disband` button dispatching `{type:'disband', armyId}` and then deselecting.

- [ ] **Step 1: Write failing tests**: `cityInfo` — own city lists recruit rows for the owner's culture only, with `blocked: null` for an affordable unit and `'Not enough gold'` when treasury is 0; independent city in `visible` fog returns population, tier and its garrison with `recruit: null`; the same city in `explored` or `unexplored` fog returns `null`. `armyInfo` — units named from `unitDefs`, `totalMen` is their sum; unknown army → `null`.
- [ ] **Step 2: Run** `pnpm --filter client test` → FAIL.
- [ ] **Step 3: Implement** the helpers, the two panels (parchment style as in `Hud.tsx`, positioned top-right) and the `App.tsx` wiring.
- [ ] **Step 4: Run** `pnpm test` and `pnpm typecheck` → PASS. Manual check in a browser (or headless Chrome): select Legio I on Roma, see both panels; recruit velites → treasury drops, Roma's population drops, the unit appears in the army panel; recruit until `Not enough people` or `Not enough gold` shows; click an independent city in sight (garrison visible, no recruit buttons); click one out of sight → `Out of sight`; disband an army next to Roma → population rises; end four turns and see treasury and populations change; Save, reload, Load still works.
- [ ] **Step 5: Commit** `feat(client): city and army panels, recruiting and disbanding`, with the `HISTORY.md` section for plan 2a and the `CHANGELOG.md` line.

---

## Done when

`pnpm test` and `pnpm typecheck` pass, and the Task 6 and Task 7 manual checks work end to end.
