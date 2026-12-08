# Milestone 1 — Campaign Map Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A playable campaign map: parchment-style hex map of Italy, Sicily and the Carthaginian coast, settlements with provinces, one Roman army that moves freely (cheaper on roads), four seasons per year, fog of war, and save/load.

**Architecture:** pnpm monorepo. `packages/sim` is pure, deterministic TypeScript — plain-data `GameState`, `applyCommand(state, cmd)` returns a new state; no DOM, no randomness outside a seeded RNG. `packages/client` renders state with PixiJS and puts menus in React; it only reads state and dispatches commands. Map content lives in `/data` as text/JSON.

**Tech Stack:** Node 22 LTS, pnpm 9, TypeScript 5 (strict), Vite 6, Vitest 2, PixiJS 8, React 19.

**Spec:** `docs/superpowers/specs/2026-12-08-campaign-design.md` (sections 5.1, 5.2, 5.5 movement only, 6 milestone 1)

## Global Constraints

- `packages/sim` must not import `pixi.js`, `react`, or touch `window`/`document`/`localStorage`; its tsconfig has `"lib": ["ES2022"]` (no DOM) so violations fail to compile.
- No `Math.random()` or `Date` in `sim`. (No randomness is needed in M1.)
- `GameState` is JSON-serializable: plain objects, arrays, strings, numbers, booleans. No `Map`, `Set`, classes, or `undefined` values.
- `applyCommand` never mutates its input state.
- Hexes are pointy-top axial `{ q, r }`; string key format is exactly `` `${q},${r}` ``.
- Four seasons per turn cycle, in order: `spring`, `summer`, `autumn`, `winter`. The campaign starts in spring, 270 BC (`year: -270`). Year increments after winter.
- UI copy is sentence case.

## Review Focus

1. **Clicking water or an unreachable hex as a move target** → nothing moves, no exception, HUD shows "Can't reach there". Test in Task 4 (`moveArmy rejects unreachable target`).
2. **An army with no movement left is ordered to move** → state unchanged, error returned. Test in Task 4 (`moveArmy with zero movement is a no-op error`).
3. **A partial move** (target farther than one turn) → army stops at the last hex it can fully pay for, never on water, and keeps 0..remaining points correctly. Test in Task 4 (`moveArmy stops at last affordable hex`).
4. **Loading a corrupted or wrong-version save** → error returned, current game untouched. Test in Task 3 (`deserialize rejects bad json and wrong version`).
5. **Fog after moving away** → hexes the army no longer sees become `explored`, never revert to `unexplored`. Test in Task 5 (`hexes left behind become explored`).

---

## File Structure

```
package.json, pnpm-workspace.yaml, tsconfig.base.json, .gitignore
data/map/italy/terrain.txt          ASCII terrain grid (odd-r offset rows)
data/map/italy/settlements.json     settlements + owners
data/map/italy/roads.json           initial roads
data/scenarios/rome-270bc.json      factions, starting armies, player faction
packages/sim/src/
  hex.ts           axial math, keys, neighbors, distance, pixel conversion, range
  types.ts         all GameState / MapData / Command types
  map/parse.ts     terrain.txt + json → MapData (incl. province assignment)
  map/load.ts      validate MapData
  game.ts          createGame, applyCommand dispatcher, endTurn, calendar
  movement.ts      moveCost, findPath, moveArmy
  fog.ts           visibility + fog update
  save.ts          serialize / deserialize
  index.ts         public exports
packages/sim/test/  one *.test.ts per src file, plus fixtures/tiny/*
packages/client/src/
  main.tsx, App.tsx
  store.ts          game store (state, dispatch, subscribe)
  content.ts        imports /data files, builds the initial game
  render/MapView.tsx    Pixi Application host + pan/zoom
  render/layers.ts      draw terrain, coast, roads, settlements, armies, fog
  ui/Hud.tsx            season/year, end turn, save/load, messages
packages/client/test/store.test.ts
```

---

### Task 1: Monorepo scaffold and hex math

**Files:**
- Create: root `package.json` (scripts: `test` → `pnpm -r test`, `dev` → `pnpm --filter client dev`, `typecheck` → `pnpm -r typecheck`), `pnpm-workspace.yaml`, `tsconfig.base.json` (strict), `.gitignore` (node_modules, dist, `.superpowers/`)
- Create: `packages/sim/package.json`, `packages/sim/tsconfig.json` (lib ES2022 only), `packages/sim/src/hex.ts`
- Test: `packages/sim/test/hex.test.ts`

