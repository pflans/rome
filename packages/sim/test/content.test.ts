import { test, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { hexDistance, hexKey } from '../src/hex'
import { parseMap } from '../src/map/parse'
import { validateMap } from '../src/map/load'
import { createGame, type Scenario } from '../src/game'
import type { UnitDef } from '../src/types'
import { findPath } from '../src/movement'

const root = fileURLToPath(new URL('../../../data/', import.meta.url))
const read = (f: string) => readFileSync(root + f, 'utf8')

const map = parseMap(
  read('map/italy/terrain.txt'),
  JSON.parse(read('map/italy/settlements.json')),
  JSON.parse(read('map/italy/roads.json')),
)
const scenario: Scenario = JSON.parse(read('scenarios/rome-270bc.json'))
const units: UnitDef[] = JSON.parse(read('units/units.json'))
const game = createGame(map, scenario, units)
const OVERSEAS = ['syracusae', 'messana', 'lilybaeum', 'carthago']
const town = (id: string) => map.settlements.find(s => s.id === id)!.hex

test('Italy map is valid', () => expect(validateMap(map)).toEqual([]))

test('Italy has at least 20 settlements reachable by land from Roma', () => {
  const italian = map.settlements.filter(s => !OVERSEAS.includes(s.id))
  expect(italian.length).toBeGreaterThanOrEqual(20)
  for (const s of italian) expect(findPath(game, town('roma'), s.hex), s.id).not.toBeNull()
})

test('Rome owns Roma and three Latin towns', () => {
  expect(map.settlements.filter(s => s.factionId === 'romans').map(s => s.id).sort()).toEqual(['antium', 'roma', 'signia', 'tibur'])
})

test('every independent Italian people owns at least one settlement', () => {
  for (const f of ['etruscans', 'samnites', 'gauls', 'greek_cities', 'messapians']) {
    expect(map.settlements.some(s => s.factionId === f), f).toBe(true)
  }
})

test('every settlement has a known owner and no two are adjacent', () => {
  const ids = scenario.factions.map(f => f.id)
  for (const s of map.settlements) expect(ids).toContain(s.factionId)
  for (const a of map.settlements) for (const b of map.settlements) {
    if (a !== b) expect(hexDistance(a.hex, b.hex), `${a.id}/${b.id}`).toBeGreaterThanOrEqual(2)
  }
})

test('Roma is the largest settlement', () => {
  const roma = map.settlements.find(s => s.id === 'roma')!
  expect(roma.population).toBe(24000)
  for (const s of map.settlements) expect(s.population).toBeLessThanOrEqual(roma.population)
  for (const s of map.settlements) expect(s.population).toBeGreaterThanOrEqual(2000)
})

test('independent Italian cities start garrisoned', () => {
  for (const s of game.map.settlements) {
    if (s.factionId === 'romans' || OVERSEAS.includes(s.id)) continue
    expect(s.garrison.length, s.id).toBeGreaterThan(0)
  }
})

test('unit roster is well formed', () => {
  expect(new Set(units.map(u => u.id)).size).toBe(units.length)
  expect(units.filter(u => u.culture === 'roman').map(u => u.id)).toEqual(['velites', 'hastati', 'legionaries', 'equites'])
  for (const c of ['italic', 'greek', 'gallic', 'etruscan']) expect(units.filter(u => u.culture === c)).toHaveLength(3)
  for (const u of units) {
    expect(u.men).toBeGreaterThanOrEqual(100); expect(u.men).toBeLessThanOrEqual(400)
    expect(u.gold).toBeGreaterThanOrEqual(100); expect(u.gold).toBeLessThanOrEqual(700)
    expect(u.upkeep).toBeGreaterThanOrEqual(10); expect(u.upkeep).toBeLessThanOrEqual(60)
  }
})

test('scenario factions and player army', () => {
  expect(game.factions.map(f => [f.id, f.culture, f.isPlayer])).toEqual([
    ['romans', 'roman', true], ['carthage', 'punic', false], ['greek_cities', 'greek', false], ['rebels', 'barbarian', false],
    ['etruscans', 'etruscan', false], ['samnites', 'italic', false], ['gauls', 'gallic', false], ['messapians', 'italic', false],
  ])
  expect(game.treasury).toBe(3000)
  const legio = Object.values(game.armies).filter(a => a.factionId === 'romans')
  expect(legio).toHaveLength(1)
  expect(legio[0]!.name).toBe('Legio I')
  expect(legio[0]!.units.map(u => u.defId)).toEqual(['velites', 'hastati', 'hastati'])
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

test('every unit has a class and combat stats', () => {
  const classes = ['light_infantry', 'heavy_infantry', 'spear', 'missile', 'cavalry']
  for (const u of units) {
    expect(classes, u.id).toContain(u.class)
    for (const k of ['strength', 'defense', 'morale', 'speed'] as const) expect(u[k], `${u.id}.${k}`).toBeGreaterThan(0)
    for (const k of ['charge', 'missile'] as const) expect(u[k], `${u.id}.${k}`).toBeGreaterThanOrEqual(0)
  }
})

test('abilities named in the spec exist', () => {
  const has = (unit: string, ability: string) =>
    expect(units.find(u => u.id === unit)?.abilities?.map(a => a.id), unit).toContain(ability)
  has('legionaries', 'testudo')
  has('greek_hoplites', 'phalanx')
  has('etruscan_hoplites', 'phalanx')
  has('gallic_warband', 'warcry')
  has('samnite_warriors', 'hill_fighters')
})

test('supply data covers every terrain and the four follower kinds', () => {
  const supply = JSON.parse(read('supply/supply.json'))
  expect(Object.keys(supply.terrainFood).sort()).toEqual(['forest', 'hills', 'marsh', 'mountains', 'plains', 'water'])
  expect(supply.followers.map((f: { id: string }) => f.id)).toEqual(['sutlers', 'smiths', 'sappers', 'surgeons'])
  for (const f of supply.followers) {
    const fields = Object.values(f.effect) as number[]
    expect(fields, f.id).toHaveLength(1)
    expect(fields[0]).toBeGreaterThan(0)
  }
})
