import { test, expect } from 'vitest'
import { offsetToAxial, hexKey } from '../src/hex'
import { createGame, applyCommand } from '../src/game'
import { moveCost, findPath, moveArmy } from '../src/movement'
import { parseMap } from '../src/map/parse'
import type { GameState } from '../src/types'
import { tinyMap, tinyScenario, tinyUnitDefs } from './fixtures'

const at = offsetToAxial
const newGame = () => createGame(tinyMap(), tinyScenario, tinyUnitDefs)

test('plains cost 4, mountains 12, water impassable', () => {
  const g = newGame()
  expect(moveCost(g, at(0, 0), at(1, 0))).toBe(4)
  expect(moveCost(g, at(1, 1), at(2, 1))).toBe(12)
  expect(moveCost(g, at(6, 0), at(7, 0))).toBeNull()
  expect(moveCost(g, at(0, 0), { q: -5, r: -5 })).toBeNull()
})

test('road step cheaper than terrain', () => {
  const g = newGame()
  expect(moveCost(g, at(2, 2), at(3, 2))).toBe(3)
  expect(moveCost(g, at(3, 2), at(2, 2))).toBe(3)
})

test('winter doubles cost', () => {
  const g: GameState = { ...newGame(), season: 'winter' }
  expect(moveCost(g, at(0, 0), at(1, 0))).toBe(8)
  expect(moveCost(g, at(2, 2), at(3, 2))).toBe(6)
})

test('findPath prefers road when cheaper', () => {
  const r = findPath(newGame(), at(1, 2), at(5, 2))!
  expect(r.cost).toBe(12)
  expect(r.path).toEqual([at(2, 2), at(3, 2), at(4, 2), at(5, 2)])
})

test('findPath returns null for water target', () => {
  expect(findPath(newGame(), at(1, 2), at(7, 2))).toBeNull()
})

test('moveArmy rejects unreachable target', () => {
  const g = newGame()
  const r = applyCommand(g, { type: 'moveArmy', armyId: 'legio1', to: at(7, 2) })
  expect(r).toMatchObject({ ok: false, error: "Can't reach there" })
  expect(r.state.armies.legio1!.hex).toEqual(at(1, 2))
})

test('moveArmy rejects unknown army', () => {
  expect(moveArmy(newGame(), 'nope', at(2, 2))).toMatchObject({ ok: false, error: 'No such army' })
})

test('moveArmy with zero movement is a no-op error', () => {
  const g = newGame()
  g.armies.legio1!.movementLeft = 0
  const r = moveArmy(g, 'legio1', at(3, 2))
  expect(r).toMatchObject({ ok: false, error: 'No movement left' })
  expect(r.state).toBe(g)
})

test('moveArmy follows road and deducts cost', () => {
  const r = moveArmy(newGame(), 'legio1', at(5, 2))
  expect(r.ok).toBe(true)
  expect(r.state.armies.legio1).toMatchObject({ hex: at(5, 2), movementLeft: 12 })
})

test('moveArmy stops at last affordable hex', () => {
  const map = parseMap('..............\n', [], [])
  const g = createGame(map, { ...tinyScenario, armies: [{ id: 'x', name: 'X', factionId: 'romans', col: 0, row: 0 }] })
  const r = moveArmy(g, 'x', at(10, 0))
  expect(r.ok).toBe(true)
  const army = r.state.armies.x!
  expect(army.hex).toEqual(at(6, 0))
  expect(army.movementLeft).toBe(0)
  expect(r.state.map.cells[hexKey(army.hex)]!.terrain).toBe('plains')
})

test('moveArmy keeps leftover points it cannot spend', () => {
  // 24 points: 4 plains (16) then mountain (12) is unaffordable → stop with 8 left
  const map = parseMap('.....m.\n', [], [])
  const g = createGame(map, { ...tinyScenario, armies: [{ id: 'x', name: 'X', factionId: 'romans', col: 0, row: 0 }] })
  const r = moveArmy(g, 'x', at(6, 0))
  expect(r.state.armies.x).toMatchObject({ hex: at(4, 0), movementLeft: 8 })
})

test('moveArmy can leave the road network', () => {
  const r = moveArmy(newGame(), 'legio1', at(1, 4))
  expect(r.ok).toBe(true)
  expect(r.state.armies.legio1!.hex).toEqual(at(1, 4))
})
