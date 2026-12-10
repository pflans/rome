# Milestone 3b — Sieges Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An army can besiege an enemy city instead of assaulting it. The city's food runs down, its garrison starves and weakens, sappers wear its walls down, and a starving city surrenders. All of it is shown on the map and in the attack dialog.

**Architecture:** Extends 3a. A new pure module `packages/sim/src/siege.ts` holds the siege food maths, the Siege and Lift siege commands, and the season's siege step. Siege state lives on the `Settlement` as optional fields, so the save format stays version 4. The assault uses the effective (damaged) walls and a starving garrison's lower morale. The client's attack dialog offers Attack, Siege and Withdraw (Hold is dropped). A besieged city gets a ring of siege lines on the map.

**Tech Stack:** Unchanged (Node 22, pnpm 9 via `npx -y pnpm@9.15.9`, TypeScript 5, Vitest 2, PixiJS 8, React 19).

**Spec:** `docs/superpowers/specs/2026-12-09-milestone-3-supply-sieges-design.md` — §7 and the 3b parts of §8, including Pat's 2026-12-10 changes (Attack/Siege/Withdraw dialog, Hold dropped, siege shown on the map).

## Global Constraints

- `packages/sim/src` stays pure and deterministic; `applyCommand` never mutates its input. Rules name no Roman things.
- **Save format:** new fields on `Settlement` are optional (`siege?`, `siegeFood?`, `wallDamage?`), so the save `version` stays `4` and 3a saves still load.
- **One siege per city.** One army is enough to besiege a city; no ring of armies **[spec 7, non-goals]**.
- **Progress stays on the city [Pat].** When a siege ends without the city falling, `siegeFood` and `wallDamage` remain. Walls repair and food refills slowly while the city is not besieged.
- **While besieged:** the garrison does not refill and the population does not grow **[spec 7.1]**.
- **Assault keeps the Milestone 2 rule:** one battle. A siege only changes its inputs: lower walls and a starving garrison **[spec 7.5]**.
- **Dialog [Pat]:** the attack dialog offers `Attack`, `Siege` and `Withdraw`. **Hold is removed everywhere [Pat]:** there is no `Stance` type any more, and the attacker always gets today's Attack bonuses (`ATTACK_DAMAGE = 1.15` on all damage, `ATTACK_FIRST_ROUND = 1.25` in round 1 for the attacking side).
- UI copy is sentence case. Each task that changes what a player sees adds one `CHANGELOG.md` line; Task 5 adds the `HISTORY.md` section.

## Review Focus

1. The besieging army moves away or is wiped out: the siege ends, and the city keeps its reduced food and wall damage (Task 3 `a siege ends when its army leaves or is gone, and progress stays`).
2. The player clicks the city they are already besieging while the army has no movement left: the dialog still opens, showing progress, with Attack greyed out and Lift siege available (Task 4 `the besieger sees progress and can lift with no movement left`).
3. A second army orders a siege on a city that is already besieged: rejected with `Already under siege` (Task 2 `siege rejects bad orders`).
4. The city surrenders while the player looks away: the turn's news says so, and the city is the player's (Task 3 `a starving city with a weak garrison surrenders`; Task 4 `turnNews reports a surrender`).
5. Foraging or ravaging the land around a besieged city also shortens its food clock (Task 3 `stripping the ring during a siege shortens the city's food`).

---

## File Structure

```
packages/sim/src/
  types.ts      modified: Settlement.siege?, siegeFood?, wallDamage?; Command siege / liftSiege
  siege.ts      constants, siegeFoodStock, cityFoodEaten, effectiveWalls, fullGarrisonMen, siegeCheck, siege, liftSiege, applySeasonSieges
  battle.ts     modified: BattleInput.defenderMorale?
  assault.ts    modified: effective walls, starving morale, clear siege on capture
  movement.ts   modified: moving a besieging army lifts its siege
  raid.ts       modified: stripping a besieged city's ring lowers its siegeFood
  economy.ts    modified: no growth while besieged
  game.ts       modified: endTurn order, restoreGarrisons skips besieged cities, dispatcher
packages/client/src/
  ui/attackDialog.ts (replaces ui/assaultInfo.ts), ui/StanceDialog.tsx → ui/AttackDialog.tsx, ui/news.ts, App.tsx, ui/ArmyPanel.tsx, ui/armyInfo.ts
  render/sieges.ts (new), render/layers.ts
```

