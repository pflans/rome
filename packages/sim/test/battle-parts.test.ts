import { test, expect } from 'vitest'
import {
  abilityMultiplier, deploy, exchangeKills, matchup, moraleLoss, panicNeighbours, type Exchange,
} from '../src/battle'
import type { Ability, Unit, UnitClass, UnitDef } from '../src/types'

const def = (id: string, cls: UnitClass, o: Partial<UnitDef> = {}): UnitDef => ({
  id, name: id, culture: 'x', men: 300, gold: 100, upkeep: 10, minTier: 'village',
  class: cls, strength: 6, defense: 5, charge: 0, missile: 0, morale: 60, speed: 4, ...o,
})
const phalanx: Ability = {
  id: 'phalanx', name: 'Phalanx', story: '', modifiers: [
    { when: { phase: 'melee', flanked: false }, attack: 1.3, damageTaken: 0.8 },
    { when: { flanked: true }, damageTaken: 1.5 },
  ],
}
const warcry: Ability = { id: 'warcry', name: 'Warcry', story: '', modifiers: [
  { when: { rounds: [1, 1] }, attack: 1.6 }, { when: { rounds: [4, 12] }, attack: 0.85 }] }
const hills: Ability = { id: 'hill_fighters', name: 'Hill fighters', story: '', modifiers: [
  { when: { terrain: ['hills', 'mountains'] }, attack: 1.25, damageTaken: 0.85 }] }
const vsCav: Ability = { id: 'anti_cav', name: 'Anti cav', story: '', modifiers: [
  { when: { enemyClass: ['cavalry'] }, attack: 2 }] }

const defs: Record<string, UnitDef> = {
  heavy: def('heavy', 'heavy_infantry'), cav: def('cav', 'cavalry'), spear: def('spear', 'spear'),
  missile: def('missile', 'missile'), light: def('light', 'light_infantry'),
}
const u = (id: string, defId: string): Unit => ({ id, defId, men: 300 })

test('deploy puts cavalry on alternating wings, infantry centre, missiles behind, light in reserve', () => {
  const units = [u('c1', 'cav'), u('h', 'heavy'), u('c2', 'cav'), u('m', 'missile'), u('l', 'light'), u('c3', 'cav'), u('s', 'spear')]
  const d = deploy(units, defs)
  const ids = (k: keyof typeof d) => d[k].map(x => x.id)
  expect(ids('left')).toEqual(['c1', 'c3'])
  expect(ids('right')).toEqual(['c2'])
  expect(ids('centre')).toEqual(['h', 's'])
  expect(ids('missile')).toEqual(['m'])
  expect(ids('reserve')).toEqual(['l'])
})

test('matchup values', () => {
  expect(matchup('melee', 'spear', 'cavalry')).toBe(1.6)
  expect(matchup('melee', 'cavalry', 'spear')).toBe(0.5)
  expect(matchup('melee', 'heavy_infantry', 'heavy_infantry')).toBe(1)
  expect(matchup('missile', 'missile', 'heavy_infantry')).toBe(1.4)
})

test('abilityMultiplier', () => {
  const ctx = { round: 2, phase: 'melee' as const, terrain: 'plains' as const, flanked: false }
  const hop = def('hop', 'spear', { abilities: [phalanx] })
  expect(abilityMultiplier(hop, 'attack', ctx)).toEqual({ value: 1.3, triggered: ['phalanx'] })
  expect(abilityMultiplier(hop, 'damageTaken', { ...ctx, flanked: true })).toEqual({ value: 1.5, triggered: [] })
  expect(abilityMultiplier(hop, 'attack', { ...ctx, flanked: true })).toEqual({ value: 1, triggered: [] })
  const war = def('war', 'light_infantry', { abilities: [warcry] })
  expect(abilityMultiplier(war, 'attack', ctx)).toEqual({ value: 1, triggered: [] })
  expect(abilityMultiplier(war, 'attack', { ...ctx, round: 5 }).value).toBe(0.85)
  const hill = def('hill', 'light_infantry', { abilities: [hills] })
  expect(abilityMultiplier(hill, 'attack', { ...ctx, terrain: 'hills' }).value).toBe(1.25)
  expect(abilityMultiplier(hill, 'attack', ctx).value).toBe(1)
  const anti = def('anti', 'spear', { abilities: [vsCav] })
  expect(abilityMultiplier(anti, 'attack', ctx)).toEqual({ value: 1, triggered: [] })
  expect(abilityMultiplier(anti, 'attack', { ...ctx, enemyClass: 'cavalry' }).value).toBe(2)
})

