import { test, expect } from 'vitest'
import { createGame, hexKey, offsetToAxial, parseMap } from 'sim'
import { visibleScars } from '../src/render/scars'

test('visibleScars lists scarred hexes in sight and skips unexplored ones', () => {
  const s = createGame(parseMap('.'.repeat(14) + '\n', [], []), {
    playerFactionId: 'romans',
    factions: [{ id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true }],
    armies: [{ id: 'a', name: 'A', factionId: 'romans', col: 0, row: 0 }],
  })
  const near = offsetToAxial(1, 0), mid = offsetToAxial(2, 0), far = offsetToAxial(12, 0)
  expect(s.fog.romans![hexKey(far)]).toBe('unexplored')
  const scarred = { ...s, scars: { [hexKey(near)]: 'ravaged' as const, [hexKey(mid)]: 'foraged' as const, [hexKey(far)]: 'ravaged' as const } }
  expect(visibleScars(scarred)).toEqual([{ hex: near, scar: 'ravaged' }, { hex: mid, scar: 'foraged' }])
})
