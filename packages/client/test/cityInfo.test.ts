import { test, expect } from 'vitest'
import { createGame, hexKey, offsetToAxial, parseMap, type GameState, type UnitDef } from 'sim'
import { cityInfo } from '../src/ui/cityInfo'

const COMBAT = { class: 'heavy_infantry', strength: 5, defense: 5, charge: 0, missile: 0, morale: 60, speed: 4 } as const

const d = (o: Partial<UnitDef> & { id: string }): UnitDef =>
  ({ name: o.id, culture: 'roman', men: 300, gold: 400, upkeep: 30, minTier: 'town', ...COMBAT, ...o })
const defs: UnitDef[] = [
  d({ id: 'legion', name: 'Legion' }),
  d({ id: 'warband', name: 'Warband', culture: 'gallic' }),
  d({ id: 'horse', name: 'Horse', culture: 'gallic' }),
]

/** Rome city at col 0, Legio at col 1 (sees 3 hexes), Gallic town near at col 3, Gallic town far at col 12. */
function state(treasury = 1000): GameState {
  const settlements = [
    { id: 'rome', name: 'Rome', col: 0, row: 0, factionId: 'romans', population: 7000 },
    { id: 'near', name: 'Near', col: 3, row: 0, factionId: 'gauls', population: 3000 },
    { id: 'far', name: 'Far', col: 12, row: 0, factionId: 'gauls', population: 3000 },
  ]
  return createGame(parseMap('.'.repeat(14) + '\n', settlements, []), {
    playerFactionId: 'romans', treasury,
    factions: [
      { id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true },
      { id: 'gauls', name: 'Gauls', culture: 'gallic', isPlayer: false },
    ],
    armies: [{ id: 'legio', name: 'Legio', factionId: 'romans', col: 1, row: 0 }],
  }, defs)
}

test('own city lists recruit rows for its culture only', () => {
  const info = cityInfo(state(), 'rome')!
  expect(info).toMatchObject({ name: 'Rome', ownerName: 'Rome', culture: 'roman', tier: 'city', population: 7000 })
  expect(info.recruit).toEqual([{ defId: 'legion', name: 'Legion', gold: 400, men: 300, blocked: null }])
})

test('recruit rows say why a unit is blocked', () => {
  expect(cityInfo(state(0), 'rome')!.recruit![0]!.blocked).toBe('Not enough gold')
})

test('a visible independent city shows population, tier and garrison but no recruiting', () => {
  const info = cityInfo(state(), 'near')!
  expect(info).toMatchObject({ ownerName: 'Gauls', culture: 'gallic', tier: 'town', population: 3000, recruit: null })
  expect(info.garrison).toEqual([{ name: 'Warband', men: 300 }, { name: 'Horse', men: 300 }, { name: 'Warband', men: 300 }])
})

test('an independent city out of sight gives nothing', () => {
  const s = state()
  expect(cityInfo(s, 'far')).toBeNull()
  s.fog.romans![hexKey(offsetToAxial(3, 0))] = 'explored'
  expect(cityInfo(s, 'near')).toBeNull()
})

test('unknown city gives nothing', () => expect(cityInfo(state(), 'nope')).toBeNull())

const sutlers = { id: 'sutlers', name: 'Sutlers', gold: 300, upkeep: 20, effect: { capacity: 10 } }
function armyInRome(treasury = 1000): GameState {
  const s = state(treasury)
  return {
    ...s,
    supply: { ...s.supply, followers: { sutlers } },
    armies: { legio: { ...s.armies.legio!, hex: offsetToAxial(0, 0) } },
  }
}

test('own city lists camp followers with blocked reasons', () => {
  expect(cityInfo(armyInRome(), 'rome')!.hire).toEqual([{ followerId: 'sutlers', name: 'Sutlers', gold: 300, blocked: null }])
  expect(cityInfo(armyInRome(0), 'rome')!.hire![0]!.blocked).toBe('Not enough gold')
})

test('ravagedSeasons counts down', () => {
  const s = armyInRome()
  const marked = { ...s, turn: 1, map: { ...s.map, settlements: s.map.settlements.map(c => ({ ...c, ravagedUntil: 4 })) } }
  expect(cityInfo(marked, 'rome')!.ravagedSeasons).toBe(3)
  expect(cityInfo({ ...marked, turn: 6 }, 'rome')!.ravagedSeasons).toBe(0)
})

test('foreign city has no hire list', () => {
  expect(cityInfo(armyInRome(), 'near')!.hire).toBeNull()
})

test('own city has no garrison line; a foreign city keeps it', () => {
  expect(cityInfo(state(), 'rome')!.garrison).toBeNull()
  expect(cityInfo(state(), 'near')!.garrison).not.toBeNull()
})

test('a besieged city shows the siege', () => {
  const s = state()
  const going = { ...s, map: { ...s.map, settlements: s.map.settlements.map(c => (c.id === 'near' ? { ...c, siege: { armyId: 'legio', turns: 2 }, siegeFood: 9, wallDamage: 0.5 } : c)) } }
  expect(cityInfo(going, 'near')!.siege).toEqual({ turns: 2, food: 9, wallDamage: 0.5 })
  expect(cityInfo(s, 'near')!.siege).toBeNull()
})
