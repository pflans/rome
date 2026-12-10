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
