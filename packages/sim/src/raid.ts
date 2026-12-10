import { updateFog } from './fog'
import { hexDistance, hexesInRange, hexKey, neighbors, type Hex } from './hex'
import { armyMovement, trainCapacity } from './supply'
import { SIEGE_RING_RADIUS, SIEGE_RING_SHARE } from './siege'
import type { Army, CommandResult, GameState } from './types'

export const FORAGE_POP_LOSS = 0.02
export const FORAGE_SEASONS = 2
export const FORAGE_SETTLEMENT_RADIUS = 2
export const RAVAGE_RADIUS = 2
export const RAVAGE_POP_LOSS = 0.05
export const RAVAGE_SEASONS = 4
export const RAVAGE_SETTLEMENT_RADIUS = 3
export const LOOT_PER_FOOD = 3

/** The faction whose settlement's province contains this hex, or null. */
export function provinceOwner(state: GameState, hex: Hex): string | null {
  const provinceId = state.map.cells[hexKey(hex)]?.provinceId
  if (!provinceId) return null
  const province = state.map.provinces.find(p => p.id === provinceId)
  return state.map.settlements.find(s => s.id === (province?.settlementId ?? provinceId))?.factionId ?? null
}

function standStillCheck(state: GameState, armyId: string): string | null {
  const army = state.armies[armyId]
  if (!army) return 'No such army'
  if (army.factionId !== state.playerFactionId) return 'Not your army'
  if (army.movementLeft < armyMovement(army)) return 'Army has moved'
  return null
}

export function forageCheck(state: GameState, armyId: string): string | null {
  const error = standStillCheck(state, armyId)
  if (error) return error
  const army = state.armies[armyId]!
  if (army.train.food >= trainCapacity(state, army)) return 'Train is full'
  return null
}

/** Gives up the turn to take food from the army's hex and its neighbours until the train is full. */
export function forage(state: GameState, armyId: string): CommandResult {
  const error = forageCheck(state, armyId)
  if (error) return { ok: false, state, error }
  const army = state.armies[armyId]!
  let space = trainCapacity(state, army) - army.train.food
  const food = { ...state.food }
  const scars = { ...state.scars }
  for (const hex of [army.hex, ...neighbors(army.hex)]) {
    if (space <= 0) break
    const k = hexKey(hex)
    const take = Math.min(food[k] ?? 0, space)
    if (take <= 0) continue
    food[k] = food[k]! - take
    space -= take
    if (scars[k] !== 'ravaged') scars[k] = 'foraged'
  }
  const settlements = state.map.settlements.map(s => hexDistance(s.hex, army.hex) <= FORAGE_SETTLEMENT_RADIUS
    ? { ...s, population: s.population - Math.floor(s.population * FORAGE_POP_LOSS), foragedUntil: state.turn + FORAGE_SEASONS }
    : s)
  const moved: Army = { ...army, movementLeft: 0, train: { ...army.train, food: trainCapacity(state, army) - space } }
  return done(state, moved, { food, scars, settlements })
}

export function ravageCheck(state: GameState, armyId: string): string | null {
  const error = standStillCheck(state, armyId)
  if (error) return error
  const army = state.armies[armyId]!
  const owner = provinceOwner(state, army.hex)
  if (owner === null || owner === army.factionId) return 'Not enemy land'
  return null
}

/** Gives up the turn to strip enemy land around the army bare, take loot, and mark nearby enemy cities. Never changes an owner. */
export function ravage(state: GameState, armyId: string): CommandResult {
  const error = ravageCheck(state, armyId)
  if (error) return { ok: false, state, error }
  const army = state.armies[armyId]!
  const food = { ...state.food }
  const scars = { ...state.scars }
  let stripped = 0
  for (const hex of hexesInRange(army.hex, RAVAGE_RADIUS)) {
    const k = hexKey(hex)
    if (food[k] === undefined || provinceOwner(state, hex) === army.factionId) continue
    stripped += food[k]!
    food[k] = 0
    scars[k] = 'ravaged'
  }
  const settlements = state.map.settlements.map(s => s.factionId !== army.factionId && hexDistance(s.hex, army.hex) <= RAVAGE_SETTLEMENT_RADIUS
    ? { ...s, population: s.population - Math.floor(s.population * RAVAGE_POP_LOSS), ravagedUntil: state.turn + RAVAGE_SEASONS }
    : s)
  const space = trainCapacity(state, army) - army.train.food
  const moved: Army = { ...army, movementLeft: 0, train: { ...army.train, food: army.train.food + Math.min(stripped, Math.max(0, space)) } }
  return done({ ...state, treasury: state.treasury + stripped * LOOT_PER_FOOD }, moved, { food, scars, settlements })
}

function done(state: GameState, army: Army, o: { food: GameState['food']; scars: GameState['scars']; settlements: GameState['map']['settlements'] }): CommandResult {
  // Food stripped from a besieged city's ring comes off its siege stock too.
  o.settlements = o.settlements.map(s => {
    if (!s.siege || s.siegeFood === undefined) return s
    let lost = 0
    for (const h of hexesInRange(s.hex, SIEGE_RING_RADIUS)) {
      const k = hexKey(h)
      lost += Math.floor(SIEGE_RING_SHARE * Math.max(0, (state.food[k] ?? 0) - (o.food[k] ?? 0)))
    }
    return lost > 0 ? { ...s, siegeFood: Math.max(0, s.siegeFood - lost) } : s
  })
  const next: GameState = { ...state, food: o.food, scars: o.scars, armies: { ...state.armies, [army.id]: army }, map: { ...state.map, settlements: o.settlements } }
  return { ok: true, state: updateFog(next, army.factionId) }
}
