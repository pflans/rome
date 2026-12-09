import { test, expect } from 'vitest'
import { formatStats, parseArmy, runBattleSeries, type SeriesStats } from '../src/battleStats'
import type { UnitDef } from '../src/types'
import { COMBAT } from './fixtures'

const d = (id: string, name: string, o: Partial<UnitDef> = {}): UnitDef =>
  ({ id, name, culture: 'x', men: 300, gold: 1, upkeep: 1, minTier: 'village', ...COMBAT, ...o })
const defs: Record<string, UnitDef> = {
  hastati: d('hastati', 'Hastati'),
  velites: d('velites', 'Velites', { men: 150, class: 'missile', missile: 5 }),
  gallic_warband: d('gallic_warband', 'Gallic warband', { class: 'light_infantry', abilities: [
    { id: 'warcry', name: 'Warcry', story: '', modifiers: [{ when: { rounds: [1, 1] }, attack: 1.6 }] }] }),
}

test('parseArmy builds units and rejects unknown ids', () => {
  expect(parseArmy('hastati:2,velites', defs)).toEqual([
    { id: 't1', defId: 'hastati', men: 300 },
    { id: 't2', defId: 'hastati', men: 300 },
    { id: 't3', defId: 'velites', men: 150 },
  ])
  expect(() => parseArmy('hastati,nope:2', defs)).toThrow('Unknown unit: nope')
})

test('runBattleSeries is deterministic and its counts add up', () => {
  const input = {
    attacker: parseArmy('hastati:2,velites', defs), defender: parseArmy('gallic_warband:2', defs),
    unitDefs: defs, stance: 'attack' as const, terrain: 'plains' as const, wallBonus: 0,
  }
  const s = runBattleSeries(input, 50, 1)
  expect(runBattleSeries(input, 50, 1)).toEqual(s)
  expect(s.runs).toBe(50)
  expect(s.attackerWins).toBeGreaterThanOrEqual(0)
  expect(s.attackerWins).toBeLessThanOrEqual(50)
  expect(s.avgRounds).toBeGreaterThan(0)
  for (const v of [...Object.values(s.lossPct.attacker), ...Object.values(s.lossPct.defender)]) {
    expect(v).toBeGreaterThanOrEqual(0)
    expect(v).toBeLessThanOrEqual(100)
  }
  expect(Object.keys(s.lossPct.attacker).sort()).toEqual(['hastati', 'velites'])
  expect(s.abilityBattles['gallic_warband:warcry']).toBe(50)
})

test('formatStats prints the summary', () => {
  const s: SeriesStats = {
    runs: 500, attackerWins: 312, avgRounds: 7.08,
    lossPct: { attacker: { hastati: 34.21, velites: 51 }, defender: { gallic_warband: 71.5 } },
    abilityBattles: { 'gallic_warband:warcry': 500 },
  }
  expect(formatStats(s, defs)).toBe([
    'Attacker wins 312 of 500 (62.4%), average 7.1 rounds',
    'Attacker losses: Hastati 34.2%, Velites 51.0%',
    'Defender losses: Gallic warband 71.5%',
    'Abilities: Warcry (Gallic warband) in 500 battles',
  ].join('\n'))
  expect(formatStats({ ...s, abilityBattles: {} }, defs).split('\n').at(-1)).toBe('Abilities: none')
})
