import { test, expect } from 'vitest'
import { createGame, applyCommand, BASE_MOVEMENT } from '../src/game'
import type { GameState } from '../src/types'
import { tinyMap, tinyScenario, deepFreeze } from './fixtures'

const newGame = () => createGame(tinyMap(), tinyScenario)
const endTurn = (s: GameState) => {
  const r = applyCommand(s, { type: 'endTurn' })
  if (!r.ok) throw new Error(r.error)
  return r.state
}

test('new game starts spring 270 BC turn 0', () => {
  const g = newGame()
  expect(g).toMatchObject({ version: 1, turn: 0, year: -270, season: 'spring', playerFactionId: 'romans' })
  expect(g.armies.legio1).toEqual({ id: 'legio1', name: 'Legio I', factionId: 'romans', hex: { q: 0, r: 2 }, movementLeft: BASE_MOVEMENT })
})

test('endTurn cycles four seasons then increments year', () => {
  let g = newGame()
  const seen: string[] = []
  for (let i = 0; i < 4; i++) { g = endTurn(g); seen.push(`${g.season} ${g.year}`) }
  expect(seen).toEqual(['summer -270', 'autumn -270', 'winter -270', 'spring -269'])
  expect(g.turn).toBe(4)
})

test('endTurn restores army movement', () => {
  const g = newGame()
  g.armies.legio1!.movementLeft = 0
  expect(endTurn(g).armies.legio1!.movementLeft).toBe(BASE_MOVEMENT)
})

test('applyCommand does not mutate input', () => {
  const g = deepFreeze(structuredClone(newGame()))
  const before = structuredClone(g)
  endTurn(g)
  expect(g).toEqual(before)
})
