import { test, expect } from 'vitest'
import { createGame, parseMap, type GameState } from 'sim'
import { turnNews } from '../src/ui/news'

const base = createGame(parseMap('......\n', [
  { id: 'gal', name: 'Gal', col: 3, row: 0, factionId: 'gauls', population: 3000 },
], []), {
  playerFactionId: 'romans',
  factions: [
    { id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true },
    { id: 'gauls', name: 'Gauls', culture: 'gallic', isPlayer: false },
  ],
  armies: [{ id: 'legio', name: 'Legio I', factionId: 'romans', col: 2, row: 0 }],
})
const gal = (o: object): GameState => ({ ...base, map: { ...base.map, settlements: base.map.settlements.map(c => ({ ...c, ...o })) } })
const siege = { armyId: 'legio', turns: 2 }

test('turnNews reports a surrender', () => {
  expect(turnNews(gal({ siege, siegeFood: 0 }), gal({ factionId: 'romans', siegeFood: 0 }))).toEqual(['Gal surrendered.'])
})

test('turnNews reports starvation once', () => {
  expect(turnNews(gal({ siege, siegeFood: 5 }), gal({ siege, siegeFood: 0 }))).toEqual(['Gal is starving.'])
  expect(turnNews(gal({ siege, siegeFood: 0 }), gal({ siege, siegeFood: 0 }))).toEqual([])
})

test('turnNews reports a lifted siege', () => {
  expect(turnNews(gal({ siege, siegeFood: 5 }), gal({ siegeFood: 6 }))).toEqual(['The siege of Gal was lifted.'])
})

test('nothing to report gives []', () => {
  expect(turnNews(base, base)).toEqual([])
})
