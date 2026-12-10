import { test, expect } from 'vitest'
import { createGame } from '../src/game'
import { parseMap } from '../src/map/parse'
import { offsetToAxial as at } from '../src/hex'
import { armyMovement, expectedFoodCost, foodCap, foodEaten, followerTotal, trainCapacity } from '../src/supply'
import type { Army, GameState, SupplyRules } from '../src/types'

const rules: SupplyRules = {
  terrainFood: { water: 0, plains: 6, forest: 3, hills: 3, marsh: 2, mountains: 1 },
  followers: [{ id: 'a', name: 'A', gold: 100, upkeep: 10, effect: { capacity: 10 } }],
}
const factions = [{ id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true }]
const game = (): GameState => createGame(parseMap('........~\n', [
  { id: 'rome', name: 'Rome', col: 0, row: 0, factionId: 'romans', population: 5000 },
], []), { playerFactionId: 'romans', factions, armies: [{ id: 'x', name: 'X', factionId: 'romans', col: 4, row: 0 }] }, [], rules)
const withFollowers = (s: GameState, followers: string[]): Army => ({ ...s.armies.x!, train: { food: 0, followers } })

test('foodCap doubles near settlements', () => {
  const s = game()
  expect(foodCap(s, at(1, 0))).toBe(12)
  expect(foodCap(s, at(3, 0))).toBe(6)
  expect(foodCap(s, at(8, 0))).toBe(0)
  expect(foodCap(s, { q: 99, r: 99 })).toBe(0)
})

test('followerTotal halves each repeat', () => {
  const s = game()
  const army = withFollowers(s, ['a', 'a', 'a'])
  expect(followerTotal(s, army, 'capacity')).toBe(17.5)
  expect(trainCapacity(s, army)).toBe(37)
})

test('armyMovement drops 2 per group', () => {
  const s = game()
  expect(armyMovement(withFollowers(s, []))).toBe(24)
  expect(armyMovement(withFollowers(s, ['a', 'a', 'a']))).toBe(18)
})

test('foodEaten rounds up per 100 men', () => {
  const s = game()
  const men = (n: number): Army => ({ ...s.armies.x!, units: [{ id: 'u', defId: 'd', men: n }] })
  expect(foodEaten(men(600))).toBe(6)
  expect(foodEaten(men(601))).toBe(7)
  expect(foodEaten(men(0))).toBe(0)
})

// --- Task 2: the season's supply step ---
import { applyCommand } from '../src/game'
import { seasonIncome, seasonUpkeep } from '../src/economy'
import { taxFor } from '../src/city'
import { hexKey } from '../src/hex'
import { COMBAT } from './fixtures'
import type { UnitDef } from '../src/types'

const foot: UnitDef = { id: 'foot', name: 'Foot', culture: 'roman', men: 300, gold: 1, upkeep: 0, minTier: 'village', ...COMBAT }
const season2: SupplyRules = { ...rules, followers: [...rules.followers, { id: 'smiths', name: 'Smiths', gold: 1, upkeep: 20, effect: { heal: 0.1 } }] }
/** One row of plains; player city (pop `pop`) at col 0; army `x` of two 300-man units at `col`. */
function home(o: { treasury?: number; col?: number; pop?: number } = {}): GameState {
  return createGame(parseMap('..........\n', [
    { id: 'rome', name: 'Rome', col: 0, row: 0, factionId: 'romans', population: o.pop ?? 100 },
  ], []), {
    playerFactionId: 'romans', treasury: o.treasury ?? 1000, factions,
    armies: [{ id: 'x', name: 'X', factionId: 'romans', col: o.col ?? 1, row: 0, units: ['foot', 'foot'] }],
  }, [foot], season2)
}
const endTurn = (s: GameState) => {
  const r = applyCommand(s, { type: 'endTurn' })
  if (!r.ok) throw new Error(r.error)
  return r.state
}
const setArmy = (s: GameState, o: Partial<Army>): GameState => ({ ...s, armies: { ...s.armies, x: { ...s.armies.x!, ...o } } })

test('an army eats every season', () => {
  const s = home()
  const n = endTurn(s)
  expect(n.armies.x!.train.food).toBe(20)
  expect(n.treasury).toBe(1000 + 2 - 30)
})

test('an army away from home does not refill', () => {
  const n = endTurn(home({ col: 5 }))
  expect(n.armies.x!.train.food).toBe(14)
  expect(n.treasury).toBe(1002)
})

test('refill buys only what the treasury can pay', () => {
  const n = endTurn(home({ treasury: 10 }))
  expect(n.armies.x!.train.food).toBe(16)
  expect(n.treasury).toBe(2)
  expect(n.armies.x!.units.map(u => u.men)).toEqual([300, 300])
})

