import { test, expect } from 'vitest'
import { createGame, parseMap, offsetToAxial } from 'sim'
import { planPreview } from '../src/preview'

const game = createGame(parseMap('..............\n..............\n', [], []), {
  playerFactionId: 'romans',
  factions: [{ id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true }],
  armies: [{ id: 'x', name: 'X', factionId: 'romans', col: 0, row: 0 }],
})

test('splits path into the part reachable this turn', () => {
  const p = planPreview(game, 'x', offsetToAxial(10, 0))!
  expect(p.path).toHaveLength(10)
  expect(p.reachable).toBe(6)
  expect(p.cost).toBe(40)
})

test('null when unreachable or no army', () => {
  expect(planPreview(game, 'x', { q: 99, r: 99 })).toBeNull()
  expect(planPreview(game, 'nope', offsetToAxial(1, 0))).toBeNull()
})
