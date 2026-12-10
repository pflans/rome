import { test, expect } from 'vitest'
import { createGame } from '../src/game'
import { parseMap } from '../src/map/parse'
import { hexesInRange, hexKey } from '../src/hex'
import { cityFoodEaten, effectiveWalls, fullGarrisonMen, siegeFoodStock } from '../src/siege'
import type { GameState, Settlement, UnitDef } from '../src/types'
import { COMBAT } from './fixtures'

export const gallic: UnitDef[] = [
  { id: 'ga', name: 'Ga', culture: 'gallic', men: 200, gold: 1, upkeep: 1, minTier: 'village', ...COMBAT },
  { id: 'gb', name: 'Gb', culture: 'gallic', men: 300, gold: 1, upkeep: 1, minTier: 'village', ...COMBAT },
  { id: 'gc', name: 'Gc', culture: 'gallic', men: 150, gold: 1, upkeep: 1, minTier: 'village', ...COMBAT },
  { id: 'heavy', name: 'Heavy', culture: 'roman', men: 400, gold: 1, upkeep: 0, minTier: 'village', ...COMBAT, strength: 8, defense: 6, morale: 80 },
  { id: 'stub', name: 'Stub', culture: 'none', men: 300, gold: 1, upkeep: 0, minTier: 'village', ...COMBAT, strength: 1, morale: 9999 },
]
export const siegeFactions = [
  { id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true },
  { id: 'gauls', name: 'Gauls', culture: 'gallic', isPlayer: false },
]
/** 7×5 plains. Gallic town `gal` (pop 3000, garrison 650 men) at (4,2); Roman `rome` at (0,2); army `legio` (two heavies) at `armyAt`. */
export function siegeGame(armyAt: [number, number] = [3, 2]): GameState {
  return createGame(parseMap('.......\n'.repeat(5), [
    { id: 'rome', name: 'Rome', col: 0, row: 2, factionId: 'romans', population: 3000 },
    { id: 'gal', name: 'Gal', col: 4, row: 2, factionId: 'gauls', population: 3000 },
  ], []), {
    playerFactionId: 'romans', treasury: 1000, factions: siegeFactions,
    armies: [{ id: 'legio', name: 'Legio', factionId: 'romans', col: armyAt[0], row: armyAt[1], units: ['heavy', 'heavy'] }],
  }, gallic)
}
export const galOf = (s: GameState): Settlement => s.map.settlements.find(c => c.id === 'gal')!
export const withGal = (s: GameState, o: Partial<Settlement>): GameState =>
  ({ ...s, map: { ...s.map, settlements: s.map.settlements.map(c => (c.id === 'gal' ? { ...c, ...o } : c)) } })

test('siegeFoodStock reads the ring and the population', () => {
  const s = siegeGame()
  expect(siegeFoodStock(s, galOf(s))).toBe(Math.floor(0.5 * 84) + 6)
  const bare = { ...s, food: { ...s.food } }
  for (const h of hexesInRange(galOf(s).hex, 1)) bare.food[hexKey(h)] = 0
  expect(siegeFoodStock(bare, galOf(bare))).toBe(6)
})

test('cityFoodEaten', () => {
  const s = siegeGame()
  expect(galOf(s).garrison.reduce((t, u) => t + u.men, 0)).toBe(650)
  expect(cityFoodEaten(s, galOf(s))).toBe(10)
})

test('effectiveWalls', () => {
  const s = siegeGame()
  expect(effectiveWalls(s, galOf(s))).toBe(2)
  expect(effectiveWalls(withGal(s, { wallDamage: 1.5 }), galOf(withGal(s, { wallDamage: 1.5 })))).toBe(0.5)
  expect(effectiveWalls(withGal(s, { wallDamage: 5 }), galOf(withGal(s, { wallDamage: 5 })))).toBe(0)
})

test('fullGarrisonMen sums the full garrison for the tier', () => {
  const s = siegeGame()
  const hurt = withGal(s, { garrison: [{ id: 'z', defId: 'ga', men: 10 }] })
  expect(fullGarrisonMen(hurt, galOf(hurt))).toBe(650)
})

// --- Task 2: Siege and Lift siege ---
import { applyCommand } from '../src/game'
import type { Command, CommandResult } from '../src/types'
import { offsetToAxial as at } from '../src/hex'

