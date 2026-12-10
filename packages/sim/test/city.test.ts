import { test, expect } from 'vitest'
import { tierOf, hasWalls, growPopulation, taxFor, garrisonDefIds, POPULATION_CAP } from '../src/city'
import type { Season, UnitDef } from '../src/types'
import { COMBAT } from './fixtures'

const def = (id: string, culture: string): UnitDef => ({ id, name: id, culture, men: 100, gold: 100, upkeep: 10, minTier: 'village', ...COMBAT })

test('tierOf boundaries', () => {
  expect([1999, 2000, 5999, 6000, 11999, 12000, 19999, 20000].map(tierOf)).toEqual([
    'village', 'town', 'town', 'city', 'city', 'large_city', 'large_city', 'metropolis',
  ])
})

test('hasWalls', () => {
  expect(hasWalls('village')).toBe(false)
  expect(hasWalls('town')).toBe(true)
  expect(hasWalls('metropolis')).toBe(true)
})

test('growPopulation matches formula', () => {
  expect(growPopulation(10000, 'spring')).toBe(10080)
  expect(growPopulation(10000, 'winter')).toBe(10013)
})

test('growPopulation stays within bounds', () => {
  const seasons: Season[] = ['spring', 'summer', 'autumn', 'winter']
  for (const p of [0, 1, 29999, 30000, 45000]) {
    for (const s of seasons) {
      const g = growPopulation(p, s)
      expect(g).toBeGreaterThanOrEqual(p)
      if (p <= POPULATION_CAP) expect(g).toBeLessThanOrEqual(POPULATION_CAP)
    }
  }
  expect(growPopulation(30000, 'spring')).toBe(30000)
  expect(growPopulation(45000, 'spring')).toBe(45000)
})

test('taxFor', () => {
  expect(taxFor(20000, 'spring')).toBe(400)
  expect(taxFor(20000, 'autumn')).toBe(600)
})

test('garrisonDefIds cycles the culture roster: two units for a village, one more per tier', () => {
  const defs = [def('a', 'gallic'), def('b', 'gallic'), def('x', 'greek')]
  expect(garrisonDefIds('gallic', 'city', defs)).toEqual(['a', 'b', 'a', 'b'])
  expect(garrisonDefIds('gallic', 'village', defs)).toEqual(['a', 'b'])
  expect(garrisonDefIds('punic', 'city', defs)).toEqual([])
})

test("cityGarrison counts the owner's armies standing in the city", async () => {
  const { cityGarrison } = await import('../src/city')
  const { createGame } = await import('../src/game')
  const { parseMap } = await import('../src/map/parse')
  const s = createGame(parseMap('....\n', [{ id: 'r', name: 'R', col: 0, row: 0, factionId: 'romans', population: 3000 }], []), {
    playerFactionId: 'romans',
    factions: [{ id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true }, { id: 'gauls', name: 'Gauls', culture: 'gallic', isPlayer: false }],
    armies: [
      { id: 'in', name: 'In', factionId: 'romans', col: 0, row: 0, units: ['v'] },
      { id: 'out', name: 'Out', factionId: 'romans', col: 2, row: 0, units: ['v'] },
      { id: 'foe', name: 'Foe', factionId: 'gauls', col: 0, row: 0, units: ['v'] },
    ],
  }, [def('v', 'roman')])
  expect(cityGarrison(s, s.map.settlements[0]!)).toEqual(s.armies.in!.units)
  const moved = { ...s, armies: { out: s.armies.out!, foe: s.armies.foe! } }
  expect(cityGarrison(moved, moved.map.settlements[0]!)).toEqual([])
})
