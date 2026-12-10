import { test, expect } from 'vitest'
import { createGame } from '../src/game'
import { serialize, deserialize } from '../src/save'
import { tinyMap, tinyScenario, tinyUnitDefs } from './fixtures'

const g = createGame(tinyMap(), tinyScenario, tinyUnitDefs)

test('save round-trips', () => expect(deserialize(serialize(g))).toEqual({ ok: true, state: g }))

test('deserialize rejects bad json and wrong version', () => {
  expect(deserialize('{nope').ok).toBe(false)
  const wrong = deserialize(JSON.stringify({ ...g, version: 5 }))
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

test('deserialize rejects version 1 saves', () => {
  const old = deserialize(JSON.stringify({ ...g, version: 1 }))
  expect(old.ok).toBe(false)
  if (!old.ok) expect(old.error).toContain('version')
})

test('deserialize rejects a save missing treasury or unit definitions', () => {
  const { treasury: _t, ...noTreasury } = g
  const { unitDefs: _u, ...noDefs } = g
  expect(deserialize(JSON.stringify(noTreasury)).ok).toBe(false)
  expect(deserialize(JSON.stringify(noDefs)).ok).toBe(false)
  expect(deserialize(JSON.stringify({ ...g, nextId: 'x' })).ok).toBe(false)
})

test('deserialize rejects version 2 saves', () => {
  const old = deserialize(JSON.stringify({ ...g, version: 2 }))
  expect(old.ok).toBe(false)
  if (!old.ok) expect(old.error).toContain('version')
})

test('deserialize rejects a save missing rngSeed', () => {
  const { rngSeed: _gone, ...rest } = g
  expect(deserialize(JSON.stringify(rest)).ok).toBe(false)
})

test('deserialize rejects version 3 saves', () => {
  const old = deserialize(JSON.stringify({ ...g, version: 3 }))
  expect(old.ok).toBe(false)
  if (!old.ok) expect(old.error).toContain('version')
})

test('deserialize rejects a save missing food', () => {
  const { food: _gone, ...rest } = g
  expect(deserialize(JSON.stringify(rest)).ok).toBe(false)
})
