import { test, expect } from 'vitest'
import { createGame, parseMap, type UnitDef } from 'sim'
import { supplyWarnings, treasuryLine } from '../src/ui/format'

const COMBAT = { class: 'heavy_infantry', strength: 5, defense: 5, charge: 0, missile: 0, morale: 60, speed: 4 } as const

const defs: UnitDef[] = [{ id: 'hastati', name: 'Hastati', culture: 'roman', men: 300, gold: 400, upkeep: 30, minTier: 'town', ...COMBAT }]
const state = (o: { city: boolean; units: string[]; treasury: number }) => createGame(
  parseMap('....\n', o.city ? [{ id: 'r', name: 'R', col: 0, row: 0, factionId: 'romans', population: 10000 }] : [], []),
  {
    playerFactionId: 'romans', treasury: o.treasury,
    factions: [{ id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true }],
    armies: [{ id: 'a', name: 'A', factionId: 'romans', col: 1, row: 0, units: o.units }],
  }, defs)

test('treasury line with positive net', () => {
  expect(treasuryLine(state({ city: true, units: ['hastati', 'hastati'], treasury: 1140 }))).toBe('Treasury 1,140 denarii (+110 a season)')
})
test('treasury line with negative net', () => {
  expect(treasuryLine(state({ city: false, units: ['hastati'], treasury: 50 }))).toBe('Treasury 50 denarii (−30 a season)')
})
test('treasury line with zero net', () => {
  expect(treasuryLine(state({ city: false, units: [], treasury: 0 }))).toBe('Treasury 0 denarii (±0 a season)')
})

const legio = (food: number) => {
  const s = createGame(parseMap('....\n', [], []), {
    playerFactionId: 'romans', treasury: 0,
    factions: [{ id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true }],
    armies: [{ id: 'a', name: 'Legio I', factionId: 'romans', col: 1, row: 0, units: ['hastati', 'hastati'] }],
  }, defs)
  return { ...s, armies: { a: { ...s.armies.a!, train: { food, followers: [] } } } }
}

test('supplyWarnings', () => {
  expect(supplyWarnings(legio(20))).toEqual([])
  expect(supplyWarnings(legio(12))).toEqual(['Legio I has food for 2 seasons'])
  expect(supplyWarnings(legio(6))).toEqual(['Legio I has food for 1 season'])
  expect(supplyWarnings(legio(0))).toEqual(['Legio I is starving'])
  const empty = legio(0)
  expect(supplyWarnings({ ...empty, armies: { a: { ...empty.armies.a!, units: [] } } })).toEqual([])
})

test('no supply warning for an army next to its own city', () => {
  const s = createGame(parseMap('....\n', [{ id: 'r', name: 'R', col: 0, row: 0, factionId: 'romans', population: 5000 }], []), {
    playerFactionId: 'romans', treasury: 0,
    factions: [{ id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true }],
    armies: [{ id: 'a', name: 'Legio I', factionId: 'romans', col: 1, row: 0, units: ['hastati', 'hastati'] }],
  }, defs)
  expect(supplyWarnings({ ...s, armies: { a: { ...s.armies.a!, train: { food: 6, followers: [] } } } })).toEqual([])
})
