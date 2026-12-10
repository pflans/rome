import { test, expect } from 'vitest'
import { createGame, hexKey, offsetToAxial, parseMap, siegeFoodStock, type GameState } from 'sim'
import { visibleSieges } from '../src/render/sieges'

const base = createGame(parseMap('..............\n', [
  { id: 'near', name: 'Near', col: 2, row: 0, factionId: 'gauls', population: 3000 },
  { id: 'far', name: 'Far', col: 12, row: 0, factionId: 'gauls', population: 3000 },
], []), {
  playerFactionId: 'romans',
  factions: [
    { id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true },
    { id: 'gauls', name: 'Gauls', culture: 'gallic', isPlayer: false },
  ],
  armies: [{ id: 'a', name: 'A', factionId: 'romans', col: 1, row: 0 }],
})
const siegeAll = (food: (stock: number) => number): GameState => ({
  ...base,
  map: { ...base.map, settlements: base.map.settlements.map(c => ({ ...c, siege: { armyId: 'a', turns: 1 }, siegeFood: food(siegeFoodStock(base, c)) })) },
})

test('visibleSieges lists besieged cities in sight with their intensity', () => {
  expect(base.fog.romans![hexKey(offsetToAxial(12, 0))]).toBe('unexplored')
  const half = visibleSieges(siegeAll(stock => stock / 2))
  expect(half).toEqual([{ hex: offsetToAxial(2, 0), intensity: 0.5 }])
  expect(visibleSieges(siegeAll(() => 0))[0]!.intensity).toBe(1)
  expect(visibleSieges(base)).toEqual([])
})