const run = (s: GameState, cmd: Command) => applyCommand(s, cmd)
const ok = (r: CommandResult) => { if (!r.ok) throw new Error(r.error); return r.state }
const besiege: Command = { type: 'siege', armyId: 'legio', settlementId: 'gal' }

test("siege starts a siege and ends the army's movement", () => {
  const n = ok(run(siegeGame(), besiege))
  expect(galOf(n).siege).toEqual({ armyId: 'legio', turns: 0 })
  expect(galOf(n).siegeFood).toBe(48)
  expect(n.armies.legio!.movementLeft).toBe(0)
})

test('a new siege keeps food and wall damage from the last one', () => {
  const n = ok(run(withGal(siegeGame(), { siegeFood: 12, wallDamage: 1 }), besiege))
  expect(galOf(n)).toMatchObject({ siegeFood: 12, wallDamage: 1 })
})

test('siege rejects bad orders', () => {
  const s = siegeGame()
  const cases: [GameState, Command, string][] = [
    [siegeGame([1, 2]), besiege, 'Not next to the city'],
    [{ ...s, armies: { legio: { ...s.armies.legio!, movementLeft: 0 } } }, besiege, 'No movement left'],
    [s, { type: 'siege', armyId: 'legio', settlementId: 'rome' }, 'Already yours'],
    [withGal(s, { siege: { armyId: 'other', turns: 2 } }), besiege, 'Already under siege'],
  ]
  for (const [state, cmd, error] of cases) {
    const r = run(state, cmd)
    expect(r.ok ? null : r.error).toBe(error)
    expect(r.state).toBe(state)
  }
})

test('lift siege keeps progress', () => {
  const going = withGal(ok(run(siegeGame(), besiege)), { siegeFood: 20, wallDamage: 1.5 })
  const n = ok(run(going, { type: 'liftSiege', settlementId: 'gal' }))
  expect(galOf(n).siege).toBeUndefined()
  expect(galOf(n)).toMatchObject({ siegeFood: 20, wallDamage: 1.5 })
  const r = run(n, { type: 'liftSiege', settlementId: 'gal' })
  expect(r.ok ? null : r.error).toBe('Not under siege')
  const theirs = withGal(siegeGame(), { siege: { armyId: 'nope', turns: 1 } })
  const t = run(theirs, { type: 'liftSiege', settlementId: 'gal' })
  expect(t.ok ? null : t.error).toBe('Not your siege')
})

test('moving a besieging army lifts its siege', () => {
  const going = ok(run(siegeGame(), besiege))
  const rested = { ...going, armies: { legio: { ...going.armies.legio!, movementLeft: 24 } } }
  const n = ok(run(rested, { type: 'moveArmy', armyId: 'legio', to: at(2, 2) }))
  expect(galOf(n).siege).toBeUndefined()
  expect(galOf(n).siegeFood).toBe(48)
})

test('capturing a besieged city ends the siege', () => {
  const going = ok(run(siegeGame(), besiege))
  const ready = withGal({ ...going, armies: { legio: { ...going.armies.legio!, movementLeft: 24 } } }, { garrison: [] })
  const n = ok(run(ready, { type: 'assault', armyId: 'legio', settlementId: 'gal' }))
  expect(galOf(n).factionId).toBe('romans')
  expect(galOf(n).siege).toBeUndefined()
})

test('an assault uses damaged walls', () => {
  const s = siegeGame()
  const stubborn = withGal({ ...s, armies: { legio: { ...s.armies.legio!, units: [{ id: 'a1', defId: 'stub', men: 300 }] } } },
    { garrison: [{ id: 'g1', defId: 'stub', men: 300 }] })
  const lost = (state: GameState) => {
    const r = run(state, { type: 'assault', armyId: 'legio', settlementId: 'gal' })
    if (!r.ok) throw new Error(r.error)
    expect(r.battle!.rounds).toBe(12)
    return 300 - galOf(r.state).garrison[0]!.men
  }
  expect(lost(withGal(stubborn, { wallDamage: 2 }))).toBeGreaterThan(lost(stubborn))
})

// --- Task 3: the season's siege step ---
const endTurn = (s: GameState) => ok(run(s, { type: 'endTurn' }))
const men = (s: GameState) => galOf(s).garrison.reduce((t, u) => t + u.men, 0)
const besieged = (o: Partial<Settlement> = {}) => withGal(ok(run(siegeGame(), besiege)), o)

