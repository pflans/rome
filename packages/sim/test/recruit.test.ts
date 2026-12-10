import { test, expect } from 'vitest'
import { createGame, applyCommand } from '../src/game'
import { ARMY_MAX_UNITS } from '../src/city'
import { offsetToAxial } from '../src/hex'
import { parseMap } from '../src/map/parse'
import type { Command, GameState, UnitDef } from '../src/types'
import { deepFreeze, COMBAT } from './fixtures'

const d = (o: Partial<UnitDef> & { id: string }): UnitDef =>
  ({ name: o.id, culture: 'roman', men: 500, gold: 400, upkeep: 40, minTier: 'town', ...COMBAT, ...o })
const defs: UnitDef[] = [
  d({ id: 'legion' }),
  d({ id: 'elite', men: 100, gold: 100, minTier: 'city', ...COMBAT }),
  d({ id: 'levy', gold: 50, minTier: 'village', ...COMBAT }),
  d({ id: 'hoplite', culture: 'greek' }),
]
const factions = [
  { id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true },
  { id: 'gauls', name: 'Gauls', culture: 'gallic', isPlayer: false },
]

/** Player city `rome` at (0,0), independent `gal` at (3,1); Legio stands at `armyAt`. */
function game(o: { pop?: number; treasury?: number; armyAt?: [number, number] } = {}): GameState {
  const settlements = [
    { id: 'rome', name: 'Rome', col: 0, row: 0, factionId: 'romans', population: o.pop ?? 7000 },
    { id: 'gal', name: 'Gal', col: 3, row: 1, factionId: 'gauls', population: 7000 },
  ]
  const [col, row] = o.armyAt ?? [0, 0]
  return createGame(parseMap('....\n....\n', settlements, []), {
    playerFactionId: 'romans', treasury: o.treasury ?? 1000, factions,
    armies: [{ id: 'legio', name: 'Legio', factionId: 'romans', col, row }],
  }, defs)
}
const run = (s: GameState, cmd: Command) => applyCommand(s, cmd)
const rec = (unitDefId: string, extra: object = {}): Command => ({ type: 'recruit', settlementId: 'rome', unitDefId, ...extra })
const city = (s: GameState, id: string) => s.map.settlements.find(x => x.id === id)!
const ok = (r: ReturnType<typeof run>) => { if (!r.ok) throw new Error(r.error); return r.state }

test('recruit adds a unit to the army in the city', () => {
  const s = ok(run(game(), rec('legion')))
  expect(s.treasury).toBe(600)
  expect(city(s, 'rome').population).toBe(6500)
  expect(s.armies.legio!.units).toEqual([{ id: 'u1', defId: 'legion', men: 500 }])
  expect(s.nextId).toBe(2)
})

test('recruit forms a new army when none is present', () => {
  const s = ok(run(game({ armyAt: [3, 1] }), rec('legion')))
  expect(s.armies.a1).toMatchObject({ id: 'a1', name: 'Army 1', factionId: 'romans', hex: offsetToAxial(0, 0), movementLeft: 0 })
  expect(s.armies.a1!.units).toEqual([{ id: 'u2', defId: 'legion', men: 500 }])
  expect(s.nextId).toBe(3)
  expect(s.armies.legio!.units).toEqual([])
})

test('recruit into a named army on the city hex', () => {
  const s = ok(run(game(), rec('legion', { armyId: 'legio' })))
  expect(s.armies.legio!.units).toHaveLength(1)
})

test('recruit rejects dropping below tier minimum', () => {
  let s = game({ treasury: 5000 })
  s = ok(run(s, rec('legion')))
  s = ok(run(s, rec('legion')))
  expect(city(s, 'rome').population).toBe(6000)
  const r = run(s, rec('legion'))
  expect(r).toMatchObject({ ok: false, error: 'Not enough people' })
  expect(r.state).toBe(s)
})

test('a village can recruit down to nothing but not below zero', () => {
  const s = ok(run(game({ pop: 1000 }), rec('levy')))
  expect(city(s, 'rome').population).toBe(500)
  const r = run(s, rec('levy'))
  expect(r).toMatchObject({ ok: true })
  expect(run(r.state, rec('levy'))).toMatchObject({ ok: false, error: 'Not enough people' })
})

test('recruit rejects wrong culture, foreign city and full army', () => {
  const g = game()
  const wrong = run(g, rec('hoplite'))
  expect(wrong).toMatchObject({ ok: false, error: 'Wrong culture' })
  const foreign = run(g, { type: 'recruit', settlementId: 'gal', unitDefId: 'legion' })
  expect(foreign).toMatchObject({ ok: false, error: 'Not your city' })
  const full = game()
  for (let i = 0; i < ARMY_MAX_UNITS; i++) full.armies.legio!.units.push({ id: `x${i}`, defId: 'levy', men: 10 })
  const r = run(full, rec('legion'))
  expect(r).toMatchObject({ ok: false, error: 'Army is full' })
  for (const res of [wrong, foreign]) expect(res.state).toBe(g)
  expect(r.state).toBe(full)
})

test('recruit rejects unknown things, small city and poor treasury', () => {
  expect(run(game(), { type: 'recruit', settlementId: 'nope', unitDefId: 'legion' })).toMatchObject({ error: 'No such city' })
  expect(run(game(), rec('nope'))).toMatchObject({ error: 'No such unit' })
  expect(run(game(), rec('legion', { armyId: 'nope' }))).toMatchObject({ error: 'No such army' })
  expect(run(game({ pop: 1000 }), rec('legion'))).toMatchObject({ error: 'Needs a bigger city' })
  expect(run(game({ treasury: 10 }), rec('legion'))).toMatchObject({ error: 'Not enough gold' })
})

test('recruit does not mutate input', () => {
  const g = deepFreeze(structuredClone(game()))
  const before = structuredClone(g)
  ok(run(g, rec('legion')))
  expect(g).toEqual(before)
})

test('disband returns half the men to a friendly city nearby', () => {
  const g = game()
  g.armies.legio!.units.push({ id: 'x1', defId: 'legion', men: 300 }, { id: 'x2', defId: 'legion', men: 300 })
  const s = ok(run(g, { type: 'disband', armyId: 'legio' }))
  expect(s.armies.legio).toBeUndefined()
  expect(city(s, 'rome').population).toBe(7300)
})

test('disband far from any city loses the men', () => {
  const g = game({ armyAt: [3, 1] })
  g.armies.legio!.units.push({ id: 'x1', defId: 'legion', men: 300 })
  const s = ok(run(g, { type: 'disband', armyId: 'legio' }))
  expect(s.armies.legio).toBeUndefined()
  expect(city(s, 'rome').population).toBe(7000)
})

test('disband unknown army errors', () => {
  expect(run(game(), { type: 'disband', armyId: 'nope' })).toMatchObject({ ok: false, error: 'No such army' })
})

test('a recruited new army starts with an empty train', () => {
  const s = ok(run(game({ armyAt: [3, 1] }), rec('legion')))
  expect(s.armies.a1!.train).toEqual({ food: 0, followers: [] })
})
