# Milestone 2b — War Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Armies fight. Ordering an army onto an independent city starts an assault: the player picks a stance, a seeded battle between deployed lines resolves it, a report tells the story, and a win captures the city.

**Architecture:** Extends the 2a monorepo. New pure rules in `packages/sim`: `rng.ts` (seeded generator), `battle.ts` (deployment, exchanges, rounds, morale, behind `resolveBattle(input) → result`), `battleReport.ts` (report and story lines), `assault.ts` (the assault command and capture), `battleStats.ts` (series runner for the tester). `GameState` gains `rngSeed` (save `version` 3). A command-line tester in `packages/sim/tools/` runs battle series for tuning. The client adds a stance dialog, a battle report screen, owner colours on cities, and path previews that stop next to enemy cities.

**Tech Stack:** Node 22, pnpm 9, TypeScript 5 strict, Vite 6, Vitest 2, PixiJS 8, React 19 (unchanged), plus `tsx` 4 (sim devDependency, tester only).

**Spec:** `docs/superpowers/specs/2026-12-08-milestone-2-cities-war-design.md` (§5.4 to §5.7, the 2b parts of §5.8, and the capture rule in §5.2; parent: `2026-12-08-campaign-design.md` §5.1, §5.10). 2a is done; see `docs/superpowers/plans/2026-12-08-milestone-2a-cities-economy.md`.

## Global Constraints

- `packages/sim/src` stays pure and deterministic: no `pixi.js`, `react`, DOM, `localStorage`, `node:*`, `Math.random()` or `Date`; tsconfig `lib: ["ES2022"]`. State is plain JSON; `applyCommand` never mutates its input.
- Every random number in a battle comes from `nextRandom` seeded by `GameState.rngSeed`; each battle stores the generator's end state back into `rngSeed`. Same state and command give the same result.
- Battle resolution sits behind `resolveBattle(input: BattleInput): BattleResult` (parent spec §5.1).
- Save `version` becomes `3` (adds `rngSeed`). Version-2 saves are rejected with the existing `Unsupported save version` error. This is a call: the spec only said version 2, which 2a already used.
- At most 12 rounds (`MAX_ROUNDS = 12`); after round 12 the defender holds.
- Capture: owner changes, population becomes `floor(population × 0.85)`, garrison is destroyed, walls are kept (walls follow tier).
- Only independents defend in this milestone; there are no enemy field armies. Battles happen only through assaults.
- The attacker who loses stays on its hex (§5.7). The spec's "loser retreats one hex" (§5.5) has no case yet because no defender is a field army.
- **[Pat, 2026-12-09]** Withdraw moves the army away from the city, using up to the movement it has left. This replaces the spec's "the army stays on its hex". Withdraw is its own sim command (`withdraw`), not a battle stance. The battle `Stance` is `'attack' | 'hold'`.
- Placeholder art only. UI copy is sentence case.
- Each task that changes what a player sees adds one line to `CHANGELOG.md` under `[Unreleased]` in its own commit. Task 7 also adds a dated section to `HISTORY.md`.

## Review Focus

1. A route whose target lies beyond an enemy city must never pass through the city hex. The route goes around it, or there is no route (Task 5 `a path never passes through an enemy city`).
2. Assaulting a city with an empty garrison captures it without a fight and still gives a report (Task 3 `an empty defender loses in 0 rounds`, Task 5 `assault captures an undefended city`).
3. An attacking army destroyed in an assault is removed. The report still shows, and the client clears the selection (Task 5 `an army wiped out is removed`, Task 7 manual check).
4. A second assault in the same turn after a loss is rejected with `No movement left` (Task 5 `second assault in the same turn is rejected`).
5. A game saved and loaded before an assault gives the same battle as one that was not saved (Task 5 `rngSeed survives save and load`).

---

## File Structure

```
data/units/units.json              modified: class, combat stats, abilities
packages/sim/
  package.json                     modified: tsx devDependency, "battle" script
  src/types.ts                     modified: UnitClass, Ability*, UnitDef stats, rngSeed, assault Command, CommandResult.battle
  src/rng.ts                       nextRandom
  src/battle.ts                    constants, deploy, matchups, abilityMultiplier, exchangeKills, moraleLoss, resolveBattle
  src/battleReport.ts              BattleReport, battleReport
  src/assault.ts                   assaultCheck, assault
  src/battleStats.ts               parseArmy, runBattleSeries, formatStats
  src/movement.ts                  modified: findPath factionId, routeFor, moveArmy uses routeFor
  src/game.ts, save.ts, index.ts   modified
  tools/battle.ts                  CLI tester (not in the game build)
packages/client/src/
  preview.ts                       modified: uses routeFor
  ui/assaultInfo.ts                assaultInfo
  ui/StanceDialog.tsx, ui/BattleReportScreen.tsx
  render/layers.ts                 modified: settlement fill by owner
  App.tsx                          modified
```

---

### Task 1: Combat stats, seeded generator, state v3

