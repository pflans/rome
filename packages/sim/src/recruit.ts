import { ARMY_MAX_UNITS, TIER_MIN, TIER_ORDER, tierOf } from './city'
import { updateFog } from './fog'
import { endSieges } from './siege'
import { hexDistance, hexKey } from './hex'
import type { Army, CommandResult, GameState } from './types'

/** Why this recruit order is not allowed, or null if it is. */
export function recruitCheck(state: GameState, settlementId: string, unitDefId: string, armyId?: string): string | null {
  const city = state.map.settlements.find(s => s.id === settlementId)
  if (!city) return 'No such city'
  if (city.factionId !== state.playerFactionId) return 'Not your city'
  const def = state.unitDefs[unitDefId]
  if (!def) return 'No such unit'
  const faction = state.factions.find(f => f.id === city.factionId)
  if (def.culture !== faction?.culture) return 'Wrong culture'
  const tier = tierOf(city.population)
  if (TIER_ORDER.indexOf(tier) < TIER_ORDER.indexOf(def.minTier)) return 'Needs a bigger city'
  if (state.treasury < def.gold) return 'Not enough gold'
  if (city.population - def.men < TIER_MIN[tier]) return 'Not enough people'
  const army = armyId === undefined ? armyOnHex(state, city.hex) : state.armies[armyId]
  if (armyId !== undefined && (!army || army.factionId !== state.playerFactionId || hexKey(army.hex) !== hexKey(city.hex))) return 'No such army'
  if (army && army.units.length >= ARMY_MAX_UNITS) return 'Army is full'
  return null
}

function armyOnHex(state: GameState, hex: { q: number; r: number }): Army | undefined {
  return Object.values(state.armies).find(a => a.factionId === state.playerFactionId && hexKey(a.hex) === hexKey(hex))
}

export function recruit(state: GameState, settlementId: string, unitDefId: string, armyId?: string): CommandResult {
  const error = recruitCheck(state, settlementId, unitDefId, armyId)
  if (error) return { ok: false, state, error }
  const city = state.map.settlements.find(s => s.id === settlementId)!
  const def = state.unitDefs[unitDefId]!
  const target = armyId === undefined ? armyOnHex(state, city.hex) : state.armies[armyId]

  let nextId = state.nextId
  let army: Army
  if (target) {
    army = target
  } else {
    army = { id: `a${nextId}`, name: `Army ${nextId}`, factionId: city.factionId, hex: city.hex, movementLeft: 0, units: [], train: { food: 0, followers: [] } }
    nextId++
  }
  const unit = { id: `u${nextId++}`, defId: def.id, men: def.men }
  const next: GameState = {
    ...state,
    nextId,
    treasury: state.treasury - def.gold,
    map: { ...state.map, settlements: state.map.settlements.map(s => (s.id === city.id ? { ...s, population: s.population - def.men } : s)) },
    armies: { ...state.armies, [army.id]: { ...army, units: [...army.units, unit] } },
  }
  return { ok: true, state: updateFog(next, city.factionId) }
}

/** Removes an army. Half its men return to the nearest friendly city on or next to it; otherwise they are lost. */
export function disband(state: GameState, armyId: string): CommandResult {
  const army = state.armies[armyId]
  if (!army) return { ok: false, state, error: 'No such army' }
  const men = army.units.reduce((sum, u) => sum + u.men, 0)
  const home = state.map.settlements
    .filter(s => s.factionId === army.factionId && hexDistance(s.hex, army.hex) <= 1)
    .reduce<typeof state.map.settlements[number] | undefined>(
      (best, s) => (best && hexDistance(best.hex, army.hex) <= hexDistance(s.hex, army.hex) ? best : s), undefined)
  const { [armyId]: _gone, ...armies } = state.armies
  const settlements = home
    ? state.map.settlements.map(s => (s.id === home.id ? { ...s, population: s.population + Math.floor(men / 2) } : s))
    : state.map.settlements
  const next = endSieges({ ...state, armies, map: { ...state.map, settlements } }, s => s.siege?.armyId === armyId)
  return { ok: true, state: updateFog(next, army.factionId) }
}
