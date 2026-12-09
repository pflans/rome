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
  expect(armyInfo(g, 'a')).toEqual({
    id: 'a', name: 'Legio I', movementLeft: 24, totalMen: 450,
    units: [{ id: 'u1', name: 'Legion', men: 300 }, { id: 'u2', name: 'Velites', men: 150 }],
  })
})

test('unknown army gives nothing', () => expect(armyInfo(g, 'nope')).toBeNull())