test('starvation removes emptied units and armies', () => {
  const s = setArmy(home({ col: 5 }), { train: { food: 0, followers: [] }, units: [{ id: 'a', defId: 'foot', men: 300 }, { id: 'b', defId: 'foot', men: 5 }] })
  expect(endTurn(s).armies.x!.units.map(u => u.men)).toEqual([270, 4])
  const lone = setArmy(home({ col: 5 }), { train: { food: 0, followers: [] }, units: [{ id: 'a', defId: 'foot', men: 1 }] })
  expect(endTurn(lone).armies.x).toBeUndefined()
  const mixed = setArmy(home({ col: 5 }), { train: { food: 0, followers: [] }, units: [{ id: 'a', defId: 'foot', men: 1 }, { id: 'b', defId: 'foot', men: 100 }] })
  expect(endTurn(mixed).armies.x!.units.map(u => u.id)).toEqual(['b'])
})

test('smiths heal wounded units', () => {
  const s = setArmy(home({ col: 5 }), { train: { food: 20, followers: ['smiths'] }, units: [{ id: 'a', defId: 'foot', men: 100 }, { id: 'b', defId: 'foot', men: 295 }] })
  expect(endTurn(s).armies.x!.units.map(u => u.men)).toEqual([130, 300])
})

test('food regrows by a quarter of the cap, none in winter', () => {
  const k = hexKey(at(8, 0))
  const s = { ...home(), food: { ...home().food, [k]: 0 } }
  expect(endTurn(s).food[k]).toBe(2)
  expect(endTurn({ ...s, season: 'winter' }).food[k]).toBe(0)
})

test('a scar clears when the hex is back at its cap', () => {
  const near = hexKey(at(7, 0)), bare = hexKey(at(8, 0))
  const s = { ...home(), food: { ...home().food, [near]: 5, [bare]: 0 }, scars: { [near]: 'foraged' as const, [bare]: 'foraged' as const } }
  expect(endTurn(s).scars).toEqual({ [bare]: 'foraged' })
})

test('follower upkeep is charged', () => {
  const s = home()
  expect(seasonUpkeep(setArmy(s, { train: { food: 20, followers: ['smiths'] } }))).toBe(seasonUpkeep(s) + 20)
})

test('a ravaged city pays reduced tax to its new owner', () => {
  const s = home({ pop: 10000 })
  const marked = { ...s, map: { ...s.map, settlements: s.map.settlements.map(c => ({ ...c, ravagedUntil: 4 })) } }
  expect(seasonIncome(marked)).toBe(taxFor(10000, 'spring') / 2)
  expect(seasonIncome({ ...marked, turn: 4 })).toBe(taxFor(10000, 'spring'))
})

test('ravaged and foraged cities grow half as fast', () => {
  const s = home({ pop: 10000, col: 5 })
  const mark = (o: object) => ({ ...s, map: { ...s.map, settlements: s.map.settlements.map(c => ({ ...c, ...o })) } })
  expect(endTurn(s).map.settlements[0]!.population).toBe(10080)
  expect(endTurn(mark({ ravagedUntil: 4 })).map.settlements[0]!.population).toBe(10040)
  expect(endTurn(mark({ foragedUntil: 2 })).map.settlements[0]!.population).toBe(10040)
})

test('an army at home with an empty train buys food before it eats', () => {
  const n = endTurn(setArmy(home(), { train: { food: 0, followers: [] } }))
  expect(n.armies.x!.units.map(u => u.men)).toEqual([300, 300])
  expect(n.armies.x!.train.food).toBe(20)
  expect(n.treasury).toBe(1002 - (20 + 6) * 5)
})

test('smiths do not heal a starving army', () => {
  const s = setArmy(home({ col: 5 }), { train: { food: 0, followers: ['smiths'] } })
  expect(endTurn(s).armies.x!.units.map(u => u.men)).toEqual([270, 270])
})

test('the train records what it bought last season', () => {
  expect(endTurn(home()).armies.x!.train.bought).toBe(6)
  expect(endTurn(home({ col: 5 })).armies.x!.train.bought).toBe(0)
})

test('expectedFoodCost prices next season food for armies at home', () => {
  const s = home()
  expect(expectedFoodCost(s)).toBe(6 * 5)
  expect(expectedFoodCost(setArmy(s, { train: { food: 4, followers: [] } }))).toBe((20 - 4 + 6) * 5)
  expect(expectedFoodCost(home({ col: 5 }))).toBe(0)
})
