import { test, expect } from 'vitest'
import { createGame, applyCommand, BASE_MOVEMENT } from '../src/game'
import type { GameState } from '../src/types'
import { parseMap } from '../src/map/parse'
import { foodCap } from '../src/supply'
import { parseHexKey } from '../src/hex'
import { tinyMap, tinyScenario, tinyUnitDefs, deepFreeze, COMBAT } from './fixtures'

const newGame = () => createGame(tinyMap(), tinyScenario, tinyUnitDefs)
const endTurn = (s: GameState) => {
  const r = applyCommand(s, { type: 'endTurn' })
  if (!r.ok) throw new Error(r.error)
  return r.state
}

test('new game starts spring 270 BC turn 0', () => {
  const g = newGame()
  expect(g).toMatchObject({ version: 4, turn: 0, year: -270, season: 'spring', playerFactionId: 'romans' })
  expect(g.armies.legio1).toMatchObject({ id: 'legio1', name: 'Legio I', factionId: 'romans', hex: { q: 0, r: 2 }, movementLeft: BASE_MOVEMENT })
})

test('new game has treasury and unit definitions', () => {
  const g = newGame()
  expect(g.treasury).toBe(1000)
  expect(g.unitDefs.hastati).toEqual(tinyUnitDefs[0])
  expect(g.nextId).toBe(3)
})

test('scenario army units become unit instances', () => {
  expect(newGame().armies.legio1!.units).toEqual([
    { id: 'u1', defId: 'hastati', men: 300 },
    { id: 'u2', defId: 'hastati', men: 300 },
  ])
  expect(newGame().armies.punic1!.units).toEqual([])
})

const gallicDefs = [
  { id: 'warband', name: 'Warband', culture: 'gallic', men: 200, gold: 100, upkeep: 10, minTier: 'village' as const, ...COMBAT },
  { id: 'horse', name: 'Horse', culture: 'gallic', men: 100, gold: 200, upkeep: 20, minTier: 'town' as const, ...COMBAT },
]
const gallicTown = (owner: string) => createGame(
  parseMap('....\n....\n', [{ id: 't', name: 'T', col: 1, row: 0, factionId: owner, population: 3000 }], []),
  { playerFactionId: 'romans', factions: [
    { id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true },
    { id: 'gauls', name: 'Gauls', culture: 'gallic', isPlayer: false }], armies: [] },
  gallicDefs,
)

test('independent city gets a garrison by tier and culture', () => {
  const g = gallicTown('gauls')
  expect(g.map.settlements[0]!.garrison).toEqual([
    { id: 'u1', defId: 'warband', men: 200 },
    { id: 'u2', defId: 'horse', men: 100 },
    { id: 'u3', defId: 'warband', men: 200 },
  ])
})

test('player city has no garrison', () => {
  expect(gallicTown('romans').map.settlements[0]!.garrison).toEqual([])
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

test('new game has a seed', () => {
  const g = newGame()
  expect(g.rngSeed).toBe(1)
  expect(createGame(tinyMap(), { ...tinyScenario, seed: 42 }, tinyUnitDefs).rngSeed).toBe(42)
})

test('independent garrisons recover to full strength at end of turn', () => {
  const g = gallicTown('gauls')
  const town = g.map.settlements[0]!
  const beaten: GameState = { ...g, map: { ...g.map, settlements: [{ ...town, garrison: [{ id: 'u1', defId: 'warband', men: 50 }] }] } }
  const next = endTurn(beaten)
  const garrison = next.map.settlements[0]!.garrison
  expect(garrison.map(u => u.defId).sort()).toEqual(['horse', 'warband', 'warband'])
  expect(garrison.find(u => u.id === 'u1')).toEqual({ id: 'u1', defId: 'warband', men: 200 })
  expect(garrison.every(u => u.men === gallicDefs.find(d => d.id === u.defId)!.men)).toBe(true)
  expect(new Set(garrison.map(u => u.id)).size).toBe(3)
  expect(next.nextId).toBe(beaten.nextId + 2)
})

test('player cities get no garrison at end of turn', () => {
  expect(endTurn(gallicTown('romans')).map.settlements[0]!.garrison).toEqual([])
})

test('new game is version 4 with a full food map and trains', () => {
  const g = newGame()
  expect(g.version).toBe(4)
  for (const [k, cell] of Object.entries(g.map.cells)) {
    if (cell.terrain === 'water') continue
    expect(g.food[k], k).toBe(foodCap(g, parseHexKey(k)))
  }
  expect(g.scars).toEqual({})
  expect(g.armies.legio1!.train).toEqual({ food: 20, followers: [] })
})
