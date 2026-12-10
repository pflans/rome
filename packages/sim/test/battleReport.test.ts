import { test, expect } from 'vitest'
import { battleReport } from '../src/battleReport'
import type { BattleEvent, BattleInput, BattleResult } from '../src/battle'
import type { Unit, UnitDef } from '../src/types'
import { COMBAT } from './fixtures'

const def = (id: string, name: string, o: Partial<UnitDef> = {}): UnitDef =>
  ({ id, name, culture: 'x', men: 300, gold: 1, upkeep: 1, minTier: 'village', ...COMBAT, ...o })
const defs: Record<string, UnitDef> = {
  hastati: def('hastati', 'Hastati'),
  gallic_horse: def('gallic_horse', 'Gallic horse'),
  gallic_warband: def('gallic_warband', 'Gallic warband', { abilities: [
    { id: 'warcry', name: 'Warcry', story: '{unit} charged in with a great war cry.', modifiers: [] }] }),
  legionaries: def('legionaries', 'Legionaries', { abilities: [
    { id: 'testudo', name: 'Testudo', story: '{unit} locked shields in testudo against the missiles.', modifiers: [] }] }),
}
const a: Unit = { id: 'a1', defId: 'hastati', men: 300 }
const l: Unit = { id: 'a2', defId: 'legionaries', men: 400 }
const h: Unit = { id: 'd1', defId: 'gallic_horse', men: 150 }
const w: Unit = { id: 'd2', defId: 'gallic_warband', men: 350 }
const input: BattleInput = { attacker: [a, l], defender: [h, w], unitDefs: defs, stance: 'attack', terrain: 'plains', wallBonus: 2, seed: 1 }
const names = { attacker: 'Legio I', defender: 'Garrison of Ariminum', place: 'Ariminum' }
const result = (o: Partial<BattleResult> = {}): BattleResult => ({
  winner: 'attacker', endedBy: 'rout', rounds: 4,
  attacker: [{ unit: a, menAfter: 250, routed: false }, { unit: l, menAfter: 390, routed: false }],
  defender: [{ unit: h, menAfter: 40, routed: true }, { unit: w, menAfter: 0, routed: false }],
  events: [], abilityTriggers: {}, seed: 2, ...o,
})
const last = (r: { lines: string[] }) => r.lines[r.lines.length - 1]

test('title and ending for each outcome', () => {
  const empty = battleReport(input, result({ endedBy: 'empty', rounds: 0 }), names)
  expect(empty.title).toBe('Victory at Ariminum')
  expect(last(empty)).toBe('Ariminum opened its gates.')
  const win = battleReport(input, result(), names)
  expect(win.title).toBe('Victory at Ariminum')
  expect(last(win)).toBe('Legio I took Ariminum.')
  const time = battleReport(input, result({ winner: 'defender', endedBy: 'time', rounds: 12 }), names)
  expect(time.title).toBe('Defeat at Ariminum')
  expect(last(time)).toBe('Ariminum held out.')
  const routed = battleReport(input, result({ winner: 'defender', endedBy: 'rout' }), names)
  expect(routed.title).toBe('Defeat at Ariminum')
  expect(last(routed)).toBe('Legio I was driven back from Ariminum.')
  expect(routed.winner).toBe('defender')
  expect(routed.rounds).toBe(4)
})

test('event lines use unit names', () => {
  const events: BattleEvent[] = [
    { round: 1, side: 'defender', unitId: 'd1', kind: 'flank', slot: 'left', target: 'centre' },
    { round: 2, side: 'attacker', unitId: 'a1', kind: 'rout' },
    { round: 1, side: 'defender', unitId: 'd2', kind: 'ability', abilityId: 'warcry' },
    { round: 3, side: 'attacker', unitId: 'a1', kind: 'flank', slot: 'right', target: 'missile' },
  ]
  expect(battleReport(input, result({ events }), names).lines).toEqual([
    'Gallic horse broke through on the left and turned on the centre.',
    'Hastati broke and fled.',
    'Gallic warband charged in with a great war cry.',
    'Hastati broke through on the right and turned on the archers.',
    'Legio I took Ariminum.',
  ])
})

test('at most six lines, ending last', () => {
  const events: BattleEvent[] = Array.from({ length: 9 }, (_, i) => ({ round: i + 1, side: 'attacker' as const, unitId: 'a1', kind: 'rout' as const }))
  const r = battleReport(input, result({ events }), names)
  expect(r.lines).toHaveLength(6)
  expect(last(r)).toBe('Legio I took Ariminum.')
})

test('sides list men before and after', () => {
  const r = battleReport(input, result(), names)
  expect(r.sides).toEqual([
    { name: 'Legio I', units: [
      { name: 'Hastati', before: 300, after: 250, routed: false },
      { name: 'Legionaries', before: 400, after: 390, routed: false }] },
    { name: 'Garrison of Ariminum', units: [
      { name: 'Gallic horse', before: 150, after: 40, routed: true },
      { name: 'Gallic warband', before: 350, after: 0, routed: false }] },
  ])
})

test('abilities ordered by count', () => {
  const r = battleReport(input, result({ abilityTriggers: { 'gallic_warband:warcry': 2, 'legionaries:testudo': 5 } }), names)
  expect(r.abilities).toEqual([
    { name: 'Testudo', unitName: 'Legionaries', count: 5 },
    { name: 'Warcry', unitName: 'Gallic warband', count: 2 },
  ])
})

test('extra lines sit before the ending and the report stays at six lines', () => {
  const events: BattleEvent[] = Array.from({ length: 9 }, (_, i) => ({ round: i + 1, side: 'attacker' as const, unitId: 'a1', kind: 'rout' as const }))
  const r = battleReport(input, result({ events }), names, ['Surgeons saved 75 men.', 'The baggage train was taken.'])
  expect(r.lines).toHaveLength(6)
  expect(r.lines[3]).toBe('Surgeons saved 75 men.')
  expect(r.lines[4]).toBe('The baggage train was taken.')
  expect(last(r)).toBe('Legio I took Ariminum.')
})
