import { test, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { hexKey } from '../src/hex'
import { parseMap } from '../src/map/parse'
import { validateMap } from '../src/map/load'
import { createGame, type Scenario } from '../src/game'
import { findPath } from '../src/movement'

const root = fileURLToPath(new URL('../../../data/', import.meta.url))
const read = (f: string) => readFileSync(root + f, 'utf8')

const map = parseMap(
  read('map/italy/terrain.txt'),
  JSON.parse(read('map/italy/settlements.json')),
  JSON.parse(read('map/italy/roads.json')),
)
const scenario: Scenario = JSON.parse(read('scenarios/rome-270bc.json'))
const game = createGame(map, scenario)
const town = (id: string) => map.settlements.find(s => s.id === id)!.hex

test('Italy map is valid', () => expect(validateMap(map)).toEqual([]))

test('has the 12 settlements', () => {
  expect(map.settlements.map(s => s.id).sort()).toEqual(
    ['ariminum', 'arretium', 'brundisium', 'capua', 'carthago', 'lilybaeum', 'messana', 'neapolis', 'rhegium', 'roma', 'syracusae', 'tarentum'],
  )
})

test('Roma and Carthago are the largest', () => {
  const pops = map.settlements.map(s => s.population)
  const max = Math.max(...pops)
  expect(map.settlements.find(s => s.id === 'roma')!.population).toBe(max)
  expect(map.settlements.find(s => s.id === 'carthago')!.population).toBe(max)
  for (const p of pops) expect(p).toBeGreaterThanOrEqual(2000)
})

test('scenario factions and player army', () => {
  expect(game.factions.map(f => [f.id, f.culture, f.isPlayer])).toEqual([
    ['romans', 'roman', true], ['carthage', 'punic', false], ['greek_cities', 'greek', false], ['rebels', 'barbarian', false],
  ])
  const legio = Object.values(game.armies).filter(a => a.factionId === 'romans')
  expect(legio).toHaveLength(1)
  expect(legio[0]!.name).toBe('Legio I')
  expect(legio[0]!.hex).toEqual(town('roma'))
  expect(map.cells[hexKey(legio[0]!.hex)]!.terrain).not.toBe('water')
})

test('roads by tier', () => {
  expect(map.roads.map(r => r.tier).sort()).toEqual(['dirt', 'dirt', 'paved'])
})

test('Roma reaches Brundisium by land', () => expect(findPath(game, town('roma'), town('brundisium'))).not.toBeNull())

test('no land path from Roma to Carthago or Sicily', () => {
  expect(findPath(game, town('roma'), town('carthago'))).toBeNull()
  expect(findPath(game, town('roma'), town('messana'))).toBeNull()
})
