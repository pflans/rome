import { test, expect } from 'vitest'
import { offsetToAxial, hexKey } from '../src/hex'
import { createGame, applyCommand } from '../src/game'
import { parseMap } from '../src/map/parse'
import { visibleHexes, ARMY_SIGHT } from '../src/fog'
import type { GameState } from '../src/types'
import { tinyMap, tinyScenario, tinyUnitDefs } from './fixtures'

const at = (col: number, row: number) => hexKey(offsetToAxial(col, row))
const fogAt = (s: GameState, f: string, col: number, row: number) => s.fog[f]![at(col, row)]

function stripGame(cols: number, highway = false) {
  const path = Array.from({ length: cols }, (_, c) => [c, 0])
  const roads = highway ? [{ id: 'h', tier: 'highway', path }] : []
  const map = parseMap('.'.repeat(cols) + '\n', [], roads)
  return createGame(map, { ...tinyScenario, armies: [{ id: 'x', name: 'X', factionId: 'romans', col: 0, row: 0 }] })
}
const move = (s: GameState, col: number) => {
  const r = applyCommand(s, { type: 'moveArmy', armyId: 'x', to: offsetToAxial(col, 0) })
  if (!r.ok) throw new Error(r.error)
  return r.state
}

test('new game: hexes near player army are visible, far ones unexplored', () => {
  const g = createGame(tinyMap(), tinyScenario, tinyUnitDefs)
  expect(fogAt(g, 'romans', 1, 2)).toBe('visible')
  expect(fogAt(g, 'romans', 4, 2)).toBe('visible')
  expect(fogAt(g, 'romans', 7, 5)).toBe('unexplored')
  expect(Object.keys(g.fog.romans!)).toHaveLength(48)
})

test('hexes left behind become explored', () => {
  const g = move(stripGame(14), 5)
  expect(fogAt(g, 'romans', 0, 0)).toBe('explored')
  expect(fogAt(g, 'romans', 1, 0)).toBe('explored')
  expect(fogAt(g, 'romans', 5 + ARMY_SIGHT, 0)).toBe('visible')
  expect(fogAt(g, 'romans', 5 + ARMY_SIGHT + 1, 0)).toBe('unexplored')
})

test('explored hexes stay explored after later moves and turns', () => {
  let g = move(stripGame(20, true), 10)
  g = applyCommand(g, { type: 'endTurn' }).state
  g = move(g, 19)
  expect(fogAt(g, 'romans', 0, 0)).toBe('explored')
})

test('fog updates after each step of a move', () => {
  // Highway steps cost 1: col 20 in one move. Col 10 is out of sight from cols 0 and 20.
  const g = move(stripGame(30, true), 20)
  expect(fogAt(g, 'romans', 10, 0)).toBe('explored')
  expect(fogAt(g, 'romans', 25, 0)).toBe('unexplored')
})

test('owned settlement reveals radius 2', () => {
  const g = createGame(tinyMap(), { ...tinyScenario, armies: [] }, tinyUnitDefs)
  expect(fogAt(g, 'romans', 3, 2)).toBe('visible') // 2 from Alba
  expect(fogAt(g, 'romans', 4, 2)).toBe('unexplored') // 3 from Alba
})

test('fog for other factions is computed independently', () => {
  const g = createGame(tinyMap(), tinyScenario, tinyUnitDefs)
  expect(fogAt(g, 'romans', 6, 5)).toBe('unexplored')
  expect(fogAt(g, 'carthage', 6, 5)).toBe('visible')
  expect(fogAt(g, 'carthage', 0, 0)).toBe('unexplored')
})

test('visibleHexes is clipped to the map', () => {
  const g = createGame(tinyMap(), tinyScenario, tinyUnitDefs)
  for (const k of visibleHexes(g, 'romans')) expect(g.map.cells[k]).toBeDefined()
})
