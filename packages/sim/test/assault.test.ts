import { test, expect } from 'vitest'
import { applyCommand, createGame } from '../src/game'
import { assaultCheck } from '../src/assault'
import { seasonIncome } from '../src/economy'
import { taxFor } from '../src/city'
import { hexDistance, hexKey, offsetToAxial as at } from '../src/hex'
import { parseMap } from '../src/map/parse'
import { serialize, deserialize } from '../src/save'
import type { Command, CommandResult, GameState, Unit, UnitDef } from '../src/types'
import { COMBAT, deepFreeze } from './fixtures'

const d = (id: string, o: Partial<UnitDef>): UnitDef =>
  ({ id, name: id, culture: 'roman', men: 300, gold: 1, upkeep: 1, minTier: 'village', ...COMBAT, ...o })
const defs: UnitDef[] = [
  d('heavy', { men: 400, strength: 8, defense: 6, morale: 80 }),
  d('levy', { men: 100, strength: 2, defense: 1, morale: 20, class: 'light_infantry' }),
  d('tiny', { men: 1, morale: 1 }),
]
const factions = [
  { id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true },
  { id: 'gauls', name: 'Gauls', culture: 'gallic', isPlayer: false },
]
let n = 0
const units = (...ids: string[]): Unit[] => ids.map(id => ({ id: `t${++n}`, defId: id, men: defs.find(x => x.id === id)!.men }))

/** `rome` at col 0, `gal` (town, 3000) at col 3, Legio at `col`; one row unless `terrain` is given. */
function game(o: { army?: Unit[]; garrison?: Unit[]; col?: number; terrain?: string; movement?: number } = {}): GameState {
  const g = createGame(parseMap(o.terrain ?? '.......\n', [
    { id: 'rome', name: 'Rome', col: 0, row: 0, factionId: 'romans', population: 5000 },
    { id: 'gal', name: 'Gal', col: 3, row: 0, factionId: 'gauls', population: 3000 },
  ], []), { playerFactionId: 'romans', factions, armies: [{ id: 'legio', name: 'Legio', factionId: 'romans', col: o.col ?? 2, row: 0 }] }, defs)
  const legio = g.armies.legio!
  return {
    ...g,
    armies: { legio: { ...legio, units: o.army ?? units('heavy'), movementLeft: o.movement ?? legio.movementLeft } },
    map: { ...g.map, settlements: g.map.settlements.map(s => (s.id === 'gal' ? { ...s, garrison: o.garrison ?? [] } : s)) },
  }
}
const assault = (s: GameState, stance: 'attack' | 'hold' = 'attack') => applyCommand(s, { type: 'assault', armyId: 'legio', settlementId: 'gal', stance })
const withdraw = (s: GameState) => applyCommand(s, { type: 'withdraw', armyId: 'legio', settlementId: 'gal' })
const ok = (r: CommandResult) => { if (!r.ok) throw new Error(r.error); return r }
const gal = (s: GameState) => s.map.settlements.find(x => x.id === 'gal')!

test('assault captures an undefended city', () => {
  const r = ok(assault(game()))
  expect(gal(r.state)).toMatchObject({ factionId: 'romans', population: 2550, garrison: [] })
  expect(r.state.armies.legio).toMatchObject({ hex: at(3, 0), movementLeft: 0 })
  expect(r.battle!.lines.at(-1)).toBe('Gal opened its gates.')
})

test('winning an assault captures the city', () => {
  const s = game({ army: units('heavy', 'heavy', 'heavy', 'heavy'), garrison: units('levy') })
  const r = ok(assault(s))
  expect(gal(r.state)).toMatchObject({ factionId: 'romans', population: Math.floor(3000 * 0.85), garrison: [] })
  expect(r.state.armies.legio!.hex).toEqual(at(3, 0))
  expect(r.state.rngSeed).not.toBe(s.rngSeed)
  expect(r.battle!.title).toBe('Victory at Gal')
})

test('losing an assault leaves the army on its hex', () => {
  const s = game({ army: units('levy'), garrison: units('heavy', 'heavy', 'heavy', 'heavy') })
  const r = ok(assault(s))
  expect(gal(r.state).factionId).toBe('gauls')
  expect(r.battle!.title).toBe('Defeat at Gal')
  const men = (us: Unit[]) => us.reduce((t, u) => t + u.men, 0)
  expect(men(gal(r.state).garrison)).toBeLessThanOrEqual(men(gal(s).garrison))
  const legio = r.state.armies.legio
  if (legio) expect(legio).toMatchObject({ hex: at(2, 0), movementLeft: 0 })
})

test('an army wiped out is removed', () => {
  const r = ok(assault(game({ army: units('tiny'), garrison: units('heavy') })))
  expect(r.state.armies.legio).toBeUndefined()
  expect(r.battle).toBeDefined()
})