**Interfaces:**
- Produces (`hex.ts`):
  - `type Hex = { q: number; r: number }`, `type HexKey = string`
  - `hexKey(h: Hex): HexKey`, `parseHexKey(k: HexKey): Hex`
  - `neighbors(h: Hex): Hex[]` — 6, order E, NE, NW, W, SW, SE: `(+1,0) (+1,-1) (0,-1) (-1,0) (-1,+1) (0,+1)`
  - `hexDistance(a: Hex, b: Hex): number`
  - `hexesInRange(center: Hex, radius: number): Hex[]`
  - `offsetToAxial(col: number, row: number): Hex` — odd-r: `q = col - (row - (row & 1)) / 2`, `r = row`
  - `hexToPixel(h: Hex, size: number): { x: number; y: number }`, `pixelToHex(x: number, y: number, size: number): Hex` (pointy-top, cube rounding)

- [ ] **Step 1: `git init`, create the scaffold files, `pnpm install` (dev deps in sim: typescript, vitest).** Run `pnpm -r typecheck` → exits 0.
- [ ] **Step 2: Write failing tests**

```ts
test('hexKey round-trips', () => expect(parseHexKey(hexKey({q:-3,r:7}))).toEqual({q:-3,r:7}))
test('neighbors are all distance 1', () => neighbors({q:2,r:-1}).forEach(n => expect(hexDistance(n,{q:2,r:-1})).toBe(1)))
test('hexDistance', () => expect(hexDistance({q:0,r:0},{q:3,r:-1})).toBe(3))
test('hexesInRange radius 2 has 19 hexes', () => expect(hexesInRange({q:0,r:0},2)).toHaveLength(19))
test('offsetToAxial odd row shifts', () => { expect(offsetToAxial(0,1)).toEqual({q:0,r:1}); expect(offsetToAxial(0,2)).toEqual({q:-1,r:2}) })
test('pixel round-trip', () => { const h={q:5,r:-2}; const p=hexToPixel(h,24); expect(pixelToHex(p.x+3,p.y-2,24)).toEqual(h) })
```
- [ ] **Step 3: Run `pnpm --filter sim test`** → FAIL (module not found).
- [ ] **Step 4: Implement `hex.ts`** (Red Blob Games axial formulas).
- [ ] **Step 5: Run `pnpm --filter sim test`** → PASS.
- [ ] **Step 6: Commit** `feat(sim): scaffold monorepo and hex math`

---

### Task 2: Types and map parsing with provinces

**Files:**
- Create: `packages/sim/src/types.ts`, `packages/sim/src/map/parse.ts`, `packages/sim/src/map/load.ts`
- Create fixtures: `packages/sim/test/fixtures/tiny/terrain.txt` (8 cols × 6 rows, one water column on the right, one mountain), `settlements.json` (2 settlements), `roads.json` (1 dirt road between them)
- Test: `packages/sim/test/map.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  ```ts
  type Terrain = 'water'|'plains'|'forest'|'hills'|'marsh'|'mountains'
  type RoadTier = 'dirt'|'paved'|'highway'
  type Season = 'spring'|'summer'|'autumn'|'winter'
  type FogState = 'unexplored'|'explored'|'visible'
  interface HexCell { terrain: Terrain; provinceId: string | null }
  interface Settlement { id: string; name: string; hex: Hex; factionId: string; population: number }
  interface Province { id: string; name: string; settlementId: string }
  interface Road { id: string; tier: RoadTier; path: Hex[] }   // consecutive hexes adjacent
  interface MapData { cols: number; rows: number; cells: Record<HexKey, HexCell>; settlements: Settlement[]; provinces: Province[]; roads: Road[] }
  interface Faction { id: string; name: string; culture: string; isPlayer: boolean }
  interface Army { id: string; name: string; factionId: string; hex: Hex; movementLeft: number }
  interface GameState { version: 1; turn: number; year: number; season: Season; playerFactionId: string; map: MapData; factions: Faction[]; armies: Record<string, Army>; fog: Record<string /*factionId*/, Record<HexKey, FogState>> }
  type Command = { type: 'moveArmy'; armyId: string; to: Hex } | { type: 'endTurn' }
  type CommandResult = { ok: true; state: GameState } | { ok: false; state: GameState; error: string }
  ```
- Produces (`map/parse.ts`): `parseMap(terrainTxt: string, settlementsJson: unknown, roadsJson: unknown): MapData`
  - Terrain chars: `~` water, `.` plains, `f` forest, `h` hills, `s` marsh, `m` mountains. Each line is a row; char index is the column; converted with `offsetToAxial`.
  - `settlements.json`: `[{ id, name, col, row, factionId, population }]`. `roads.json`: `[{ id, tier, path: [[col,row], ...] }]`.
  - Provinces: one per settlement, `id = settlement.id`, `name = settlement.name`. Assign every non-water hex to the nearest settlement by **multi-source BFS over land hexes** (ties → settlement listed first). Land hexes unreachable by land get `provinceId: null`.
- Produces (`map/load.ts`): `validateMap(m: MapData): string[]` — returns error messages; empty means valid. Checks: settlement on land, unique ids, road path hexes adjacent and on land, road endpoints exist in map.

- [ ] **Step 1: Write failing tests**

```ts
test('parses terrain dimensions and water', ...)        // cells count == cols*rows; known (col,row) is 'water'
test('every land hex gets nearest settlement province', ...) // hex adjacent to settlement A has provinceId 'a'
test('settlement hex belongs to its own province', ...)
test('validateMap flags settlement on water', ...)       // mutate fixture → error contains 'on water'
test('validateMap flags non-adjacent road step', ...)
test('tiny fixture is valid', () => expect(validateMap(tiny)).toEqual([]))
```
- [ ] **Step 2: Run** `pnpm --filter sim test map` → FAIL.
- [ ] **Step 3: Implement types, `parseMap`, `validateMap`.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(sim): map types, parsing, province assignment`

