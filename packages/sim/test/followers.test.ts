import { test, expect } from 'vitest'
import { applyCommand, createGame } from '../src/game'
import { parseMap } from '../src/map/parse'
import { trainCapacity } from '../src/supply'
import type { Command, CommandResult, GameState, SupplyRules } from '../src/types'

const supply: SupplyRules = {
  terrainFood: { water: 0, plains: 6, forest: 3, hills: 3, marsh: 2, mountains: 1 },
  followers: [
    { id: 'sutlers', name: 'Sutlers', gold: 300, upkeep: 20, effect: { capacity: 10 } },
    { id: 'smiths', name: 'Smiths', gold: 400, upkeep: 25, effect: { heal: 0.1 } },
  ],
}
const factions = [
  { id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true },
  { id: 'gauls', name: 'Gauls', culture: 'gallic', isPlayer: false },
]
/** `rome` at col 0 with army `x` on it, `gal` at col 4. */
function game(o: { treasury?: number; armyCol?: number } = {}): GameState {
  return createGame(parseMap('......\n', [
    { id: 'rome', name: 'Rome', col: 0, row: 0, factionId: 'romans', population: 3000 },
    { id: 'gal', name: 'Gal', col: 4, row: 0, factionId: 'gauls', population: 3000 },
  ], []), { playerFactionId: 'romans', treasury: o.treasury ?? 1000, factions, armies: [{ id: 'x', name: 'X', factionId: 'romans', col: o.armyCol ?? 0, row: 0 }] }, [], supply)
}
const hire = (followerId: string, extra: Partial<Extract<Command, { type: 'hireFollower' }>> = {}): Command =>
  ({ type: 'hireFollower', settlementId: 'rome', followerId, ...extra })
const ok = (r: CommandResult) => { if (!r.ok) throw new Error(r.error); return r.state }

test('hire adds a follower and costs gold', () => {
  const s = ok(applyCommand(game(), hire('sutlers')))
  expect(s.armies.x!.train.followers).toEqual(['sutlers'])
  expect(s.treasury).toBe(700)
})

test('hiring lowers movement this turn', () => {
  expect(ok(applyCommand(game(), hire('sutlers'))).armies.x!.movementLeft).toBe(22)
})

test('hire rejects bad orders', () => {
  const four = (() => {
    let s = game({ treasury: 5000 })
    for (let i = 0; i < 4; i++) s = ok(applyCommand(s, hire('sutlers')))
    return s
  })()
  const cases: [GameState, Command, string][] = [
    [game(), hire('sutlers', { settlementId: 'nope' }), 'No such city'],
    [game(), hire('sutlers', { settlementId: 'gal' }), 'Not your city'],
    [game(), hire('nope'), 'No such follower'],
    [game({ armyCol: 2 }), hire('sutlers'), 'No army here'],
    [game(), hire('sutlers', { armyId: 'nope' }), 'No army here'],
    [four, hire('sutlers'), 'Too many followers'],
    [game({ treasury: 10 }), hire('sutlers'), 'Not enough gold'],
  ]
  for (const [s, cmd, error] of cases) {
    const r = applyCommand(s, cmd)
    expect(r.ok ? null : r.error).toBe(error)
    expect(r.state).toBe(s)
  }
})

test('dismissing sutlers clamps food to the new capacity', () => {
  const hired = ok(applyCommand(game(), hire('sutlers')))
  const full = { ...hired, armies: { x: { ...hired.armies.x!, train: { ...hired.armies.x!.train, food: 30 } } } }
  expect(trainCapacity(full, full.armies.x!)).toBe(30)
  const s = ok(applyCommand(full, { type: 'dismissFollower', armyId: 'x', index: 0 }))
  expect(s.armies.x!.train).toEqual({ food: 20, followers: [] })
  const bad = applyCommand(full, { type: 'dismissFollower', armyId: 'x', index: 3 })
  expect(bad.ok ? null : bad.error).toBe('No such follower')
  const none = applyCommand(full, { type: 'dismissFollower', armyId: 'nope', index: 0 })
  expect(none.ok ? null : none.error).toBe('No such army')
})
