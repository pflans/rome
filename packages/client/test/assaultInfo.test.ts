import { test, expect } from 'vitest'
import { createGame, hexKey, offsetToAxial, parseMap, type GameState, type UnitDef } from 'sim'
import { assaultInfo, assaultPrompt } from '../src/ui/assaultInfo'

const COMBAT = { class: 'heavy_infantry', strength: 5, defense: 5, charge: 0, missile: 0, morale: 60, speed: 4 } as const
const d = (o: Partial<UnitDef> & { id: string }): UnitDef =>
  ({ name: o.id, culture: 'roman', men: 300, gold: 400, upkeep: 30, minTier: 'village', ...COMBAT, ...o })
const defs: UnitDef[] = [d({ id: 'legion' }), d({ id: 'warband', culture: 'gallic', men: 200 })]

/** Gallic town `gal` (pop 3000) at col 3; Legio with two legions at `col`. */
function state(col: number): GameState {
  return createGame(parseMap('........\n', [
    { id: 'gal', name: 'Gal', col: 3, row: 0, factionId: 'gauls', population: 3000 },
  ], []), {
    playerFactionId: 'romans',
    factions: [
      { id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true },
      { id: 'gauls', name: 'Gauls', culture: 'gallic', isPlayer: false },
    ],
    armies: [{ id: 'legio', name: 'Legio I', factionId: 'romans', col, row: 0, units: ['legion', 'legion'] }],
  }, defs)
}

test('an army next to a city sees both sides', () => {
  expect(assaultInfo(state(2), 'legio', 'gal')).toEqual({
    cityName: 'Gal', armyName: 'Legio I',
    attacker: { units: 2, men: 600 },
    defender: { units: 3, men: 600 },
    walls: true,
  })
})

test('a garrison out of sight is unknown', () => {
  const s = state(2)
  s.fog.romans![hexKey(offsetToAxial(3, 0))] = 'explored'
  expect(assaultInfo(s, 'legio', 'gal')!.defender).toBeNull()
})

test('no assault from two hexes away', () => {
  expect(assaultInfo(state(1), 'legio', 'gal')).toBeNull()
})

test('assaultPrompt opens the dialog next to an enemy city, or says why not', () => {
  expect(assaultPrompt(state(2), 'legio', 'gal')).toEqual({ open: true })
  const tired = state(2)
  tired.armies.legio = { ...tired.armies.legio!, movementLeft: 0 }
  expect(assaultPrompt(tired, 'legio', 'gal')).toEqual({ open: false, message: 'No movement left' })
  expect(assaultPrompt(state(1), 'legio', 'gal')).toEqual({ open: false, message: null })
})