const ex = (o: Partial<Exchange> = {}): Exchange => ({
  attacker: { def: defs.heavy!, men: 300, flanked: false },
  defender: { def: defs.heavy!, men: 300, flanked: false },
  phase: 'melee', round: 2, stance: 'hold', attackerSide: 'attacker', flank: false, terrain: 'plains', wallBonus: 0, ...o,
})

test('exchangeKills follows the formula', () => {
  expect(exchangeKills(ex(), 0.5).kills).toBe(12)
  expect(exchangeKills(ex({ stance: 'attack' }), 0.5).kills).toBe(17)
  expect(exchangeKills(ex({ stance: 'attack', round: 1 }), 0.5).kills).toBe(22)
  expect(exchangeKills(ex({ wallBonus: 5 }), 0.5).kills).toBe(9)
  expect(exchangeKills(ex({ flank: true }), 0.5).kills).toBe(16)
  expect(exchangeKills(ex({ defender: { def: defs.heavy!, men: 10, flanked: false } }), 0.5).kills).toBe(10)
})

test('moraleLoss', () => {
  const none = { flanked: false, outnumbered: false, enemyFear: false, abilityMul: 1 }
  expect(moraleLoss(30, 300, none)).toBe(15)
  expect(moraleLoss(30, 300, { flanked: true, outnumbered: true, enemyFear: true, abilityMul: 1 })).toBe(35)
  expect(moraleLoss(30, 300, { ...none, abilityMul: 0.5 })).toBe(7.5)
})

test('panicNeighbours', () => {
  expect(panicNeighbours('left')).toEqual(['left', 'centre'])
  expect(panicNeighbours('centre')).toEqual(['left', 'centre', 'right', 'missile'])
  expect(panicNeighbours('right')).toEqual(['right', 'centre'])
  expect(panicNeighbours('missile')).toEqual(['centre', 'missile'])
  expect(panicNeighbours('reserve')).toEqual(['reserve'])
})

test('light infantry fills the centre up to two units, the rest is reserve', () => {
  const ids = (us: Unit[]) => us.map(x => x.id)
  const lights = deploy([u('l1', 'light'), u('l2', 'light'), u('l3', 'light')], defs)
  expect(ids(lights.centre)).toEqual(['l1', 'l2'])
  expect(ids(lights.reserve)).toEqual(['l3'])
  const mixed = deploy([u('l1', 'light'), u('h', 'heavy'), u('l2', 'light')], defs)
  expect(ids(mixed.centre)).toEqual(['h', 'l1'])
  expect(ids(mixed.reserve)).toEqual(['l2'])
})

test('exchangeKills roll spread is centred on 1', () => {
  expect(exchangeKills(ex(), 0).kills).toBeLessThan(12)
  expect(exchangeKills(ex(), 0.999).kills).toBeGreaterThan(12)
})

test('only modifiers that help the unit count as the ability triggering', () => {
  const ctx = { round: 5, phase: 'melee' as const, terrain: 'plains' as const, flanked: false }
  const testudo: Ability = { id: 'testudo', name: 'Testudo', story: '', modifiers: [
    { when: { phase: 'missile' }, damageTaken: 0.3 }, { when: { phase: 'melee' }, attack: 0.9 }] }
  const leg = def('leg', 'heavy_infantry', { abilities: [testudo] })
  expect(abilityMultiplier(leg, 'attack', ctx)).toEqual({ value: 0.9, triggered: [] })
  expect(abilityMultiplier(leg, 'damageTaken', { ...ctx, phase: 'missile' })).toEqual({ value: 0.3, triggered: ['testudo'] })
  const war = def('war', 'light_infantry', { abilities: [warcry] })
  expect(abilityMultiplier(war, 'attack', ctx)).toEqual({ value: 0.85, triggered: [] })
  const calm: Ability = { id: 'calm', name: 'Calm', story: '', modifiers: [{ when: {}, moraleLoss: 0.5 }] }
  expect(abilityMultiplier(def('c', 'spear', { abilities: [calm] }), 'moraleLoss', ctx).triggered).toEqual(['calm'])
})
