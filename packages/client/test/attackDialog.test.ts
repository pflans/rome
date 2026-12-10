import { test, expect } from 'vitest'
import { createGame, hexKey, offsetToAxial, parseMap, type GameState, type UnitDef } from 'sim'
import { attackDialog, attackPrompt } from '../src/ui/attackDialog'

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

const gal = (s: GameState) => s.map.settlements.find(c => c.id === 'gal')!
const withGal = (s: GameState, o: object): GameState =>
  ({ ...s, map: { ...s.map, settlements: s.map.settlements.map(c => (c.id === 'gal' ? { ...c, ...o } : c)) } })
const tired = (s: GameState): GameState => ({ ...s, armies: { legio: { ...s.armies.legio!, movementLeft: 0 } } })

test('next to an enemy city: attack, siege and withdraw allowed', () => {
  expect(attackDialog(state(2), 'legio', 'gal')).toEqual({
    cityName: 'Gal', armyName: 'Legio I',
    attacker: { units: 2, men: 600 },
    defender: { units: 3, men: 600 },
    walls: 2,
    siege: null,
    attack: null, startSiege: null, withdraw: null,
  })
})

test('a garrison out of sight is unknown', () => {
  const s = state(2)
  s.fog.romans![hexKey(offsetToAxial(3, 0))] = 'explored'
  expect(attackDialog(s, 'legio', 'gal')!.defender).toBeNull()
})

test('no dialog from two hexes away', () => {
  expect(attackDialog(state(1), 'legio', 'gal')).toBeNull()
})

test('a besieged city shows progress to its besieger', () => {
  const s = withGal(state(2), { siege: { armyId: 'legio', turns: 3 }, siegeFood: 14, wallDamage: 0.5 })
  expect(attackDialog(s, 'legio', 'gal')!.siege).toEqual({ turns: 3, food: 14, foodPerTurn: 9, wallDamage: 0.5, starving: false })
  expect(attackDialog(s, 'legio', 'gal')!.walls).toBe(1.5)
  expect(attackDialog(withGal(s, { siegeFood: 0 }), 'legio', 'gal')!.siege!.starving).toBe(true)
})

test('the besieger sees progress and can lift with no movement left', () => {
  const s = tired(withGal(state(2), { siege: { armyId: 'legio', turns: 0 }, siegeFood: 30 }))
  const info = attackDialog(s, 'legio', 'gal')!
  expect(info.siege).not.toBeNull()
  expect(info.attack).toBe('No movement left')
  expect(attackPrompt(s, 'legio', 'gal')).toEqual({ open: true })
})

test('a second army sees the siege as taken', () => {
  const s = withGal(state(2), { siege: { armyId: 'other', turns: 1 }, siegeFood: 30 })
  expect(attackDialog(s, 'legio', 'gal')!.startSiege).toBe('Already under siege')
})

test('attackPrompt explains a refusal', () => {
  expect(attackPrompt(tired(state(2)), 'legio', 'gal')).toEqual({ open: false, message: 'No movement left' })
  expect(attackPrompt(state(1), 'legio', 'gal')).toEqual({ open: false, message: null })
})
