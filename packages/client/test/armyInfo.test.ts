import { test, expect } from 'vitest'
import { createGame, parseMap, type UnitDef } from 'sim'
import { armyInfo } from '../src/ui/armyInfo'

const COMBAT = { class: 'heavy_infantry', strength: 5, defense: 5, charge: 0, missile: 0, morale: 60, speed: 4 } as const

const defs: UnitDef[] = [
  { id: 'legion', name: 'Legion', culture: 'roman', men: 300, gold: 400, upkeep: 30, minTier: 'town', ...COMBAT },
  { id: 'velites', name: 'Velites', culture: 'roman', men: 150, gold: 150, upkeep: 15, minTier: 'village', ...COMBAT },
]
const g = createGame(parseMap('....\n', [], []), {
  playerFactionId: 'romans',
  factions: [{ id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true }],
  armies: [{ id: 'a', name: 'Legio I', factionId: 'romans', col: 0, row: 0, units: ['legion', 'velites'] }],
}, defs)

test('army info names units and sums men', () => {
  expect(armyInfo(g, 'a')).toMatchObject({
    id: 'a', name: 'Legio I', movementLeft: 24, totalMen: 450,
    units: [{ id: 'u1', name: 'Legion', men: 300 }, { id: 'u2', name: 'Velites', men: 150 }],
  })
})

test('unknown army gives nothing', () => expect(armyInfo(g, 'nope')).toBeNull())

const supply = {
  terrainFood: { water: 0, plains: 6, forest: 3, hills: 3, marsh: 2, mountains: 1 },
  followers: [{ id: 'sutlers', name: 'Sutlers', gold: 300, upkeep: 20, effect: { capacity: 10 } }],
}
const fed = createGame(parseMap('....\n', [], []), {
  playerFactionId: 'romans',
  factions: [{ id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true }],
  armies: [{ id: 'a', name: 'Legio I', factionId: 'romans', col: 0, row: 0, units: ['legion', 'legion'] }],
}, defs, supply)
const withTrain = (food: number, followers: string[] = []) =>
  ({ ...fed, armies: { a: { ...fed.armies.a!, train: { food, followers } } } })

test('train food, capacity and seasons left', () => {
  expect(armyInfo(withTrain(14), 'a')).toMatchObject({ food: 14, capacity: 20, seasonsLeft: 2 })
  expect(armyInfo(withTrain(14, ['sutlers']), 'a')).toMatchObject({ capacity: 30 })
  const empty = { ...fed, armies: { a: { ...fed.armies.a!, units: [] } } }
  expect(armyInfo(empty, 'a')!.seasonsLeft).toBeNull()
})

test('forage blocked after moving', () => {
  const moved = { ...fed, armies: { a: { ...fed.armies.a!, movementLeft: 10 } } }
  expect(armyInfo(moved, 'a')!.forage).toBe('Army has moved')
  expect(armyInfo(withTrain(14), 'a')!.forage).toBeNull()
  expect(armyInfo(withTrain(14), 'a')!.ravage).toBe('Not enemy land')
})

test('follower names', () => {
  expect(armyInfo(withTrain(14, ['sutlers', 'sutlers']), 'a')!.followers).toEqual([
    { index: 0, name: 'Sutlers' }, { index: 1, name: 'Sutlers' }])
})

test('food bought last season', () => {
  const s = { ...fed, armies: { a: { ...fed.armies.a!, train: { food: 20, followers: [], bought: 8 } } } }
  expect(armyInfo(s, 'a')!.bought).toBe(8)
  expect(armyInfo(withTrain(20), 'a')!.bought).toBe(0)
})

test('besieging names the city', () => {
  const s = createGame(parseMap('....\n', [{ id: 'g', name: 'Gal', col: 1, row: 0, factionId: 'gauls', population: 3000 }], []), {
    playerFactionId: 'romans',
    factions: [{ id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true }, { id: 'gauls', name: 'Gauls', culture: 'gallic', isPlayer: false }],
    armies: [{ id: 'a', name: 'Legio I', factionId: 'romans', col: 0, row: 0 }],
  }, defs)
  expect(armyInfo(s, 'a')!.besieging).toBeNull()
  const going = { ...s, map: { ...s.map, settlements: s.map.settlements.map(c => ({ ...c, siege: { armyId: 'a', turns: 0 } })) } }
  expect(armyInfo(going, 'a')!.besieging).toBe('Gal')
})