test('assault rejects bad orders', () => {
  const s = game()
  const err = (state: GameState, cmd: Partial<Extract<Command, { type: 'assault' }>>) => {
    const r = applyCommand(state, { type: 'assault', armyId: 'legio', settlementId: 'gal', stance: 'attack', ...cmd })
    expect(r.state).toBe(state)
    return r.ok ? null : r.error
  }
  expect(err(s, { armyId: 'nope' })).toBe('No such army')
  const foreign = { ...s, armies: { legio: { ...s.armies.legio!, factionId: 'gauls' } } }
  expect(err(foreign, {})).toBe('Not your army')
  expect(err(s, { settlementId: 'nope' })).toBe('No such city')
  expect(err(s, { settlementId: 'rome' })).toBe('Already yours')
  expect(err(game({ col: 0 }), {})).toBe('Not next to the city')
  expect(err(game({ army: [] }), {})).toBe('No units')
  expect(err(game({ movement: 0 }), {})).toBe('No movement left')
})

test('second assault in the same turn is rejected', () => {
  const s = game({ army: units('heavy', 'heavy'), garrison: units('heavy', 'heavy', 'heavy', 'heavy', 'heavy', 'heavy') })
  const first = ok(assault(s))
  expect(gal(first.state).factionId).toBe('gauls')
  expect(first.state.armies.legio).toBeDefined()
  const again = assault(first.state)
  expect(again.ok).toBe(false)
  if (!again.ok) expect(again.error).toBe('No movement left')
})

test('rngSeed survives save and load', () => {
  const s = game({ army: units('heavy', 'heavy'), garrison: units('heavy', 'levy') })
  const loaded = deserialize(serialize(s))
  if (!loaded.ok) throw new Error(loaded.error)
  expect(assault(loaded.state)).toEqual(assault(s))
})

test('assault does not mutate input', () => {
  const s = deepFreeze(game({ army: units('heavy', 'heavy'), garrison: units('levy') }))
  expect(() => assault(s)).not.toThrow()
})

test('a captured city pays tax to Rome', () => {
  const s = game()
  const r = ok(assault(s))
  expect(seasonIncome(r.state)).toBe(seasonIncome(s) + taxFor(gal(r.state).population, s.season))
})

test('withdraw moves away with the movement left', () => {
  const s = game({ garrison: units('levy') })
  const r = ok(withdraw(s))
  expect(r.state.armies.legio).toMatchObject({ hex: at(0, 0), movementLeft: s.armies.legio!.movementLeft - 8 })
  expect(gal(r.state).garrison).toEqual(gal(s).garrison)
  expect(r.state.rngSeed).toBe(s.rngSeed)
})

test('withdraw stops when the next step costs too much', () => {
  const r = ok(withdraw(game({ movement: 6 })))
  expect(r.state.armies.legio).toMatchObject({ hex: at(1, 0), movementLeft: 2 })
})

test('withdraw never moves toward or into a city', () => {
  const s = game({ terrain: '.......\n.......\n.......\n' })
  const r = ok(withdraw(s))
  const hex = r.state.armies.legio!.hex
  const city = gal(s).hex
  expect(hexDistance(hex, city)).toBeGreaterThan(1)
  const foreign = s.map.settlements.filter(x => x.factionId !== 'romans').map(x => hexKey(x.hex))
  expect(foreign).not.toContain(hexKey(hex))
})

test('withdraw with nowhere to go', () => {
  const s = game({ terrain: '~..\n', col: 1 })
  const boxed = { ...s, map: { ...s.map, settlements: s.map.settlements.map(x => (x.id === 'gal' ? { ...x, hex: at(2, 0) } : x.id === 'rome' ? { ...x, hex: at(5, 5) } : x)) } }
  const r = withdraw(boxed)
  expect(r.ok).toBe(false)
  if (!r.ok) expect(r.error).toBe('Nowhere to withdraw')
  expect(r.state).toBe(boxed)
})

test('withdraw rejects bad orders', () => {
  const far = withdraw(game({ col: 0 }))
  expect(far.ok ? null : far.error).toBe('Not next to the city')
  const tired = withdraw(game({ movement: 0 }))
  expect(tired.ok ? null : tired.error).toBe('No movement left')
})

test('surgeons save men after an assault', () => {
  const s = game({ army: units('heavy', 'heavy'), garrison: units('heavy', 'heavy', 'levy') })
  const plain = ok(assault(s))
  const withSurgeons: GameState = {
    ...s,
    supply: { ...s.supply, followers: { surgeons: { id: 'surgeons', name: 'Surgeons', gold: 1, upkeep: 1, effect: { battleSurvival: 0.25 } } } },
    armies: { legio: { ...s.armies.legio!, train: { food: 20, followers: ['surgeons', 'surgeons'] } } },
  }
  const r = ok(assault(withSurgeons))
  const before = s.armies.legio!.units
  const plainUnits = plain.state.armies.legio?.units ?? []
  let saved = 0
  for (const u of plainUnits) {
    const full = before.find(b => b.id === u.id)!.men
    const expected = Math.min(full, u.men + Math.floor((full - u.men) * 0.375))
    saved += expected - u.men
    expect(r.state.armies.legio!.units.find(x => x.id === u.id)!.men).toBe(expected)
  }
  expect(saved).toBeGreaterThan(0)
  expect(r.battle!.lines).toContain(`Surgeons saved ${saved} men.`)
})

test('a wiped-out army loses its train', () => {
  const r = ok(assault(game({ army: units('tiny'), garrison: units('heavy') })))
  expect(r.state.armies.legio).toBeUndefined()
  expect(r.battle!.lines).toContain('The baggage train was taken.')
})
