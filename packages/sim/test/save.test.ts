import { test, expect } from 'vitest'
import { createGame } from '../src/game'
import { serialize, deserialize } from '../src/save'
import { tinyMap, tinyScenario } from './fixtures'

const g = createGame(tinyMap(), tinyScenario)

test('save round-trips', () => expect(deserialize(serialize(g))).toEqual({ ok: true, state: g }))

test('deserialize rejects bad json and wrong version', () => {
  expect(deserialize('{nope').ok).toBe(false)
  const wrong = deserialize(JSON.stringify({ ...g, version: 2 }))
  expect(wrong.ok).toBe(false)
  if (!wrong.ok) expect(wrong.error).toContain('version')
})

test('deserialize rejects saves missing required fields', () => {
  const { armies: _, ...rest } = g
  expect(deserialize(JSON.stringify(rest)).ok).toBe(false)
  expect(deserialize('null').ok).toBe(false)
  expect(deserialize('42').ok).toBe(false)
})

test('deserialize rejects saves whose fields have the wrong shape', () => {
  const broken = [
    { ...g, map: null },
    { ...g, map: { ...g.map, cells: [] } },
    { ...g, map: { ...g.map, settlements: {} } },
    { ...g, armies: [] },
    { ...g, season: 'monsoon' },
    { ...g, fog: null },
    { ...g, turn: '3' },
    { ...g, factions: {} },
  ]
  for (const b of broken) expect(deserialize(JSON.stringify(b)).ok).toBe(false)
})