---

### Task 3: Game state, calendar, save/load

**Files:**
- Create: `packages/sim/src/game.ts`, `packages/sim/src/save.ts`, `packages/sim/src/index.ts`
- Test: `packages/sim/test/game.test.ts`, `packages/sim/test/save.test.ts`

**Interfaces:**
- Consumes: `MapData`, `GameState`, `Command`, `CommandResult` (Task 2).
- Produces:
  - `interface Scenario { playerFactionId: string; factions: Faction[]; armies: Array<{ id: string; name: string; factionId: string; col: number; row: number }> }`
  - `createGame(map: MapData, scenario: Scenario): GameState` — turn 0, `year: -270`, `season: 'spring'`, armies at full movement (`BASE_MOVEMENT`), fog initialized (all `unexplored`, then Task 5's `updateFog` applied — until Task 5 exists, leave fog empty `{}` per faction).
  - `applyCommand(state: GameState, cmd: Command): CommandResult` — dispatches; `endTurn` handled here, `moveArmy` delegated to Task 4.
  - `export const BASE_MOVEMENT = 24`
  - `serialize(state: GameState): string`; `deserialize(text: string): { ok: true; state: GameState } | { ok: false; error: string }`
- `endTurn`: season advances spring→summer→autumn→winter→spring; `year += 1` when leaving winter (−270 → −269); `turn += 1`; every army's `movementLeft = BASE_MOVEMENT`.

- [ ] **Step 1: Write failing tests**

```ts
test('new game starts spring 270 BC turn 0', ...)
test('endTurn cycles four seasons then increments year', ...) // 4× endTurn → season 'spring', year -269, turn 4
test('endTurn restores army movement', ...)
test('applyCommand does not mutate input', ...)            // deep-freeze input (structuredClone + Object.freeze recursive) then endTurn
test('save round-trips', () => expect(deserialize(serialize(g))).toEqual({ ok: true, state: g }))
test('deserialize rejects bad json and wrong version', ...) // '{nope' → ok false; version 2 → ok false, error mentions 'version'
```
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `game.ts`, `save.ts` (`deserialize` checks `JSON.parse` success, `version === 1`, and presence of `map`, `armies`, `season`), `index.ts` re-exporting public API.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(sim): game state, seasons, save/load`

---

### Task 4: Movement and pathfinding

**Files:**
- Create: `packages/sim/src/movement.ts`
- Modify: `packages/sim/src/game.ts` (route `moveArmy`)
- Test: `packages/sim/test/movement.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces:
  - `TERRAIN_COST: Record<Terrain, number | null>` = `{ plains: 4, forest: 6, hills: 6, marsh: 8, mountains: 12, water: null }` (null = impassable)
  - `ROAD_COST: Record<RoadTier, number>` = `{ dirt: 3, paved: 2, highway: 1 }`
  - `WINTER_MULTIPLIER = 2`
  - `moveCost(state: GameState, from: Hex, to: Hex): number | null` — if `from`→`to` are consecutive hexes on the same road, use that road's `ROAD_COST` (best tier if several); else `TERRAIN_COST[to.terrain]`. Multiply by `WINTER_MULTIPLIER` in winter. `null` if `to` is water or off-map.
  - `findPath(state: GameState, from: Hex, to: Hex): { path: Hex[]; cost: number } | null` — A* with `hexDistance × 1` heuristic (admissible: highway cost 1); `path` excludes `from`, includes `to`.
  - `moveArmy(state: GameState, armyId: string, to: Hex): CommandResult` — follows `findPath`, advancing one hex at a time while `moveCost ≤ movementLeft`; deducts cost per step. Errors: unknown army → `'No such army'`; no path → `"Can't reach there"`; first step unaffordable → `'No movement left'`.
- Movement is free across the map (any passable hex), roads only make it cheaper — spec 5.2.

- [ ] **Step 1: Write failing tests** (tiny fixture)

```ts
test('plains cost 4, mountains 12, water impassable', ...)
test('road step cheaper than terrain', ...)               // along fixture dirt road → 3
test('winter doubles cost', ...)
test('findPath prefers road when cheaper', ...)           // path cost equals summed road costs
test('moveArmy rejects unreachable target', ...)          // target water → ok false, "Can't reach there", army hex unchanged
test('moveArmy with zero movement is a no-op error', ...)
test('moveArmy stops at last affordable hex', ...)        // target 10 plains hexes away → moves 6, movementLeft 0, hex is land
test('moveArmy can leave the road network', ...)          // target off-road plains reachable
```
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `movement.ts`; wire into `applyCommand`.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(sim): free movement with road and winter costs`

---

### Task 5: Fog of war

**Files:**
- Create: `packages/sim/src/fog.ts`
- Modify: `game.ts` (call `updateFog` in `createGame`, after `moveArmy` steps, and in `endTurn`)
- Test: `packages/sim/test/fog.test.ts`

**Interfaces:**
- Produces:
  - `ARMY_SIGHT = 3`, `SETTLEMENT_SIGHT = 2`
  - `visibleHexes(state: GameState, factionId: string): Set<HexKey>` (local only — not stored) — union of `hexesInRange` around the faction's armies and owned settlements, clipped to map.
  - `updateFog(state: GameState, factionId: string): GameState` — visible → `'visible'`; previously `'visible'` and not now → `'explored'`; untouched stay `'unexplored'`. Fog stored for every faction (AI will use it later), only the player's is drawn.
- Fog updates after **each step** of a move, so a partial move reveals what it passed.

- [ ] **Step 1: Write failing tests**

```ts
test('new game: hexes near player army are visible, far ones unexplored', ...)
test('hexes left behind become explored', ...)  // move 5 hexes, origin's far side is 'explored', never 'unexplored'
test('owned settlement reveals radius 2', ...)
test('fog for other factions is computed independently', ...)
```
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `fog.ts` and wire it in.
- [ ] **Step 4: Run** full sim suite → PASS.
- [ ] **Step 5: Commit** `feat(sim): fog of war`

---

### Task 6: Italy map content and scenario

**Files:**
- Create: `data/map/italy/terrain.txt`, `settlements.json`, `roads.json`, `data/scenarios/rome-270bc.json`
- Test: `packages/sim/test/content.test.ts`

**Content (spec 5.2, scoped to the first region):**
- Grid ~70 cols × 50 rows covering northern Italy to the African coast, Sardinia, Corsica, Sicily.
- Settlements (12): Roma, Ariminum, Arretium, Capua, Neapolis, Tarentum, Brundisium, Rhegium (Roman / Greek cities per history), Syracusae (Greek), Messana, Lilybaeum and Carthago (Carthage). Populations 2,000–20,000; Roma and Carthago largest.
- Factions: `romans` (player, culture `roman`), `carthage` (`punic`), `greek_cities` (`greek`), `rebels` (`barbarian`).
- Roads: Roma–Capua `paved` (Via Appia start), Roma–Ariminum `dirt`, Capua–Tarentum–Brundisium `dirt`.
- Armies: one Roman army "Legio I" at Roma.

- [ ] **Step 1: Write failing test** — loads the four files through `parseMap` + `createGame`; asserts `validateMap` → `[]`, 12 settlements, player army on land, `findPath` from Roma to Brundisium exists, and no path from Roma to Carthago (sea between — naval travel is out of scope).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Author the data files.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(data): Italy and Carthage map, 270 BC scenario`

---

### Task 7: Client — map rendering

**Files:**
- Create: `packages/client/package.json` (deps: pixi.js, react, react-dom, vite, @vitejs/plugin-react), `vite.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/content.ts`, `src/store.ts`, `src/render/MapView.tsx`, `src/render/layers.ts`
- Test: `packages/client/test/store.test.ts`

**Interfaces:**
- Consumes: sim public API (`createGame`, `applyCommand`, `parseMap`, `hexToPixel`, `pixelToHex`, types).
- Produces:
  - `content.ts`: `createInitialGame(): GameState` (imports `/data` with Vite `?raw` / JSON imports).
  - `store.ts`: `createStore(initial: GameState)` → `{ getState(): GameState; dispatch(cmd: Command): CommandResult; replace(state: GameState): void; subscribe(fn: () => void): () => void }`; React hook `useGameState(store)` via `useSyncExternalStore`.
  - `layers.ts`: `drawMap(container: Container, state: GameState, opts: { hexSize: number; selectedArmyId: string | null; pathPreview: Hex[] | null })` — clears and redraws.
- Look (spec 4.2, placeholder art): water `#bcd0cf`; land hexes parchment `#ecdcb4` drawn without grid lines; coastline as `#6b5634` 1.5px edges where land meets water; mountains/hills as small ink chevrons; roads: dirt dashed 1.5px, paved solid 2.5px, highway 4.5px, color `#7a4b25`; settlements red-brown circles sized by population with serif labels; army as a banner marker. Fog: `unexplored` covered with blank parchment `#e8dcc0` plus faint hatching; `explored` hexes dimmed (40% overlay); `visible` clear. Hex size 24px.
- Pan by drag, zoom by wheel (0.5×–3×), camera clamped to map bounds.

- [ ] **Step 1: Write failing store test** — `dispatch` endTurn updates `getState().season` and notifies subscribers once; a failed command does not notify.
- [ ] **Step 2: Run** `pnpm --filter client test` → FAIL.
- [ ] **Step 3: Implement** store, content, MapView, layers.
- [ ] **Step 4: Run** tests → PASS; `pnpm dev`, open the page and check: map visible, Italy shape readable, roads visibly different by tier, fog covers everything beyond Roma's surroundings, pan/zoom stop at edges.
- [ ] **Step 5: Commit** `feat(client): parchment map rendering`

---

### Task 8: Client — moving, turns, save/load

**Files:**
- Create: `packages/client/src/ui/Hud.tsx`
- Modify: `MapView.tsx` (click/hover handling), `App.tsx`
- Test: `packages/client/test/store.test.ts` (extend)

**Interfaces:**
- Consumes: Task 7 store and `drawMap`; sim `findPath`, `serialize`, `deserialize`.
- Behavior:
  - Click own army → selects it. Hover a hex with an army selected → path preview drawn, the part reachable this turn solid, the rest dashed, with cost shown. Click → `dispatch({type:'moveArmy'})`. Click empty space with nothing reachable → no change. Right-click or Esc → deselect.
  - HUD: "Spring, 270 BC" style label (BC years shown positive), "End turn" button (Enter key too), "Save" / "Load" (localStorage key `strategy-game.save.v1`), and a message line for command errors ("Can't reach there", "No movement left") or load errors ("That save couldn't be loaded").
- Extend store test: `loadFromText` with a corrupted string returns an error and leaves `getState()` unchanged (Review Focus 4, client side).

- [ ] **Step 1: Write the failing store test** for `loadFromText(text: string): { ok: boolean; error?: string }` added to the store.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `loadFromText`, Hud, map interactions.
- [ ] **Step 4: Run** tests → PASS. Manual check in `pnpm dev`: march Legio I from Roma toward Brundisium — it travels much farther per turn on the Via Appia than across hills; it can step off roads; clicking the sea shows "Can't reach there"; four End turns go Spring → Summer → Autumn → Winter → Spring 269 BC, and winter moves are visibly shorter; fog reveals along the march and leaves explored hexes dimmed; Save, reload the page, Load restores position and season.
- [ ] **Step 5: Commit** `feat(client): army orders, turns, save/load`

---

## Done when

`pnpm test` and `pnpm typecheck` pass, and the Task 8 manual check works end to end.
