import { test, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArmy, runBattleSeries } from '../src/battleStats'
import { WALL_DEFENSE, type BattleInput } from '../src/battle'
import { createGame, type Scenario } from '../src/game'
import { parseMap } from '../src/map/parse'
import { tierOf } from '../src/city'
import type { Unit, UnitDef } from '../src/types'

const root = fileURLToPath(new URL('../../../data/', import.meta.url))
const read = (f: string) => readFileSync(root + f, 'utf8')
const unitList: UnitDef[] = JSON.parse(read('units/units.json'))
const defs = Object.fromEntries(unitList.map(u => [u.id, u]))
const game = createGame(
  parseMap(read('map/italy/terrain.txt'), JSON.parse(read('map/italy/settlements.json')), JSON.parse(read('map/italy/roads.json'))),
  JSON.parse(read('scenarios/rome-270bc.json')) as Scenario, unitList)

const RUNS = 200
const army = (spec: string) => parseArmy(spec, defs)
const series = (attacker: Unit[], defender: Unit[], o: Partial<BattleInput> = {}) => runBattleSeries(
  { attacker, defender, unitDefs: defs, stance: 'attack', terrain: 'plains', wallBonus: 0, ...o }, RUNS, 1)
const winRate = (s: ReturnType<typeof series>) => s.attackerWins / s.runs
const LEGIO_I = 'velites,hastati:2'
const city = (id: string) => game.map.settlements.find(s => s.id === id)!
const walls = (id: string) => WALL_DEFENSE[tierOf(city(id).population)]

test('spears beat cavalry', () => {
  expect(winRate(series(army('italic_horse:2'), army('greek_hoplites:2')))).toBeLessThanOrEqual(0.25)
})

test('cavalry runs down missile troops', () => {
  expect(winRate(series(army('equites:2'), army('greek_peltasts:3')))).toBeGreaterThanOrEqual(0.75)
})

test('heavy infantry grinds light infantry', () => {
  expect(winRate(series(army('legionaries:2'), army('italic_levy:3')))).toBeGreaterThanOrEqual(0.8)
})

test('missiles wear down heavy infantry, and testudo resists them', () => {
  const hastati = series(army('hastati:2'), army('gallic_skirmishers:4')).lossPct.attacker.hastati!
  const legionaries = series(army('legionaries:2'), army('gallic_skirmishers:4')).lossPct.attacker.legionaries!
  expect(hastati).toBeGreaterThanOrEqual(15)
  expect(legionaries).toBeLessThan(hastati)
})

test('stance matters: attack costs both sides more than hold', () => {
  const total = (s: ReturnType<typeof series>) => {
    const avg = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0)
    return avg(s.lossPct.attacker) + avg(s.lossPct.defender)
  }
  const garrison = city('ariminum').garrison
  const attack = series(army(LEGIO_I), garrison, { wallBonus: walls('ariminum') })
  const hold = series(army(LEGIO_I), garrison, { wallBonus: walls('ariminum'), stance: 'hold' })
  expect(total(attack)).toBeGreaterThan(total(hold))
})

test('choosing a target is a real decision', () => {
  const towns = game.map.settlements.filter(s =>
    ['etruscans', 'samnites', 'gauls', 'greek_cities', 'messapians'].includes(s.factionId)
    && tierOf(s.population) === 'town')
  const italianTowns = towns.filter(s => s.id !== 'messana')
  expect(italianTowns.length).toBeGreaterThan(5)
  for (const t of italianTowns) {
    const rate = winRate(series(army(LEGIO_I), t.garrison, { wallBonus: walls(t.id) }))
    expect(rate, `${t.id} ${rate}`).toBeGreaterThanOrEqual(0.4)
    expect(rate, `${t.id} ${rate}`).toBeLessThanOrEqual(0.95)
  }
  expect(winRate(series(army(LEGIO_I), city('capua').garrison, { wallBonus: walls('capua') }))).toBeLessThanOrEqual(0.3)
  const big = 'velites,hastati:2,legionaries:2,equites'
  expect(winRate(series(army(big), city('capua').garrison, { wallBonus: walls('capua') }))).toBeGreaterThanOrEqual(0.5)
})