test('the food clock drains and then the garrison starves', () => {
  const t1 = endTurn(besieged({ siegeFood: 15 }))
  expect(galOf(t1).siegeFood).toBe(5)
  expect(galOf(t1).siege!.turns).toBe(1)
  const t2 = endTurn(t1)
  expect(galOf(t2).siegeFood).toBe(0)
  expect(men(t2)).toBe(650)
  const t3 = endTurn(t2)
  expect(men(t3)).toBe(180 + 270 + 135)
})

test('walls wear down, faster with sappers', () => {
  expect(galOf(endTurn(besieged())).wallDamage).toBe(0.25)
  const s = besieged()
  const withSappers: GameState = {
    ...s,
    supply: { ...s.supply, followers: { sappers: { id: 'sappers', name: 'Sappers', gold: 1, upkeep: 0, effect: { siegeWork: 1 } } } },
    armies: { legio: { ...s.armies.legio!, train: { ...s.armies.legio!.train, followers: ['sappers'] } } },
  }
  expect(galOf(endTurn(withSappers)).wallDamage).toBe(0.75)
  expect(galOf(endTurn(withGal(withSappers, { wallDamage: 1.9 }))).wallDamage).toBe(2)
})

test('a starving city with a weak garrison surrenders', () => {
  const n = endTurn(besieged({ siegeFood: 0, garrison: [{ id: 'g', defId: 'gb', men: 260 }] }))
  expect(galOf(n)).toMatchObject({ factionId: 'romans', population: 2550, garrison: [] })
  expect(galOf(n).siege).toBeUndefined()
  expect(n.armies.legio!.hex).toEqual(galOf(n).hex)
})

test('a starving city with a strong garrison holds', () => {
  const n = endTurn(besieged({ siegeFood: 0, garrison: [{ id: 'a', defId: 'ga', men: 200 }, { id: 'b', defId: 'gb', men: 300 }, { id: 'c', defId: 'gc', men: 20 }] }))
  expect(galOf(n).factionId).toBe('gauls')
  expect(men(n)).toBe(180 + 270 + 18)
})

test('a siege ends when its army leaves or is gone, and progress stays', () => {
  const ghost = endTurn(withGal(siegeGame(), { siege: { armyId: 'ghost', turns: 3 }, siegeFood: 10, wallDamage: 1 }))
  expect(galOf(ghost).siege).toBeUndefined()
  expect(galOf(ghost).siegeFood).toBeGreaterThanOrEqual(10)
  expect(galOf(ghost).wallDamage).toBeGreaterThan(0)
  const s = besieged({ siegeFood: 10 })
  const away = { ...s, armies: { legio: { ...s.armies.legio!, hex: at(1, 2) } } }
  expect(galOf(endTurn(away)).siege).toBeUndefined()
})

test('a besieged city neither regrows its garrison nor its people', () => {
  const n = endTurn(besieged({ garrison: [{ id: 'g', defId: 'gb', men: 100 }] }))
  expect(men(n)).toBe(100)
  expect(galOf(n).population).toBe(3000)
})

test('walls repair and food refills when no siege', () => {
  const n = endTurn(withGal(siegeGame(), { wallDamage: 1, siegeFood: 0 }))
  expect(galOf(n).wallDamage).toBe(0.75)
  expect(galOf(n).siegeFood).toBe(12)
})

test('disbanding, being wiped out or withdrawing ends the siege at once', () => {
  const going = ok(run(siegeGame(), besiege))
  const rested = { ...going, armies: { legio: { ...going.armies.legio!, movementLeft: 24 } } }
  expect(galOf(ok(run(rested, { type: 'disband', armyId: 'legio' }))).siege).toBeUndefined()
  const withdrawn = ok(run(rested, { type: 'withdraw', armyId: 'legio', settlementId: 'gal' }))
  expect(galOf(withdrawn).siege).toBeUndefined()
  expect(galOf(withdrawn).siegeFood).toBe(48)
  const doomed = { ...rested, armies: { legio: { ...rested.armies.legio!, units: [{ id: 'z', defId: 'stub', men: 1 }] } } }
  const lost = run(withGal(doomed, { garrison: [{ id: 'g', defId: 'heavy', men: 400 }] }), { type: 'assault', armyId: 'legio', settlementId: 'gal' })
  if (!lost.ok) throw new Error(lost.error)
  expect(lost.state.armies.legio).toBeUndefined()
  expect(galOf(lost.state).siege).toBeUndefined()
})
