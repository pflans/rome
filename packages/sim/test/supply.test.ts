import { test, expect } from 'vitest'
import { createGame } from '../src/game'
import { parseMap } from '../src/map/parse'
import { offsetToAxial as at } from '../src/hex'
import { armyMovement, foodCap, foodEaten, followerTotal, trainCapacity } from '../src/supply'
import type { Army, GameState, SupplyRules } from '../src/types'

const rules: SupplyRules = {
  terrainFood: { water: 0, plains: 6, forest: 3, hills: 3, marsh: 2, mountains: 1 },
  followers: [{ id: 'a', name: 'A', gold: 100, upkeep: 10, effect: { capacity: 10 } }],
}
const factions = [{ id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true }]
const game = (): GameState => createGame(parseMap('........~\n', [
  { id: 'rome', name: 'Rome', col: 0, row: 0, factionId: 'romans', population: 5000 },
], []), { playerFactionId: 'romans', factions, armies: [{ id: 'x', name: 'X', factionId: 'romans', col: 4, row: 0 }] }, [], rules)
const withFollowers = (s: GameState, followers: string[]): Army => ({ ...s.armies.x!, train: { food: 0, followers } })

test('foodCap doubles near settlements', () => {
  const s = game()
  expect(foodCap(s, at(1, 0))).toBe(12)
  expect(foodCap(s, at(3, 0))).toBe(6)
  expect(foodCap(s, at(8, 0))).toBe(0)
  expect(foodCap(s, { q: 99, r: 99 })).toBe(0)
})

test('followerTotal halves each repeat', () => {
  const s = game()
  const army = withFollowers(s, ['a', 'a', 'a'])
  expect(followerTotal(s, army, 'capacity')).toBe(17.5)
  expect(trainCapacity(s, army)).toBe(37)
})

test('armyMovement drops 2 per group', () => {
  const s = game()
  expect(armyMovement(withFollowers(s, []))).toBe(24)
  expect(armyMovement(withFollowers(s, ['a', 'a', 'a']))).toBe(18)
})

test('foodEaten rounds up per 100 men', () => {
  const s = game()
  const men = (n: number): Army => ({ ...s.armies.x!, units: [{ id: 'u', defId: 'd', men: n }] })
  expect(foodEaten(men(600))).toBe(6)
  expect(foodEaten(men(601))).toBe(7)
  expect(foodEaten(men(0))).toBe(0)
})
