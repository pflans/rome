import { test, expect } from 'vitest'
import { applyCommand, createGame } from '../src/game'
import { parseMap } from '../src/map/parse'
import { hexDistance, hexKey, offsetToAxial as at } from '../src/hex'
import { DEFAULT_SUPPLY, foodCap } from '../src/supply'
import { provinceOwner } from '../src/raid'
import type { Command, CommandResult, GameState } from '../src/types'
import { deepFreeze } from './fixtures'

const factions = [
  { id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true },
  { id: 'gauls', name: 'Gauls', culture: 'gallic', isPlayer: false },
]
/** 3 rows of plains; `rome` at (0,1), `gal` (pop 3000) at (6,1); army `x` at (col,1) with an empty train. */
function raidGame(col = 4, food = 0): GameState {
  const g = createGame(parseMap('.........\n.........\n.........\n', [
    { id: 'rome', name: 'Rome', col: 0, row: 1, factionId: 'romans', population: 3000 },
    { id: 'gal', name: 'Gal', col: 6, row: 1, factionId: 'gauls', population: 3000 },
  ], []), { playerFactionId: 'romans', factions, armies: [{ id: 'x', name: 'X', factionId: 'romans', col, row: 1 }] }, [], DEFAULT_SUPPLY)
  return { ...g, armies: { x: { ...g.armies.x!, train: { food, followers: [] } } } }
}
const run = (s: GameState, cmd: Command) => applyCommand(s, cmd)
const ok = (r: CommandResult) => { if (!r.ok) throw new Error(r.error); return r.state }
const err = (r: CommandResult) => (r.ok ? null : r.error)
const forage: Command = { type: 'forage', armyId: 'x' }
const ravage: Command = { type: 'ravage', armyId: 'x' }
const city = (s: GameState, id: string) => s.map.settlements.find(c => c.id === id)!

test('forage fills the train from the nearest hexes', () => {
  const s = raidGame()
  const n = ok(run(s, forage))
  expect(n.armies.x!.train.food).toBe(20)
  const taken = Object.keys(s.food).filter(k => n.food[k] !== s.food[k])
  expect(taken).toContain(hexKey(at(4, 1)))
  expect(taken.reduce((t, k) => t + s.food[k]! - n.food[k]!, 0)).toBe(20)
  expect(Object.keys(n.scars).sort()).toEqual(taken.sort())
  expect(Object.values(n.scars).every(v => v === 'foraged')).toBe(true)
})

test('forage hurts nearby cities', () => {
  const n = ok(run(raidGame(), forage))
  expect(city(n, 'gal')).toMatchObject({ population: 2940, foragedUntil: 2 })
  expect(city(n, 'rome').population).toBe(3000)
})

test('forage and ravage need an army that has not moved', () => {
  const moved = ok(run(raidGame(), { type: 'moveArmy', armyId: 'x', to: at(5, 1) }))
  for (const cmd of [forage, ravage]) {
    const r = run(moved, cmd)
    expect(err(r)).toBe('Army has moved')
    expect(r.state).toBe(moved)
  }
})

test("an army can't move after foraging", () => {
  const n = ok(run(raidGame(), forage))
  expect(err(run(n, { type: 'moveArmy', armyId: 'x', to: at(3, 1) }))).toBe('No movement left')
})

test('ravage strips enemy land, takes loot and marks cities', () => {
  const s = raidGame()
  const pre = { ...s, food: { ...s.food, [hexKey(at(5, 1))]: 3 }, scars: { [hexKey(at(5, 1))]: 'foraged' as const } }
  const n = ok(run(pre, ravage))
  let stripped = 0
  for (const k of Object.keys(pre.food)) {
    const hex = { q: Number(k.split(',')[0]), r: Number(k.split(',')[1]) }
    if (hexDistance(hex, at(4, 1)) > 2 || provinceOwner(pre, hex) === 'romans') continue
    expect(n.food[k], k).toBe(0)
    expect(n.scars[k], k).toBe('ravaged')
    stripped += pre.food[k]!
  }
  expect(n.treasury).toBe(pre.treasury + stripped * 3)
  expect(n.armies.x!.train.food).toBe(20)
  expect(city(n, 'gal')).toMatchObject({ population: 2850, ravagedUntil: 4, factionId: 'gauls' })
  expect(city(n, 'rome').population).toBe(3000)
  expect(n.armies.x!.movementLeft).toBe(0)
})

test('ravage rejects own land and spares own hexes', () => {
  const own = raidGame(1)
  expect(err(run(own, ravage))).toBe('Not enemy land')
  const s = raidGame()
  const roman = hexKey(at(2, 1))
  expect(provinceOwner(s, at(2, 1))).toBe('romans')
  const n = ok(run(s, ravage))
  expect(n.food[roman]).toBe(s.food[roman])
  expect(n.scars[roman]).toBeUndefined()
  expect(foodCap(s, at(2, 1))).toBe(s.food[roman])
})

test('forage with a full train is rejected', () => {
  expect(err(run(raidGame(4, 20), forage))).toBe('Train is full')
})

test('raid commands do not mutate input', () => {
  const s = deepFreeze(raidGame())
  expect(() => run(s, forage)).not.toThrow()
  expect(() => run(s, ravage)).not.toThrow()
})

test("stripping the ring during a siege shortens the city's food", () => {
  const s = raidGame(5)
  const galHex = s.map.settlements.find(c => c.id === 'gal')!.hex
  const besieged = { ...s, map: { ...s.map, settlements: s.map.settlements.map(c => (c.id === 'gal' ? { ...c, siege: { armyId: 'x', turns: 1 }, siegeFood: 40 } : c)) } }
  const n = ok(run(besieged, forage))
  let lost = 0
  for (const k of Object.keys(s.food)) {
    const [q, r] = k.split(',').map(Number)
    if (hexDistance({ q: q!, r: r! }, galHex) <= 1) lost += Math.floor(0.5 * (s.food[k]! - n.food[k]!))
  }
  expect(lost).toBeGreaterThan(0)
  expect(city(n, 'gal').siegeFood).toBe(40 - lost)
})