---

### Task 1: Siege state and food maths

**Files:**
- Create: `packages/sim/src/siege.ts`, `packages/sim/test/siege.test.ts`
- Modify: `types.ts`, `index.ts`

**Interfaces:**
- Produces (`types.ts`), as optional fields on `Settlement`:
  - `siege?: { armyId: string; turns: number }`: present while the city is besieged.
  - `siegeFood?: number`: set the first time the city is besieged, then kept.
  - `wallDamage?: number`: kept between sieges.
- Produces (`siege.ts`). Constants:
  - `SIEGE_RING_RADIUS = 1`, `SIEGE_RING_SHARE = 0.5`, `POP_PER_STORE = 500`
  - `SIEGE_FOOD_REFILL = 0.25`, `BASE_WALL_DAMAGE = 0.25`, `SIEGE_WORK_DAMAGE = 0.5`, `WALL_REPAIR = 0.25`
  - `STARVING_MORALE = 0.7`, `SURRENDER_SHARE = 0.5`

  Functions:
  - `siegeFoodStock(state, city: Settlement): number`: the stock a fresh siege starts with. It is `floor(SIEGE_RING_SHARE × food in hexes within SIEGE_RING_RADIUS of the city, its own hex included) + floor(population / POP_PER_STORE)`.
  - `cityFoodEaten(state, city): number` = `ceil(population / 1000) + ceil(garrison men / 100)`
  - `effectiveWalls(state, city): number` = `max(0, WALL_DEFENSE[tierOf(population)] − (wallDamage ?? 0))`
  - `fullGarrisonMen(state, city): number`: the men of `garrisonDefIds(owner culture, tier, defs)` at full strength.
  - `isStarving(city): boolean` = `city.siege !== undefined && (city.siegeFood ?? 1) <= 0`

- [ ] **Step 1: Write failing tests** (`siege.test.ts`). The fixture is a plains map with an independent town `gal` (pop 3000, tier town) and a garrison of 650 men.
  - `siegeFoodStock reads the ring and the population`: on a fresh map (ring of 7 hexes at cap 12 each) → `floor(0.5 × 84) + 6 = 48`. With the ring ravaged to 0 → 6.
  - `cityFoodEaten`: pop 3000 and 650 men → `3 + 7 = 10`.
  - `effectiveWalls`: a town with no damage → 2; with `wallDamage` 1.5 → 0.5; with 5 → 0.
  - `fullGarrisonMen sums the full garrison for the tier`.