**Files:**
- Modify: `packages/sim/src/types.ts`, `game.ts`, `save.ts`, `index.ts`; `data/units/units.json`
- Create: `packages/sim/src/rng.ts`
- Test: `packages/sim/test/rng.test.ts`; modify `test/game.test.ts`, `test/save.test.ts`, `test/content.test.ts`
- Modify (UnitDef literals only): `test/fixtures.ts`, `test/recruit.test.ts`, `test/economy.test.ts`, `test/city.test.ts`, `packages/client/test/{armyInfo,cityInfo,format}.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  ```ts
  type UnitClass = 'light_infantry' | 'heavy_infantry' | 'spear' | 'missile' | 'cavalry'
  interface AbilityCondition { rounds?: [number, number]; phase?: 'missile' | 'melee'; enemyClass?: UnitClass[]; terrain?: Terrain[]; flanked?: boolean }
  interface AbilityModifier { when: AbilityCondition; attack?: number; damageTaken?: number; moraleLoss?: number }
  interface Ability { id: string; name: string; /** "{unit}" is replaced by the unit name */ story: string; modifiers: AbilityModifier[] }
  // UnitDef gains (all required except the last two):
  class: UnitClass; strength: number; defense: number; charge: number; missile: number; morale: number; speed: number; causesFear?: boolean; abilities?: Ability[]
  // GameState: version: 3; rngSeed: number
  ```
- Produces (`rng.ts`): `nextRandom(seed: number): { value: number; seed: number }`, with `value` in [0, 1). Use mulberry32 on 32-bit unsigned integers.
- Produces (`game.ts`): `Scenario.seed?: number` (default 1); `createGame` sets `rngSeed` from it.
- Produces (`save.ts`): accepts only `version === 3`; requires `typeof rngSeed === 'number'`.
- `units.json` starting values (Task 6 tunes them). Columns are class, strength, defense, charge, missile, morale, speed, abilities:
  - velites missile 3/2/0/5/40/6 · hastati heavy_infantry 6/5/2/0/60/4 · legionaries heavy_infantry 7/6/2/0/70/4 testudo · equites cavalry 6/3/6/0/60/8
  - italic_levy light_infantry 4/2/1/0/40/5 · samnite_warriors light_infantry 6/3/3/0/60/5 hill_fighters · italic_horse cavalry 5/2/5/0/55/8
  - greek_peltasts missile 3/2/0/5/40/6 · greek_hoplites spear 5/7/1/0/65/3 phalanx · greek_cavalry cavalry 5/3/5/0/55/8
  - gallic_skirmishers missile 3/1/0/4/35/6 · gallic_warband light_infantry 6/2/5/0/55/5 warcry · gallic_horse cavalry 6/2/6/0/55/8
  - etruscan_levy light_infantry 4/3/1/0/40/4 · etruscan_hoplites spear 5/6/1/0/60/3 phalanx · etruscan_horse cavalry 5/3/5/0/55/8
- Abilities (inline on each unit that has one; copy is fixed):
  - `testudo` "Testudo", story `{unit} locked shields in testudo against the missiles.`; `[{when:{phase:'missile'}, damageTaken:0.3}, {when:{phase:'melee'}, attack:0.9}]`
  - `phalanx` "Phalanx", story `The {unit} phalanx held the front.`; `[{when:{phase:'melee', flanked:false}, attack:1.3, damageTaken:0.8}, {when:{flanked:true}, damageTaken:1.5}]`
  - `warcry` "Warcry", story `{unit} charged in with a great war cry.`; `[{when:{rounds:[1,1]}, attack:1.6}, {when:{rounds:[4,12]}, attack:0.85}]`
  - `hill_fighters` "Hill fighters", story `{unit} fought well on their own hills.`; `[{when:{terrain:['hills','mountains']}, attack:1.25, damageTaken:0.85}]`

- [ ] **Step 1: Write failing tests.**
  - `rng.test.ts`: `nextRandom is deterministic` (same seed gives same `{value, seed}`); `values stay in [0,1) and the seed advances` (1,000 chained calls from seed 1: each value in [0,1), no two consecutive seeds equal, mean between 0.45 and 0.55).
  - `game.test.ts`: `new game is version 3 with a seed` (`version` 3, `rngSeed` 1 by default; `seed: 42` in the scenario gives 42). Update the existing version-2 expectations.
  - `save.test.ts`: `deserialize rejects version 2 saves`; `deserialize rejects a save missing rngSeed`. The wrong-version test moves to 4.
  - `content.test.ts`: `every unit has a class and combat stats` (class is one of the five; strength, defense, morale and speed are > 0; charge and missile are ≥ 0); `abilities named in the spec exist` (legionaries have `testudo`, greek_hoplites and etruscan_hoplites have `phalanx`, gallic_warband has `warcry`, samnite_warriors have `hill_fighters`).
- [ ] **Step 2: Run** `pnpm --filter sim test` → FAIL.
- [ ] **Step 3: Implement** the types, `rng.ts`, the seed and v3 in `createGame` and `save.ts`, and the `units.json` values. Then add the new required fields to every `UnitDef` literal in the listed tests. Use a shared spread such as `const combat = { class: 'heavy_infantry', strength: 5, defense: 5, charge: 0, missile: 0, morale: 60, speed: 4 } as const`.
- [ ] **Step 4: Run** `pnpm test` and `pnpm typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(sim): unit combat stats, abilities, seeded generator, save v3`

---

### Task 2: Battle building blocks (deployment, matchups, abilities, damage, morale)

**Files:**
- Create: `packages/sim/src/battle.ts`; modify `index.ts`
- Test: `packages/sim/test/battle-parts.test.ts`

**Interfaces:**
- Consumes: Task 1 types.
- Produces (`battle.ts`):
  - `type Slot = 'left' | 'centre' | 'right' | 'missile' | 'reserve'`; `type Stance = 'attack' | 'hold'`; `type Phase = 'missile' | 'melee'`
  - Constants: `MAX_ROUNDS = 12`, `KILL_SCALE = 4`, `ROLL_SPREAD = 0.3` (roll factor `0.85 + 0.3 × roll`), `FLANK_DAMAGE = 1.3`, `STANCE_DAMAGE = { attack: 1.15, hold: 0.8 }`, `ATTACK_FIRST_ROUND = 1.25` (attacker side, round 1, stance attack), `MORALE_PER_LOSS = 1.5`, `FLANK_MORALE = 10`, `OUTNUMBERED_MORALE = 5`, `FEAR_MORALE = 5`, `ROUT_LOSS = 0.2`, `PANIC_MORALE = 15`, `WALL_DEFENSE: Record<Tier, number>` = village 0, town 2, city 3, large_city 4, metropolis 5
  - `MELEE_MATCHUP` and `MISSILE_MATCHUP`: `Partial<Record<UnitClass, Partial<Record<UnitClass, number>>>>`, default 1. Melee: spear→cavalry 1.6, cavalry→spear 0.5, cavalry→missile 1.8, cavalry→light_infantry 1.2, heavy_infantry→light_infantry 1.4, heavy_infantry→missile 1.3, light_infantry→heavy_infantry 0.8. Missile: missile→heavy_infantry 1.4, missile→spear 1.2, missile→cavalry 0.7.
  - `matchup(phase: Phase, a: UnitClass, d: UnitClass): number`
  - `deploy(units: Unit[], defs: Record<string, UnitDef>): Record<Slot, Unit[]>`: cavalry alternate left, right, left… in army order; heavy_infantry and spear go to centre; missile to missile; light_infantry to reserve. Order inside a slot follows army order.
  - `interface AbilityContext { round: number; phase: Phase; enemyClass?: UnitClass; terrain: Terrain; flanked: boolean }`
  - `abilityMultiplier(def: UnitDef, field: 'attack' | 'damageTaken' | 'moraleLoss', ctx: AbilityContext): { value: number; triggered: string[] }`. It returns the product of `field` over every modifier whose conditions all hold and that sets `field`; `triggered` holds those abilities' ids, once each. Rules: `rounds` is inclusive; `enemyClass` fails when `ctx.enemyClass` is undefined; `flanked` must equal `ctx.flanked`.
  - `interface Exchange { attacker: { def: UnitDef; men: number; flanked: boolean }; defender: { def: UnitDef; men: number; flanked: boolean }; phase: Phase; round: number; stance: Stance; attackerSide: 'attacker' | 'defender'; flank: boolean; terrain: Terrain; wallBonus: number }`. `wallBonus` is already 0 unless the defender in this exchange is the garrison.
  - `exchangeKills(x: Exchange, roll: number): { kills: number; triggered: string[] }`:
    ```
    power = phase missile ? def.missile : def.strength + (round === 1 ? def.charge : 0)
    raw = KILL_SCALE × (men/100) × power × matchup × STANCE_DAMAGE[stance]
          × (round 1 && attackerSide 'attacker' && stance 'attack' ? ATTACK_FIRST_ROUND : 1)
          × (flank ? FLANK_DAMAGE : 1) × attacker ability 'attack'
          × 10 / (10 + defense + wallBonus) × defender ability 'damageTaken' × (0.85 + 0.3 × roll)
    kills = min(defender.men, round(raw))
    ```
    Attacker abilities use the attacker's `flanked` and `enemyClass` = defender class. Defender abilities use the defender's `flanked` and `enemyClass` = attacker class. `triggered` is the merged list.
  - `moraleLoss(lost: number, startMen: number, ctx: { flanked: boolean; outnumbered: boolean; enemyFear: boolean; abilityMul: number }): number` = `(lost / startMen × 100 × MORALE_PER_LOSS + flanked·FLANK_MORALE + outnumbered·OUTNUMBERED_MORALE + enemyFear·FEAR_MORALE) × abilityMul`
  - `panicNeighbours(slot: Slot): Slot[]`: left → [left, centre], centre → [left, centre, right, missile], right → [right, centre], missile → [centre, missile], reserve → [reserve]

- [ ] **Step 1: Write failing tests** (`battle-parts.test.ts`; inline defs `heavy` strength 6 defense 5 charge 0, `cav`, `spear`, `missile`, `light`):
  - `deploy puts cavalry on alternating wings, infantry centre, missiles behind, light in reserve`: [cav1, heavy, cav2, missile, light, cav3, spear] → left [cav1, cav3], right [cav2], centre [heavy, spear], missile [missile], reserve [light]
  - `matchup values`: melee spear→cavalry 1.6, cavalry→spear 0.5, heavy→heavy 1; missile missile→heavy_infantry 1.4
  - `abilityMultiplier`: with phalanx, melee and not flanked → attack 1.3 and triggered `['phalanx']`; flanked → damageTaken 1.5 and attack 1; warcry in round 2 → attack 1 and triggered `[]`, round 5 → 0.85; hill_fighters on hills → 1.25, on plains → 1; a condition with `enemyClass` and no `ctx.enemyClass` → no match
  - `exchangeKills follows the formula`: heavy (300 men) on heavy (300 men), melee, round 2, roll 0.5, plains, no walls, no flank: hold → 38, attack → 55; round 1 attack as attacker side → 69; hold with wallBonus 5 → 29; hold with flank → 50; kills never exceed the defender's men (defender with 10 men → 10)
  - `moraleLoss`: `(30, 300, none, mul 1)` → 15; flanked and outnumbered and fear → 35; mul 0.5 with no flags → 7.5
  - `panicNeighbours` matches the table above
- [ ] **Step 2: Run** `pnpm --filter sim test battle-parts` → FAIL.
- [ ] **Step 3: Implement** the listed exports in `battle.ts`.
- [ ] **Step 4: Run** `pnpm --filter sim test` and `pnpm --filter sim typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(sim): battle deployment, matchups, abilities, damage and morale rules`

---

### Task 3: `resolveBattle` (rounds, flanking, rout, end)

**Files:**
- Modify: `packages/sim/src/battle.ts`
- Test: `packages/sim/test/battle.test.ts`

**Interfaces:**
- Consumes: Task 2 exports, `nextRandom`.
- Produces:
  ```ts
  interface BattleInput { attacker: Unit[]; defender: Unit[]; unitDefs: Record<string, UnitDef>; stance: Stance; terrain: Terrain; wallBonus: number; seed: number }
  interface UnitOutcome { unit: Unit; menAfter: number; routed: boolean }   // unit = as it entered; menAfter = after aftermath
  type BattleEvent = { round: number; side: 'attacker' | 'defender'; unitId: string } &
    ({ kind: 'flank'; slot: Slot; target: Slot } | { kind: 'rout' } | { kind: 'ability'; abilityId: string })
  interface BattleResult { winner: 'attacker' | 'defender'; endedBy: 'rout' | 'time' | 'empty'; rounds: number;
    attacker: UnitOutcome[]; defender: UnitOutcome[]; events: BattleEvent[];
    /** key `${defId}:${abilityId}` → exchanges in which it applied */ abilityTriggers: Record<string, number>; seed: number }
  resolveBattle(input: BattleInput): BattleResult
  ```
- The algorithm. Neither the signature nor the tests decide it, so it is written out here. Each unit tracks `men`, `startMen`, `morale` (from its def), `state` (fighting, routed or dead) and `slot` (from `deploy`). Iteration order is always attacker then defender; slots in the order left, centre, right, missile, reserve; units in slot order. Each exchange draws one `nextRandom`.
  0. If the defender has no units: the attacker wins, `endedBy 'empty'`, `rounds 0`, seed unchanged. (The attacker always has units; `assaultCheck` makes sure.)
  1. For each round from 1 to `MAX_ROUNDS`:
     a. **Reserve fill.** Per side, move the first fighting reserve unit into `centre` if centre has no fighting units. Then do the same for `left` if it has none while the enemy's `left` has some. Then the same for `right`. At most one unit per slot per round.
     b. **Targets.** A slot's target slot is the first in its list that has fighting enemy units. left: [left, centre, right, missile, reserve]. right: [right, centre, left, missile, reserve]. centre: [centre, left, right, missile, reserve]. missile: [centre, left, right, reserve, missile]. For left, centre and right, a target slot other than the slot itself is a **flank**; log a `flank` event the first time each side's slot flanks, using that slot's first unit. The i-th fighting unit of a slot hits `targets[i % n]` among the target slot's fighting units. A unit hit by any flank this round is `flanked`.
     c. **Missile phase.** Fighting units in `missile` with `missile > 0` run `exchangeKills` with phase `missile`. Kills are summed per target, capped at the target's men from the start of the phase, and applied after all shots.
     d. **Melee phase.** Fighting units in left, centre and right run `exchangeKills` with phase `melee`, with simultaneous application as in (c). Missile and reserve units do not strike in melee.
     e. **Morale.** Each fighting unit loses `moraleLoss(lostThisRound, startMen, {flanked, outnumbered: own fighting men < 0.5 × enemy fighting men, enemyFear: an enemy fighting unit has causesFear, abilityMul: abilityMultiplier(def,'moraleLoss',{round, phase:'melee', terrain, flanked}).value})`.
     f. **Rout.** Repeat until there is no new rout: a fighting unit with `men ≤ 0` becomes dead; one with `morale ≤ 0` becomes routed and loses `floor(men × ROUT_LOSS × (an enemy fighting unit is faster ? 2 : 1))` men. Log a `rout` event. Every fighting unit on its side in `panicNeighbours(slot)` loses `PANIC_MORALE`.
     g. **End.** If a side has no fighting units, the other side wins (both sides empty → defender), `endedBy 'rout'`.
  2. After round 12 with both sides still fighting: the defender wins, `endedBy 'time'`.
  3. **Aftermath:** `menAfter` = `floor(men / 2)` for routed units, `men` for the rest (dead → 0).
  4. Each ability id an exchange reports adds 1 to `abilityTriggers[defId:abilityId]`. The first time per unit and ability, log an `ability` event.

- [ ] **Step 1: Write failing tests** (`battle.test.ts`, inline defs and `input(o)` helper):
  - `same input and seed give the same result` (`toEqual`); `different seeds give different results` (seeds 1 to 5 do not all give equal results)
  - `does not mutate input` (deepFreeze the input)
  - `an empty defender loses in 0 rounds`: `{winner:'attacker', endedBy:'empty', rounds:0}`, seed unchanged, `events` `[]`
  - `a strong army beats a weak one`: 4 heavy (400 men) vs 1 light (100) → attacker, `endedBy 'rout'`, `rounds < 12`
  - `the defender holds after 12 rounds`: both sides of one unit with morale 9999 and strength 0.01 → `{winner:'defender', endedBy:'time', rounds:12}`
  - `a routed unit returns at half strength`: attacker unit with morale 1 → its outcome `routed: true` and `menAfter ≤ floor(startMen / 2)`
  - `a wing with no opponent flanks the centre`: attacker [cav, heavy] vs defender [heavy] → an event `{kind:'flank', side:'attacker', slot:'left', target:'centre', round:1}`
  - `rout spreads panic`: attacker [heavy] vs defender [heavy (morale 1), heavy (morale 15)] → the first is hit and routs in round 1; the second takes no losses but routs in the same round through panic (15 − 15 = 0)
  - `missile units shoot and do not melee`: attacker [missile] vs defender [heavy, morale 9999] → defender loses men; attacker missile unit is never a melee striker (with missile stat 0 the defender loses no men)
  - `ability triggers are counted once per exchange and evented once per unit`: phalanx spear vs heavy → `abilityTriggers['spear:phalanx'] > 0`, exactly one `ability` event for that unit
  - `walls reduce attacker kills`: same seed, `wallBonus` 5 vs 0 → defender loses fewer men in total
- [ ] **Step 2: Run** `pnpm --filter sim test battle` → FAIL.
- [ ] **Step 3: Implement** `resolveBattle` as described.
- [ ] **Step 4: Run** `pnpm --filter sim test` and typecheck → PASS.
- [ ] **Step 5: Commit** `feat(sim): resolveBattle with rounds, flanking, rout and panic`

---

### Task 4: Battle report and story

**Files:**
- Create: `packages/sim/src/battleReport.ts`; modify `index.ts`
- Test: `packages/sim/test/battleReport.test.ts`

**Interfaces:**
- Consumes: `BattleInput`, `BattleResult` (Task 3).
- Produces:
  ```ts
  interface BattleReport { title: string; winner: 'attacker' | 'defender'; rounds: number; lines: string[];
    sides: { name: string; units: { name: string; before: number; after: number; routed: boolean }[] }[];  // [attacker, defender]
    abilities: { name: string; unitName: string; count: number }[] }
  battleReport(input: BattleInput, result: BattleResult, names: { attacker: string; defender: string; place: string }): BattleReport
  ```
- Copy (exact). The title is `Victory at {place}` if the attacker wins, else `Defeat at {place}`. Event lines, in event order:
  - flank: `{unit} broke through on the {slot} and turned on the {target}.` (`missile` reads `archers`, `reserve` reads `reserve`)
  - rout: `{unit} broke and fled.`
  - ability: the ability's `story` with `{unit}` replaced
  - The ending line is always last. `endedBy 'empty'`: `{place} opened its gates.` Attacker wins: `{attacker} took {place}.` `endedBy 'time'`: `{place} held out.` Otherwise: `{attacker} was driven back from {place}.`
  - At most 6 lines: the first 5 event lines plus the ending line.
- `abilities`: one row per `abilityTriggers` key, with the ability and unit names from `unitDefs`, ordered by count descending.

- [ ] **Step 1: Write failing tests** with hand-built `BattleResult`s, so the report does not depend on battle balance:
  - `title and ending for each outcome`: four results (`empty`, attacker win, `time`, attacker routed) → the four titles and ending lines above, for names `{attacker:'Legio I', defender:'Garrison', place:'Ariminum'}`
  - `event lines use unit names`: flank event for a `gallic_horse` unit on `left` → `Gallic horse broke through on the left and turned on the centre.`; rout → `Hastati broke and fled.`; warcry ability → `Gallic warband charged in with a great war cry.`
  - `at most six lines, ending last`: 9 events → 6 lines, the last is the ending
  - `sides list men before and after`: rows match outcomes (before = `unit.men`, after = `menAfter`, routed)
  - `abilities ordered by count`
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `battleReport`.
- [ ] **Step 4: Run** `pnpm --filter sim test` → PASS.
- [ ] **Step 5: Commit** `feat(sim): battle report with story lines`

---

### Task 5: Assaults, withdrawing and capturing cities

**Files:**
- Create: `packages/sim/src/assault.ts`
- Modify: `movement.ts`, `types.ts` (Command, CommandResult), `game.ts` (dispatcher), `index.ts`
- Test: `packages/sim/test/assault.test.ts`; add to `test/movement.test.ts`

**Interfaces:**
- Consumes: `resolveBattle`, `WALL_DEFENSE`, `battleReport`, `tierOf`, `updateAllFog`, `moveCost`, `neighbors`, `hexDistance`, `updateFog`.
- Produces (`movement.ts`):
  - `findPath(state, from, to, factionId?: string)`: when `factionId` is given, a settlement hex owned by another faction is impassable unless it is `to`.
  - `routeFor(state: GameState, armyId: string, to: Hex): { path: Hex[]; cost: number } | null`: `findPath` with the army's faction. If `to` is a foreign settlement, drop the last step and its cost.
  - `moveArmy` uses `routeFor`. An empty route toward a foreign settlement (the army is already next to it) returns `ok: true` with the state unchanged.
- Produces (`types.ts`): `Command` gains `{ type: 'assault'; armyId: string; settlementId: string; stance: Stance }` and `{ type: 'withdraw'; armyId: string; settlementId: string }`. The ok variant of `CommandResult` gains `battle?: BattleReport`.
- Produces (`assault.ts`):
  - `assaultCheck(state, armyId, settlementId): string | null`. It returns the first that fails, in order: `'No such army'`, `'Not your army'` (army faction ≠ player), `'No such city'`, `'Already yours'`, `'Not next to the city'` (`hexDistance ≠ 1`), `'No units'`, `'No movement left'`.
  - `assault(state, armyId, settlementId, stance): CommandResult`. On a failed check it returns `{ok:false, state, error}`. Otherwise it calls `resolveBattle({attacker: army.units, defender: city.garrison, unitDefs, stance, terrain: city hex cell terrain, wallBonus: WALL_DEFENSE[tierOf(population)], seed: state.rngSeed})`. Then:
    - `rngSeed` = `result.seed`.
    - The army's units become the attacker outcomes with `menAfter > 0` (`men = menAfter`). Its `movementLeft` becomes 0. An army with no units left is removed.
    - Attacker wins: the city's owner becomes the army's faction, its population becomes `floor(p × 0.85)`, its garrison becomes `[]`, and the surviving army moves onto the city hex.
    - Defender wins: the garrison becomes the defender outcomes with `menAfter > 0`.
    - Then `updateAllFog`. The result carries `battle: battleReport(input, result, {attacker: army.name, defender: 'Garrison of ' + city.name, place: city.name})`.
  - `withdraw(state, armyId, settlementId): CommandResult`. It is allowed only when `assaultCheck` is `null`; otherwise it returns that error. The army steps away one hex at a time:
    - A step must go to a neighbour (in `neighbors()` order) with a non-null `moveCost`, with cost ≤ `movementLeft`, with `hexDistance` to the city greater than the current hex's, and that is not a settlement of another faction.
    - Take the cheapest step; on a tie, take the first in `neighbors()` order. Subtract its cost from `movementLeft`, then look for the next step.
    - Stop when no step qualifies. Any leftover movement stays.
    - If not even the first step qualifies, return `'Nowhere to withdraw'` with the state unchanged.
    - Update fog once at the end. No battle runs and `rngSeed` is unchanged.

- [ ] **Step 1: Write failing tests** (inline map: one row `'.......'`, player city `rome` at col 0, independent `gal` at col 3 (town, pop 3000), army `legio` at col 2; inline defs including a strong `heavy` and a weak `levy`):
  - `movement.test.ts` `moving onto an enemy city stops next to it`: army at col 0 ordered to col 3 ends at col 2, and `planPreview`-style `routeFor` has `path.length` 2
  - `movement.test.ts` `a path never passes through an enemy city`: single-row map, army at col 2 ordered to col 5 → `"Can't reach there"`; on a two-row map the route goes around (no path hex equals the city hex)
  - `assault captures an undefended city`: garrison `[]` (give `gal`'s faction a culture with no unit defs) → ok, owner `romans`, population 2550, garrison `[]`, army on the city hex with `movementLeft` 0, `battle.lines` last is `Gal opened its gates.`
  - `winning an assault captures the city`: 4 heavy vs 1 levy → owner `romans`, population `floor(3000 × 0.85)`, army on the city hex, `rngSeed` changed, `battle.title` `Victory at Gal`
  - `losing an assault leaves the army on its hex`: 1 levy vs 4 heavy with walls → owner unchanged, army at col 2, `movementLeft` 0, garrison men ≤ before, `battle.title` `Defeat at Gal`
  - `an army wiped out is removed`: attacker 1 unit of 1 man → `armies.legio` undefined, `battle` present
  - `assault rejects bad orders`: each `assaultCheck` error string, with state unchanged (including `'Already yours'` against `rome` and `'Not next to the city'` from col 0)
  - `second assault in the same turn is rejected`: a lost assault then a repeat → `'No movement left'`
  - `rngSeed survives save and load`: `assault(deserialize(serialize(s)).state, …)` equals `assault(s, …)`
  - `assault does not mutate input`
  - `a captured city pays tax to Rome`: after capture, `seasonIncome` grows by `taxFor(new population, season)`
  - `withdraw moves away with the movement left`: army at col 2 with 24 movement on plains (cost 4) → ends at col 0 with `movementLeft` 16 (it stops at col 0, the map edge). Garrison and `rngSeed` are unchanged.
  - `withdraw stops when the next step costs too much`: `movementLeft` 6 → one step to col 1, `movementLeft` 2
  - `withdraw never moves toward or into a city`: on a two-row map, every hex on the way is strictly farther from `gal` than the one before it, and none is a foreign settlement
  - `withdraw with nowhere to go`: an army boxed in by water and the city → `'Nowhere to withdraw'`, state unchanged
  - `withdraw rejects bad orders`: `'Not next to the city'` from col 0; `'No movement left'` with `movementLeft` 0
- [ ] **Step 2: Run** `pnpm --filter sim test` → FAIL.
- [ ] **Step 3: Implement** the movement changes, `assault.ts`, and the dispatcher case.
- [ ] **Step 4: Run** `pnpm test` and `pnpm typecheck` → PASS (client tests included).
- [ ] **Step 5: Commit** `feat(sim): assault and withdraw from independent cities, capture on victory` (with a CHANGELOG line)

---

### Task 6: Battle tester and balance

**Files:**
- Create: `packages/sim/src/battleStats.ts`, `packages/sim/tools/battle.ts`, `packages/sim/test/battleStats.test.ts`, `packages/sim/test/balance.test.ts`
- Modify: `packages/sim/package.json` (devDependency `"tsx": "4"`, script `"battle": "tsx tools/battle.ts"`), `index.ts`, `data/units/units.json` (tuning)

**Interfaces:**
- Consumes: `resolveBattle`.
- Produces (`battleStats.ts`):
  - `parseArmy(spec: string, defs: Record<string, UnitDef>): Unit[]`: `"hastati:2,velites"` → 3 units with ids `t1..t3` and `men` from each def. An unknown id throws `Unknown unit: <id>`.
  - `interface SeriesStats { runs: number; attackerWins: number; avgRounds: number; lossPct: { attacker: Record<string, number>; defender: Record<string, number> }; abilityBattles: Record<string, number> }`. `lossPct` is keyed by defId: the average over runs of `(before − after) / before × 100` over that def's units. `abilityBattles` counts battles in which each `defId:abilityId` triggered at least once.
  - `runBattleSeries(input: Omit<BattleInput, 'seed'>, runs: number, baseSeed: number): SeriesStats` (run i uses seed `baseSeed + i`)
  - `formatStats(s: SeriesStats, defs): string`, with lines in this form:
    ```
    Attacker wins 312 of 500 (62.4%), average 7.1 rounds
    Attacker losses: Hastati 34.2%, Velites 51.0%
    Defender losses: Gallic warband 71.5%, Gallic skirmishers 80.1%
    Abilities: Warcry (Gallic warband) in 500 battles
    ```
- CLI: `pnpm --filter sim battle --attacker hastati:2,velites --defender gallic_warband:2 [--runs 500] [--seed 1] [--stance attack|hold] [--terrain plains] [--walls town]`. It reads `data/units/units.json` relative to the file's `import.meta.url` with `node:fs`, prints `formatStats`, and exits 1 with a usage line on bad flags. `tools/` stays outside `tsconfig` `include`, like `test/`.
- Balance targets for `balance.test.ts`. Each uses the real `units.json`, 200 runs, seed 1, stance attack, plains and no walls unless stated:
  1. Spears beat cavalry: `italic_horse:2` vs `greek_hoplites:2` → attacker wins ≤ 25%
  2. Cavalry runs down missiles: `equites:2` vs `greek_peltasts:3` → attacker wins ≥ 75%
  3. Heavy grinds light: `legionaries:2` vs `italic_levy:3` → attacker wins ≥ 80%
  4. Missiles wear down heavy infantry, and testudo resists them: `hastati:2` vs `gallic_skirmishers:4` → hastati average loss ≥ 15%; `legionaries:2` vs the same → legionaries lose less than hastati did
  5. Stance matters: Legio I (`velites,hastati:2`) vs Ariminum's garrison (from `createGame` on the real scenario), walls `town`. With attack, the summed average losses of both sides are greater than with hold.
  6. Choosing a target is a real decision: Legio I vs each Italian independent town's garrison (owners etruscans, samnites, gauls, greek_cities, messapians; tier town; walls town) wins 40–95%. Legio I vs Capua's garrison (walls large_city) wins ≤ 30%. `velites,hastati:2,legionaries:2,equites` vs Capua's garrison wins ≥ 50%.

- [ ] **Step 1: Write failing tests.** `battleStats.test.ts`: `parseArmy` builds units and rejects unknown ids; `runBattleSeries` is deterministic and its counts add up (`attackerWins ≤ runs`, each loss % in [0,100]); `formatStats` matches the format above for a hand-built `SeriesStats`. `balance.test.ts`: targets 1 to 6.
- [ ] **Step 2: Run** `pnpm --filter sim test` → FAIL.
- [ ] **Step 3: Implement** `battleStats.ts` and `tools/battle.ts`; run `pnpm install` for `tsx`.
- [ ] **Step 4: Tune.** Run `pnpm --filter sim battle …` for each failing target. Adjust `units.json` stats and ability values until `balance.test.ts` passes. Change the Task 2 constants only if unit stats cannot reach a target; if you do, update the `exchangeKills` and `moraleLoss` expectations in the same commit and say why in the commit message.
- [ ] **Step 5: Run** `pnpm test` and `pnpm typecheck` → PASS. `pnpm --filter sim battle --attacker velites,hastati:2 --defender gallic_skirmishers,gallic_warband --walls town` prints the four lines.
- [ ] **Step 6: Commit** `feat(sim): battle tester and balance targets`

---

### Task 7: Client — stance dialog, battle report, owner colours

**Files:**
- Create: `packages/client/src/ui/assaultInfo.ts`, `ui/StanceDialog.tsx`, `ui/BattleReportScreen.tsx`
- Modify: `preview.ts`, `render/layers.ts`, `App.tsx`, `CHANGELOG.md`, `HISTORY.md`
- Test: `packages/client/test/assaultInfo.test.ts`; add to `test/preview.test.ts`

**Interfaces:**
- Consumes: `routeFor`, `assaultCheck`, `BattleReport`, `Stance` (sim).
- Produces:
  - `assaultInfo(state, armyId, settlementId): { cityName: string; armyName: string; attacker: { units: number; men: number }; defender: { units: number; men: number } | null; walls: boolean } | null`. It is `null` when `assaultCheck` fails. `defender` is `null` unless the city hex is `visible` in the player's fog.
  - `planPreview` uses `routeFor`, so the preview to an enemy city stops next to it.
  - `layers.ts`: the settlement fill uses `FACTION_COLORS[s.factionId]` (fallback to the current settlement colour), so a captured city changes colour.
  - `StanceDialog` (centred modal, parchment style). Title `Assault {city}`. Lines: `{army}: {n} units, {men} men`; `Garrison: {n} units, {men} men` plus `, walls` when `walls` is true; or `Garrison: unknown`. Buttons with hint text: `Attack` (`Charge hard: more losses on both sides`), `Hold` (`Fight carefully: fewer losses, harder to break them`), `Withdraw` (`Fall back with the movement left`).
  - `BattleReportScreen` (centred modal). It shows the title, the story lines, a table per side (unit, `before → after`, `routed`), and `Abilities: {name} ({unit})…` when any triggered. It has one `Continue` button.
- App behaviour: with an army selected, clicking a foreign settlement dispatches `moveArmy` to it. If `assaultCheck` on the new state is `null`, open the stance dialog. Otherwise show the move error, or nothing. `Attack`/`Hold` dispatch `{type:'assault', armyId, settlementId, stance}`, close the dialog and open the report from `result.battle`. If the army no longer exists, deselect it. `Withdraw` dispatches `{type:'withdraw', armyId, settlementId}`, closes the dialog, and shows any error on the HUD message line. Esc and right-click close the dialog with no command (the army stays next to the city). While the dialog or report is open, Enter does not end the turn. Esc or `Continue` closes the report.

- [ ] **Step 1: Write failing tests.** `assaultInfo`: an army next to an independent city gives counts for both sides and `walls: true` for a town; when the city hex is `explored` (set the fog by hand), `defender` is `null`; an army two hexes away gives `null`. `preview.test.ts` `preview to an enemy city stops next to it`: `path` ends on the hex next to the city.
- [ ] **Step 2: Run** `pnpm --filter client test` → FAIL.
- [ ] **Step 3: Implement** the helper, the two components, owner colours, and the App wiring.
- [ ] **Step 4: Run** `pnpm test` and `pnpm typecheck` → PASS. Manual check in a browser or headless Chrome:
  - March Legio I toward the nearest Etruscan town. The preview stops next to it.
  - The stance dialog shows both sides. Choose Attack. The report shows story lines and casualties.
  - On a win, the city takes Rome's colour, and its panel offers Roman recruits.
  - Order a second assault after a loss: the HUD shows `No movement left`.
  - Withdraw: the army falls back away from the city and its movement drops. With little movement left it moves one hex or shows `Nowhere to withdraw`.
  - Lose an army completely: the report shows and the selection clears.
  - Save and Load still work.
- [ ] **Step 5: Commit** `feat(client): stance dialog, battle report, captured cities change colour`, with a `HISTORY.md` section for plan 2b and the `CHANGELOG.md` line.

---

## Done when

`pnpm test` and `pnpm typecheck` pass, the Task 6 balance targets hold, the tester CLI prints a summary, and the Task 7 manual check works end to end.
