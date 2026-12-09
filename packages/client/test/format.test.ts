import { test, expect } from 'vitest'
import { createGame, parseMap, type UnitDef } from 'sim'
import { treasuryLine } from '../src/ui/format'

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
  expect(treasuryLine(state({ city: true, units: ['hastati', 'hastati'], treasury: 1140 }))).toBe('Treasury 1,140 denarii (+140 a season)')
})
test('treasury line with negative net', () => {
  expect(treasuryLine(state({ city: false, units: ['hastati'], treasury: 50 }))).toBe('Treasury 50 denarii (−30 a season)')
})
test('treasury line with zero net', () => {
  expect(treasuryLine(state({ city: false, units: [], treasury: 0 }))).toBe('Treasury 0 denarii (±0 a season)')
})
