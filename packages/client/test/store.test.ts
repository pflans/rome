import { test, expect } from 'vitest'
import { createGame, parseMap } from 'sim'
import { createStore } from '../src/store'

const map = parseMap('....\n....\n', [], [])
const initial = () => createGame(map, {
  playerFactionId: 'romans',
  factions: [{ id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true }],
  armies: [{ id: 'x', name: 'X', factionId: 'romans', col: 0, row: 0 }],
})

test('dispatch endTurn updates season and notifies once', () => {
  const store = createStore(initial())
  let calls = 0
  store.subscribe(() => calls++)
  const r = store.dispatch({ type: 'endTurn' })
  expect(r.ok).toBe(true)
  expect(store.getState().season).toBe('summer')
  expect(calls).toBe(1)
})

test('failed command does not notify', () => {
  const store = createStore(initial())
  const before = store.getState()
  let calls = 0
  store.subscribe(() => calls++)
  const r = store.dispatch({ type: 'moveArmy', armyId: 'nope', to: { q: 1, r: 0 } })
  expect(r.ok).toBe(false)
  expect(calls).toBe(0)
  expect(store.getState()).toBe(before)
})

test('replace swaps state and notifies; unsubscribe stops notifications', () => {
  const store = createStore(initial())
  let calls = 0
  const off = store.subscribe(() => calls++)
  const other = { ...initial(), turn: 9 }
  store.replace(other)
  expect(store.getState()).toBe(other)
  off()
  store.replace(initial())
  expect(calls).toBe(1)
})
