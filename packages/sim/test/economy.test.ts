import { test, expect } from 'vitest'
import { createGame, applyCommand } from '../src/game'
import { seasonIncome, seasonUpkeep } from '../src/economy'
import { parseMap } from '../src/map/parse'
import type { GameState, UnitDef } from '../src/types'
import { deepFreeze, COMBAT } from './fixtures'

const defs: UnitDef[] = [
  { id: 'hastati', name: 'Hastati', culture: 'roman', men: 300, gold: 400, upkeep: 30, minTier: 'town', ...COMBAT },
  { id: 'gaul', name: 'Gaul', culture: 'gallic', men: 100, gold: 100, upkeep: 10, minTier: 'village', ...COMBAT },
]
const factions = [
  { id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true },
  { id: 'gauls', name: 'Gauls', culture: 'gallic', isPlayer: false },
]

/** A player city (pop 10000), an independent city (pop 10000), and Legio with the given units. */
function game(opts: { treasury?: number; playerCity?: boolean; units?: string[] } = {}): GameState {
  const settlements = [
    ...(opts.playerCity === false ? [] : [{ id: 'rome', name: 'Rome', col: 0, row: 0, factionId: 'romans', population: 10000 }]),
    { id: 'gal', name: 'Gal', col: 3, row: 1, factionId: 'gauls', population: 10000 },
  ]
  return createGame(parseMap('....\n....\n', settlements, []), {
    playerFactionId: 'romans', treasury: opts.treasury ?? 1000, factions,
    armies: [{ id: 'legio', name: 'Legio', factionId: 'romans', col: 1, row: 0, units: opts.units ?? ['hastati', 'hastati'] }],
  }, defs)
}
const endTurn = (s: GameState) => {
  const r = applyCommand(s, { type: 'endTurn' })
  if (!r.ok) throw new Error(r.error)
  return r.state
}
const city = (s: GameState, id: string) => s.map.settlements.find(x => x.id === id)!

test('income and upkeep', () => {
  const g = game()
  expect(seasonIncome(g)).toBe(200)
  expect(seasonIncome({ ...g, season: 'autumn' })).toBe(300)
  expect(seasonUpkeep(g)).toBe(60)
})

test('endTurn applies income minus upkeep and grows cities', () => {
  const g = endTurn(game())
  expect(g.treasury).toBe(1110)
  expect(city(g, 'rome').population).toBe(10080)
})

test('endTurn grows independent cities too', () => {
  expect(city(endTurn(game()), 'gal').population).toBe(10080)
})

test('no desertion when the treasury covers upkeep', () => {
  const g = endTurn(game({ treasury: 0 }))
  expect(g.treasury).toBe(110)
  expect(g.armies.legio!.units.map(u => u.men)).toEqual([300, 300])
})

test('desertion costs 10% of each unit when the treasury would go negative', () => {
  const g = endTurn(game({ treasury: 10, playerCity: false, units: ['hastati'] }))
  expect(g.treasury).toBe(0)
  expect(g.armies.legio!.units[0]!.men).toBe(270)
})

test('desertion removes emptied units and armies', () => {
  const g0 = game({ treasury: 0, playerCity: false, units: ['gaul', 'gaul', 'hastati'] })
  g0.armies.legio!.units[0]!.men = 1
  g0.armies.legio!.units[1]!.men = 5
  const g = endTurn(g0)
  expect(g.armies.legio!.units.map(u => u.men)).toEqual([4, 270])

  const lone = game({ treasury: 0, playerCity: false, units: ['gaul'] })
  lone.armies.legio!.units[0]!.men = 1
  expect(endTurn(lone).armies.legio).toBeUndefined()
})

test('endTurn with economy does not mutate input', () => {
  const g = deepFreeze(structuredClone(game()))
  const before = structuredClone(g)
  endTurn(g)
  expect(g).toEqual(before)
})
