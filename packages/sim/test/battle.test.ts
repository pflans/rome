import { test, expect } from 'vitest'
import { resolveBattle, type BattleInput } from '../src/battle'
import type { Ability, Unit, UnitClass, UnitDef } from '../src/types'
import { deepFreeze } from './fixtures'

const def = (id: string, cls: UnitClass, o: Partial<UnitDef> = {}): UnitDef => ({
  id, name: id, culture: 'x', men: 300, gold: 100, upkeep: 10, minTier: 'village',
  class: cls, strength: 6, defense: 5, charge: 0, missile: 0, morale: 60, speed: 4, ...o,
})
const phalanx: Ability = { id: 'phalanx', name: 'Phalanx', story: '', modifiers: [
  { when: { phase: 'melee', flanked: false }, attack: 1.3, damageTaken: 0.8 }, { when: { flanked: true }, damageTaken: 1.5 }] }
const defs: Record<string, UnitDef> = {
  heavy: def('heavy', 'heavy_infantry'),
  heavy400: def('heavy400', 'heavy_infantry', { men: 400 }),
  light: def('light', 'light_infantry', { men: 100 }),
  cav: def('cav', 'cavalry', { speed: 8 }),
  stubborn: def('stubborn', 'heavy_infantry', { morale: 9999, strength: 0.01 }),
  wall: def('wall', 'heavy_infantry', { morale: 9999, strength: 1 }),
  timid: def('timid', 'heavy_infantry', { morale: 1 }),
  shaky: def('shaky', 'heavy_infantry', { morale: 12 }),
  archer: def('archer', 'missile', { missile: 5 }),
  noshot: def('noshot', 'missile', { missile: 0 }),
  spear: def('spear', 'spear', { abilities: [phalanx] }),
}
let n = 0
const units = (...ids: string[]): Unit[] => ids.map(d => ({ id: `x${++n}`, defId: d, men: defs[d]!.men }))
const input = (attacker: Unit[], defender: Unit[], o: Partial<BattleInput> = {}): BattleInput =>
  ({ attacker, defender, unitDefs: defs, terrain: 'plains', wallBonus: 0, seed: 1, ...o })

test('same input and seed give the same result', () => {
  const i = input(units('heavy', 'cav'), units('heavy', 'light'))
  expect(resolveBattle(i)).toEqual(resolveBattle(i))
})

test('different seeds give different results', () => {
  const a = units('heavy', 'cav'), d = units('heavy', 'light')
  const results = [1, 2, 3, 4, 5].map(seed => JSON.stringify(resolveBattle(input(a, d, { seed }))))
  expect(new Set(results).size).toBeGreaterThan(1)
})

test('does not mutate input', () => {
  const i = deepFreeze(input(units('heavy', 'cav', 'light'), units('heavy', 'archer')))
  expect(() => resolveBattle(i)).not.toThrow()
})

test('an empty defender loses in 0 rounds', () => {
  const r = resolveBattle(input(units('heavy'), [], { seed: 77 }))
  expect(r).toMatchObject({ winner: 'attacker', endedBy: 'empty', rounds: 0, seed: 77, events: [] })
  expect(r.attacker[0]!.menAfter).toBe(300)
})

test('a strong army beats a weak one', () => {
  const r = resolveBattle(input(units('heavy400', 'heavy400', 'heavy400', 'heavy400'), units('light')))
  expect(r.winner).toBe('attacker')
  expect(r.endedBy).toBe('rout')
  expect(r.rounds).toBeLessThan(12)
})

test('the defender holds after 12 rounds', () => {
  const r = resolveBattle(input(units('stubborn'), units('stubborn')))
  expect(r).toMatchObject({ winner: 'defender', endedBy: 'time', rounds: 12 })
})

test('a routed unit returns at half strength', () => {
  const r = resolveBattle(input(units('timid'), units('heavy')))
  const o = r.attacker[0]!
  expect(o.routed).toBe(true)
  expect(o.menAfter).toBeLessThanOrEqual(150)
  expect(r.winner).toBe('defender')
})

test('a wing with no opponent flanks the centre', () => {
  const r = resolveBattle(input(units('cav', 'heavy'), units('heavy')))
  expect(r.events).toContainEqual(expect.objectContaining({ kind: 'flank', side: 'attacker', slot: 'left', target: 'centre', round: 1 }))
})

test('rout spreads panic', () => {
  const r = resolveBattle(input(units('heavy'), units('timid', 'shaky')))
  expect(r.rounds).toBe(1)
  expect(r.defender.map(o => o.routed)).toEqual([true, true])
  expect(r.events.filter(e => e.kind === 'rout' && e.side === 'defender')).toHaveLength(2)
})

test('missile units shoot and do not melee', () => {
  const shot = resolveBattle(input(units('archer'), units('wall')))
  expect(shot.defender[0]!.menAfter).toBeLessThan(300)
  const blank = resolveBattle(input(units('noshot'), units('wall')))
  expect(blank.defender[0]!.menAfter).toBe(300)
})

test('ability triggers are counted once per exchange and evented once per unit', () => {
  const r = resolveBattle(input(units('spear'), units('heavy')))
  expect(r.abilityTriggers['spear:phalanx']).toBeGreaterThan(0)
  expect(r.events.filter(e => e.kind === 'ability')).toHaveLength(1)
})

test('walls reduce attacker kills', () => {
  const a = units('wall'), d = units('wall')
  const open = resolveBattle(input(a, d))
  const walled = resolveBattle(input(a, d, { wallBonus: 5 }))
  expect(walled.defender[0]!.menAfter).toBeGreaterThan(open.defender[0]!.menAfter)
})

test('starting morale varies with the seed', () => {
  const a = units('heavy', 'heavy'), d = units('heavy', 'heavy')
  const rounds = new Set([1, 2, 3, 4, 5, 6, 7, 8].map(seed => {
    const r = resolveBattle(input(a, d, { seed }))
    return `${r.winner}:${r.rounds}`
  }))
  expect(rounds.size).toBeGreaterThan(1)
})

test('trains do not change the battle', () => {
  const a = units('heavy', 'cav'), d = units('heavy', 'light')
  expect(resolveBattle(input(a, d, { trains: { attacker: { food: 20, followers: ['x'] }, defender: { food: 3, followers: [] } } })))
    .toEqual(resolveBattle(input(a, d)))
})

test('defenderMorale lowers defender morale', () => {
  const a = units('heavy'), d = units('heavy')
  const normal = resolveBattle(input(a, d))
  const shaken = resolveBattle(input(a, d, { defenderMorale: 0.01 }))
  expect(shaken.rounds).toBeLessThan(normal.rounds)
  expect(shaken.winner).toBe('attacker')
})