- [ ] **Step 2: Run** `npx -y pnpm@9.15.9 --filter sim test siege` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx -y pnpm@9.15.9 test` and typecheck → PASS.
- [ ] **Step 5: Commit** `feat(sim): siege food stock, walls and starvation maths`

---

### Task 2: Remove stances; Siege and Lift siege commands; assaults during a siege

**Files:**
- Modify: `siege.ts`, `types.ts` (Command, remove `Stance`), `game.ts` (dispatcher), `battle.ts`, `assault.ts`, `movement.ts`, `battleStats.ts`, `tools/battle.ts`, `index.ts`; client `App.tsx` and `StanceDialog.tsx` (pass no stance)
- Test: `test/siege.test.ts`, `test/battle.test.ts`, `test/battle-parts.test.ts`, `test/assault.test.ts`, `test/movement.test.ts`, `test/balance.test.ts`, `test/battleStats.test.ts`

**Interfaces:**
- Consumes: Task 1, `assaultCheck`.
- **Removes stances:**
  - `Stance` is gone from `types.ts`.
  - The assault command becomes `{ type: 'assault'; armyId: string; settlementId: string }`.
  - `BattleInput` and `Exchange` lose `stance`.
  - `STANCE_DAMAGE` becomes `ATTACK_DAMAGE = 1.15`, applied to every exchange. In round 1 the attacking side also gets `ATTACK_FIRST_ROUND`, so battles play exactly as stance `attack` does today.
  - The tester drops `--stance`. The balance test `stance matters: attack costs both sides more than hold` is deleted.
  - In `battle-parts.test.ts`, the `exchangeKills` expectations that used `hold` are recomputed at roll 0.5 (`KILL_SCALE` 1.25, heavy 300 vs heavy 300, defense 5): plain round 2 → 17, round 1 as attacker → 22, `wallBonus` 5 → 13, flank → 22. Any `exchangeKills` or `resolveBattle` test that set `stance` drops it.
- Produces (`types.ts`): `Command` gains `{ type: 'siege'; armyId: string; settlementId: string }` and `{ type: 'liftSiege'; settlementId: string }`.
- Produces (`siege.ts`):
  - `siegeCheck(state, armyId, settlementId): string | null`: `assaultCheck`'s errors first, then `'Already under siege'` when the city has a `siege` by any army.
  - `siege(state, armyId, settlementId): CommandResult`:
    - sets `siege = { armyId, turns: 0 }`;
    - sets `siegeFood = siegeFood ?? siegeFoodStock(...)`;
    - sets the army's `movementLeft` to 0.
  - `liftSiege(state, settlementId): CommandResult`. Errors: `'No such city'`; `'Not under siege'`; `'Not your siege'` when the besieging army is not the player's. It removes `siege` and keeps `siegeFood` and `wallDamage`.
- Produces (`battle.ts`): `BattleInput.defenderMorale?: number` (default 1). Each defender unit's starting morale is multiplied by it.
- Produces (`assault.ts`):
  - `wallBonus = effectiveWalls(state, city)`;
  - `defenderMorale = isStarving(city) ? STARVING_MORALE : 1`;
  - a capture removes `siege`.
- Produces (`movement.ts`): when a `moveArmy` actually moves an army that is besieging a city, that city's `siege` is removed.

- [ ] **Step 1: Write failing tests.**
  - `siege.test.ts`:
    - `siege starts a siege and ends the army's movement`: `siege` is `{armyId, turns: 0}`, `siegeFood` is 48, and the army's `movementLeft` is 0.
    - `a new siege keeps food and wall damage from the last one`: with `siegeFood: 12, wallDamage: 1`, both stay 12 and 1.
    - `siege rejects bad orders`: covers the `assaultCheck` errors (`'Not next to the city'`, `'No movement left'`, `'Already yours'`) and `'Already under siege'` from a second army. Each leaves the state unchanged.
    - `lift siege keeps progress`: `siege` is removed; `siegeFood` and `wallDamage` are unchanged. Plus `'Not under siege'`.
  - `movement.test.ts` `moving a besieging army lifts its siege`.
  - `battle.test.ts` `defenderMorale lowers defender morale`: with defender morale 60, the same seed, and `defenderMorale` 0.01, the defender routs sooner (fewer `rounds`).
  - `assault.test.ts`:
    - `an assault uses damaged walls`: two assaults with the same seed, `wallDamage` 2 against 0. The defender loses more men with the damaged walls.
    - `capturing a besieged city ends the siege`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx -y pnpm@9.15.9 test` → PASS.
- [ ] **Step 5: Commit** `feat(sim): siege and lift siege orders, assaults use damaged walls` (with a CHANGELOG line)

---

### Task 3: The season's siege step

**Files:**
- Modify: `siege.ts`, `game.ts` (`endTurn`, `restoreGarrisons`), `economy.ts`, `raid.ts`
- Test: `test/siege.test.ts`, `test/raid.test.ts`

**Interfaces:**
- Consumes: Tasks 1–2, `followerTotal(…,'siegeWork')`, `STARVE_RATE`, `CAPTURE_POPULATION`.
- Produces (`siege.ts`): `applySeasonSieges(state: GameState): GameState`. `endTurn` order becomes economy → supply → sieges → `restoreGarrisons` → season advance. For each settlement, in order:
  1. **Has `siege`, but its army is missing or no longer next to the city:** remove `siege` and keep the progress.
  2. **Has `siege`:**
     - `turns + 1`.
     - `siegeFood = max(0, siegeFood − cityFoodEaten)`. If it was already 0 before this drain, every garrison unit loses `max(1, floor(men × STARVE_RATE))` men; units at 0 are removed.
     - `wallDamage = min(WALL_DEFENSE[tier], wallDamage + BASE_WALL_DAMAGE + SIEGE_WORK_DAMAGE × followerTotal(state, besieger, 'siegeWork'))`.
     - **Surrender:** if `isStarving` and the garrison's men are below `SURRENDER_SHARE × fullGarrisonMen`, the city is captured as in an assault win:
       - its owner becomes the besieger's faction;
       - its population becomes `floor(p × CAPTURE_POPULATION)`;
       - its garrison becomes `[]`, and `siege` is removed;
       - the besieging army moves onto the city hex with `movementLeft` 0.
  3. **No `siege`:**
     - `siegeFood`, if set, grows by `ceil(SIEGE_FOOD_REFILL × siegeFoodStock)`, capped at `siegeFoodStock`;
     - `wallDamage`, if set, drops by `WALL_REPAIR`, down to 0.
- `restoreGarrisons` skips cities with `siege`. `applySeasonEconomy` doesn't grow a city with `siege`.
- `raid.ts`: for every hex that `forage` or `ravage` takes food from, each besieged city within `SIEGE_RING_RADIUS` of it loses `floor(SIEGE_RING_SHARE × taken)` `siegeFood` (never below 0).
- After the siege step, run `updateAllFog`.

- [ ] **Step 1: Write failing tests.**
  - `the food clock drains and then the garrison starves`. Food 15, eats 10: 5 after one turn, then 0. The garrison loses men only on the turn after food reached 0.
  - `walls wear down, faster with sappers`. With no sappers, `wallDamage` 0.25 after one turn. With one sappers group (`siegeWork` 1), 0.75. It is capped at the tier's walls.
  - `a starving city with a weak garrison surrenders`. With `siegeFood` 0 and a garrison at 40% of full: owner `romans`, population 2550, garrison `[]`, `siege` gone, and the army on the city hex.
  - `a starving city with a strong garrison holds`. At 80% of full there is no surrender, but the men drop.
  - `a siege ends when its army leaves or is gone, and progress stays`.
  - `a besieged city neither regrows its garrison nor its people`.
  - `walls repair and food refills when no siege`. `wallDamage` 1 → 0.75; `siegeFood` 0 → `ceil(0.25 × stock)`.
  - `raid.test.ts` `stripping the ring during a siege shortens the city's food`. Forage next to a besieged city with `siegeFood` 40: food comes off the ring hexes, and `siegeFood` falls by half of what was taken from them.
  - `balance.test.ts` `a besieged town starves within six seasons`. Using the real map: for Ariminum, `siegeFoodStock / cityFoodEaten ≤ 6`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx -y pnpm@9.15.9 test` → PASS.
- [ ] **Step 5: Commit** `feat(sim): sieges starve cities, wear walls and end in surrender` (with a CHANGELOG line)

---

### Task 4: Client — attack dialog with Siege, turn news

**Files:**
- Create: `packages/client/src/ui/attackDialog.ts` (replaces `ui/assaultInfo.ts` and its test), `ui/AttackDialog.tsx` (replaces `ui/StanceDialog.tsx`), `ui/news.ts`
- Modify: `App.tsx`
- Test: `packages/client/test/attackDialog.test.ts` (moves the `assaultInfo` tests over), `test/news.test.ts`

**Interfaces:**
- Consumes: `assaultCheck`, `siegeCheck`, `effectiveWalls`, `cityFoodEaten`, `isStarving`.
- Produces `attackDialog(state, armyId, settlementId): AttackDialogInfo | null`:
  ```ts
  interface AttackDialogInfo {
    cityName: string; armyName: string
    attacker: { units: number; men: number }
    defender: { units: number; men: number } | null      // null when the city is out of sight
    walls: number                                         // effectiveWalls
    siege: { turns: number; food: number; foodPerTurn: number; wallDamage: number; starving: boolean } | null  // set when this army besieges this city
    attack: string | null       // blocked reason (assaultCheck)
    startSiege: string | null   // siegeCheck; null when allowed; not shown while besieging
    withdraw: string | null     // assaultCheck; not shown while besieging
  }
  ```
  It returns null unless `assaultCheck` passes, or the army is this city's besieger.
- `attackPrompt(state, armyId, settlementId): { open: true } | { open: false; message: string | null }` replaces `assaultPrompt`. It opens when `attackDialog` is non-null; the message rules are unchanged.
- `AttackDialog` copy. Title `Assault {city}` normally, or `Siege of {city}` when besieging.
  - **Not besieging:** buttons with hints:
    - `Attack` (`Storm the walls now`)
    - `Siege` (`Surround the city and starve it out`)
    - `Withdraw` (`Fall back with the movement left`)
  - **Besieging:** these lines, then `Attack` and `Lift siege` (`End the siege; the city keeps what it lost`):
    - `Turn {turns} of the siege`
    - `Food: {food}, eats {foodPerTurn} a season` (or `The garrison is starving`)
    - `Walls: {walls}`
  - Disabled buttons show the reason as hover text. There is no `Hold` button.
- `turnNews(before: GameState, after: GameState): string[]`, for the HUD message line:
  - `{city} surrendered.` for a city that was besieged by the player and is now the player's;
  - `{city} is starving.` for a besieged city whose food reached 0 this turn;
  - `The siege of {city} was lifted.` when a player siege disappeared and the city did not change owner.

  `App.endTurn` shows `turnNews(...).join(' ')`, or nothing.
- App wiring:
  - `Attack` dispatches `{type:'assault', armyId, settlementId}`.
  - `Siege` dispatches `{type:'siege', armyId, settlementId}`.
  - `Lift siege` dispatches `{type:'liftSiege', settlementId}`.
  - `Withdraw` is unchanged.

- [ ] **Step 1: Write failing tests.**
  - `attackDialog`:
    - `next to an enemy city: attack, siege and withdraw allowed`
    - `a besieged city shows progress to its besieger`: `turns`, `food`, `foodPerTurn`, `wallDamage` and `starving`
    - `the besieger sees progress and can lift with no movement left`: `movementLeft` 0 → non-null, with `attack === 'No movement left'`
    - `a second army sees the siege as taken`: `startSiege === 'Already under siege'`
    - the moved `assaultInfo` tests (counts, out of sight, two hexes away → null)
  - `news.test.ts`:
    - `turnNews reports a surrender`
    - `turnNews reports starvation once`
    - `turnNews reports a lifted siege`
    - `nothing to report gives []`
- [ ] **Step 2: Run** `npx -y pnpm@9.15.9 --filter client test` → FAIL.
- [ ] **Step 3: Implement**; delete `assaultInfo.ts`, `StanceDialog.tsx` and their test.
- [ ] **Step 4: Run** `npx -y pnpm@9.15.9 test` and typecheck → PASS.
- [ ] **Step 5: Commit** `feat(client): attack or siege dialog, siege news` (with a CHANGELOG line)

---

### Task 5: Client — siege lines on the map, army panel, docs

**Files:**
- Create: `packages/client/src/render/sieges.ts`, `packages/client/test/sieges.test.ts`
- Modify: `render/layers.ts`, `ui/armyInfo.ts`, `ui/ArmyPanel.tsx`, `CHANGELOG.md`, `HISTORY.md`
- Test: `test/armyInfo.test.ts`

**Interfaces:**
- Produces `visibleSieges(state): { hex: Hex; intensity: number }[]`: every city with `siege` whose hex is not `unexplored` for the player. `intensity = clamp(1 − siegeFood / siegeFoodStock, 0, 1)`, and 1 while starving.
- `layers.ts` draws, around each entry's settlement icon and above it **[Pat; look is a call]**:
  - a dashed dark-red (`0x7a1f14`) ring of radius `icon radius + 8`;
  - four small tent triangles on the ring at 45°, 135°, 225° and 315°;
  - ring alpha `0.5 + 0.5 × intensity`.
- `ArmyInfo` gains `besieging: string | null` (the city's name). The army panel shows `Besieging {city}` under the food line.

- [ ] **Step 1: Write failing tests.**
  - `visibleSieges`: a besieged city in sight is listed with its intensity (half food → 0.5, starving → 1); an `unexplored` one is not.
  - `armyInfo` `besieging names the city`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement**; add `HISTORY.md` section `2026-12-10: Milestone 3b, sieges`.
- [ ] **Step 4: Run** `npx -y pnpm@9.15.9 test` and typecheck → PASS. Then do a manual check in headless Chromium (`LD_LIBRARY_PATH=/home/paseo/chromelibs/root/usr/lib/x86_64-linux-gnu`, reading `textContent`):
  - March Legio I next to Caere: the dialog shows Attack, Siege, Withdraw and no Hold.
  - Choose Siege: the ring and tents show (screenshot), and the army panel says `Besieging Caere`.
  - End turns: food drops in the dialog, then `Caere is starving.`, then `Caere surrendered.`. Caere turns Roman.
  - Lift siege works.
  - Save and Load keep a running siege.
- [ ] **Step 5: Commit** `feat(client): siege lines on the map, besieging army` (with the HISTORY section and a CHANGELOG line)

---

## Done when

`npx -y pnpm@9.15.9 test` and typecheck pass, and the Task 5 manual check works end to end.
